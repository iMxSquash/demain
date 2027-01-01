# Project profile (ship pipeline)

Read by every thread of the pipeline. It keeps what the code does not say by itself. Commands are in `config.json`. Read `CLAUDE.md` and the docs it lists first.

## Stack

Next.js 16 (App Router, `cacheComponents`), React 19, TypeScript 6 strict with `noUncheckedIndexedAccess`, SQLite through better-sqlite3 and Drizzle, Zod 4, next-intl 4 (fr, en), Tailwind v4, `motion` behind LazyMotion, Vitest 5, Playwright, npm. One Docker image (Node 26).

## Architecture

Dependencies point down, table "Module boundaries" of `docs/ARCHITECTURE.md`:

- `src/app/`: pages, server actions (`actions.ts`), forms (`<x>-form.tsx`, `<x>-form-data.ts`). Components never open the database.
- `src/ledger/`: server logic that reads and writes SQLite. Uses `domain` and `storage`.
- `src/domain/`: pure logic (amounts, occurrences, projections, import, simulations). Receives "today" and its data as arguments: no clock, database or network.
- `src/storage/`: the only module that talks to SQLite (`database.ts`, `with-database.ts`, `env.ts`, `schema.ts`).
- Cross-cutting: `src/auth/`, `src/export/`, `src/i18n/`, `src/charts/` (hand-written SVG), `src/components/`, `src/proxy.ts` (deny by default).
- Guard tests: `tests/source-boundaries.test.ts` (real views never import estimation or scenario modules, ADR-011), `tests/security/source-guards.test.ts` (no outbound call, constant log messages), `tests/app/data-cache-guards.test.ts`, `tests/design/identity-guard.test.ts`.

## Shared homes (single source)

- Generic helpers: `src/domain/money.ts` (`parseAmount`, `formatAmount`, and for views `formatDisplayAmount`, `splitAmount`, `splitAmountsInText`), `src/domain/amount-syntax.ts`, `src/domain/fold-accents.ts`, `src/domain/decode-import-file.ts` (the text of an uploaded file, UTF-8 or Windows-1252), `src/domain/fuzzy-search.ts` (`fuzzySearch`: a list searched by words, near words only when nothing matches exactly), `src/i18n/dates.ts`, `src/i18n/file-size.ts` (`formatFileSize` and the bytes of a KB and an MB), `src/app/form-files.ts`, `src/app/record-id.ts` (`requireRecordId`: session, id of the URL or 404, for a page of one record), `src/app/entity-options.ts` (`categoryOptionsOf`: active categories or accounts plus the archived one already chosen), `src/app/use-focus-first-error.ts`, `src/app/use-early-change.ts` (a choice made before the page is interactive), `src/app/data-cache.ts` (`refreshDataFromRoute` in a route handler, where `updateTag` throws), `src/app/source-file-url.ts` (the address of a file in the source of this instance), `src/components/use-form-reset.ts`.
- UI components, in `src/components/` unless a path is given:
  - Pages and layout: `page`, `page-header`, `back-link`, `page-section`, `link-row` (a 64 px row that opens another page, with an icon or initials in a circle), `split-columns` (a rail beside the main column), `card-class`, `src/app/edit-page-loading.tsx`, `src/app/auth/sign-in-page.tsx` (the logo and one card, for a page outside the shell).
  - Buttons and links: `button` (`Button blocked` for an action refused with its reasons in view), `IconSubmit` for a submit button with only an icon and its tooltip, `icon-button` (the plain round icon button of a row, and its empty slot), `row-actions`, `external-link` (a link to another website drawn as a button, in a new tab that it says), `src/app/confirm-action-button.tsx`. `data-tip` on an icon button draws its tooltip, styled in `globals.css`.
  - Fields: `select`, `date-picker`, `checkbox`, `radio`, `copy-field` (a value to copy elsewhere, with its label and button), `src/app/entity-select.tsx` (accounts or categories), `src/app/balance-side-field.tsx` (`SideSegments`, the + or − control).
  - Amount fields: `src/app/amount-input.tsx` (`AmountInput`, `CurrencyAmountInput` with the symbol of a known currency).
  - Form frame: `src/app/form-field.tsx` (`FormRow`, `FORM_CLASS`, `FormFooter`: general error and submit button).
  - Amounts in text: `TextWithAmounts` for the amounts inside a sentence, `src/app/transactions/transaction-amount.tsx` (sign and colour of a transaction amount).
  - Data display: `step-progress` (the segmented bar and "Step N of M" of a flow), `data-display`, `meter`, `icon`, `estimate-block` (the dashed frame of an estimated result, the only estimate signal).
  - Feedback, dialogs and focus: `notice`, `skeleton`, `focus-keeper` (keeps the focus when a row leaves a list), `src/app/modal.tsx`, `src/app/add-dialog.tsx` (`AddDialog`, `useSavedAction`), `src/app/content-focus.ts` (`focusContentIfLost`), `src/app/form-loading.tsx` (`FormLoading`, the skeleton of a form), `src/app/feedback/toast-provider.tsx`.
