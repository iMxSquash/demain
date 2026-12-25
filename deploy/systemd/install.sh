#!/usr/bin/env bash
# Installs Demain without Docker, or updates it (docs/SYSTEMD.md). Usage, as root:
#   deploy/systemd/install.sh [version]
# Without a version, installs the one of the source tree this script is in.
set -euo pipefail
umask 022

SOURCE=$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd -P)
ENV_FILE=/etc/demain/demain.env
UPDATER=/opt/demain/updater

fail() {
  echo "$1" >&2
  exit 1
}

[ "$(id -u)" = 0 ] || fail "Run this script as root."
[ -d /run/systemd/system ] || fail "This server does not run systemd."
for program in git node npm; do
  [ -x "/usr/bin/$program" ] || fail "/usr/bin/$program is missing: see docs/SYSTEMD.md."
done
[ "$(/usr/bin/node -p 'process.versions.node.split(".")[0]')" -ge 24 ] ||
  fail "Node.js 24 or later is needed, /usr/bin/node is $(/usr/bin/node --version)."

if [ -e /opt/demain/current ] && [ "$SOURCE" != "$(realpath /opt/demain/current)" ]; then
  fail "Demain is already installed. Run: sudo /opt/demain/current/deploy/systemd/install.sh [version]"
fi

own_version=$(/usr/bin/node -p 'JSON.parse(fs.readFileSync(process.argv[1])).version' "$SOURCE/package.json")
version=${1:-$own_version}

for user in demain demain-build; do
  id "$user" >/dev/null 2>&1 ||
    useradd --system --user-group --no-create-home --home-dir /nonexistent --shell /usr/sbin/nologin "$user"
done
install -d /opt/demain /opt/demain/releases
install -d -m 700 /etc/demain /var/lib/demain-updater
install -d -m 700 -o demain -g demain /var/lib/demain

if [ ! -e "$ENV_FILE" ]; then
  (
    umask 077
    {
      echo "# Settings of Demain, listed in .env.example. DEMAIN_DATA_DIR stays /var/lib/demain."
      echo "# Remove the token once the account is created, then: systemctl restart demain"
      echo "DEMAIN_SETUP_TOKEN=$(head -c 32 /dev/urandom | base64)"
      echo "TZ=$(timedatectl show --property=Timezone --value)"
    } >"$ENV_FILE"
  )
fi

# Both use the same journal. Back at the end, with its new code, even after a failure.
if [ "$(systemctl show --property=ActiveState --value demain-updater)" != inactive ]; then
  trap 'systemctl start demain-updater' EXIT
  systemctl stop demain-updater
fi

rm -rf "$UPDATER"
install -d "$UPDATER/src"
cp -R "$SOURCE/package.json" "$SOURCE/updater" "$UPDATER"
cp -R "$SOURCE/src/domain" "$SOURCE/src/storage" "$UPDATER/src"
install -m 644 "$SOURCE"/deploy/systemd/*.service /etc/systemd/system/
systemctl daemon-reload
systemctl enable --quiet demain

# A lost connection must not leave the app stopped in the middle: the work has a session of its own.
trap '' HUP INT TERM
[ "$(basename "$SOURCE")" = "$version" ] ||
  echo "Installing Demain $version. This takes a few minutes and cannot be interrupted."
# The settings for PORT, as in the units.
(cd "$UPDATER" && setsid --wait /usr/bin/node --env-file="$ENV_FILE" updater/systemd-install.ts "$version") ||
  fail "Demain $version is not installed. See: journalctl -t demain-build -u demain"

# The units and the update service come from the version that now runs.
if [ "$version" != "$own_version" ]; then
  /opt/demain/current/deploy/systemd/install.sh
fi
