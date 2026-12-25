#!/usr/bin/env bash
# Tries the installation without Docker and its updates on real Debian machines with
# systemd: containers, one per scenario, three at once. Each builds versions made up from the
# working tree. Synthetic data, removed at the end. Needs Docker, jq and 8 GB of memory.
# Usage, from the root of the repository:
#   [DEBIAN=bookworm] deploy/systemd/trial.sh [scenario...]
set -euo pipefail

SCENARIOS=(success build unhealthy migration resumed manual)
[ $# = 0 ] || SCENARIOS=("$@")
AT_ONCE=3
RUN="demain-systemd-trial-$$"
WORK=$(mktemp -d)

# shellcheck disable=SC2329 # Called by the trap.
cleanup() {
  docker ps --all --quiet --filter "name=^$RUN" | xargs docker rm --force --volumes
  docker rmi --force "$RUN:machine" "$RUN:installed"
  rm -r "$WORK"
} >/dev/null 2>&1
trap 'cleanup || true' EXIT

# A repository with the made-up versions: the tags are what a release publishes.
git ls-files --cached --others --exclude-standard -z | xargs -0 tar -cf "$WORK/tree.tar"
mkdir "$WORK/demain"
tar -xf "$WORK/tree.tar" -C "$WORK/demain"
cat >"$WORK/make-versions.sh" <<'MAKE'
set -euo pipefail
cd /srv/demain
git init --quiet --initial-branch=main
git config user.name trial && git config user.email trial@example.org
publish() { # version
  sed -i "0,/\"version\": \".*\"/s//\"version\": \"$1\"/" package.json
  git add --all && git commit --quiet --message "$1" && git tag "v$1"
}
migrate() { # sql
  node -e 'const file = "drizzle/meta/_journal.json"; const journal = JSON.parse(fs.readFileSync(file));
    const last = journal.entries.at(-1);
    journal.entries.push({ ...last, idx: last.idx + 1, when: last.when + 1, tag: "9999_trial" });
    fs.writeFileSync(file, JSON.stringify(journal)); fs.writeFileSync("drizzle/9999_trial.sql", process.argv[1]);' "$1"
}
publish 1.0.0
migrate 'CREATE TABLE trial (id integer);'
publish 1.1.0
echo 'export const broken: = ;' >>src/app/health/route.ts
publish 1.2.0
git checkout --quiet v1.1.0
sed -i 's/readable ? 200 : 503/503/' src/app/health/route.ts
publish 1.3.0
git checkout --quiet v1.0.0
migrate 'CREATE TABLE settings (id integer);'
publish 1.4.0
git checkout --quiet v1.0.0
# The update service only knows the address of the official repository.
git config --system url.file:///srv/demain.insteadOf https://github.com/iMxSquash/demain
git config --system --add safe.directory '*'
MAKE
cat >"$WORK/Dockerfile" <<'DOCKERFILE'
ARG DEBIAN
FROM debian:$DEBIAN
ENV DEBIAN_FRONTEND=noninteractive
RUN apt-get update && apt-get install --yes systemd dbus sudo curl ca-certificates git jq iproute2 procps
RUN curl -fsSL https://deb.nodesource.com/setup_26.x | bash - && apt-get install --yes nodejs
COPY demain /srv/demain
COPY make-versions.sh /srv/
RUN bash /srv/make-versions.sh
STOPSIGNAL SIGRTMIN+3
CMD ["/lib/systemd/systemd"]
DOCKERFILE
docker build --quiet --build-arg "DEBIAN=${DEBIAN:-trixie}" --tag "$RUN:machine" "$WORK" >/dev/null

boot() { # name, image
  docker run --detach --privileged --cgroupns private --tmpfs /run --tmpfs /tmp --name "$RUN-$1" "$2" >/dev/null
  # `degraded` is enough: a container lacks some hardware units.
  for _ in $(seq 60); do
    case $(docker exec "$RUN-$1" systemctl is-system-running 2>/dev/null) in running | degraded) return 0 ;; esac
    sleep 0.5
  done
  echo "$1 did not start" >&2
  return 1
}

boot base "$RUN:machine"
echo "installing 1.0.0"
docker exec "$RUN-base" /srv/demain/deploy/systemd/install.sh >"$WORK/install.log" 2>&1 || {
  cat "$WORK/install.log"
  docker exec "$RUN-base" journalctl --no-pager --lines 80 -t demain-build -u demain
  exit 1
}
docker exec "$RUN-base" systemctl stop demain
docker commit "$RUN-base" "$RUN:installed" >/dev/null
docker rm --force "$RUN-base" >/dev/null

check() { # description, expected, actual
  if [ "$2" = "$3" ]; then echo "  ok    $1"; else echo "  FAIL  $1: expected '$2', got '$3'"; return 1; fi
}