- Search and filters of a page, in `src/app/search/`: `search-filters.tsx` (the field, the filters behind their button, the result count), `use-page-query.ts` (the controls of a page that change its address), `search-params.ts` (reads and writes the values of an address).
- Design system: `design-system-preview/identity/DESIGN.md` (Brume, sections 22 to 29, is built: new screens follow these sections and the kit of section 25). Build from the rendered `components.html`, not only the text.
- Tokens: `src/app/tokens.css` (primitives then semantic, dark through `prefers-color-scheme` or `data-theme`), `src/app/globals.css`, motion durations in `src/app/motion.ts`.
- Import: `src/app/imports/read-upload.ts` (the checks of an uploaded file and its translated errors, for every action that takes one), `use-staging.ts` (files read one after the other, with the progress), `use-open-review.ts` (opens, replaces or leaves a review), `file-groups.ts` (files grouped by account).
- Files of the data folder: `src/storage/data-files.ts` (names, `OWNER_ONLY`, `writeWhole`: a partial file, then a rename). No package in it: the updater image copies it.
- Constants and config: `src/cache-lifetime.ts`, `src/security-headers.ts`, `src/auth/owner.ts`, `src/storage/env.ts`, `next.config.ts`.
- Text and i18n: `messages/en.json` and `messages/fr.json` (same keys; `npm test` checks keys, placeholders and formatting).
- Shared types: `src/storage/schema.ts` (`$inferSelect`), `src/domain/message.ts` (`MessageRef`, `Translate`), `src/domain/money.ts`.

## Conventions

- Files in kebab-case. A feature is `src/app/<feature>/` + `src/ledger/<x>.ts` + `src/domain/<x>.ts` (see accounts).
- Errors: typed classes (`AccountNotFoundError`, `AccountValidationError` with a `field`). Field errors go back to the form; general refusals through `refuse()` (`src/app/auth/refuse.ts`) or `flashError`; unexpected errors are logged with a constant message.
- Server actions: `"use server"`, `requireSession()` first, `withDatabase`/`withDatabaseAsync`, `refreshData()` after every write. Cached reads use `"use cache"` with `tagDataRead()` and receive "today" as an argument.
- Amounts are integers in minor units, parsed from text by string handling, never through a float.
- No hard-coded interface text. Docs and comments in English, no em dashes, no emojis. Conventional Commits.
- Exact-syntax fields are restricted with the same rule in the browser and on the server.

## Tests

