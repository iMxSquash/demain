# Roadmap

Demain is built in milestones. Each one delivers something usable and ends with an explicit definition of done. There are no dates: milestones are ordered by value, and the order matters more than the pace. The product context is in [PRODUCT.md](PRODUCT.md), the model in [DOMAIN.md](DOMAIN.md), the technical decisions in [ARCHITECTURE.md](ARCHITECTURE.md).

**Current status: M1 (Ledger), M2 (Planning), M3 (Simulations) and "Brume redesign" closed, the "Data and updates" milestone in progress.** An unchecked item in a definition of done below is still to be verified.

| Milestone | Theme | Outcome |
| --- | --- | --- |
| [M1](#m1-ledger) | Ledger | The past is in Demain: accounts, transactions, monthly synthesis, the real chart, history migrated from the sheet. |
| [M2](#m2-planning) | Planning | The near future is in Demain, as real and dated items. **M1 + M2 replace the sheet day to day.** |
| [M3](#m3-simulations) | Simulations | Possible futures, with estimation, can be compared and turned into plans. |
| [Data and updates](#data-and-updates) | Data control and releases | The owner can erase everything, see what is stored, and update Demain from the interface. |
| [M4](#m4-optional-bank-sync) | Bank sync | Optional automatic import through an aggregator. |

## M1: Ledger

**Why first.** Nothing can be projected without a reliable past. M1 also lays the foundations that are expensive to add later: authentication, i18n, multi-currency, integer amounts, packaging.

**Scope.**

- Repository initialization, first: the full `.github/` structure from the start (issue forms, pull request template, `CODEOWNERS`, `dependabot.yml`, CI workflow, release notes config), `LICENSE` (AGPL-3.0), `CHANGELOG.md`, `.env.example`. The repository stays private until the end of M1.
- Accounts (checking, Livret A, Livret Jeune, generic accounts), each with a currency, an opening balance, an optional deposit ceiling and an optional overflow account (chains allowed, cycles refused).
- Transactions: expense, income, interest (entered by hand), transfers as linked pairs.
- Categories (flat) and the to-categorize queue.
- Monthly synthesis: net of the month, savings of the month, end-of-month balances per account.
- The real chart: month-end checking and savings curves, real values only, with its data table.
- Balance assertions with the unexplained gap.
- CSV import with column mapping, OFX import, PDF and Excel 97 statements, deduplication, categorization rules with choices remembered at import.
- The sheet history (January to October 2026) read through the file import, with the overflow rule for savings, opening balances set at account creation and the Summary balances recorded as assertions on `/balances/summary` (ADR-018).
- Authentication: single user, argon2id, secure session cookie, login rate limiting, optional TOTP with backup codes, first-run setup token, offline password recovery command.
- i18n foundations with French and English.
- Multi-currency foundations: currency per account, reference currency, manual exchange rates, optional ECB fetch disabled by default.
- Docker packaging: multi-architecture image published on GitHub Container Registry, volume, environment validation at startup.
- Backups: encrypted snapshot, JSON export, documented volume backup, and the documented Caddy setup behind a shared reverse proxy.

**Definition of done.**

- [ ] The sheet history from January to October 2026 is imported, and the monthly figures match the Summary tab to the cent for every month, or each difference is explained (acceptance test includes the [worked example](DOMAIN.md#worked-example-from-the-sheet): January cumulative account 2.98, February 159.05, and 56.27 + 2.98 = 59.25).
- [x] The first savings row of the sheet is split into 123.16 to the Livret Jeune and 450.00 to the Livret A, with a preview before commit.
- [x] A real bank CSV or OFX export can be imported twice without creating duplicates.
- [x] Categorizing a transaction by hand offers to create a rule, and the rule applies on the next import.
- [x] The three monthly views, the real chart and the balance assertion gap are correct, verified by unit tests on the synthesis.
- [x] A manual transfer above an account's ceiling shows the split and offers to deposit only the remaining room or to send the surplus to a chosen account (the overflow account pre-selected), interest is accepted, and an imported transaction above the ceiling is accepted with a warning.
- [x] An overflow chain that would create a cycle (direct or through several accounts), cross currencies or point to an archived account is refused, and evaluating corrupted data that contains a cycle terminates with an error instead of looping.
- [x] Amounts typed or imported as text ("1 143,88 €") are converted to integer minor units without any floating-point step, and displayed back correctly.
- [x] The UI is fully available in French and English, with locale-aware number and date formatting.
- [x] An account in a second currency is converted to the reference currency in totals using a stored rate.
- [x] With default settings, the app makes no outbound network call.
- [x] The image runs on `linux/amd64` and `linux/arm64`; the app refuses to start when a required environment variable is missing.
- [x] A fresh instance creates its single account only through the setup token, and a forgotten password can be reset with the documented command.
- [x] A backup can be restored from both the encrypted snapshot and the volume procedure, and the JSON export is valid against its documented schema.
- [x] The security baseline in [ARCHITECTURE.md](ARCHITECTURE.md#security) is in place, and an accessibility check (axe and keyboard navigation) passes on the main screens.
- [x] CI is green: lint, typecheck, tests.

## M2: Planning

**Why second.** Planned items are what the sheet could not do well (stale templates, hand-edited dates). With M2 the owner can stop using the sheet. Nothing in M2 estimates: everything in the future is explicit and dated.

**Scope.**

- Planned items: recurrences (monthly on day N or last day, yearly, every N months, every N weeks, quarterly) and one-off events, with start and end dates, an optional business-day rule (weekends only).
- Versions: change the amount or the whole schedule from a date, past occurrences untouched.
- Amount modes: fixed, or rolling average of the previous occurrences with a starting estimate (3 by default, 6 or 12 on request).
- Provisions: several transactions settling one occurrence (fuel), linked by account, category and an optional label filter.
- Automatic routing of planned transfers along the overflow chain when a ceiling is reached, with unplaced surplus flagged in the calendar.
- Single-occurrence overrides (move or change one occurrence, or cancel it) from the calendar and the monthly line view.
- Occurrences generated on the fly for any horizon.
- Statuses: planned, partial, confirmed, overdue, cancelled.
- Matching planned vs actual on import: window of plus or minus 5 days and 5% amount tolerance by default, configurable per item; ambiguous matches proposed for validation.
- Calendar view (month grid) and monthly line view with real transactions and dated planned items, with the daily balance computed from those only.
- The real chart continued beyond today with dated planned items, dashed.

**Definition of done.**

- [x] All recurrence patterns generate correct dates across month ends, leap years and business-day adjustments, covered by unit tests.
- [x] A price or schedule change with an effective date affects only occurrences on or after that date (tested with the salary example 1143.88 to 1171.47 and a rent moved from the 5th to the 1st).
- [x] The rolling average reproduces the documented example, including the restart on a new version and the exclusion of cancelled and overdue occurrences.
- [x] A single occurrence can be moved or changed from the calendar and from the monthly line view without altering the others.
- [x] A provision of 90 settled by several transactions shows the remaining amount, never negative, and drops its leftover after its period.
- [x] After an import, unambiguous matches are confirmed, ambiguous ones are proposed, and no ambiguous match is applied without validation.
- [x] Unmatched occurrences become overdue after their window.
- [x] The calendar and the monthly line view are usable by keyboard.
- [ ] The owner runs a full month in Demain without opening the sheet ([success criterion](PRODUCT.md#success-criteria)).

## M3: Simulations

**Why third.** Comparing futures is the distinctive feature of Demain, but it only makes sense on top of a trustworthy real trajectory (M1 + M2). Estimation lives here and nowhere else.

**Scope.**

- The constant-pace simulation, always available as the reference.
- Estimated variable spending: average of the last 3 complete months per account and category, uncategorized spending included (configurable to 6 or 12), with estimate overrides shared by every simulation, current month estimated for what remains, spread evenly over the remaining days.
- Scenarios as named lists of modifications on top of the constant-pace simulation.
- The 8 modification types handled by one cash flow engine: subscription change, one-off purchase, instalments or loan, income change, savings goal (and the inverse computation, following overflow chains), interest projection with a user-entered rate, category budget change, composite life event.
- Comparison of the constant-pace simulation with 1 to 3 draft scenarios over 6, 12, 24 months or a custom horizon, with the real history shared and drawn once.
- Indicators: final balance, minimum balance and its date, savings at a date, month-end curves, total cost over the horizon.
- Diagrams: month-end checking and savings curves (main), income and expenses per month, expenses by category, comparison table, each with its data table.
- Validating a scenario into planned items.

Decided by the owner on 26 Nov 2026 (#217): the rules D1 to D14 are in DOMAIN [Estimated variable spending](DOMAIN.md#estimated-variable-spending), [Scenario and modification](DOMAIN.md#scenario-and-modification) and [Scenario evaluation pipeline](DOMAIN.md#scenario-evaluation-pipeline), and the phone navigation D15 in DESIGN.md section 6.

**Definition of done.**

- [ ] Each modification type has unit tests on its cash flow transformation, including rounding.
- [ ] The monthly vs yearly vs none subscription comparison from [PRODUCT.md](PRODUCT.md#4-comparing-monthly-vs-yearly-subscription-m3) works end to end.
- [ ] A loan with a zero rate and a non-zero rate produce the expected payment schedules.
- [ ] The savings goal inverse mode returns the monthly amount that reaches the target by the date, and reports any surplus that fits nowhere along the overflow chain.
- [ ] No estimation appears anywhere outside a simulation (tested on the real chart, the calendar and the monthly view).
- [x] Validating a scenario creates the expected planned items, and the real trajectory reflects them.
- [ ] Charts have an equivalent data table and do not rely on color alone.

## Data and updates

**Why before M4.** Nothing has been published yet, and the owner cannot erase their data or learn about a new version from the app.

**Scope.** Issues #394 to #403 of the GitHub milestone.

- Database copy before migrations (#394), deletion of all data (#400), leftover data and complete export (#397).
- "About and privacy" page (#395), licences in the image (#396), security settings of the public repository (#398).
- First published version (#399), update check (#401), update from the interface with Docker (#402) and without it (#403).

**Definition of done.**

- [ ] Everything can be erased from Settings, copies on the server included, without losing the sign-in.
- [ ] The app shows its version, its licence, its source, what it stores and every outbound call.
- [ ] A published version can be installed with Docker and without it.
- [ ] With default settings, the app still makes no outbound network call.
- [ ] An update started from the interface succeeds, or puts back the previous version and its data.

## M4: Optional bank sync

**Why last.** It depends on a third party and is not required for the core value. The app must remain fully functional without it.

**Scope.**

- An adapter interface for bank sources, with one implementation for a licensed aggregator.
- Disabled by default; enabling it is an explicit choice with a clear explanation of the privacy trade-off: storage stays local, but the aggregator sees transactions in transit.
- Synced transactions go through the same deduplication, categorization and matching as file imports.

**Before starting.** Verify the aggregators available at that time: coverage of the relevant banks, pricing, free tiers if any, terms for individual self-hosters, and data handling. None of this is assumed in this document.

**Definition of done.**

- [ ] The aggregator choice is documented as a decision record in [ARCHITECTURE.md](ARCHITECTURE.md#decision-records), with the verified terms.
- [ ] Sync can be enabled and disabled without data loss, and the app works identically with it disabled.
- [ ] Synced and file-imported transactions never duplicate each other.
- [ ] Aggregator credentials are only provided through environment variables or an equivalent secret mechanism, and never logged.

## Out of scope for now

| Item | Reason |
| --- | --- |
| Multi-user, shared budgets | Single-user per instance keeps authorization, data model and SQLite choice simple. Separate instances cover separate people. |
| Native mobile app | The web app should be usable in a phone browser; a native app doubles the work. |
| Reminders and notifications | Email would require an SMTP third party; an ICS feed would expose amounts to external calendar apps. Local web push may come later. |
| Machine-learning features | Categorization is rule-based by design ([ADR-010](ARCHITECTURE.md#adr-010-deterministic-rule-based-categorization)). |
| Investment and PEA tracking | Can be added later as generic accounts. Market valuation is a different problem. |
| Tax features | Country-specific and outside the budgeting need. |
| Public holidays in business-day rules | Weekends only in V1. Revisit if a real need appears. |

## Open questions

These are intentionally left undecided. Each will be resolved when its milestone starts and recorded in the relevant document.

| Question | When |
| --- | --- |
| Which aggregator to use for bank sync, under which terms. | M4 |
| Exact CSV column mappings per bank (beyond the owner's bank, Societe Generale). The importer is bank-agnostic; preset mappings can be contributed. | M1 and ongoing |
| Whether to add notifications later, and in which form (local web push is the candidate). | After M3 |
| Phone layout details. Decided: a top bar with the logo, a Settings button and a round Add transaction button, a floating tab bar (Overview, Calendar, Accounts, Simulations: Calendar replaced Transactions in #173, Simulations replaced Imports in #244) and the other pages, Imports first, then Transactions and To pay, in the More list of `/settings` (#112, #173, #244, DESIGN.md sections 6 and 19). The wide sidebar keeps Imports and lists Simulations after Planned (owner, 26 Nov 2026, #217 D15). The dark theme is decided: System, Light and Dark, stored in a `theme` cookie and rendered on the server (#107, recorded in `design-system-preview/identity/DECISIONS.md`). The Brume redesign replaces the sidebar and the tab bar with one floating capsule at every width, Settings in the top bar under 961 px and the More list unchanged (owner, 10 Dec 2026, DESIGN.md section 22); built in #313. The top bar gains a Light or Dark theme toggle, System staying in Settings (#301 answer 1). | M2 |
| Brume redesign (owner, 10 Dec 2026). Decided: the identity of DESIGN.md section 22, Home on `/` (section 23) and Overview on `/dashboard` (section 24), approved as rendered in `design-system-preview/redesign/`. Decided on 10 Dec 2026 (#301): the order is the milestone "Brume redesign" (B00 to B35) and the epic #337; the theme toggle, Hide amounts in a one-year cookie on every page, the shortcuts at zero, the chart table in a closed Disclosure, the page fade kept except on Home and Overview, a stored colour key per category, green kept for money in on the transaction screens, Synthesis linked from Overview, the Home figures, and the Outfit source. Approved by the owner on 11 Dec 2026: the component kit, the colours of attention, error and destruction, fields and floating layers, the today mark and the inner page template (DESIGN.md section 25, #303). Approved by the owner on 12 Dec 2026: the simulation screens and the estimate signal (DESIGN.md section 29, #307). Decided on 15 Dec 2026 (#316): the contrast of text over the mist is measured on the rendered mist. Closed on 23 Dec 2026: every screen is built in Brume (epic [#337](https://github.com/iMxSquash/demain/issues/337)). | Owner |