run() {
  local scenario=$1 machine="$RUN-$1" version expected
  on() { docker exec "$machine" "$@"; }
  as_app() { docker exec --user demain "$machine" "$@"; }
  # From the folder of the release, for its better-sqlite3.
  sql() { docker exec --workdir /opt/demain/current "$machine" node -e "const db = new (require('better-sqlite3'))('/var/lib/demain/demain.db'); $1"; }
  state() { on cat /var/lib/demain/update-status.json 2>/dev/null | jq -r "$1"; }
  wait_for() { # jq filter, expected
    for _ in $(seq 1200); do
      [ "$(state "$1")" = "$2" ] && return 0
      sleep 0.5
    done
    echo "  FAIL  no '$2' in time: $(state .)"
    on journalctl --no-pager --lines 80 -u demain-updater -u demain -t demain-build
    return 1
  }

  boot "$scenario" "$RUN:installed"
  for _ in $(seq 60); do on curl -fsS -o /dev/null http://127.0.0.1:3000/health 2>/dev/null && break; sleep 0.5; done
  sql "db.prepare('insert into settings values (?, ?)').run('trial', 'typed before')"
  on chown demain:demain -R /var/lib/demain

  case $scenario in
    build) version=1.2.0 expected=download ;;
    unhealthy) version=1.3.0 expected=start ;;
    migration) version=1.4.0 expected=start ;;
    *) version=1.1.0 expected=succeeded ;;
  esac

  if [ "$scenario" = manual ]; then
    check "no updater until it is turned on" inactive "$(on systemctl is-active demain-updater || true)"
    on /opt/demain/current/deploy/systemd/install.sh $version
  else
    on systemctl enable --now --quiet demain-updater
    wait_for .state idle
    # What a compromised app could leave in the way.
    as_app mkdir -p /var/lib/demain/failed-update.db/inside
    as_app node -e "fs.writeFileSync('/var/lib/demain/update-request.json', JSON.stringify({ version: '$version', requestedAt: new Date() }))"
    if [ "$scenario" = resumed ]; then
      wait_for .state restarting
      on systemctl kill --signal=KILL demain-updater
    fi
    if [ $expected = succeeded ]; then wait_for .state succeeded; else wait_for .reason $expected; fi
    # The failed release is deleted after the result is on show.
    for _ in $(seq 60); do
      if [ $expected = succeeded ] || ! on test -e /opt/demain/releases/$version; then break; fi
      sleep 0.5
    done
    check "updater listens on no port" "" "$(on ss -Hltnp 2>/dev/null | grep -v 'next-server' | grep node || true)"
  fi

  check "healthy" 200 "$(on curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:3000/health)"
  check "data kept" "typed before" "$(sql "console.log(db.prepare('select value from settings where key = ?').get('trial').value)")"
  check "database intact" ok "$(sql "console.log(db.pragma('integrity_check', { simple: true }))")"
  check "status owned by the app" demain "$(on stat -c %U /var/lib/demain/update-status.json)"
  check "app runs as demain" demain "$(on ps -o user= -p "$(on systemctl show -P MainPID demain)" | xargs)"
  check "no build left running" "" "$(on pgrep -u demain-build || true)"
  check "nothing in the code the app can write to" "" \
    "$(as_app find -L /opt/demain -writable -not -type l 2>/dev/null | head -3)"
  check "nothing in the code owned by another user than root" "" "$(on find /opt/demain -not -user root | head -3)"
  check "the unit cannot write to its code" "" "$(on journalctl --no-pager -u demain | grep -E 'EROFS|EACCES|EPERM' || true)"
  local tables="console.log(db.prepare(\"select count(*) n from sqlite_master where name = 'trial'\").get().n)"
  if [ $expected = succeeded ]; then
    check "new version" releases/$version "$(on readlink /opt/demain/current)"
    check "previous version kept" "1.0.0 $version" "$(on ls /opt/demain/releases | xargs)"
    check "migrated" 1 "$(sql "$tables")"
  else
    check "previous version" releases/1.0.0 "$(on readlink /opt/demain/current)"
    check "failed version removed" 1.0.0 "$(on ls /opt/demain/releases | xargs)"
    check "not migrated" 0 "$(sql "$tables")"
  fi
}

status=0
while [ ${#SCENARIOS[@]} -gt 0 ]; do
  batch=("${SCENARIOS[@]:0:AT_ONCE}")
  SCENARIOS=("${SCENARIOS[@]:AT_ONCE}")
  pids=()
  for scenario in "${batch[@]}"; do
    (run "$scenario") >"$WORK/$scenario.log" 2>&1 &
    pids+=($!)
  done
  for index in "${!batch[@]}"; do
    if wait "${pids[$index]}"; then result=passed; else result=FAILED status=1; fi
    echo "${batch[$index]}: $result"
    cat "$WORK/${batch[$index]}.log"
    docker rm --force --volumes "$RUN-${batch[$index]}" >/dev/null
  done
done
exit $status
