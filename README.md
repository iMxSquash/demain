<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="design-system-preview/identity/logo/lockup-horizontal-color-reverse.svg">
    <img src="design-system-preview/identity/logo/lockup-horizontal-color.svg" alt="Demain" width="300">
  </picture>
</h1>

<p align="center">
  <strong>Your money, your server, your tomorrow.</strong><br>
  A free, open source budget app that shows where your balance is heading and what each decision would change.
</p>

<p align="center">
  <a href="https://github.com/iMxSquash/demain/actions/workflows/ci.yml"><img src="https://github.com/iMxSquash/demain/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI status"></a>
  <a href="https://github.com/iMxSquash/demain/releases/latest"><img src="https://img.shields.io/github/v/release/iMxSquash/demain" alt="Latest release"></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/iMxSquash/demain" alt="License: AGPL-3.0"></a>
</p>

<p align="center">
  <a href="#try-it-in-one-minute">Try it</a> ·
  <a href="#installation">Install</a> ·
  <a href="#documentation">Documentation</a> ·
  <a href="docs/ROADMAP.md">Roadmap</a>
</p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/overview-dark.webp">
  <img src="docs/images/overview-light.webp" alt="Overview page: the balance available today, the balance planned for the end of the month, the accounts, the month-end curves continued as dashed lines after today, and the upcoming payments.">
</picture>

*Demain* is French for *tomorrow*. The app puts your real transactions and the payments you have planned on one timeline, so you can read your balance on any day ahead. When you hesitate between several options, it draws each of them from the same starting point.

It began as the replacement for a Google Sheet with one tab per month, where every price change had to be copied into every future tab. The screenshots on this page use made-up data.

## Compare decisions before you make them

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/compare-dark.webp">
  <img src="docs/images/compare-light.webp" alt="Comparison page: four simulations over 24 months on one chart, with a table of final balance, minimum balance, savings and total cost.">
</picture>

Can you afford a used car? Write one scenario per option and compare up to three of them, over 6, 12 or 24 months or until a date you choose. Here, a €6,200 car paid in cash comes out of the savings and leaves the checking account flat. On a loan, the savings stay intact and the checking account drops below zero in July 2028.

A scenario can change a subscription, an income, a savings goal or the budget of a category. It can add a purchase, a loan or interest, and a life event such as moving out groups several changes. Once you have decided, validate the scenario and its changes become planned payments.

## Plan a payment once

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/calendar-dark.webp">
  <img src="docs/images/calendar-light.webp" alt="Calendar page: the month as a grid, with the balance at the end of each day and the number of real and planned transactions.">
</picture>

Enter your rent or a subscription with its rhythm and it appears in every month to come. When the price changes, give the new amount and the date it starts. You can also move, change or skip a single payment.

The calendar gives the balance at the end of each day. It counts real transactions and the items you planned, and nothing else: your usual spending is estimated only inside simulations.

## Import your bank statements

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/import-dark.webp">
  <img src="docs/images/import-light.webp" alt="Import review page: ten movements to import, with a category chosen once for each merchant.">
</picture>

Drop your PDF, Excel (`.xls`), CSV or OFX files, including statements from several accounts at once: they are sorted by account and reviewed one after the other. Demain skips the movements it already has, applies your category rules and links payments to what you had planned. Transfers between your own accounts are recognized when you import the statements of the second account. You pick a category once per merchant, and it can be remembered for the next import. Nothing is recorded until you confirm, and each file can be undone.

## Also included

- Savings accounts with a deposit ceiling, whose surplus overflows into the account you choose.
- Accounts in several currencies, with a total in yours.
- Planned amounts that follow the average of past payments, and provisions settled by several transactions (fuel, for example).
- Balance checks that show the gap between Demain and your bank.
- A search that forgives typos, with filters, on the transactions, the queue to categorize and the calendar.
- French and English, light and dark themes, a phone layout, and a button that hides every amount.

## Your data stays with you

Everything is in one SQLite file on your machine, and with default settings Demain makes no outbound network call. The ones you can turn on (European Central Bank exchange rates, update check, updates from Settings) are listed with their state on the "About and privacy" page.

