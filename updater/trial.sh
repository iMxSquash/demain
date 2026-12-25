#!/usr/bin/env bash
# Tries the updater on real Compose projects, one per scenario, all at once and with
# the compose.yaml of the repository. Synthetic data, removed at the end. Usage, from
# the root of the repository:
#   docker build -t demain:trial . && docker build -f updater/Dockerfile -t demain-updater:trial .
#   updater/trial.sh
set -euo pipefail

APP=${APP_IMAGE:-demain:trial}
UPDATER=${UPDATER_IMAGE:-demain-updater:trial}
SCENARIOS=(success unhealthy migration network resumed)
RUN="demain-trial-$$"
WORK=$(mktemp -d)

cleanup() {
  for scenario in "${SCENARIOS[@]}"; do
    [ -f "$WORK/$scenario/compose.yaml" ] &&
      (cd "$WORK/$scenario" && docker compose --profile updater down --volumes --timeout 1) || true
  done
  docker images --format '{{.Repository}}:{{.Tag}}' | grep "/$RUN/" | xargs docker rmi --force || true
  docker rm --force --volumes "$RUN" || true
  docker network rm "$RUN" || true
  rm -r "$WORK"
} >/dev/null 2>&1
trap cleanup EXIT

docker network create "$RUN" >/dev/null
# 127.0.0.0/8 is the only place the daemon pulls from without HTTPS.
docker run --detach --name "$RUN" --publish 127.0.0.1::5000 registry:3 >/dev/null
REGISTRY=$(docker port "$RUN" 5000/tcp | head -1)

# The next versions: the same app, with one more migration, that breaks in its own way.
FAST_CHECK='--interval=1s --timeout=5s --start-period=60s --start-interval=1s --retries=3'
ADD_MIGRATION='const fs = require("node:fs"); const file = "drizzle/meta/_journal.json";
  const journal = JSON.parse(fs.readFileSync(file)); const last = journal.entries.at(-1);
  journal.entries.push({ ...last, idx: last.idx + 1, when: last.when + 1, tag: "9999_trial" });
  fs.writeFileSync(file, JSON.stringify(journal));
  fs.writeFileSync("drizzle/9999_trial.sql", process.argv[1]);'
GOOD_SQL='CREATE TABLE trial (id integer);'

build() { # image, version, sql, extra Dockerfile lines
  {
    echo "FROM $APP"
    echo "LABEL org.opencontainers.image.version=$2"
    if [ -n "$3" ]; then
      echo "RUN [\"node\", \"-e\", $(jq -Rs . <<<"$ADD_MIGRATION"), \"$3\"]"
    fi
    printf 'HEALTHCHECK %s CMD ["node", "-e", "fetch(`http://127.0.0.1:3000/health`).then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]\n' "$FAST_CHECK"
    printf '%b\n' "$4"
  } | docker build --quiet --tag "$1" - >/dev/null
}

in_app() { docker compose exec -T demain node -e "$1"; }
SQL='const db = new (require("better-sqlite3"))("/data/demain.db");'
state() { docker compose exec -T updater cat /data/update-status.json | jq -r "$1"; }

check() { # description, expected, actual
  if [ "$2" = "$3" ]; then echo "  ok    $1"; else echo "  FAIL  $1: expected '$2', got '$3'"; return 1; fi
}

wait_for() { # jq filter, expected
  for _ in $(seq 240); do
    [ "$(state "$1" 2>/dev/null)" = "$2" ] && return 0
    sleep 0.5
  done
  echo "  FAIL  no '$2' in time: $(state . || true)"
  docker compose logs updater
  return 1
}

