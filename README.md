# Demain

> **FR:** Ton budget, ton serveur, ton demain.
> **EN:** Your money, your server, your tomorrow.

Demain is a free, open source, self-hosted personal budget web app that shows where your money will be in the months ahead and lets you compare possible futures, while your data stays on your own machine.

## Status

**Early development.** The repository contains the founding documentation, the application scaffold (Next.js, strict TypeScript, Tailwind CSS, ESLint, Vitest), authentication (password, optional TOTP), accounts with deposit ceilings and overflow chains, transactions and transfers entered by hand, flat categories with a to-categorize queue and categorization rules, balance checks (typed by hand, or taken from the Summary tab of the sheet on `/balances/summary`), the monthly synthesis and the real chart of the month-end checking and savings totals (continued with dated planned items, dashed, over a 3, 6 or 12 month horizon), multi-currency totals with dated exchange rates, the import of bank statements (PDF, Excel `.xls`, CSV and OFX), which also reads the sheet history file by file, the calendar month grid on `/calendar` and the monthly line view of a month on `/calendar/lines` (real transactions and dated planned items with the end-of-day balance, where a single planned occurrence can be moved, changed, skipped or restored, marked as paid, received or transferred, or linked to a transaction), the "To pay" page on `/planned/due` (the due occurrences, then those of the next 7 days, each marked as paid with its date and amount checked first, and counted on the calendar header link and in the More list of `/settings`), planned items (a recurring or one-off expense, income, interest or transfer, created, listed and edited on `/planned`, with provisions settled by several transactions and a label filter; their versions from a date, end date and cancellation are edited on the same page), the list of simulation scenarios on `/simulations` (created, renamed, duplicated and deleted), an "About and privacy" page on `/about` (version, licence, stored data, cookies and outbound calls), an update check in Settings (on demand, or daily when turned on), and an optional updater (Docker or systemd) to apply updates from Settings. Docker images, a `compose.yaml` and a Debian/Ubuntu systemd install script are provided (see [Installation](#installation)); everything else described below is a target tracked in the [roadmap](docs/ROADMAP.md).

## Why Demain exists

Demain replaces a personal Google Sheet used to track a budget month by month. The sheet had one tab per month, a template that went stale as subscriptions were added or changed price, dates edited by hand, and simulations done by hand. The full problem statement is in [PRODUCT.md](docs/PRODUCT.md).

## Alternatives

[Actual Budget](https://actualbudget.org) and [Firefly III](https://www.firefly-iii.org) are mature, self-hosted budget apps that already cover budgeting, bank file import and categorization. Neither offers a comparative scenario engine, several possible futures side by side on the same real history, which is the core of Demain. If you do not need simulations, they are the more mature choice. The reasoning is in [ADR-001](docs/ARCHITECTURE.md#adr-001-build-from-scratch).

## The three ideas

| Idea | What it means |
| --- | --- |
| **See ahead, without guessing** | The main views show what is real and what you have explicitly planned and dated. Estimation of your usual spending only exists inside simulations. |
| **Compare possible futures** | Put scenarios side by side on the same real history: monthly vs yearly subscription vs none, a large purchase, a new job, moving out. |
| **Stay at home** | Your data stays on your own machine. Nothing leaves your server unless you explicitly enable an optional feature that needs it. |

## Planned features

Details and definitions of done are in [ROADMAP.md](docs/ROADMAP.md).

| Milestone | Scope |
| --- | --- |
| **M1: Ledger** | Accounts (with optional deposit ceilings and overflow accounts), transactions, categories, monthly synthesis (net of the month, savings of the month, end-of-month balances), balance assertions with the unexplained gap, the real chart (month-end checking and savings curves), PDF, Excel, CSV and OFX import with categorization rules, the sheet history read through the same import, authentication, Docker packaging, encrypted backup and JSON export, i18n (French, English) and multi-currency foundations. |
| **M2: Planning** | Planned items (recurrences and one-off events) with versions, single-occurrence changes, rolling-average amounts and provisions, planned vs actual matching on import, calendar and monthly line views. M1 + M2 replace the sheet day to day. |
| **M3: Simulations** | Constant-pace simulation, scenario engine with 8 modification types, side-by-side comparison of up to 3 scenarios with the constant-pace simulation, with diagrams, validating a scenario into planned items. |
| **Data and updates** | Deletion of all data from the app, "About and privacy" page, first published version, update check and update from the interface, with Docker or without it. |
| **M4: Bank sync** | Optional bank synchronization through a licensed aggregator, disabled by default. |

## Stack (planned)

| Layer | Choice |
| --- | --- |
| Application | Next.js, TypeScript in strict mode |
| Styling | Tailwind CSS v4 on the identity tokens, Outfit self-hosted |
| Database | SQLite through Drizzle ORM |
| Packaging | One Docker container (plus an optional updater container, off by default), multi-architecture images (x86-64 and ARM64), data in a Docker volume; or Debian/Ubuntu with systemd (`deploy/systemd/`, optional update service off by default) |
| HTTPS | Delegated to a shared reverse proxy (Caddy documented), one subdomain per application |

The reasoning behind each choice is recorded in [ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Development

Prerequisite: Node.js 22.13 or later (the CI uses the current LTS) and npm.

```
git clone https://github.com/iMxSquash/demain.git
cd demain
npm ci
cp .env.example .env
npm run dev
```

The app is then served on http://localhost:3000. Every environment variable is listed with a comment in [.env.example](.env.example); the app refuses to start when a required one is missing. The database is created and migrated at startup in `DEMAIN_DATA_DIR`; expired sessions and the folders left by an interrupted snapshot are deleted at the same time. The `dev`, `build` and `start` scripts turn the telemetry of Next.js off, as the Docker image does.

On a fresh instance every page redirects to `/setup`, which creates the single account. It asks for the value of `DEMAIN_SETUP_TOKEN` and a password of at least 12 characters, and it is closed as soon as the account exists. Two-factor authentication (TOTP, with backup codes) is turned on from the Security page; the key is typed or opened as an `otpauth://` link in the authenticator app, there is no QR code.

A forgotten password is reset on the host, there is no e-mail reset: run `npm run auth:reset-password` (inside the container, `docker compose exec demain node scripts/reset-password.ts`) with `DEMAIN_DATA_DIR` set. The command asks for the new password without echoing it, replaces it and signs out every open session. It needs a Node.js that runs TypeScript natively (24 or later, as in the image).

The interface is available in French and English. The language is the one chosen on the Settings page, in the navigation capsule, or behind the gear button of the top bar under 961 px wide (kept in a cookie), otherwise the first supported language of the browser, otherwise English. Calendar dates and "today" (also in the date picker) follow the time zone of the server: set `TZ` (for example `Europe/Paris`) when it differs from the one you live in.

| Script | Purpose |
| --- | --- |
| `npm run dev` | Start the development server. |
| `npm run build` | Build the production bundle. |
| `npm start` | Serve the production build. |
| `npm run lint` | Run ESLint. |
| `npm run format` | Format the files with Prettier. |
| `npm run format:check` | Check that the files are formatted with Prettier, as the CI does. |
| `npm run typecheck` | Run the TypeScript compiler without emitting files. |
| `npm test` | Run the Vitest suite once. |
| `npm run auth:reset-password` | Reset the password of the single account (see above). |
| `npm run demo:seed` | Fill an empty data directory with synthetic data for visual checks (see [CONTRIBUTING](CONTRIBUTING.md#visual-checks-with-demo-data)). Not part of `npm test`. |
| `npm run notices` | Write `THIRD_PARTY_NOTICES` from the lockfile and the installed packages. Run it and commit the file after a dependency change. |
| `npm run notices:check` | Fail when `THIRD_PARTY_NOTICES` is stale, as the CI does. |
| `npm run db:generate` | Generate a SQL migration in `drizzle/` after a change to `src/storage/schema.ts`. Migrations are committed and never edited once released. |

## Installation

Demain runs as one Docker container (`linux/amd64` and `linux/arm64`: a PC, a VPS or a Raspberry-class machine) behind a reverse proxy that you already run, or that you set up below. To install on Debian or Ubuntu without Docker, see [Without Docker](#without-docker).

### Prerequisites

- Docker with the Compose plugin.
- A reverse proxy that terminates HTTPS on a dedicated subdomain (for example `demain.example.com`), attached to a Docker network. A Caddy setup is given below.
- The image is published on the GitHub Container Registry for each version tag. To run code that is not released yet, build the image from a clone of the repository with `docker build -t ghcr.io/imxsquash/demain:latest .`, the name `compose.yaml` expects, and build it again to upgrade instead of pulling.

### Steps

1. Copy [`compose.yaml`](compose.yaml) and [`.env.example`](.env.example) from the repository into a folder, and rename the second one to `.env`.
2. In `.env`, set `DEMAIN_SETUP_TOKEN` to a random value of at least 32 characters (for example the output of `openssl rand -base64 32`). It protects the setup page of a fresh instance. `DEMAIN_DATA_DIR` is set by `compose.yaml` to the volume, whatever `.env` says.
3. In `compose.yaml`, replace `proxy` by the name of your reverse proxy network (`docker network create proxy` if you have none yet).
4. Run `docker compose up -d`.
5. Point your reverse proxy at `demain:3000` (see below).
6. Open the app in a browser, create the single user account with the setup token, then remove the token from `.env`. Import your first bank statements (PDF, Excel `.xls`, CSV or OFX, 20 MB at most per file, several files at once if you like) from the Import screen.

The compose file declares the `demain` service, an optional `updater` service that is off by default (behind the `updater` profile), and one named volume (`demain-data`, mounted on `/data`, which holds the SQLite database), with `demain` attached to the network of your reverse proxy. The port is never published on the host and the proxy is not part of this file, so several applications can share one host. The container runs as an unprivileged user, makes no outbound network call by default, and stops at startup, with a message in `docker compose logs demain`, when the environment is invalid. `docker compose ps` shows `healthy` once the app answers and can read its database.

To upgrade, run `docker compose pull && docker compose up -d`: pending database migrations are applied at startup, after a copy of the database is written in the data volume (unencrypted, the last three are kept). The Updates section of Settings can check GitHub for a newer release on demand or once a day (off by default, no cookie or user data sent) and marks Settings with a dot until that version is installed. To apply updates from Settings instead of the command line, see [Updating from Settings](#updating-from-settings). Back up first all the same, with an encrypted snapshot or the volume procedure ([docs/BACKUPS.md](docs/BACKUPS.md)). An older version refuses to start on a database migrated by a newer one: see [Going back to the previous version](docs/BACKUPS.md#going-back-to-the-previous-version). A forgotten password is reset with `docker compose exec demain node scripts/reset-password.ts`.

### Updating from Settings

> **Warning:** The optional `updater` service mounts `/var/run/docker.sock`, which is the equivalent of root on this server. It is off by default and strictly optional: the `demain` container never gets the Docker socket, and without the updater Settings still shows the `docker compose pull && docker compose up -d` command to copy and run yourself. For updates from Settings on a systemd installation without Docker, see [docs/SYSTEMD.md](docs/SYSTEMD.md#updating-from-settings).

To turn it on:

1. Add `COMPOSE_PROFILES=updater` to `.env`.
2. Run `docker compose up -d`.

The `updater` service publishes no port and runs with `network_mode: none` (the Docker daemon downloads the image).

When you start an update from the Updates section of Settings:

1. Settings asks for your current password, then writes a short-lived request file (`update-request.json`, valid for 2 minutes) in the data volume.
2. The updater checks the setup, asks the Docker daemon to pull the exact version tag shown in Settings (never `:latest` at click time), tags the currently running image as `before-update`, retags the new image as `latest`, recreates only the `demain` service without editing `compose.yaml` or `.env`, and waits for its health check.

If checking the setup or downloading the image fails, nothing is changed and the running app stays up. If the new version fails to become healthy, the updater stops `demain`, restores the database copy made before any new migrations (putting the database of the failed version aside as `failed-update.db`, see [Automatic rollback after an update from Settings](docs/BACKUPS.md#automatic-rollback-after-an-update-from-settings)), and starts the previous image again. Still back up before updating: the migration copy stays in the same volume.

The updater does not update itself. With `COMPOSE_PROFILES=updater` in `.env`, run `docker compose pull && docker compose up -d` to update it.

To turn it off, remove `COMPOSE_PROFILES=updater` from `.env` and run:

```sh
docker compose rm --stop --force updater
```

Prerequisites for the updater:

- The `demain` service in `compose.yaml` must keep the `latest` tag (not a pinned version tag or digest), and its health check must stay enabled (the official image includes one).
- If you change the data volume or bind mount on `demain`, apply the same mount to `updater` so both services see the same `/data` directory.
- Environment variables passed only from the shell (and not in `.env` or `compose.yaml`) are not preserved when the updater recreates `demain`.

### Without Docker

On Debian or Ubuntu with systemd, [`deploy/systemd/install.sh`](deploy/systemd/install.sh) installs Demain under `/opt/demain/` with data in `/var/lib/demain`, sets up `demain.service`, and provides an optional `demain-updater.service` (off by default) for updates from Settings. See [docs/SYSTEMD.md](docs/SYSTEMD.md) for prerequisites, steps, manual and Settings updates, logs and recovery.

On macOS, Windows or other init systems, run Demain from a clone as in [Development](#development) with `npm run build` and `npm start`, and set `DEMAIN_INSTALL=source` so Settings shows the matching upgrade commands.

### Starting again from empty

To erase your data and keep your account, use **Delete all data** at the bottom of the Settings page. [What it erases and what it cannot](docs/BACKUPS.md#deleting-all-data).

To reset everything by hand, account included, with Docker:

1. Run `docker compose down --volumes`. This removes the data volume and cannot be undone.
2. Put a setup token back in `.env` (`DEMAIN_SETUP_TOKEN`).
3. Run `docker compose up -d`, then create the account again.

Without Docker, stop the app, delete the folder set by `DEMAIN_DATA_DIR`, set a setup token and start the app again.

### Reverse proxy

Whatever proxy you use, it must:

- terminate HTTPS and redirect HTTP to HTTPS (the session cookie is `Secure`);
- forward the original `Host` header unchanged (Server Actions refuse a request whose `Origin` differs from it);
- put the address of the client as the last entry of `X-Forwarded-For` (login attempts are limited per address, so a header passed through from the client would let anyone dodge the limit);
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
- **When they ask for their data or its deletion:** the JSON export gives a readable copy ([what it contains](docs/BACKUPS.md#json-export)). [Delete all data](docs/BACKUPS.md#deleting-all-data), in Settings, erases their data and the copies kept on the server, and keeps the account. To remove the account too, [reset the instance by hand](#starting-again-from-empty). In both cases, also delete the backups and exports you kept elsewhere.
- **The author of Demain receives no data** from the instances: the container makes no outbound network call by default.

Official sources: the [text of the GDPR](https://eur-lex.europa.eu/eli/reg/2016/679/oj) on EUR-Lex and, in French, the CNIL pages on [its scope and definitions](https://www.cnil.fr/fr/reglement-europeen-protection-donnees/chapitre1), [the data controller](https://www.cnil.fr/fr/definition/responsable-de-traitement) and [the rights of individuals](https://www.cnil.fr/fr/respecter-les-droits-des-personnes).

## Project structure

Main folders:

```
demain/
├── README.md
├── LICENSE                   AGPL-3.0
├── THIRD_PARTY_NOTICES       Licences of the bundled packages and font, generated by npm run notices
├── CHANGELOG.md
├── CONTRIBUTING.md
├── SECURITY.md
├── CODE_OF_CONDUCT.md        Contributor Covenant 2.1
├── .env.example
├── .gitignore
├── Dockerfile                One image for linux/amd64 and linux/arm64
├── compose.yaml              App service, optional updater service, one volume, the external proxy network
├── deploy/systemd/           Install script, systemd units and Debian trial script (docs/SYSTEMD.md)
├── updater/                  Optional updater for Docker and systemd (Dockerfile, TypeScript entry points, Compose trial script)
├── package.json
├── tsconfig.json
├── eslint.config.mjs
├── .prettierrc.json          Prettier options (print width 100); .prettierignore lists what is not formatted
├── vitest.config.ts
├── postcss.config.mjs        Tailwind CSS v4 PostCSS plugin
├── src/
│   ├── app/                  Next.js App Router (layout, pages; globals.css is the Tailwind entry, tokens.css the design tokens, fonts/ the Outfit WOFF2 and its licence, icon.svg, apple-icon.png and manifest.ts the favicon, touch icon and web app manifest)
│   ├── auth/                 Password hashing, TOTP, backup codes, sessions, rate limiting, the single account
│   ├── proxy.ts              Deny-by-default access check for every page
│   ├── i18n/                 Language negotiation, calendar date formatting, next-intl request setup
│   ├── charts/               SVG chart components (trajectory chart and its data table) and their pure geometry (d3-scale, d3-shape)
│   ├── domain/               Pure domain logic, no clock, database or network (money core, account, transaction and overflow rules, recurrence rules and the business-day rule)
│   ├── ledger/               Account, transaction and planned item use cases on top of the storage layer
│   ├── export/               Encrypted snapshot and its restoration, JSON export and its schema
│   └── storage/              Drizzle schema, SQLite access, environment validation
├── public/icons/             Manifest icons (192, 512 and maskable 512 px)
├── scripts/                  Commands run on the host (password reset), generator of the third-party notices
├── messages/                 One translation file per language (en.json is the reference)
├── drizzle/                  Versioned SQL migrations generated by drizzle-kit
├── tests/                    Vitest tests, synthetic fixtures in tests/fixtures/
├── .github/                  issue forms, PR template, CODEOWNERS, Dependabot, release notes, CI, CodeQL, image publication
└── docs/
    ├── PRODUCT.md            problem, vision, user journeys, scope
    ├── DOMAIN.md             glossary, entity model, invariants, algorithms
    ├── ARCHITECTURE.md       architecture, decision records, deployment, security
    ├── BACKUPS.md            encrypted snapshot, JSON export, volume backup, file formats
    ├── SYSTEMD.md            installation, updates and operations without Docker (Debian/Ubuntu, systemd)
    ├── export.schema.json    JSON Schema of the JSON export
    └── ROADMAP.md            milestones, definitions of done, open questions
```

## Documentation

- [Product](docs/PRODUCT.md): why Demain exists and how it is meant to be used.
- [Domain](docs/DOMAIN.md): the vocabulary and the rules of the model.
- [Architecture](docs/ARCHITECTURE.md): technical decisions and their rationale.
- [Backups and export](docs/BACKUPS.md): the encrypted snapshot, the JSON export and its schema, the volume backup and how to restore each.
- [Installing without Docker](docs/SYSTEMD.md): Debian and Ubuntu installation with systemd, manual and Settings updates, logs and recovery.
- [Roadmap](docs/ROADMAP.md): what will be built, in which order, and what is still open.

## License

Demain is released under the **GNU Affero General Public License v3.0 (AGPL-3.0)**, see [LICENSE](LICENSE). The rationale for this choice is in [ARCHITECTURE.md](docs/ARCHITECTURE.md#adr-008-license-agpl-30).

The licences of the npm packages, the Outfit font and the Phosphor icons that Demain ships are in [THIRD_PARTY_NOTICES](THIRD_PARTY_NOTICES). The Docker image contains both files, in `/app`.