You sign in with a password and, if you want, a second factor (TOTP). From the app you can download an encrypted backup, export everything as JSON or delete all your data. The database file itself is not encrypted, so [encrypt the disk of the server](docs/ARCHITECTURE.md#adr-005-encryption-at-rest-delegated-to-the-host).

## Try it in one minute

With Docker installed:

```sh
docker run --rm --name demain -p 127.0.0.1:3000:3000 \
  -v demain-try:/data -e DEMAIN_DATA_DIR=/data \
  -e DEMAIN_SETUP_TOKEN="$(openssl rand -hex 32 | tee /dev/stderr)" \
  ghcr.io/imxsquash/demain:latest
```

The first line printed is your setup token. Open http://localhost:3000, paste it and choose a password of at least 12 characters.

Stop the app with Ctrl+C and erase the trial with `docker volume rm demain-try`.

> [!NOTE]
> The session cookie requires HTTPS. Chrome accepts it on `localhost` without a certificate, but not every browser does: if you cannot stay signed in, try another one.

## Installation

For daily use, Demain runs as one container (x86-64 or ARM64, a Raspberry-class machine is enough) behind a reverse proxy that handles HTTPS.

1. Copy [`compose.yaml`](compose.yaml) and [`.env.example`](.env.example) into a folder, and rename the second one to `.env`.
2. In `.env`, set `DEMAIN_SETUP_TOKEN` to the output of `openssl rand -base64 32`.
3. In `compose.yaml`, replace `proxy` with the name of the Docker network of your reverse proxy.
4. Run `docker compose up -d` and point the proxy at `demain:3000`.
5. Open the app, create your account with the token, then remove the token from `.env`.

The [installation guide](docs/INSTALLATION.md) has a ready-made Caddy configuration, the rules for other proxies, upgrades and password recovery. For Debian and Ubuntu there is also an [installation without Docker](docs/SYSTEMD.md), from 0.2.0.

> [!IMPORTANT]
> Demain is at version 0.x: anything may still change between minor versions. [Back up](docs/BACKUPS.md) before each upgrade.

## Is it for you?

Demain has one user per instance. It does not connect to your bank yet: an optional sync, off by default, is [on the roadmap](docs/ROADMAP.md#m4-optional-bank-sync). Shared budgets, investment tracking and a native mobile app are [out of scope](docs/ROADMAP.md#out-of-scope-for-now).

[Actual Budget](https://actualbudget.org) and [Firefly III](https://www.firefly-iii.org) are self-hosted too, and more mature. If you do not need to compare scenarios, choose one of them. [ADR-001](docs/ARCHITECTURE.md#adr-001-build-from-scratch) explains why Demain was built from scratch.

## Development

Demain is written in strict TypeScript with Next.js, Tailwind CSS and SQLite (through Drizzle ORM). You need npm and Node.js 22.13 or later.

```sh
git clone https://github.com/iMxSquash/demain.git
cd demain
npm ci
cp .env.example .env   # then set DEMAIN_SETUP_TOKEN
npm run dev
```

The app is served on http://localhost:3000 and refuses to start when a required variable of [.env.example](.env.example) is missing. To work with made-up data instead of an empty app, see [Visual checks with demo data](CONTRIBUTING.md#visual-checks-with-demo-data).

<details>
<summary>Scripts</summary>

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
| `npm run test:e2e` | Build the app and run the Playwright specs of `e2e/`. |
| `npm run auth:reset-password` | Reset the password of the single account ([details](docs/INSTALLATION.md#forgotten-password)). |
| `npm run bank:probe -- <bank> [statement.ofx]` | Report what a connected bank returns, without personal data ([details](docs/INSTALLATION.md#check-what-a-bank-returns)). |
| `npm run demo:seed` | Fill an empty data directory with synthetic data. Not part of `npm test`. |
| `npm run notices` | Write `THIRD_PARTY_NOTICES` from the lockfile and the installed packages. Run it and commit the file after a dependency change. |
| `npm run notices:check` | Fail when `THIRD_PARTY_NOTICES` is stale, as the CI does. |
| `npm run db:generate` | Generate a SQL migration in `drizzle/` after a change to `src/storage/schema.ts`. Migrations are committed and never edited once released. |

The `dev`, `build` and `start` scripts turn the telemetry of Next.js off, as the Docker image does.

</details>

<details>
<summary>Project structure</summary>

```
demain/
├── src/
│   ├── app/          Pages, forms and server actions (Next.js App Router)
│   ├── auth/         Password, TOTP, sessions, rate limiting
│   ├── charts/       SVG charts and their data tables
│   ├── components/   Shared interface components
│   ├── domain/       Pure logic: amounts, recurrences, matching, simulations
│   ├── export/       Encrypted snapshot, JSON export, data deletion
│   ├── i18n/         Language negotiation and date formatting
│   ├── ledger/       Use cases that read and write the database
│   └── storage/      Drizzle schema, SQLite access, environment validation
├── messages/         Translations, one file per language (en.json is the reference)
├── drizzle/          Versioned SQL migrations
├── tests/, e2e/      Vitest and Playwright tests, synthetic data only
├── updater/          Optional updater for Docker and systemd
├── deploy/systemd/   Installation without Docker
├── scripts/          Password reset, demo data, third-party notices
├── landing/          Public presentation page (static, not in the Docker image)
└── docs/             Documentation and screenshots
```

</details>

## Documentation

- [Installation](docs/INSTALLATION.md): Docker, reverse proxy, upgrades, password recovery, hosting for someone else (GDPR).
- [Installation without Docker](docs/SYSTEMD.md): Debian and Ubuntu with systemd.
- [Backups and export](docs/BACKUPS.md): encrypted snapshot, JSON export, volume backup and how to restore.
- [Bank sync](docs/BANK-SYNC.md): what it receives, and the terms of its use.
- [Product](docs/PRODUCT.md): the problem Demain solves and the user journeys.
- [Domain](docs/DOMAIN.md): vocabulary, model and calculation rules.
- [Architecture](docs/ARCHITECTURE.md): modules and decision records.
- [Changelog](CHANGELOG.md) and [roadmap](docs/ROADMAP.md).

## Contributing

Bug reports, ideas and pull requests are welcome: start with [CONTRIBUTING.md](CONTRIBUTING.md). Report a vulnerability in private, as described in [SECURITY.md](SECURITY.md).

## License

[AGPL-3.0](LICENSE). The licences of the packages, the Outfit font and the Phosphor icons that ship with Demain are in [THIRD_PARTY_NOTICES](THIRD_PARTY_NOTICES).