- Unit and integration: `tests/**/*.test.ts` (Vitest, node). Integration tests open a temporary SQLite with `mkdtempSync(path.join(tmpdir(), "demain-test-"))`, `openDatabase(dir)`, `migrateDatabase(db)`, and remove it in `afterEach`. A test that renders a whole page uses `renderPage` (`tests/app/render-page.ts`).
- E2E: Playwright specs in `e2e/*.spec.ts`. `playwright.config.ts` builds and starts the app on a free port (so several worktrees can run the suite at once) with a fresh temporary data directory and a fake setup token; a spec starts from an instance with no account (first page: `/setup`, token `e2e-setup-token-not-a-secret-0123456789`, password of 12 characters or more).
- Coverage: the gate wants 90% of the changed `.ts` lines of `src/` covered by Vitest. `.tsx` views are out of the report: cover them with a Playwright spec, and keep their logic in `.ts` files that unit tests reach.
- Fixtures are synthetic and live in `tests/fixtures/`. Never real financial data.
- A PDF statement with a chosen title, account number and rows: `statementPdf` (`tests/statement-pdf.ts`), for Vitest and for `setInputFiles`. A title with 5 digits or more is never read as an account name, so tag it with letters.
- An import teaches the account number of its file to the account: undo it at the end of a spec, or the same number is a mismatch in the next one.
- E2E projects (`playwright.config.ts`): `fresh` runs the specs that need an instance with no account (`setup`, `font`), then `owner.setup.ts` creates the owner once, and every other spec starts signed in with its session. A new spec that needs data signs in for free; never create the owner in a spec.
- Counting streamed rows: open the page with `openSettled` (`e2e/forms.ts`). Before the sections replace their skeletons the count is 0.
- Measuring positions: call `page.emulateMedia({ reducedMotion: "reduce" })` first. A box read while the page enters is off by a pixel or two.
- Measuring a `Select`: aim at its button (`.and(page.locator("button"))`). The native select sent by the server has the same role and name, and is hidden once the page hydrates: its box is then null.
- A direct write in the database (`e2e/enable-banking.ts`) does not refresh the cached reads of the server: a spec that reads `/bank` starts with `forgetBankSyncEverywhere`.
- A locator waits for a navigation that is held: to look at a page that is leaving, answer the navigation with a 204.
- Visual checks: `next start` on a free port (3100, or the next free one when another worktree uses it) with synthetic data, never the owner's `next dev` on :3000 (it holds real data).

## Pitfalls

- A `Suspense` fallback is only replaced by a script: what must work without JavaScript goes in a `noscript` inside the fallback (see `src/app/transactions/page.tsx`).
- Next.js keeps the previous pages in the document after a client navigation (`cacheComponents`), hidden by an inline `display: none`: a `:has()` rule that looks for a page marker must ignore the hidden ones (see the end of `app-shell.module.css`).
- Those hidden pages keep their forms: two fields with one label match in a locator (`filter({ visible: true })`), and a field id must stay unique across pages. The add-transaction dialog (`@modal` slot) opens over any page, so the ids of its form come from `useId`, unique per copy, `/transactions/new` included.
- React runs the effects of a hidden page again when it is shown, with its old state: an effect that navigates must act once per result (see `closedForResult` in `src/app/transactions/add-transaction-form.tsx`).
- React's synthetic `cancel` and `close` events bubble through the React tree from a nested `<dialog>`: check `event.target === event.currentTarget` in a dialog that holds another one. The native `close` event is queued: a dialog opened again before it fires must ignore it (see `src/app/modal.tsx`).
- Keep `Referrer-Policy: same-origin`: `no-referrer` makes a native form POST send `Origin: null`, which the server actions check refuses, so no form works without JavaScript.
- semgrep refuses `new RegExp()` with a variable, in a spec too, and turns the gate red: match with a string or a predicate.
- Migrations: change `src/storage/schema.ts`, run `npm run db:generate`, commit the SQL and `drizzle/meta/`. Never edit a published migration. They run at startup (`src/instrumentation-node.ts`) from `process.cwd()`.
- Required env: `DEMAIN_DATA_DIR`, and `DEMAIN_SETUP_TOKEN` (32 characters or more, or empty to close `/setup`). An invalid value stops the startup. A new variable goes into `.env.example` in the same change.
- Every write calls `refreshData()`, every cached read `tagDataRead()`, or figures go stale.
- A public page must be added to `PUBLIC_PATHS` in `src/proxy.ts`; every action checks the session again.
- Node runs `scripts/*.ts` directly: every module a script reaches imports with the `.ts` extension and has no parameter property (`constructor(readonly x)`). Vitest does not see it, so launch the script with `node` in a test (see `tests/scripts/bank-probe.test.ts`).
- Ask the owner before adding any dependency. Update README, `docs/`, `.env.example` and `CHANGELOG.md` with the behavior they describe.
- Open questions of `docs/ROADMAP.md` are not to be decided by an agent: ask.
