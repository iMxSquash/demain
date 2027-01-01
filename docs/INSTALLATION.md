# Installation

Demain runs as one Docker container (`linux/amd64` and `linux/arm64`: a PC, a VPS or a Raspberry-class machine) behind a reverse proxy that you already run, or that you set up below. To install on Debian or Ubuntu without Docker, see [Without Docker](#without-docker).

## Prerequisites

- Docker with the Compose plugin.
- A reverse proxy that terminates HTTPS on a dedicated subdomain (for example `demain.example.com`), attached to a Docker network. A Caddy setup is given below.
- The image is published on the GitHub Container Registry for each version tag. To run code that is not released yet, build the image from a clone of the repository with `docker build -t ghcr.io/imxsquash/demain:latest .`, the name `compose.yaml` expects, and build it again to upgrade instead of pulling.

## Steps

1. Copy [`compose.yaml`](../compose.yaml) and [`.env.example`](../.env.example) from the repository into a folder, and rename the second one to `.env`.
2. In `.env`, set `DEMAIN_SETUP_TOKEN` to a random value of at least 32 characters (for example the output of `openssl rand -base64 32`). It protects the setup page of a fresh instance. `DEMAIN_DATA_DIR` is set by `compose.yaml` to the volume, whatever `.env` says.
3. In `compose.yaml`, replace `proxy` by the name of your reverse proxy network (`docker network create proxy` if you have none yet).
4. Run `docker compose up -d`.
5. Point your reverse proxy at `demain:3000` (see below).
6. Open the app in a browser, create the single user account with the setup token, then remove the token from `.env`. Import your first bank statements (PDF, Excel `.xls`, CSV or OFX, 20 MB at most per file, several files at once if you like) from the Import screen.

The compose file declares the `demain` service, an optional `updater` service that is off by default (behind the `updater` profile), and one named volume (`demain-data`, mounted on `/data`, which holds the SQLite database), with `demain` attached to the network of your reverse proxy. The port is never published on the host and the proxy is not part of this file, so several applications can share one host. The container runs as an unprivileged user, makes no outbound network call by default, and stops at startup, with a message in `docker compose logs demain`, when the environment is invalid. `docker compose ps` shows `healthy` once the app answers and can read its database.

## First run

On a fresh instance every page redirects to `/setup`, which creates the single account. It asks for the value of `DEMAIN_SETUP_TOKEN` and a password of at least 12 characters, and it is closed as soon as the account exists. Two-factor authentication (TOTP, with backup codes) is turned on from the Security page; the key is typed or opened as an `otpauth://` link in the authenticator app, there is no QR code.

The database is created and migrated at startup in `DEMAIN_DATA_DIR`; expired sessions and the folders left by an interrupted snapshot are deleted at the same time.

## Language and time zone

The interface is available in French and English. The language is the one chosen on the Settings page, in the navigation capsule, or behind the gear button of the top bar under 961 px wide (kept in a cookie), otherwise the first supported language of the browser, otherwise English. Calendar dates and "today" (also in the date picker) follow the time zone of the server: set `TZ` (for example `Europe/Paris`) when it differs from the one you live in.

## Forgotten password

There is no e-mail reset: the password is reset on the host.

- With Docker: `docker compose exec demain node scripts/reset-password.ts`.
- From a clone: `npm run auth:reset-password` with `DEMAIN_DATA_DIR` set. It needs a Node.js that runs TypeScript natively (24 or later, as in the image).

The command asks for the new password without echoing it, replaces it and signs out every open session.

## Check what a bank returns

Once a bank is connected in Settings, Bank sync, a command reads the last 90 days of its accounts and prints a report: counts, lengths and shapes, never an amount, a label, a name or a number. It writes nothing in the database.

- With Docker: `docker compose exec demain node scripts/bank-probe.ts societe-generale`.
- From a clone: `npm run bank:probe -- societe-generale` with `DEMAIN_DATA_DIR` set, and the same Node.js as above.

To compare with an OFX statement of the same period, add its path at the end. With Docker, copy the file first and delete it afterwards:

```sh
docker compose exec -T demain sh -c 'cat > /tmp/statement.ofx' < statement.ofx
docker compose exec demain node scripts/bank-probe.ts societe-generale /tmp/statement.ofx
docker compose exec demain rm /tmp/statement.ofx
```

Each run counts as one of the about 4 fetches a day the bank allows.

## Upgrading

To upgrade, run `docker compose pull && docker compose up -d`: pending database migrations are applied at startup, after a copy of the database is written in the data volume (unencrypted, the last three are kept). The Updates section of Settings can check GitHub for a newer release on demand or once a day (off by default, no cookie or user data sent) and marks Settings with a dot until that version is installed. To apply updates from Settings instead of the command line, see [Updating from Settings](#updating-from-settings). Back up first all the same, with an encrypted snapshot or the volume procedure ([docs/BACKUPS.md](BACKUPS.md)). An older version refuses to start on a database migrated by a newer one: see [Going back to the previous version](BACKUPS.md#going-back-to-the-previous-version).

## Updating from Settings

> **Warning:** The optional `updater` service mounts `/var/run/docker.sock`, which is the equivalent of root on this server. It is off by default and strictly optional: the `demain` container never gets the Docker socket, and without the updater Settings still shows the `docker compose pull && docker compose up -d` command to copy and run yourself. For updates from Settings on a systemd installation without Docker, see [docs/SYSTEMD.md](SYSTEMD.md#updating-from-settings).

To turn it on:

1. If you installed 0.1.0, copy the `updater` service of the current [`compose.yaml`](../compose.yaml) into yours: that version did not have it.
2. Add `COMPOSE_PROFILES=updater` to `.env`.
3. Run `docker compose up -d`.

The `updater` service publishes no port and runs with `network_mode: none` (the Docker daemon downloads the image).

When you start an update from the Updates section of Settings:

1. Settings asks for your current password, then writes a short-lived request file (`update-request.json`, valid for 2 minutes) in the data volume.
2. The updater checks the setup, asks the Docker daemon to pull the exact version tag shown in Settings (never `:latest` at click time), tags the currently running image as `before-update`, retags the new image as `latest`, recreates only the `demain` service without editing `compose.yaml` or `.env`, and waits for its health check.

If checking the setup or downloading the image fails, nothing is changed and the running app stays up. If the new version fails to become healthy, the updater stops `demain`, restores the database copy made before any new migrations (putting the database of the failed version aside as `failed-update.db`, see [Automatic rollback after an update from Settings](BACKUPS.md#automatic-rollback-after-an-update-from-settings)), and starts the previous image again. Still back up before updating: the migration copy stays in the same volume.

The updater does not update itself. With `COMPOSE_PROFILES=updater` in `.env`, run `docker compose pull && docker compose up -d` to update it.

To turn it off, remove `COMPOSE_PROFILES=updater` from `.env` and run:

```sh
docker compose rm --stop --force updater
```

Prerequisites for the updater:

- The `demain` service in `compose.yaml` must keep the `latest` tag (not a pinned version tag or digest), and its health check must stay enabled (the official image includes one).
- If you change the data volume or bind mount on `demain`, apply the same mount to `updater` so both services see the same `/data` directory.
- Environment variables passed only from the shell (and not in `.env` or `compose.yaml`) are not preserved when the updater recreates `demain`.

## Without Docker

On Debian or Ubuntu with systemd, [`deploy/systemd/install.sh`](../deploy/systemd/install.sh) installs Demain under `/opt/demain/` with data in `/var/lib/demain`, sets up `demain.service`, and provides an optional `demain-updater.service` (off by default) for updates from Settings. See [docs/SYSTEMD.md](SYSTEMD.md) for prerequisites, steps, manual and Settings updates, logs and recovery.

On macOS, Windows or other init systems, run Demain from a clone as in [Development](../README.md#development) with `npm run build` and `npm start`, and set `DEMAIN_INSTALL=source` so Settings shows the matching upgrade commands.

## Starting again from empty

To erase your data and keep your account, use **Delete all data** at the bottom of the Settings page. [What it erases and what it cannot](BACKUPS.md#deleting-all-data).

To reset everything by hand, account included, with Docker:

1. Run `docker compose down --volumes`. This removes the data volume and cannot be undone.
2. Put a setup token back in `.env` (`DEMAIN_SETUP_TOKEN`).
3. Run `docker compose up -d`, then create the account again.

Without Docker, stop the app, delete the folder set by `DEMAIN_DATA_DIR`, set a setup token and start the app again.

## Reverse proxy

Whatever proxy you use, it must:

- terminate HTTPS and redirect HTTP to HTTPS (the session cookie is `Secure`);
- forward the original `Host` header unchanged (Server Actions refuse a request whose `Origin` differs from it);
- put the address of the client as the last entry of `X-Forwarded-For` (login attempts are limited per address, so a header passed through from the client would let anyone dodge the limit);
- give the original protocol, `https`, in `X-Forwarded-Proto` (without it, the setup of bank sync believes that Demain is open on an `http` address, and stops there);
- be the only way in: never publish port 3000 of the container;
- leave the security headers of the application untouched: the `Content-Security-Policy` carries a nonce that changes with each request, so a proxy that rewrites it breaks the pages.

Caddy does all of this by default. With Caddy running in Docker, attached to the same network, publishing ports 80 and 443 and reading this `Caddyfile`:

```
demain.example.com {
	reverse_proxy demain:3000
}
```

the certificate is obtained and renewed automatically. A minimal Caddy service, in a compose file of its own:

```yaml
services:
  caddy:
    image: caddy:2
    ports:
      - "80:80"
      - "443:443"
    volumes:
      - ./Caddyfile:/etc/caddy/Caddyfile:ro
      - caddy-data:/data
    networks:
      - proxy
    restart: unless-stopped
volumes:
  caddy-data:
networks:
  proxy:
    external: true
```

Traefik and nginx users follow the list above.

## Hosting Demain for someone else

This section is general information about the GDPR, not legal advice.

- **For yourself:** the GDPR does not apply to a purely personal or household activity (article 2(2)(c)), such as keeping your own budget.
- **For other people:** if you host an instance for someone else, you are responsible for the data it holds. Tell them what is stored, where, for how long and who can access it. An instance has a single account, so give each person their own.
- **When they ask for their data or its deletion:** the JSON export gives a readable copy ([what it contains](BACKUPS.md#json-export)). [Delete all data](BACKUPS.md#deleting-all-data), in Settings, erases their data and the copies kept on the server, and keeps the account. To remove the account too, [reset the instance by hand](#starting-again-from-empty). In both cases, also delete the backups and exports you kept elsewhere.
- **The author of Demain receives no data** from the instances: the container makes no outbound network call by default.

Official sources: the [text of the GDPR](https://eur-lex.europa.eu/eli/reg/2016/679/oj) on EUR-Lex and, in French, the CNIL pages on [its scope and definitions](https://www.cnil.fr/fr/reglement-europeen-protection-donnees/chapitre1), [the data controller](https://www.cnil.fr/fr/definition/responsable-de-traitement) and [the rights of individuals](https://www.cnil.fr/fr/respecter-les-droits-des-personnes).
