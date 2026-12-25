# Installing without Docker

This guide covers installing and running Demain on Debian or Ubuntu with systemd, without Docker. For Docker, see [Installation](../README.md#installation) in the README.

## Prerequisites

- Debian or Ubuntu with `systemd`.
- `git` (`/usr/bin/git`).
- Node.js 24 or later and `npm` in `/usr/bin/node` and `/usr/bin/npm` (needed to run TypeScript scripts natively for password resets and updates). Debian's own `nodejs` package is too old; install from NodeSource (this is what `deploy/systemd/trial.sh` uses):

  ```sh
  curl -fsSL https://deb.nodesource.com/setup_26.x | sudo -E bash -
  sudo apt-get install -y nodejs
  ```

- About 2 GB of free memory for the production build.
- A reverse proxy on the host terminating HTTPS on a dedicated subdomain (for example `demain.example.com`).

## Steps

1. Clone a release later than `0.1.0` (the first release that includes the systemd install script is the one after `0.1.0`):

   ```sh
   git clone --depth 1 --branch v<version> https://github.com/iMxSquash/demain.git
   ```

2. Run the install script as root:

   ```sh
   sudo demain/deploy/systemd/install.sh
   ```

   The script creates the `demain` and `demain-build` system users, the directories, and `/etc/demain/demain.env` (with a generated setup token and the server time zone). It copies the unit files and the update service code, clones and builds the release in `/opt/demain/releases/<version>/`, points `/opt/demain/current` to it, enables and starts `demain.service`, and waits for `/health`.

3. Read the generated setup token:

   ```sh
   sudo grep SETUP /etc/demain/demain.env
   ```

4. Point your reverse proxy on the host at `127.0.0.1:3000` (Demain listens only on `127.0.0.1`, port `3000` by default). With Caddy on the host, add a block to `/etc/caddy/Caddyfile`:

   ```
   demain.example.com {
   	reverse_proxy 127.0.0.1:3000
   }
   ```

   Whatever proxy you use, follow the rules in [Reverse proxy](../README.md#reverse-proxy) in the README (HTTPS termination, original `Host` header, client IP as last `X-Forwarded-For` entry, app port not exposed directly, security headers untouched).

5. Open the app in a browser and create the single user account with the setup token.
6. Remove the `DEMAIN_SETUP_TOKEN` line from `/etc/demain/demain.env`, then restart Demain:

   ```sh
   sudo systemctl restart demain
   ```

7. Delete the temporary `demain/` clone if you no longer need it.

## What is where

| Path or object | Owner and mode | Purpose |
| --- | --- | --- |
| `/opt/demain/releases/<version>/` | `root:root`, `755`/`644` | Built release, read-only for the app (`ProtectSystem=strict`). |
| `/opt/demain/current` | symlink | Points to `releases/<version>`, the active release (`WorkingDirectory` of `demain.service`). |
| `/opt/demain/updater` | `root:root` | Copy of the update service code (`package.json`, `updater/`, `src/domain`, `src/storage`), kept separate from the active release. |
| `/var/lib/demain` | `demain:demain`, `700` | Application data: `demain.db`, migration copies, `update-request.json` and `update-status.json`. |
| `/var/lib/demain-updater` | `root:root`, `700` | Update journal (`journal.json`), unwritable by the app. |
| `/etc/demain/demain.env` | `root:root`, `600` (dir `700`) | Environment settings read by both units. Set `PORT` here to change the listening port. Leave `DEMAIN_DATA_DIR` at `/var/lib/demain`. |
| `/etc/systemd/system/demain.service` | `root:root`, `644` | Unit for the web application. |
| `/etc/systemd/system/demain-updater.service` | `root:root`, `644` | Unit for the optional update service, disabled by default. |
| System user `demain` | no login shell | Runs `demain.service` and owns `/var/lib/demain`. |
| System user `demain-build` | no login shell | Runs `git` and `npm` build steps inside transient units (`demain-build.slice`). |

Do not edit `/etc/systemd/system/demain.service` or `/etc/systemd/system/demain-updater.service` directly, because `install.sh` replaces them on each run. Use `sudo systemctl edit demain` or `sudo systemctl edit demain-updater` for overrides.

## Updating by hand

Back up first ([docs/BACKUPS.md](BACKUPS.md)). When a newer version is available, Settings shows this command:

```sh
sudo /opt/demain/current/deploy/systemd/install.sh <version>
```

The script stops `demain-updater` while it runs if that service is active (and starts it again on exit), builds `<version>` in `/opt/demain/releases/<version>/`, switches `/opt/demain/current`, restarts `demain`, and waits up to 3 minutes for `http://127.0.0.1:<PORT>/health` to answer 200.

If the new version fails to start, the script puts back the previous release and restores any database copy made before new migrations (putting the failed database aside as `failed-update.db`). Once the new version is built, only the running release and the new one are kept. On success, the script also refreshes the unit files and `/opt/demain/updater` from the new version.

The work goes on if your connection drops. If the server itself stops in the middle, run the same command again: it finishes the update, or the rollback, first.

Running `sudo /opt/demain/current/deploy/systemd/install.sh` without a version refreshes the unit files and `/opt/demain/updater` to the currently running version and restarts `demain`.

## Updating from Settings

> **Warning:** `demain-updater.service` runs as `root` so it can write releases under `/opt/demain`, change ownership, restart `demain.service` and launch build units. It is off by default and strictly optional: `demain.service` stays unprivileged (`User=demain`, no capabilities), and without the update service Settings still shows the manual `install.sh` command to copy and run yourself.

To turn it on:

```sh
sudo systemctl enable --now demain-updater
```

### What happens on an update

1. In the Updates section of Settings, you confirm your current password. Settings writes a short-lived request file (`update-request.json`, valid for 2 minutes) in `/var/lib/demain`.
2. `demain-updater` polls `/var/lib/demain` (dropping to user `demain` for every read or write there), checks that `/opt/demain/current` points to a release, and checks that the requested version is strictly newer than the installed one.
3. It stops any leftover `demain-build.slice`, creates `/opt/demain/releases/<version>/`, gives ownership to `demain-build`, and runs four transient units via `systemd-run` as `demain-build` (sandboxed with `ProtectSystem=strict`, `InaccessiblePaths` hiding `/var/lib/demain`, `/var/lib/demain-updater` and `/etc/demain`, no capabilities, `OOMScoreAdjust=500`, `Nice=10`, 30-minute limit per step):
   - `git clone --depth=1 --branch=v<version> https://github.com/iMxSquash/demain .` (then checks that `package.json` matches `<version>`);
   - `npm ci --ignore-scripts --no-audit --no-fund`;
   - `npm run build`;
   - `npm prune --omit=dev --ignore-scripts --no-audit`.
4. It gives the release folder back to `root:root` (`u=rwX,go=rX`), deletes releases older than the current and new ones, removes any older `failed-update.db`, records existing `before-migration-*.db` copies, and writes `/var/lib/demain-updater/journal.json`.
5. It atomically repoints `/opt/demain/current` to `releases/<version>`, restarts `demain.service`, and waits up to 3 minutes for `http://127.0.0.1:<PORT>/health` to return 200 (failing early if the service stops, fails or restarts 3 times).

### Failure cases

- **Setup or build fails:** the partial release folder is deleted, `demain` is not restarted, and nothing changes.
- **New version does not become healthy:** the updater stops `demain`, restores the oldest new `before-migration-*.db` copy if migrations ran (moving the failed database and its `-wal` file aside as `failed-update.db`, see [Automatic rollback after an update from Settings](BACKUPS.md#automatic-rollback-after-an-update-from-settings)), points `/opt/demain/current` back to the previous release, starts `demain`, and removes the failed release folder.
- **Rollback fails:** if the previous version does not start either, Settings reports the failure and points to `journalctl -u demain-updater`.
- **Updater stopped mid-update:** on restart, `demain-updater` reads `/var/lib/demain-updater/journal.json` and finishes the restart or rollback.

Back up before updating all the same: the migration copy stays in `/var/lib/demain`.

### Updating the update service itself

`demain-updater` does not update its own code (`/opt/demain/updater`) or the systemd unit files. Run the manual script to refresh them:

```sh
sudo /opt/demain/current/deploy/systemd/install.sh
```

(Or pass `<version>` to update Demain, the units and the update service in one command.)

### Turning it off

```sh
sudo systemctl disable --now demain-updater
```

### Outbound calls

`demain-updater.service` listens on no port and is restricted to `localhost` (`IPAddressDeny=any`, `IPAddressAllow=localhost`): it only talks to systemd and to `127.0.0.1:<PORT>/health`.

Only when you confirm an update do the `demain-build` transient units connect out, to `github.com` (to clone the release tag) and to `registry.npmjs.org` (to install npm packages). Both see the IP address of the server; no application data is sent. The "About and privacy" page lists this under outbound calls with the current state of the update service.

## Operations

### Logs

- Application: `journalctl -u demain`
- Update service: `journalctl -u demain-updater`
- Build steps: `journalctl -t demain-build`

### Forgotten password

There is no e-mail reset. Reset the password on the host:

```sh
cd /opt/demain/current && sudo -u demain env DEMAIN_DATA_DIR=/var/lib/demain node scripts/reset-password.ts
```

The command asks for the new password without echoing it, replaces it and signs out every open session.

### Going back by hand

After a successful update, the previous release stays in `/opt/demain/releases/`. After a failed one, only the running release is left. List available releases with `ls /opt/demain/releases`.

1. Stop Demain (and back up `/var/lib/demain` first if you want to keep the current database):

   ```sh
   sudo systemctl stop demain
   ```

2. Point `current` back to the previous version:

   ```sh
   sudo ln -sfn releases/<version> /opt/demain/current
   ```

3. If the newer version applied database migrations, restore the `before-migration-*.db` copy in `/var/lib/demain` as explained in [Going back to the previous version](BACKUPS.md#going-back-to-the-previous-version), running as user `demain` so file ownership stays intact:

   ```sh
   sudo -u demain sh -c 'cd /var/lib/demain && rm -f demain.db-wal demain.db-shm && cp COPY_NAME demain.db'
   ```

4. Start Demain again:

   ```sh
   sudo systemctl start demain
   ```

### Uninstall

Back up your data first if you want to keep it. Removing `/var/lib/demain` deletes the database and cannot be undone.

```sh
sudo systemctl disable --now demain demain-updater
sudo rm -f /etc/systemd/system/demain.service /etc/systemd/system/demain-updater.service
sudo rm -rf /etc/systemd/system/demain.service.d /etc/systemd/system/demain-updater.service.d
sudo systemctl daemon-reload
sudo rm -rf /opt/demain /var/lib/demain-updater /etc/demain /var/lib/demain
sudo userdel demain
sudo userdel demain-build
```

Remove the Demain entry from your reverse proxy configuration as well.

## Other platforms

macOS, Windows, `pm2` and other init systems are not covered by the systemd script or update service. Run Demain from a clone of the repository as in the [Development](../README.md#development) section of the README, using `npm run build` and `npm start` for production. Set `DEMAIN_INSTALL=source` in `.env` so that Settings shows the matching git and npm upgrade commands instead of Docker commands.