run() {
  local scenario=$1 registry=$REGISTRY
  # Nothing listens there: the download fails as it does without a network.
  if [ "$scenario" = network ]; then registry=127.0.0.1:9; fi
  local image="$registry/$RUN/$scenario"
  mkdir "$WORK/$scenario" && cd "$WORK/$scenario"
  sed -e "s#ghcr.io/imxsquash/demain:latest#$image:latest#" \
    -e "s#ghcr.io/imxsquash/demain-updater:latest#$UPDATER#" \
    -e "s#name: .*#&#; s#external: true#name: $RUN\n    external: true#" \
    "$OLDPWD/compose.yaml" >compose.yaml
  # What an owner can add: a second file, a relative path and a variable of .env.
  printf 'services:\n  demain:\n    environment: { TRIAL: "${TRIAL}" }\n    volumes: ["./marker:/marker:ro"]\n' >compose.override.yaml
  echo "$scenario" >marker
  printf 'COMPOSE_PROJECT_NAME=%s-%s\nCOMPOSE_PROFILES=updater\nDEMAIN_SETUP_TOKEN=\nTRIAL=kept\n' "$RUN" "$scenario" >.env

  build "$image:latest" 1.0.0 "" ""
  case $scenario in
    success) build "$image:1.1.0" 1.1.0 "$GOOD_SQL" "" ;;
    migration) build "$image:1.1.0" 1.1.0 "CREATE TABLE settings (id integer);" "" ;;
    # Migrates, then never answers its health check.
    *) build "$image:1.1.0" 1.1.0 "$GOOD_SQL" "HEALTHCHECK --interval=2s --retries=5 CMD exit 1" ;;
  esac
  if [ "$scenario" != network ]; then docker push --quiet "$image:1.1.0" >/dev/null; fi
  docker rmi "$image:1.1.0" >/dev/null

  docker compose up --detach --wait --quiet-pull 2>/dev/null
  local before files
  before=$(docker inspect --format '{{.Image}}' "$(docker compose ps -q demain)")
  files=$(cat compose.yaml compose.override.yaml .env | cksum)
  # Left in the write-ahead log on purpose: the process ends without closing the database.
  in_app "$SQL db.prepare('insert into settings values (?, ?)').run('trial', 'typed before'); process.kill(process.pid, 'SIGKILL')" || true
  wait_for .state idle
  # What a compromised app could leave in the way.
  in_app "require('node:fs').mkdirSync('/data/failed-update.db/inside', { recursive: true })"
  in_app "require('node:fs').writeFileSync('/data/update-request.json', JSON.stringify({ version: '1.1.0', requestedAt: new Date() }))"

  if [ "$scenario" = resumed ]; then
    wait_for .state restarting
    sleep 3
    docker compose kill updater 2>/dev/null
    docker compose start updater 2>/dev/null
  fi

  case $scenario in
    success) wait_for .state succeeded ;;
    network) wait_for .reason download ;;
    *) wait_for .reason start ;;
  esac

  local id
  id=$(docker compose ps -q demain)
  check "healthy" healthy "$(docker inspect --format '{{.State.Health.Status}}' "$id")"
  check "data kept" "typed before" "$(in_app "$SQL console.log(db.prepare('select value from settings where key = ?').get('trial').value)")"
  check "database intact" ok "$(in_app "$SQL console.log(db.pragma('integrity_check', { simple: true }))")"
  check "relative path and .env kept" "$scenario kept" "$(in_app 'console.log(require("node:fs").readFileSync("/marker", "utf8").trim(), process.env.TRIAL)')"
  check "files of the owner untouched" "$files" "$(cat compose.yaml compose.override.yaml .env | cksum)"
  check "no Docker socket in the app" false "$(in_app 'console.log(require("node:fs").existsSync("/var/run/docker.sock"))')"
  check "status owned by the app" node "$(docker compose exec -T updater stat -c %U /data/update-status.json)"
  check "updater without network" none "$(docker inspect --format '{{.HostConfig.NetworkMode}}' "$(docker compose ps -q updater)")"
  local has_table="console.log(db.prepare(\"select count(*) n from sqlite_master where name = 'trial'\").get().n)"
  if [ "$scenario" = success ]; then
    check "new version" 1.1.0 "$(docker inspect --format '{{index .Config.Labels "org.opencontainers.image.version"}}' "$id")"
    check "migrated" 1 "$(in_app "$SQL $has_table")"
  else
    check "previous image" "$before" "$(docker inspect --format '{{.Image}}' "$id")"
    check "not migrated" 0 "$(in_app "$SQL $has_table")"
  fi
  in_app "$SQL db.prepare('insert into settings values (?, ?)').run('after', 'writable')"
  check "a later up changes nothing" "$id" "$(docker compose up --detach 2>/dev/null && docker compose ps -q demain)"
}

pids=()
for scenario in "${SCENARIOS[@]}"; do
  (run "$scenario") >"$WORK/$scenario.log" 2>&1 &
  pids+=($!)
done
status=0
for index in "${!SCENARIOS[@]}"; do
  if wait "${pids[$index]}"; then result=passed; else result=FAILED status=1; fi
  echo "${SCENARIOS[$index]}: $result"
  cat "$WORK/${SCENARIOS[$index]}.log"
done
exit $status
