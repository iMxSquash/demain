# Contributing to Demain

Thanks for your interest. Demain is in early development: the application scaffold exists and the first milestone is under way. Feedback on the documents in [docs/](docs/) and the roadmap is welcome, and code contributions follow the workflow below.

## Setup

Requirements: Node.js 22.13 or later and npm.

```
npm ci
cp .env.example .env
npm run dev
```

The app refuses to start when a required environment variable is missing; they are listed in [.env.example](.env.example). The scripts are listed in the [README](README.md#development).

## Workflow

1. Open an issue first for anything beyond a typo, using the issue forms (bug report or feature request), so the approach can be agreed before work starts.
2. Fork the repository, or create a branch if you have write access. Name the branch `type/short-description` in kebab-case, for example `feat/csv-import` or `fix/rounding-average`.
3. Make small, atomic commits. Do not mix a refactoring and a new feature in the same commit.
4. Open a pull request using the template. Keep it small and focused (ideally under 400 lines of diff), and link the issue it closes.
5. The CI must be green before merge. Pull requests are merged with squash and merge.

### Commit messages

[Conventional Commits](https://www.conventionalcommits.org/), in English, in the imperative present, lowercase, no trailing period, at most 72 characters:

```
type(scope): description
```

Allowed types: `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`, `revert`. A breaking change adds `!` after the type and is explained in the body.

Pull request titles follow the same format.

## Tests, lint and typecheck

Lint, format, typecheck and tests must pass locally before you open a pull request, and they are run by the CI:

```
npm run lint
npm run format:check
npm run typecheck
npm test
npm run test:e2e
```

`npm run test:e2e` builds the app and starts it on a free port with a fresh temporary data directory, then runs the Playwright specs of `e2e/` (run `npx playwright install chromium` once). Several worktrees can run it at the same time; set `DEMAIN_E2E_PORT` only to force a port. `python3 .claude/ship/gate.py` runs the checks of the `ship-gate` workflow: the commands of `.claude/ship/config.json`, gitleaks, semgrep, osv-scanner when a lockfile changes, jscpd, and diff-cover on `coverage/lcov.info` (it needs `gitleaks`, `semgrep`, `osv-scanner` and `uv` installed). Locally it runs the Playwright specs last, only when everything else is green, and only the spec files the branch changes, directly or through a helper they import. The pull request runs them all, split into six parallel jobs. To run them all yourself, use `npm run test:e2e`.

When the gate fails, it prints the last 40 lines of each output of the failed check. The full log of every check stays in the `ship-gate/` folder of the git directory (`git rev-parse --absolute-git-dir` prints it: `.git/`, or its own folder for a worktree). A failed Playwright test also leaves its trace in `test-results/`: open it with `npx playwright show-trace <trace.zip>`. On a pull request, a red `ship-gate` run keeps both for 7 days in the `ship-gate-logs-*` artifacts (one per red job), at the bottom of the run page. Anyone signed in to GitHub can download them: tests must only use synthetic data.

`CHANGELOG.md` uses `merge=union` (`.gitattributes`): when two branches each add an entry, a local merge or rebase keeps both lines without a conflict. GitHub can ignore this setting and still show a conflict on the pull request: rebase the branch locally and push it with `--force-with-lease`.

Run `npm run format` before you push: it formats the code with Prettier, and the CI fails when `npm run format:check` finds a file that is not formatted. Markdown files are not formatted.

After a change to a production dependency, Dependabot pull requests included, run `npm ci`, then `npm run notices`, and commit `THIRD_PARTY_NOTICES`: the CI fails when the file is stale. The command stops on a package without a known licence and names it.

Tests live in `tests/` and match `*.test.ts`. The testing approach is described in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md#testing-strategy).

Every bug fix comes with a regression test that fails before the fix.

### Trying the Docker updater

`updater/trial.sh` runs the optional updater against real Docker Compose projects and a local registry across five scenarios (successful update with a migration, unhealthy image after migration, failing migration, failed download, and updater killed mid-update and started again), using synthetic data that it deletes on exit. It requires Docker (with the Compose plugin) and `jq`. From the root of the repository:

```
docker build -t demain:trial . && docker build -f updater/Dockerfile -t demain-updater:trial .
updater/trial.sh
```

### Trying the systemd updater

`deploy/systemd/trial.sh` exercises `deploy/systemd/install.sh` and `demain-updater.service` on real Debian containers running `systemd`, three at once, building synthetic versions from the working tree and cleaning up on exit. It covers six scenarios: `success` (update with a migration), `build` (broken build), `unhealthy` (migrates and never becomes healthy), `migration` (failing migration), `resumed` (updater killed mid-restart and resumed) and `manual` (manual update via `install.sh` with the update service off). It needs Docker (each machine is a Debian container with `systemd`), `jq` and about 8 GB of memory. From the root of the repository:

```
deploy/systemd/trial.sh
```

Pass scenario names as arguments to run only a subset, for example `deploy/systemd/trial.sh success manual`.

### Inner pages

Every page but Home and Overview uses `Page`, `PageHeader` and `PageSection` from `src/components/` for its frame, title row and sections (`design-system-preview/identity/DESIGN.md`, section 25).

### Accessibility check

Axe is not part of the CI: it needs a browser on real pages with a session. Before closing a milestone, and after any change to a screen, run it by hand on every screen linked from the home page, with data in the database so that tables and the chart are rendered:

1. Build and start the app on a throwaway data directory (`npm run build`, then `DEMAIN_DATA_DIR=/tmp/demain-a11y DEMAIN_SETUP_TOKEN=<a token of 32 characters or more> npm start`), create the account on `/setup` and add a few accounts and transactions.
2. Serve `node_modules/axe-core/axe.min.js` from the app (a temporary `public/` directory, removed afterwards and never committed) and load it in the page from the browser console, copying the nonce of an existing script, because the content security policy refuses any other script: `const s = document.createElement("script"); s.nonce = document.querySelector("script[nonce]").nonce; s.src = "/axe.min.js"; document.head.append(s);`.
3. Run `await axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"] })` and expect no violation. The text of the chart axes is reported as "incomplete" for the contrast rule, because axe cannot read a background under an SVG: check it by hand (the text is `neutral-700` on white).
4. Check the keyboard by hand: the first Tab reaches the "Skip to content" link, Enter moves to the content, every control is reachable with a visible focus, a confirmation dialog opens on its cancel button and Escape closes it, and the chart is read with the arrow keys.

### Visual checks with demo data

To check a screen in the browser against the mockups, fill an empty data directory with synthetic data instead of entering it by hand:

```
DEMAIN_DATA_DIR=<an empty directory> DEMAIN_DEMO_PASSWORD=<a password of 12 characters or more> npm run demo:seed
```

- `DEMAIN_DATA_DIR` must be empty or new. The seed refuses a directory that is not empty, so it never writes into one already in use. Never point it at a directory that holds real data.
- `DEMAIN_DEMO_PASSWORD` is the password of the demo account. Choose your own; none is written in the repository.

The seed writes through the ledger only, dated from today: 4 open accounts and 1 archived, categories and rules, 6 months of history plus the current month, 7 transactions to categorize, planned items with 2 due payments and several occurrences before the end of the month (next month when today is its last day), a balance assertion and a draft scenario. It prints a summary without amounts. It runs through Vitest with its own configuration (`scripts/demo/`), and is not part of `npm test`.

Then:

1. `npm run build`.
2. `DEMAIN_DATA_DIR=<the same directory> npm run start -- --port 3100`. Keep any `next dev` on port 3000 running; if 3100 is taken, use the next free port.
3. Open `http://localhost:3100/login` in a private window (cookies on localhost are shared across ports) and sign in with the demo password. `/`, `/accounts`, `/transactions`, `/categories`, `/calendar`, `/planned/due`, `/planned` and `/simulations` all show data.
4. Stop the server and delete the directory afterwards.

### Rebuilding the text face

`src/app/fonts/Outfit-Variable.woff2` is built from the upstream Outfit TTF by `scripts/fonts/build-outfit.py`. The TTF is not committed. fontTools is a development tool kept in a virtual environment outside the repository, never an npm dependency, and needs Python 3.11 or later (macOS ships 3.9: use one from Homebrew or python.org). The header of the script gives the source URL, its SHA-256, the pinned versions and the commands.

The script reads its output back and fails unless U+202F uses the U+00A0 glyph, the weight axis is 300 to 500 and the `tnum` feature is kept. Measure the separator again in the browser after each font update (DESIGN.md section 22, "Typography").

### End-to-end journeys

The Playwright specs in `e2e/` cover only part of a journey so far (see the [testing strategy](docs/ARCHITECTURE.md#testing-strategy)). Walk the three journeys below by hand in a real browser, on a throwaway instance, before closing a milestone and after any change to what they cross (authentication, import, categorization, synthesis, planned items, simulations, comparison, validation). Write the result in the pull request.

Start the instance as in step 1 of the accessibility check, on an empty data directory, and delete the directory afterwards. Use synthetic data only: the statement is `tests/fixtures/statement.csv` (four rows in February 2026), never a real bank export. Labels below are the English ones, the interface follows the browser language.

**Journey 1: first-run setup, then login**

1. Open `/`: you land on `/setup`.
2. Submit a wrong token with a valid password: the setup is refused with a generic message and no account is created.
3. Submit the token of `DEMAIN_SETUP_TOKEN` with a password of at least 12 characters, typed twice: the account is created and the home page opens, already signed in.
4. Open `/setup` again: you land on `/login`, the setup page is closed.
5. Click "Sign out", then open `/accounts`: you land on `/login`.
6. Submit a wrong password: the message is "Invalid credentials". Submit the right one: the home page opens.

**Journey 2: monthly routine**

Start from an empty instance, signed in.

1. On `/accounts`, add a checking account opened on `2026-01-01` with a balance of `100,00`.
2. On `/categories`, add the categories "Groceries" and "Salary". On `/rules`, add the rule "label contains `CARTE SHOP`" for "Groceries".
3. On `/imports`, choose the account and `tests/fixtures/statement.csv`, then "Continue": the review opens on "4 movements to import", with the money in (1 143.88), the money out (37.50) and the period. The three `CARTE SHOP PARIS` rows already have the category "Groceries", given by the rule. Press "Import 4 movements": the result says how many movements were imported.
4. On `/categories`, only `VIR SALAIRE ACME` waits in the queue, the three other rows were categorized by the rule. Choose "Salary", open "Also create a rule", tick the box and submit: the queue is empty and the new rule appears on `/rules`.
5. On `/synthesis`, February 2026 shows a net of 1 106.38 and an end-of-month balance of 1 206.38 (100.00 + 1 143.88 - 3 x 12.50), and the following months keep that balance.
6. Several files and formats: on `/imports`, choose the account and drop `statement.pdf`, `statement.xls`, `statement.ofx` and `fee-summary.pdf` from `tests/fixtures/` together. The fee document is refused with a sentence, the others stay importable, and the PDF is told as a complete statement. Nothing is recorded before the import button is pressed: "Cancel" drops everything. Import, then drop the same files again: the review reads "Everything is already imported". Add a file with an impossible date such as `30/02/2026` and a row without label: the button is held, the reasons are listed above it, and the file opens on the rows to fix.
7. Savings: on `/accounts`, add two savings accounts "Savings A" (ceiling `100,00`, overflow account "Savings B") and "Savings B" (no ceiling). On `/imports`, choose the checking account and `tests/fixtures/import-savings-signed-fr.csv`. In the review, "Savings A" is chosen in advance for the transfers. Open the file: the deposit of 300.00 is split between the two accounts and the withdrawal comes from "Savings A", in text. Remove the overflow account of "Savings A" on `/accounts` and read the file again: a card asks where the surplus goes. Choose an account or create one: the focus moves to a status message and the split follows. Nothing is saved until the file is imported.
8. Classify and correct: on `/imports`, choose the checking account and `tests/fixtures/import-typed-signed.csv`. "Insurance refund" (an income typed on a negative amount) is to check and holds the import until its sign or its type is fixed with the pencil of the row. Under "Classify by merchant", choose a category for "Corner shop" and keep "Remember these choices" ticked. Open "Columns of this file" and set the type column to "No column": the file is read again and the changes made by hand are kept. Import, then import another file with "Corner shop": its category is already filled.
9. Balance and undo: import `tests/fixtures/statement.pdf` on an account opened after its first movement with another balance. The result compares the account with the balance of the statement and offers "Start from the balance of the bank": press it, and the account matches. On `/imports`, "Last imports" lists each file with "Undo this import", which removes its movements and lets it be imported again. A file whose movements were changed since cannot be undone. New fixtures go in `tests/fixtures/`, synthetic.
10. Matching with planned items: with a planned expense whose amount and date are close to a row of a synthetic file (and a second planned item close to the same row, to make a group ambiguous), import the file. The "Planned items" card lists each automatic match with an "Undo" button that names the transaction, and "To confirm" shows one group per ambiguous case, with one radio per possible pair and "Leave unmatched". An undone match is proposed again. Confirming a pair moves it to the matched list, and the panel warns before a confirm that gives the transaction a category, since it blocks "Undo this import" for the file. Resolve a group in one tab and confirm it in another: the stale pair is refused with a message and nothing is written. With the keyboard alone, every control is reached with a visible focus, and after a confirm or an undo the focus is on the heading of the panel.
11. Planned items: open `/planned` from the sidebar (on a phone, from the "Planned items" link in the calendar header): with an account in place the list reads "No planned item yet". Add "Music streaming" as an expense of `9,99` on the checking account, monthly on day 12 (the day field appears with that repetition), starting next month: it appears in the list as "Monthly on day 12" with `-€9.99` (with the interface in English), and a toast says it was created. Add a one-off income (the end date and the day fields disappear for "Does not repeat") and a transfer to a savings account (the destination appears, the category goes): each shows its schedule in words, and the next item you add keeps its own repetition. Type a minus sign in the amount, a letter in the day or a third decimal in the tolerance: the character is refused at once, with a message that says why. Submit a day of `0`, or a transfer to its own account: the refusal is named on its field, the focus moves to it and the typed values stay. Open "Matching" on the form: the window and the tolerance read 5 and 5, and a tolerance of `101` cannot be typed. Edit "Music streaming": only the name, the category, the window and the tolerance can change, the amount, the schedule and the weekend rule are shown as text with the sentence saying they change from a date.
12. Planned item in the calendar: open Calendar (the tab on a phone, the sidebar entry on a wide screen) and go to next month. The grid is a single tab stop: Tab reaches it once, then the arrow keys, Home, End, Page Up and Page Down move between days without leaving the month. Reach the 12th: its cell reads the end-of-day balance, "1 planned" in words (and "Below zero" in text if the balance is negative). Press Enter or Space (or click): the entries of the day open under the grid, with "Music streaming" at `-€9.99` and its status in words. The "Lines" link of the header opens `/calendar/lines` on the same month, "Grid" comes back, and "Planned items" leads to `/planned`. With JavaScript disabled, each day links to the line view instead.
13. Moving a single occurrence: keyboard only, from the entries of the 12th opened in step 12. The row of "Music streaming" has a "Change" button whose accessible name also gives the item and the date. Press it: a dialog titled "Change Music streaming, 12 <month>" (the nominal date) says "Only this occurrence changes. The other occurrences stay as planned.", the focus is in the dialog, and Tab and Shift+Tab never reach the page behind it. Press "Save" with both fields empty: "Enter a new date or a new amount." is named on the date field and the focus moves to it. Type `0` as the amount and save: the refusal is named on the amount field, the focus moves to it and the typed value stays; a letter or a third decimal is refused at once while typing, as in step 11. Type `12,50` and save: the dialog closes, a toast says "Occurrence changed.", the row reads `-€12.50` (with the interface in English), the focus is back on its "Change" button, and the 12th of the following months still reads `-€9.99`. Change it again with a new date on another day of the month: the row moves to that day, the 12th no longer has it, and the focus goes to the heading of the day details in the grid, or to the month heading in the line view. Move it into the month after: it appears there, and the other months are unchanged. Open it again from `/calendar/lines` on that month: the dialog keeps the stored date and amount and offers "Restore as planned". Press "Skip this occurrence": a toast says "Occurrence skipped.", the row reads "cancelled" in words and its label is struck through, and the dialog reopened says the occurrence is skipped. Press "Restore as planned": a toast says "Occurrence restored as planned." and the occurrence is back on the 12th at `-€9.99`. Finally, on the edit page of a synthetic transaction of the same account, link it by hand to an occurrence of "Music streaming" (an expense of the same sign): the row of that occurrence has no "Change" button; unlink it and the button is back.

**Journey 3: comparing scenarios, then validating one**

Start from an empty instance, signed in, in December 2026: the figures below hold only then, since a later today moves the end of the 24-month horizon or makes the start date of 5 January 2027 refused. It uses the data and figures of `tests/ledger/subscription-journey.test.ts`. Amounts are read with the interface in English.

1. On `/accounts`, add a checking account opened on `2026-01-01` with a balance of `3000,00`. On `/categories`, add "Groceries".
2. On `/transactions` (or with "Add transaction" on a phone), record three expenses on the checking account in "Groceries": `412,50` on `2026-09-12`, `387,90` on `2026-10-09` and `441,20` on `2026-11-14`. Simulations estimate unplanned spending from them; the real chart and the calendar never show that estimate.
3. On `/planned`, add "Music streaming" as an expense of `12,99` on the checking account, monthly on day 5, starting on `2026-01-05`.
4. On `/`, read the month-end balance of the checking account for January 2027 in the data table of the chart and write it down.
5. On `/simulations`, create three scenarios: "Monthly", with no modification; "Yearly", with a "Subscription change" labelled "Music streaming yearly" on the subscription "Music streaming", mode "Yearly", amount `129,90`, start date `2027-01-05`; "None", with a "Subscription change" labelled "Music streaming none" on the same subscription, mode "None" (the amount field goes), start date `2027-01-05`. Each summary reads the mode and the date in words.
6. Choose "Compare" (or open `/simulations/compare`), tick the three drafts, choose "24 months" and press "Update comparison": the summary reads from today to 31 December 2028. In the indicators table, "Monthly" has the figures of the constant pace and reads "costs the same", "Yearly" reads "costs €51.96 less" (2 x 129.90 - 24 x 12.99) and "None" reads "costs €311.76 less" (24 x 12.99). In the data table of the checking month-end balances, January 2027 of "Yearly" is €116.91 below the constant pace (129.90 paid instead of 12.99): the lower month and the lower total cost are visible at once.
7. Under "Validate a draft", choose "Validate Yearly". The page lists, before anything is written, "End Music streaming on Jan 4, 2027" and the new planned item "Music streaming yearly" at "-€129.90 yearly on Jan 5, from Jan 5, 2027". Press "Validate Yearly": a toast counts one planned item ended and one created.
8. On `/planned`, "Music streaming" now ends on 4 January 2027 and "Music streaming yearly" repeats every year at `-€129.90` (its "Edit" page gives the first date, 5 January 2027). In the calendar, 5 January 2027 holds only "Music streaming yearly" at `-€129.90`. On `/`, the checking balance of January 2027 is now €116.91 below the one written down at step 4.
9. Open "Yearly" from `/simulations`: it reads "Read only. Its changes are now planned items.", lists the planned item it created, and offers no control to edit, move or delete a modification. Its row on `/simulations` reads "Validated on" with today's date and keeps "Duplicate" and "Delete". It is no longer offered among the drafts to compare.
10. Walk steps 5 to 9 with the keyboard alone, in light and dark themes, at 375 px and 1280 px wide: every control is reached with a visible focus and has a name, the tables can be read without the charts, and no page scrolls sideways.

## Code standards

- TypeScript in strict mode, no `any` (use `unknown` and narrow).
- Amounts are integers in minor units, never floating-point numbers. See [docs/DOMAIN.md](docs/DOMAIN.md#invariants).
- Every amount rendered as text is wrapped in `Amount` (`src/components/amount.tsx`), so Hide amounts blurs it. Never put an amount in an `aria-label`, a `title` or an SVG `<title>`. See DESIGN.md section 22, "Hide amounts".
- Estimation of unplanned spending exists only in simulations. See [ADR-011](docs/ARCHITECTURE.md#adr-011-estimation-only-inside-simulations).
- Database reads for pages are cached. A server action that writes the database calls `refreshData()`, and a new `"use cache"` read calls `tagDataRead()` and gets "today" as an argument, never from the clock. See [ADR-023](docs/ARCHITECTURE.md#adr-023-database-reads-cached-in-memory-behind-one-tag-refreshed-by-every-write).
- Comments explain why, not what. No commented-out code.
- Accessibility target is WCAG 2.2 level AA.
- Never commit personal financial data, secrets or real bank exports. Test fixtures must be synthetic and live in `tests/fixtures/`.

## Translations

The interface texts live in `messages/<language>.json`, one file per language, named after its BCP 47 tag (`en`, `fr`, `pt-BR`). `messages/en.json` is the reference.

To add a language:

1. Copy `messages/en.json` to `messages/<tag>.json` and translate every value. Keep the `{placeholders}` and `<tags>` of the original.
2. Run `npm test`: it checks that the file has exactly the keys of the reference, no empty message, the same placeholders, and that every message formats.

No code change is needed: the language shows up in the selector and in the language negotiation. The `messages/` directory must ship next to the application.

Rules for developers: no user-facing string in the code, read it with `useTranslations` (client) or `getTranslations` (server). The domain stays free of any language: it raises a `MessageRef` (a key of the `feedback` namespace plus values) that the application translates. Calendar dates and months go through `src/i18n/dates.ts`, amounts through `formatAmount` with the locale of the request.

## Releasing a version

1. Pick the number `<x.y.z>` with [Semantic Versioning](https://semver.org/). While the major is 0, a new minor may break things and a patch only fixes.
2. On a branch, run `npm version <x.y.z> --no-git-tag-version`, which writes `package.json` and `package-lock.json`.
3. In `CHANGELOG.md`, rename `## [Unreleased]` to `## [<x.y.z>] - <date>` and add an empty `## [Unreleased]` above it. Open the section with a short summary, before its first `###`: it becomes the notes of the GitHub release.
4. For a new minor, update the supported versions in [SECURITY.md](SECURITY.md).
5. Open the pull request, wait for a green CI and merge it.
6. The owner tags the merge commit on `main` and pushes the tag: `git tag v<x.y.z> && git push origin v<x.y.z>`. The Docker workflow stops if the tag and `package.json` disagree. Otherwise it publishes both images (`demain` and `demain-updater`) for both architectures, signs a build attestation for each and creates the release. If a job fails, re-run only the failed jobs: running all of them again replaces a published image.
7. After the first release of each image only, the owner sets the visibility of the `demain` package and of the `demain-updater` package to public in their settings on GitHub, so that both images can be pulled without signing in.

To check where an image comes from:

```
gh attestation verify oci://ghcr.io/imxsquash/demain:<x.y.z> --repo iMxSquash/demain
gh attestation verify oci://ghcr.io/imxsquash/demain-updater:<x.y.z> --repo iMxSquash/demain
```

## Reporting bugs and proposing features

Use the issue forms: bug report or feature request. Security vulnerabilities must **not** be reported in a public issue: see [SECURITY.md](SECURITY.md).
