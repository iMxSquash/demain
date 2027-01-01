# Demain design specification

This is the specification to follow when the visual identity is applied to the app. It says what to build and with which tokens. [DECISIONS.md](DECISIONS.md) says why, with the evidence behind each choice. When the two disagree, DECISIONS.md is the record and this file should be corrected.

The repository documents still win over this file: `docs/DOMAIN.md`, the ADRs in `docs/ARCHITECTURE.md` and the invariants in `CLAUDE.md`. Report any conflict to the owner rather than resolving it here.

**Redesign Brume.** On 10 Dec 2026 the owner approved a new identity for the whole app, Brume, on two rendered pages: Home and Overview (sections 22 to 24). Its components and inner pages are drawn in section 25, approved on 11 Dec 2026; the calendar (section 26) is proposed, the transaction and import screens (sections 27 and 28) and the simulation screens (section 29) were approved on 12 Dec 2026. Every screen is built in Brume since 23 Dec 2026 (milestone "Brume redesign", epic #337); the "As built" notes say what is in place. For new work, section 22 wins where the two disagree, and each rule it replaces carries a pointer to it.

## Contents

1. [Principles](#1-principles)
2. [Files and how they reach the app](#2-files-and-how-they-reach-the-app)
3. [Theme](#3-theme)
4. [Colour](#4-colour)
5. [Typography](#5-typography)
6. [Layout, space, shape and motion](#6-layout-space-shape-and-motion)
7. [Icons](#7-icons)
8. [Components](#8-components)
9. [Forms](#9-forms)
10. [Add-transaction flow](#10-add-transaction-flow)
11. [Charts](#11-charts)
12. [The holographic signature](#12-the-holographic-signature)
13. [Logo and app icons](#13-logo-and-app-icons)
14. [Voice](#14-voice)
15. [Accessibility checklist](#15-accessibility-checklist)
16. [Migrating the current classes](#16-migrating-the-current-classes)
17. [Planned items](#17-planned-items)
18. [Calendar](#18-calendar)
19. [Simulations: scenarios and settings](#19-simulations-scenarios-and-settings)
20. [Simulations: comparison](#20-simulations-comparison)
21. [Open points](#21-open-points)
22. [Brume: the identity of the redesign](#22-brume-the-identity-of-the-redesign)
23. [Home (`/`)](#23-home-)
24. [Overview (`/dashboard`)](#24-overview-dashboard)
25. [Brume: components and inner pages](#25-brume-components-and-inner-pages)
26. [Brume: calendar, To pay and Link](#26-brume-calendar-to-pay-and-link)
27. [Brume: transactions, categories and the add-transaction flow](#27-brume-transactions-categories-and-the-add-transaction-flow)
28. [Brume: imports and review](#28-brume-imports-and-review)
29. [Brume: simulations and comparison](#29-brume-simulations-and-comparison)

## 1. Principles

Brume replaces principles 1, 2 and 5 below: one mist behind the balance only, colour only for categories and the two curves, no shadow ([section 22](#22-brume-the-identity-of-the-redesign), "Principles").

1. **What is real is sharp; what is not real yet is blurred.** Real balances, transactions and charts of real data are drawn flat, in ink, on white. The holographic blur is reserved for estimates, simulations and brand moments (DOMAIN, ADR-011).
2. **One meaning per colour.**
   - Ink is the action.
   - Blue is today, focus and links.
   - Green is money in, red is money out, amber is "needs attention".
   - Nothing else is coloured.
3. **Never colour alone.** Every state also carries a sign, a word, an icon, a shape or a position.
4. **Number first.** A figure comes before the words that explain it. Amounts are large, regular weight, tabular.
5. **Calm.** Flat surfaces, a soft shadow for floating layers and a small one for a control lifted from its track, no decoration that does not carry information. Motion only shows a change: it is short, never bounces, never loops, and stops when the device asks for reduced motion ([section 6](#motion)).
6. **WCAG 2.2 AA everywhere.**
   - Text reaches 4.5:1.
   - Borders, rings, marks and chart lines reach 3:1.
   - Targets are 44 px or more.
   - Everything works with the keyboard alone.

   Every pair used by the identity is measured in DECISIONS.md: 148 pairs, none below threshold.

## 2. Files and how they reach the app

Everything below lives in `design-system-preview/identity/`. Steps 1 and 2 of the integration order are applied (#104): `src/app/tokens.css`, `src/app/globals.css` and `src/app/fonts/` are in the app, and `tests/design/identity-guard.test.ts` refuses the classes of section 16.

| File | Role | Destination in the app |
| --- | --- | --- |
| `tokens.css` | The only place where a value is written: primitives, then semantic tokens, light by default, dark through `prefers-color-scheme` or `data-theme` | `src/app/tokens.css`, which then becomes the source of truth (owner, 12 Nov 2026); the copy here stays as the reference pages were validated |
| `tailwind.css` | Tailwind v4 entry: imports Tailwind and `tokens.css`, declares the utility names, base styles, the `dark` variant, the `holo` utility | Replaces `src/app/globals.css` |
| `fonts/HostGrotesk-Variable.ttf`, `fonts/OFL-HostGrotesk.txt` | The face of the logo outlines and its licence (the text face until Brume) | Not shipped: the app sets its text in Outfit, `src/app/fonts/Outfit-Variable.woff2` and `OFL-Outfit.txt`, a WOFF2 subset of the upstream `google/fonts` TTF built by `scripts/fonts/build-outfit.py` (wght 300 to 500, U+202F mapped to the glyph of U+00A0), self-hosted, never fetched from a CDN, loaded with `next/font/local` (preload and size-adjusted fallback); `--font-sans` points at its variable. Section 22, "Typography" |
| `theme/theme-preference.ts`, `theme/actions.ts`, `theme/tests/` | The appearance setting: cookie allowlist, `<html>` attribute, server action | `src/app/theme/` |
| `react/` | The trajectory chart, its geometry, its data table, and their tests. `react/preview/board.tsx` mounts it on `brand-board.html`, which carries its bundle inline; `react/preview/build-board.mjs` rebuilds that bundle (`node design-system-preview/identity/react/preview/build-board.mjs` from the repository root) | `src/charts/` and `src/app/`; the preview entries are not shipped |
| `icons/` | PNG app icons and the web manifest | 192, 512 and maskable PNGs in `public/icons/`; `apple-touch-icon.png` as `src/app/apple-icon.png`; `manifest.ts` as `src/app/manifest.ts` |
| `logo/` | Symbol, wordmark and lockups in every colour variant; favicon; app icon sources | `favicon.svg` as `src/app/icon.svg`; the others where the UI shows the logo |
| `components.html`, `form-proposals.html`, `brand-board.html` | Living references: open them next to this file. `components.html` holds the add-transaction flow and the custom pickers; `brand-board.html` shows the trajectory chart of `react/` | Not shipped |

### Integration order

1. Copy `tokens.css` and the font. Replace `globals.css` with `tailwind.css`, adjusting the import path and the font URL.
2. Migrate the classes listed in [section 16](#16-migrating-the-current-classes), in the same pull request as step 1 (owner, 12 Nov 2026). Tailwind drops a class it does not know without any error, so `tailwind.css` without the migration would leave the app unstyled (white text on no fill for the old blue buttons) while the build and the tests pass. A test that refuses the classes of section 16 keeps them out afterwards.
3. Add the theme setting (section 3) and render `data-theme` from the root layout.
4. Restyle the shared components (`FormField`, `ConfirmActionButton`, the toast provider, the locale switcher) to section 8.
5. Add the icons, the manifest and the favicon (section 13).
6. Replace `src/app/real-chart.tsx` with the trajectory chart (section 11); done, then both were removed for the month-end chart of section 22 (#317). It needs `d3-scale` and `d3-shape`, already anticipated by ADR-012 and already in `package.json`.
7. Rebuild the add-transaction form as the flow of section 10.

Motion (section 6) lands with each component:
- The CSS transitions and the entrance utility come with `tailwind.css` in step 1.
- The `motion` npm package (owner's choice, 12 Nov 2026) is added once, in its own pull request with an ADR, before the first component that needs an exit (the toast). It runs behind `LazyMotion`.
- Its timings come from one module, `src/app/motion.ts`, which mirrors the motion tokens and turns them to 0 under reduced motion.

The icons (section 7) need `@phosphor-icons/react`, added the same way, in its own pull request, before the first component that shows an icon.

## 3. Theme

- **Three preferences:** System (default), Light, Dark. They are stored in a `theme` cookie (one year, `SameSite=Lax`, path `/`).
- **Server rendering:** the root layout reads the cookie and renders `data-theme="light"` or `data-theme="dark"` on `<html>`. It renders no attribute for System, so the CSS follows `prefers-color-scheme`. The first paint is right, with no script and no flash.
- **Validation:** `isThemePreference` accepts only the three values. `themeAttribute` turns any other cookie value into "no attribute".
- **The setting control:** a segmented control of native radio buttons ([section 8](#8-components)), applied as soon as it is chosen, like the language (section 29, "Saving on change"). It needs JavaScript. The button of the top bar posts `setThemeAction` and works without it.
- **Using the tokens:** components use semantic tokens only, which switch on their own. The `dark:` variant exists (same selectors as `tokens.css`) but should almost never be needed. A `dark:` class in a component is a sign that a semantic token is missing.
- **Browser theme colour:** `color-scheme` is set by `tokens.css`, so native scrollbars and form internals follow the theme. The manifest uses the light ground `#f2f2f5` for `theme_color`. A `<meta name="theme-color">` that follows the cookie can be added in the layout later.
- **Brume** keeps this mechanism and adds a Light or Dark theme button in the top bar, while System stays in Settings, Appearance ([section 22](#22-brume-the-identity-of-the-redesign), "Theme").

## 4. Colour

> Superseded by section 22 (Brume). Kept for history.

Brume gives these tokens new values, adds glass, dim text, chart, mist and category tokens ([section 22](#22-brume-the-identity-of-the-redesign), "Tokens"). [section 25](#25-brume-components-and-inner-pages) gives the state colours, the control, floating and dialog tokens, and lists the tokens removed with their replacement.

**As built** (#312, 13 Dec 2026): `src/app/tokens.css` carries the Brume values of sections 22 and 25. Each colour is declared once on `:root` as `light-dark(light, dark)`, as #310 did for the category marks; the three theme blocks keep their selectors and set `color-scheme` and the mist opacities. The removed tokens stayed until B35 (#336) with the replacement section 25 names (`surface-sunken`, the tints and `accent-tint` are `control`; `chart-real` is `chart-checking`, `chart-planned` is `chart-savings`). Until the screens that draw the today mark, `accent` and `chart-today` took `focus` and `on-accent` took `on-primary` (owner, 13 Dec 2026). `on-holo` stayed a fixed ink in both themes while the holographic surfaces remained; B35 deleted both. New utilities: `bg-surface-glass`, `text-text-dim`, `border-border-glass`, `bg-glass-hover`, `bg-selection`, `text-on-selection`. `surface-float`, `control-fill-hover`, `on-positive` and `danger-hover` are declared and not mapped yet. The manifest ground is `#f2f2f5`.

### Semantic tokens

Use these, never a primitive (`--gray-*`, `--night-*`, `--blue-*` and so on) and never a raw value. The Tailwind name is the token without `--color-`: `bg-surface`, `text-text-muted`, `border-border-control`, `ring-focus`. Names such as `bg-bg` and `text-text` repeat themselves; the owner kept them so that each utility reads as its token.

| Token | Utility name | Light | Dark |
| --- | --- | --- | --- |
| `--color-bg` | `bg` | `--gray-100` `#ebebeb` | `--night-0` `#090909` |
| `--color-surface` | `surface` | `--gray-0` `#ffffff` | `--night-1` `#161616` |
| `--color-surface-sunken` | `surface-sunken` | `--gray-50` `#f0f0f0` | `--night-2` `#1c1c1c` |
| `--color-control` | `control` | `--gray-50` `#f0f0f0` | `--night-4` `#242424` |
| `--color-control-hover` | `control-hover` | `--gray-200` `#dcdcdc` | `--night-5` `#2e2e2e` |
| `--color-divider` | `divider` | `--gray-200` `#dcdcdc` | `--night-3` `#212121` |
| `--color-border-control` | `border-control` | `--gray-500` `#838383` | `--night-6` `#727272` |
| `--color-text` | `text` | `--gray-950` `#080808` | `--gray-0` `#ffffff` |
| `--color-text-muted` | `text-muted` | `--gray-600` `#616163` | `--night-8` `#ababab` |
| `--color-primary` | `primary` | `--gray-950` `#080808` | `--gray-0` `#ffffff` |
| `--color-primary-hover` | `primary-hover` | `--gray-800` `#2e2e30` | `--gray-200` `#dcdcdc` |
| `--color-on-primary` | `on-primary` | `--gray-0` `#ffffff` | `--night-0` `#090909` |
| `--color-accent` | `accent` | `--blue-600` `#3555f6` | `--blue-400` `#6f85f6` |
| `--color-on-accent` | `on-accent` | `--gray-0` `#ffffff` | `--night-0` `#090909` |
| `--color-accent-tint` | `accent-tint` | `--blue-50` `#ebeefe` | `--blue-950` `#24283a` |
| `--color-positive` | `positive` | `--green-700` `#3c7350` | `--green-400` `#70ce64` |
| `--color-positive-tint` | `positive-tint` | `--green-50` `#e4f9f3` | `--green-950` `#243322` |
| `--color-negative` | `negative` | `--red-700` `#bf3924` | `--red-300` `#e38388` |
| `--color-negative-tint` | `negative-tint` | `--red-50` `#f7e7e5` | `--red-950` `#372728` |
| `--color-warning` | `warning` | `--amber-700` `#826313` | `--amber-300` `#eac86f` |
| `--color-warning-tint` | `warning-tint` | `--amber-50` `#f3e5d8` | `--amber-950` `#383224` |
| `--color-danger` | `danger` | `--red-700` `#bf3924` | `--red-300` `#e38388` |
| `--color-on-danger` | `on-danger` | `--gray-0` `#ffffff` | `--night-0` `#090909` |
| `--color-focus` | `focus` | `--blue-600` `#3555f6` | `--blue-400` `#6f85f6` |
| `--color-backdrop` | `backdrop` | `rgb(8 8 8 / 0.45)` | `rgb(0 0 0 / 0.6)` |

These tokens have no utility; they are read by CSS (modules, the `holo` utility, the logo):

| Token | Light | Dark | Read by |
| --- | --- | --- | --- |
| `--color-on-holo` | `#080808` | `#080808` | `holo`: text on the blur is always ink |
| `--chart-real` | `#080808` | `#ffffff` | Chart line of the first series |
| `--chart-planned` | `#616163` | `#ababab` | Older chart styles; the trajectory chart uses `--color-text-muted` for its second series |
| `--chart-today` | `#3555f6` | `#6f85f6` | Today rule and pill |
| `--logo-ink` | `#080808` | `#ffffff` | Logo stem |
| `--shadow-overlay` | two soft layers | one darker layer | `shadow-overlay` utility |
| `--shadow-raised` | `0 1px 2px` at 8 % black | `0 1px 2px` at 40 % black | `shadow-raised` utility |

### Rules

- **Pairs.**
  - Text goes on `bg`, `surface`, `surface-sunken` or `control` in `text` or `text-muted`.
  - Labels on a filled shape use the matching `on-*` token.
  - A state colour on its tint (`positive` on `positive-tint`) is measured and allowed.
  - Any other pair must be measured before use.
- **Blue** appears only for:
  - today (chart rule and pill, the Today chip, today in the calendar);
  - the focus ring;
  - links that leave the current task.

  Selection, checked boxes, chosen chips and the current navigation item are ink.
- **Primary action** is ink (`bg-primary text-on-primary`), never blue.
- **Red fill** (`danger`) is used only on the confirm button inside a destructive dialog. Red text (`negative`) marks money out and errors.
- **Amber** (`warning`) marks what needs attention: the to-categorize queue ("Later", "To categorize"), warnings.
- **Elevation** comes from tone by default: a card is `surface` on `bg`, an inner panel is `surface-sunken`. Two shadows exist for the cases where relief helps:
  - `shadow-raised`, small and tight, for a control lifted from its own track, such as the selected segment of a raised segmented control (the transaction type);
  - `shadow-overlay`, soft and wide, for floating layers only (menus, pickers, toasts, dialogs).

  A card never takes a shadow. A new case for `shadow-raised` is a design decision, recorded in DECISIONS.md.

## 5. Typography

Brume replaces Host Grotesk with Outfit 300 to 500, self-hosted, with its own scale and the U+202F mapping of section 22 ("Typography"). The face and weights below are built (#311); the scale of this table stays until the Brume scale lands. The logo keeps its Host Grotesk outlines.

- **Face:** Outfit, one variable file, weight axis 300 to 500 ([section 22](#22-brume-the-identity-of-the-redesign), "Typography"). There is no second family: no serif, no monospace.
- **Fallback:** `"Helvetica Neue", Helvetica, Arial, sans-serif`.
- **Weights:** `font-light` (300) for large figures, `font-regular` (400) for text and amounts, `font-medium` (500) for labels, headings, buttons and chips. No weight above 500: `font-bold` is refused, and the root sets `font-synthesis-weight: none` so a bold `<th>` or `<strong>` takes 500 instead of a synthesized bold.

| Utility | Size | Line height | Tracking | Use |
| --- | --- | --- | --- | --- |
| `text-label` | 12 px (0.75rem) | 1.45 | 0.06 em | Uppercase card and column labels, medium |
| `text-caption` | 13 px | 1.45 | 0 | Hints, errors, secondary lines, pills |
| `text-body` | 15 px | 1.45 | 0 | Default text (set on `body`) |
| `text-title` | 20 px | 1.45 | -0.02 em | Card and section titles, medium |
| `text-heading` | 28 px | 1.1 | -0.02 em | Page titles, medium |
| `text-amount` | 36 px | 1.1 | -0.02 em | Key amounts, regular |
| `text-display` | 56 px | 1.1 | -0.02 em | One headline number (the amount being typed) |

### Amounts and dates

- **Formatting:** always through `Intl`, as `formatAmount` and `formatCalendarDate` do, from integer minor units. Never format by hand.
- **Display:**
  - Regular weight.
  - Sign written (`+€2,450.00`, `-€42.00`); income may also take `text-positive`, expenses stay ink.
  - Minor units may be dimmed with `text-text-muted` at a smaller size, as on the board (`€2,480` then `.35`).
- **Figures:** Outfit draws proportional figures by default; the root sets `font-variant-numeric: tabular-nums`, so columns line up without the class. The class is harmless but not needed.
- **French thousands separator:** `Intl` puts a narrow no-break space (U+202F) between thousands in French. Keep the `Intl` output as it is: never replace the separator in code. The shipped Outfit subset points U+202F at the glyph of the no-break space U+00A0 in every Unicode `cmap` subtable (`scripts/fonts/build-outfit.py`, section 22).
- **Labels** are written in sentence case in the messages and uppercased with CSS (`uppercase`), so accented capitals stay correct.

## 6. Layout, space, shape and motion

Brume replaces the cards, the radii, "Navigation, wide" and "Navigation, narrow" (one floating capsule at every width) and the press and page rows of "Motion" ([section 22](#22-brume-the-identity-of-the-redesign)). Targets, focus and the reduced-motion rule stand; the widths become those of section 22, "Space, layout and targets" (phone layout up to 760 px, full navigation from 961 px). [section 25](#25-brume-components-and-inner-pages) gives the inner page template (three content widths, the title row, the bottom clearance), the control radius and the motion of floating layers.

- **Grid:** 4 px. Tailwind's spacing step is 4 px, so use the identity steps only: `1` (4), `2` (8), `3` (12), `4` (16), `6` (24), `8` (32), `12` (48), `16` (64).
- **Cards:** `rounded-card` (20 px), `bg-surface`, padding `p-6` (24), gaps `gap-4` (16). In narrow views, padding 16 and gaps 12.
- **Radii:**
  - `rounded-control` (12 px) for fields, menus, notices and keypad keys;
  - `rounded-card` (20 px) for cards, toasts and dialogs;
  - `rounded-pill` for buttons, chips, segmented controls, pills and the tab bar;
  - `rounded-tile` (20 %) for the app icon.
- **Phones:** one column under 768 px, 16 px side margins, no horizontal scroll at 375 px. Tables that cannot fit scroll inside their card, never the page.
- **Targets:** every interactive element is at least 44 x 44 px (`min-h-11`, `min-w-11`). Small visuals (a 20 px checkbox) sit inside a 44 px hit area.
- **Focus:** a 2 px `focus` outline, 2 px offset, on every interactive element (`:focus-visible`, set in the base layer). Never remove it without an equal replacement.
- **Navigation, wide** (container 900 px and more):
  - left sidebar, icon and label per item;
  - the selected item raised on white with `aria-current="page"`;
  - "To categorize" with its count;
  - Settings at the foot;
  - Imports stays in the sidebar, and Simulations follows Planned (owner, 26 Nov 2026, #217 D15; order in section 19, "Way in").
- **Navigation, narrow:**
  - the logo and a round "Add transaction" button at the top;
  - a floating tab bar at the bottom, four destinations (Overview, Calendar, Accounts, Simulations), in a 343 px pill track with 52 px items and the selected item in ink.
  - The Simulations tab (icon `ArrowsSplit`) took the place of Imports (owner, 26 Nov 2026, #217 D15).
  - **The other pages on a phone** (owner, 12 Nov 2026): a 44 px icon button with `GearSix` and the label "Settings" sits in the top bar next to "Add transaction". `/settings` ends with a "More" list of the pages that have no tab: Imports, Transactions, To pay, Balances, Categories, Rules, Currencies, Backup, Security, each with its icon (Imports first, with `TrayArrowDown`, #217 D15).
- **Settings** (`/settings`, owner, 12 Nov 2026): one page that holds Appearance (the theme setting of section 3) and Language, then links to Security and Backup. Both controls live on this page only. They apply as soon as they are chosen, without a button (owner, 23 Dec 2026). Sign out sits at the end of this page, an interim place until the owner decides one.

  Use a container query on the app frame, not a media query.
### Motion

Motion shows a change the user caused, or that the app made for them: a layer that opens, a step that follows, a state that switches. It never decorates and never asks for attention on its own.

**Tokens** (`tokens.css`; never a raw duration or easing in a component):

| Token | Value | Use |
| --- | --- | --- |
| `--motion-duration-state` | 120 ms | Tone change on hover, press, check, selection |
| `--motion-duration-exit` | 140 ms | A layer that leaves |
| `--motion-duration-enter` | 200 ms | A layer or a page that arrives |
| `--motion-duration-step` | 260 ms | A step of the add-transaction flow, the progress bar, the selected segment sliding |
| `--motion-duration-draw` | 600 ms | The trajectory line, drawn once; the longest motion allowed, apart from the cycle of the shimmer |
| `--motion-duration-shimmer` | 1500 ms (proposed, the owner confirms it on `components.html`) | One sweep of the loading skeleton, the only motion that repeats |
| `--motion-ease-enter` | `cubic-bezier(0.2, 0, 0, 1)` | Entrances: arrive fast, settle |
| `--motion-ease-exit` | `cubic-bezier(0.4, 0, 1, 1)` | Exits: leave without lingering |
| `--motion-ease-move` | `cubic-bezier(0.4, 0, 0.2, 1)` | From one tone or place to another |
| `--motion-offset` | 8 px | Rise of a layer or a page as it fades in |
| `--motion-offset-step` | 24 px | Slide of a flow step |

**What moves**

| Moment | Motion | Duration and easing |
| --- | --- | --- |
| Hover, press, focus of a control; checking a box; choosing a segment or a chip | The tone fades from one step to the next. Size and position never change | state, move |
| The chevron of a picker or a disclosure | Turns by 180° | state, move |
| Segmented control (type, appearance, horizon) | The selected fill is one pill under equal segments that slides to the chosen one; the labels change tone. CSS only: the index comes from `:has(input:checked)`, so the native radios rendered by the server keep working without JavaScript | step, move |
| Menu, picker, suggestions (popovers) | In: fade and rise of `--motion-offset` towards their trigger. Out: fade | enter; exit |
| Toast | In: fade and rise of `--motion-offset`. Out: fade, then the toasts below close the gap | enter; exit |
| Dialog | In: fade and rise of `--motion-offset`; the backdrop fades. Out: fade, then the dialog closes and the focus returns to its trigger | enter; exit |
| Disclosure, step 3 editor | The content fades in under its summary or its row | enter |
| Add-transaction steps (phone) | The new step slides `--motion-offset-step` from the side the user goes to (from the right on Next, from the left on Back) and fades in; the old one leaves at once, so the new one never waits | step, move |
| Progress bar | The segment of the step reached fills from left to right | step, move |
| Sign of the amount | Its colour fades when the type changes; the digits typed never animate | state, move |
| Trajectory line | Drawn once from left to right when the chart first appears, real part then planned part; markers, labels and the zone appear at once | draw, move |
| Chart reading | The marker, the crosshair and the tooltip move to the month being read | state, move |
| Page | On load and on navigation inside the app, the content of `<main>` fades in and rises `--motion-offset` | enter |
| Loading skeleton | A soft band sweeps over each block from left to right (the app has no right-to-left language), and repeats while the content loads. It stops when the content replaces the skeleton, which enters with the page fade | shimmer, move |

**Never**

- An initial state rendered by the server, in a `style` attribute or in Motion's `initial`, for content that is in the HTML: the content security policy blocks style attributes, so the page would show its final state and then jump. Content rendered by the server enters with a CSS animation from the stylesheet (the `motion-enter` utility of `tailwind.css`, or a keyframe in a CSS module), which runs from the first paint. Motion's components rendered on the server take `initial={false}`; Motion animates only what the browser mounts after the page is shown.
- A figure that counts up or rolls: a real amount is shown as it is (principle 1).
- Bounce, overshoot, springs that oscillate, parallax, motion tied to scroll, loops, or anything that moves for more than `--motion-duration-draw`. The one exception is the shimmer of a loading skeleton (owner, 12 Nov 2026): the only motion allowed to repeat, with the limits of the "Loading" entry of section 8.
- Motion on the holographic signature or on the glow of the chart lines.
- Waiting for a motion to finish before accepting input: focus moves at once (the heading of a new step, the trigger of a closed picker) and the motion plays around it.

**Reduced motion**

- With `prefers-reduced-motion: reduce`, every duration and offset is 0: each change is instant, fades included (owner, 12 Nov 2026).
  - For CSS, `tokens.css` does it. A shimmer of 0 ms applies nothing, so a skeleton stays a plain static block.
  - For Motion, `src/app/motion.ts` does it. `MotionConfig reducedMotion="user"` alone is not enough, since it keeps fades.
- Nothing carries meaning through motion alone: a step, an error or a new toast is also a heading, a live region, a word.

**In Tailwind:**
- Use `transition-colors` (or `transition-transform` for the chevron) without a `duration-*` or `ease-*` class. `tailwind.css` points the default transition at `--motion-duration-state` and `--motion-ease-move`.
- The default easings and animations (`ease-in`, `animate-spin`, `animate-pulse`) no longer compile.
- `duration-*` still compiles, since Tailwind does not read it from the theme: it is refused in review.
- **As built** (#312, 13 Dec 2026): `--motion-ease-slide` (`cubic-bezier(0.23, 1, 0.32, 1)`), `--motion-duration-fade` (160 ms) and `--motion-duration-blur` (180 ms) join the tokens and `MOTION` (`ease.slide`, `duration.fade`, `duration.blur`), at 0 under reduced motion. The press uses `--motion-duration-state` with `--motion-ease-enter`. Radii: `--radius-control` 16 px, `--radius-card` 28 px, `--radius-card-compact` 24 px and `--radius-capsule` 16 px (`rounded-card-compact`, `rounded-capsule`); `--radius-pill` is unchanged.

## 7. Icons

Brume uses the Light weight of Phosphor and new navigation icons ([section 22](#22-brume-the-identity-of-the-redesign), "Navigation" and "Icons").

**As built** (#312, 13 Dec 2026): `Icon` draws the Light weight; every Phosphor icon of the app goes through it. Where this section says Regular, read Light.

- **One set:** [Phosphor Icons](https://phosphoricons.com), Regular weight only, through the `@phosphor-icons/react` package (MIT; owner, 12 Nov 2026). Server components import from `@phosphor-icons/react/ssr`. No other icon set, and no hand-drawn icon next to them.
- **Drawing:** 20 px (`--icon-size`), in `currentColor`. Phosphor draws filled outlines on a 256 grid with round ends; at 20 px its Regular stroke is 1.25 px. Inside a tinted disc of 36 px (32 px in chips) when they mark a kind.
- Money out is a down-right arrow in `negative`; money in is an up-right arrow in `positive`; a transfer is two opposed arrows in ink; interest is a percent sign in `positive`.
- **The icons in use** (as drawn in `components.html`):

| Use | Phosphor icon |
| --- | --- |
| Open a picker, a disclosure | `CaretDown` |
| Date | `CalendarBlank` |
| Selected, success | `Check` |
| Close, dismiss | `X` |
| Error, alert | `WarningCircle` |
| Show or hide a password | `Eye`, `EyeSlash` |
| File | `File` |
| Money out, money in, transfer, interest | `ArrowDownRight`, `ArrowUpRight`, `ArrowsLeftRight`, `Percent` |
| Categories (Food, Housing, Transport, Leisure, Health, Gifts, Savings) | `Basket`, `House`, `Bus`, `Ticket`, `Heart`, `Gift`, `Coins` |
| Later, to categorize | `Tray` |
| Account (current), keypad delete | `CreditCard`, `Backspace` |
| Suggestion from history | `ClockCounterClockwise` |
| Overview, Transactions, Accounts, Imports, Settings | `ChartLine`, `ArrowsDownUp`, `Wallet`, `TrayArrowDown`, `GearSix` |
| Balances, Categories, Rules, Currencies, Backup, Security | `Scales`, `Tag`, `Funnel`, `CurrencyEur`, `Archive`, `ShieldCheck` |
| Calendar, Simulations (M2, M3) | `CalendarBlank`, `ArrowsSplit` |
| Add, ceiling, overflow | `Plus`, `ArrowLineUp`, `ArrowLineRight` |
| Planned, To pay (proposed, issue #177, section 18) | `Repeat`, `Receipt` |
| Rename and edit, duplicate, delete, move up, move down (section 19, owner, 29 Nov 2026) | `PencilSimple`, `Copy`, `Trash`, `ArrowUp`, `ArrowDown` |

- A new icon is picked from Phosphor Regular and added to this table.
- An icon that carries meaning has a text label next to it or an accessible name. A decorative icon has `aria-hidden="true"`.

## 8. Components

Brume redraws every component below on `../redesign/b-components.html`: sizes, radii, states and motion are in [section 25](#25-brume-components-and-inner-pages), which wins for new work.

Open `components.html` next to this section: every state below is drawn there in both themes.

### Buttons

| Variant | Classes | Use |
| --- | --- | --- |
| Primary | `bg-primary text-on-primary hover:bg-primary-hover` | The one main action of a screen |
| Secondary | `bg-control text-text hover:bg-control-hover` | Next to the primary (Cancel, Back), or alone when no action dominates |
| Link | Ink text, underline offset 3 px, the underline thickens to 2 px on hover | A third action (Edit, Today) |
| Destructive | `bg-danger text-on-danger` | Only the confirm button inside a destructive dialog |

- **Shape:** `rounded-pill`, `min-h-11`, `px-4`, `font-medium`, icon and text 8 px apart.
- **Hover and pressed:** one tone step, faded over `--motion-duration-state`; the button never changes size or position.
- **Disabled:** `bg-surface-sunken text-text-muted`, `cursor-not-allowed`. Never opacity.
- **Pending:** keep the fill, change the label to the ongoing verb ("Adding…", "Deleting…"), set `aria-busy="true"`, and ignore further clicks.
- **Icon button:** a 44 px circle, transparent, `hover:bg-control`, always with an `aria-label`.
- **Delete icon button** (owner, 29 Nov 2026, #238): the icon button with `Trash` in `negative`, hovering to `negative-tint`. It only opens the confirmation dialog, whose confirm button keeps the destructive fill. The shape and the accessible name say "delete"; the red adds to them.

### Choice controls

- **Checkbox:**
  - a 20 px box with a 6 px radius and a 1.5 px `border-control` border, on `control`, inside a 44 px row;
  - hover: an ink border;
  - checked: an ink fill with a 2 px tick in `on-primary`;
  - disabled: `surface-sunken` with a `divider` border and muted text.
- **Segmented control:**
  - a pill track on `control`, 3 px padding, 44 px segments of equal width in muted medium text;
  - the selected segment is ink (the appearance setting) or raised on `surface` with `shadow-raised` (the transaction type, whose icons carry red and green);
  - always native radio buttons inside a `fieldset` with a `legend`.
- **Chip:**
  - a 44 px pill on `surface-sunken` with a `divider` border, medium text, an optional 32 px disc;
  - hover: an ink border;
  - chosen: ink fill, `on-primary` text, the disc turns to `surface`;
  - disabled: transparent with a dashed border and muted text;
  - a native radio or checkbox underneath, focus ring on the chip.
- **File input:** the native input stays, visually hidden. A secondary button "Choose a file" is its label, the file name sits next to it, and focus on the input rings the button.
- **Disclosure:** a native `details` between two `divider` hairlines, a 44 px medium summary with a chevron that turns when open.

### Feedback

- **Toast:**
  - layout: a `surface` card, `rounded-card`, `shadow-overlay`, at most 420 px wide, padding 12 (16 on the left);
  - content: a 36 px tinted disc with the icon (`positive` on `positive-tint`, `negative` on `negative-tint`), the text, and a 44 px close button;
  - text: it starts with its kind in words ("Success.", "Error."), in the state colour and medium weight, and sits in a slot two lines tall. One line is centred in the slot; two lines fill it; further lines grow downwards while the disc and the close button stay level with the first two;
  - timing: a success has `role="status"` and leaves after 8 seconds unless pointed at or focused. An error has `role="alert"` and stays until closed.
- **Notice:** `bg-warning-tint text-text`, `rounded-control`, padding 12 16, starting with "Warning:" in `text-warning font-medium`.
- **Empty state:** `bg-surface-sunken`, `rounded-control`, centred muted text of 36 characters at most per line, one secondary action.
- **Loading (skeleton):** shows the shape of what is coming, in its place, and nothing else.
  - Content (owner, 16 Nov 2026): a block stands only for data that is really loading, and the data is loaded as fast as it can be, never held back to show the skeleton. What does not depend on the data stays as it is, never a block: a page title, a section heading, a back link, an intro, a caption, a column heading, a hint. A heading or caption that holds data (an account name, a currency) is a block. Blocks are shapes only: no figure, label or amount.
  - Blocks: `bg-surface-sunken` on a card, with the radius of what they stand for: `rounded-control` for a line of text, `rounded-pill` for a button, `rounded-card` for a tile. A card itself is never a block: the card stays and its content becomes blocks. A block that sits on the page ground, outside any card (a page title, a form field), is `bg-surface`, since `surface-sunken` would almost vanish there in the light theme (1.05:1, against 1.19:1 for `surface`).
  - Size: the same as the final content, so nothing moves when it arrives. A table skeleton is built in the real table markup with 48 px rows; a chart skeleton keeps the 280 px plot (section 11).
  - Shimmer (owner, 12 Nov 2026, the only motion allowed to repeat):
    - a soft band sweeps over the block from left to right (the app has no right-to-left language), one sweep per `--motion-duration-shimmer`, with `--motion-ease-move`;
    - the band is a gradient from transparent to a tone and back to transparent: no other colour, no glow, no holographic tint;
    - the band tone is **proposed** as `control-hover`, since `control` equals `surface-sunken` in the light theme (1.00:1, invisible); the owner confirms it on `components.html`;
    - it runs only while the content loads and ends when the content replaces the skeleton;
    - pure CSS (keyframes in the stylesheet, a `translate` on a pseudo-element), no JavaScript, from the first paint;
    - under reduced motion the band stays outside its block (see section 6);
    - it never runs next to content the user is reading.
  - Accessibility: the loading region (the fallback of one section of data, never the whole `main`) has `aria-busy="true"` and one visually hidden polite status message in words ("Loading the table"), added once the page is hydrated because a live region already filled in the first markup is usually not announced; the blocks are `aria-hidden`. Focus is not moved, and stays where it was when the content arrives. No pause control: a loading indicator shown while the content cannot be used is essential under WCAG 2.2.2 (open point for the owner, DECISIONS.md "Loading skeleton").
- **Dialog:**
  - the native `<dialog>` with `rounded-card`, `shadow-overlay`, padding 24, at most 420 px wide, and a `bg-backdrop` backdrop;
  - title in `text-title`, actions on the right: Cancel (secondary, focused first), then the confirming action;
  - Escape closes it.

  This is `ConfirmActionButton` restyled. Under Brume, confirmation dialogs keep the 420 px limit, while add forms use the wider Add dialog of [section 25](#25-brume-components-and-inner-pages) ("Add dialog") and the add-transaction flow uses the intercepted-route dialog of [section 27](#27-brume-transactions-categories-and-the-add-transaction-flow).
- **Not a dialog:** heavier workflows that need a full workspace stay pages of their own, not wide dialogs: edit pages and the review of an imported file (owner, 12 Nov 2026), reached from the import and left by its own Cancel and Import actions.

### Data display

- **Table:**
  - a caption in medium weight;
  - headers in `text-label`, uppercase, muted;
  - rows 48 px with a `divider` hairline on top, hovering to `surface-sunken`;
  - figures right-aligned;
  - a status as a word in a pill.
- **Pill:** `rounded-pill`, padding 4 10, `text-caption font-medium`. Neutral: `bg-control text-text`. Warning: `bg-warning-tint text-warning`. A pill is a status, not a button.
- **Count badge:** text on `control`, used for the to-categorize count.

### Popovers

Menus, pickers and suggestions open 6 px under their trigger:
- `bg-surface`, a 1 px `divider` border, `rounded-control`, `shadow-overlay`, padding 6;
- they close on Escape and on a click outside, and return the focus to their trigger.

## 9. Forms

Brume redraws fields, checkboxes, selects and the date picker, with a 3:1 `border-control` border, in [section 25](#25-brume-components-and-inner-pages), "Components". The anatomy and behaviour below stand. The transaction and category forms are drawn in [section 27](#27-brume-transactions-categories-and-the-add-transaction-flow).

### Field anatomy

```
Label                      text-caption font-medium text-text
Hint (optional)            text-caption text-text-muted, linked by aria-describedby
[ control, 48 px ]
Error (when invalid)       text-caption font-medium text-negative, alert icon, linked by aria-describedby
```

- **The control:**
  - `min-h-12` (48 px), `rounded-control`, a 1 px `border-control` border, `bg-control`, padding 0 12;
  - placeholder in `text-muted`, which is never a substitute for the label.
- **Label wording:** short ("Amount"). What used to sit in parentheses in the label moves to the hint ("Without a sign: the type sets the direction."). Optional fields say "(optional)" in muted text after the label.
- **Amounts:** right-aligned, the currency symbol at the end in muted text, `inputmode="decimal"`.
- **Layout:** fields stack 16 px apart. From 640 px a form may use two columns, and long fields span both.

### Field states

| State | Treatment |
| --- | --- |
| Hover | Border becomes `text` (ink) |
| Focus | Border `text` and the 2 px `focus` ring, 2 px offset |
| Invalid | `aria-invalid="true"`, 2 px `negative` border, error message starting with "Error:" and an alert icon |
| Disabled | `bg-surface-sunken`, `divider` border, muted text, not focusable |
| Read-only | No fill, 3:1 `border-control` border, ink text, still focusable and selectable |

### Exact syntax, in the browser and on the server

When a field expects an exact syntax, restrict it on both sides with the same rule.

- **Browser:**
  - Filter what is typed, pasted or dropped (`beforeinput`). Refuse any character outside the syntax.
  - Say why in a polite live message under the field ("“a” is not accepted: digits and one comma or point only.").
  - When the field is left, flag an incomplete value with the invalid state ("Error: invalid amount “12,”: digits missing after the decimal separator.").
- **Server:** validate the same rule in the schema and stay the authority, since the browser can always be bypassed.
- **Amount:** digits and one comma or point, at most the decimals of the currency. Spaces of a pasted value are removed (space, no-break space, narrow no-break space).
- **Balance:** a value that can be negative (an opening balance, a balance check, a row of an imported file) keeps the amount syntax, without a sign. A segmented control next to it, "Credit" or "Debit", gives the side, and the server turns Debit into a negative amount (owner, 12 Nov 2026).
- **Currency code:** three letters, uppercased as typed.
- The server's `parseAmount` accepts more (signs, symbols, grouping) and does not change: the form schemas narrow it field by field with the shared rule of `src/domain/amount-syntax.ts`, which the browser also applies. Done for the amount of a transaction or transfer, the opening balance and deposit ceiling of an account and the balance check of an account. The balance check panel of a recorded import takes the Credit or Debit side and refuses a typed sign (plus, minus or Unicode minus, wherever it sits), but still reads the rest with `parseAmount`. In the import review, the amount cell of a row is typed without a sign and a typed sign is refused with a polite message (owner, 16 Nov 2026): the Type column gives the direction of an expense or an income, and a savings row (deposit or withdrawal) has its own Credit or Debit control, Debit being a deposit. The draft text stays signed internally and the side is split off at the cell, as text, so no number is involved; the rest of the cell (symbols, grouping) is still read by `parseAmount`.

### Custom pickers

Selects and dates use custom pickers, never the browser's.

- **Select:**
  - built on the WAI-ARIA select-only combobox: a button with `role="combobox"` that opens a listbox, plus the native select, hidden, which keeps posting the value under its own name (ADR-024);
  - the list is a native popover in the top layer, so no scrolling ancestor clips it and it stays above a dialog; it closes on a scroll outside the list;
  - options are 44 px tall, the active one on `control` with a 2 px `focus` ring while the keyboard drives it, the selected one medium with a check, a disabled one in `text-muted`, and the list scrolls past 296 px or past the room left on its side of the field;
  - keys: arrows, Home, End, Page Up and Page Down (10 options), Enter and Space, Escape, Tab, and type-ahead. The list stops at its ends. Tab closes the list without changing the value and moves the focus on, and Space chooses the highlighted option, except while a search is running where it is typed as a character (owner, 16 and 17 Nov 2026). A resize or a scroll outside the list closes it.
- **Date:**
  - the WAI-ARIA date picker dialog: a 332 px popover centred under its field (at most the viewport minus 32 px), a month title with previous and next icon buttons, a weekday row, and 44 px round days;
  - today has a 1.5 px `accent` inner ring and `accent` text; the chosen day is filled with `primary`, without a hover; other days hover to `control`;
  - a "Today" link in the footer;
  - keys: arrows (a day, with Up and Down a week), Home and End (week), Page Up and Page Down (month, with Shift a year), Enter, Space, Escape. Focus is held inside while it is open and returns to the field on close;
  - the week starts on the first day of the language, from the platform's week data (ADR-025); days outside the month are blank; a day that is both chosen and today is drawn as chosen, `aria-current="date"` marks today;
  - the Today link chooses today and closes (to be confirmed by the owner).
- **Without JavaScript:** the server renders the native `select` or `input type="date"`, and the script swaps it for the custom picker on load. The forms keep posting without JavaScript.

### Password

The field has a 44 px icon button inside it, on the right (eye and eye off):
- one fixed `aria-label` ("Show password"), with `aria-pressed` for the state;
- `aria-controls` pointing at the field;
- the right padding of the field leaves room for the button.

## 10. Add-transaction flow

Under Brume the steps keep their content; their chips, tiles, later tone and today mark are those of [section 25](#25-brume-components-and-inner-pages), and money in shows in `positive`. [Section 27](#27-brume-transactions-categories-and-the-add-transaction-flow) draws every step, opens the flow from the top bar as a dialog over a route, and replaces the red minus below with an uncoloured one.

The add-transaction form becomes a three-step flow (`form-proposals.html`, "Retained flow"). A usual expense needs the amount and, if wanted, a label. Everything else has a default: type Expense, date Today, the account used last.

**Step 1, How much?**
- **Type:** segments Out, In, Move, Interest, each with its icon in its colour.
- **Amount:** in `text-display`, centred, with its sign drawn from the type (a red minus for an expense, a green plus for income and interest) and the currency symbol in muted text.
- **Typing:**
  - The amount is a real text field that grows with its content. It can be typed with a keyboard and follows the exact-syntax rule of an amount.
  - A 3 x 4 keypad (1 to 9, comma, 0, delete) with 52 px keys on `surface-sunken` types into the same value.
- **Next:** primary, full width.

**Step 2, What for?**
- **"What was it?"** suggests labels from history as dashed chips. Picking one fills the category through the existing categorization rule, and a polite note says so.
- **Category** is a four-column grid of 76 px chips with an icon and a word. "Later" comes first, in amber: it sends the transaction to the to-categorize queue.
- **Navigation:** Back (secondary) and Next (primary).

**Step 3, Check and save**
- **Recap rows:**
  - two rows of 56 px, separated by hairlines: amount and type, then label and category, each with its disc;
  - "Edit" (a link with `aria-expanded`) opens the editor inside the row; "Done" closes it and returns the focus to "Edit";
  - editing never goes back to an earlier step.
- **When:**
  - chips Today (with the blue ring while not chosen), Yesterday, and "Pick a date";
  - "Pick a date" opens the date picker of section 9, and the chip then shows the chosen date.
- **Account:**
  - account chips;
  - for a transfer, they are replaced by "From" and "To, the account that receives", and the From account is disabled in To.
- **Above the ceiling** (owner, 12 Nov 2026; DOMAIN, deposit ceiling and overflow): when the save of a transfer finds that the amount does not fit under the ceiling of the receiving account, nothing is recorded yet and a step opens in place of the save button.
  - It has a heading ("Above the ceiling"), which takes the focus, and a notice: "Warning: The ceiling of Savings A limits the deposit to €50.00. €150.00 is left to place."
  - "Where does the surplus go?" offers one chip per other account and "Keep it in Current" (the surplus is not moved). The overflow account of the receiving account is chosen first when there is one.
  - Cancel (secondary) closes the step and returns the focus to the save button. The confirming button says what will happen, short enough for one line on a phone: "Move €50.00, the rest to Savings B", or "Move only €50.00 to Savings A".
  - What fits nowhere stays in the source account and is said after saving, next to the form ("€100.00 stays in Current: Savings B is full").
  - The server computes the split, as today: the browser never decides what fits.
- **More details:** a disclosure with the note and the payment mode (Card, Transfer, Direct debit).
- **Save button:** says what will happen: "Add expense of €42.00", the verb of the type plus the formatted amount. A transfer names its destination: "Move €42.00 to Savings A". It checks the amount, then the label, since the step 3 editors can empty them: on a phone, an error takes the user back to its step, with the message and the focus on the field.

**Throughout**
- A three-segment progress bar (4 px, `primary` for steps done, `control` otherwise), hidden from assistive tech.
- "Step 1 of 3" in a polite live region.
- Each step's heading takes the focus when the step opens.

**Wide layout (computer)**
- From 760 px of available width, the same form fits one screen, at most 920 px wide, padding 32: a title "New transaction", then two columns 32 px apart with a `divider` hairline between them.
- **Left column:** "How much?" (type segments and the amount, typed on the keyboard), then "What for?" (label with its suggestions, category grid).
- **Right column:** "Date and account" (When, Account or From and To, More details), then the save button, full width.
- **Removed:** the keypad, the progress bar, "Step 1 of 3", Back and Next, and the recap rows of step 3, since everything is already in view.
- **Saving:** the save button checks the amount, then the label, and moves the focus to the first field in error with its message.
- Reading and tab order follow the columns: amount, label, category, date, account, save.
- **New category:** the last tile of the category grid, in the same shape with a plus disc and the words "New category". It opens the modal with the category form (name, an icon among 20, Add category, Cancel). Each tile of the grid draws the icon of its category in its disc. The icon picker is a grid of five square 44 px chips, ink when chosen, each named for assistive technology. On save the modal closes, the new category is in the grid and chosen. It needs JavaScript.
- **Without JavaScript:** Move, the label suggestions and the date chips need it. Before hydration the form is the expense, income and interest form with the native date input, and it still posts.

## 11. Charts

On Home and Overview, Brume replaces the trajectory chart with the month-end chart of [section 22](#22-brume-the-identity-of-the-redesign): two stacked lanes, no vertical axis, no glow.

### Rules for every chart

- Real data is drawn flat and sharp, never on the blur.
- Every chart has an equivalent data table with the same rows (DOMAIN).
- Series are told apart by tone and by a direct label, never by colour alone. Real and planned values are told apart by the line style (solid and dashed) and by a zone.
- Axes and grid are recessive: hairlines in `divider`, 12 px muted text. The zero line uses `border-control`.
- The vertical axis of a balance always includes zero.
- Charts are drawn at the element's real pixel width (`useElementWidth`), not by scaling a viewBox, so text stays 12 px and phones never scroll sideways.
- Hand-written SVG with `d3-scale` and `d3-shape` only (ADR-012).
- While a chart loads, its skeleton keeps the size of the whole chart as rendered, plot of 280 px included, and its data table keeps its rows (section 8, "Loading"). The headings, the hint and the column headings are shown as they are.

### The trajectory chart

Removed from the app with the Brume Overview (#317): Home and Overview draw the month-end chart of section 22. The geometry module and the tables stay in `src/charts/` for the comparison. The rules below describe the reference implementation, in `react/`:
- `trajectory-geometry.ts`: pure geometry, tested;
- `trajectory-chart.tsx` and `trajectory-chart.module.css`;
- `trajectory-table.tsx`;
- `axis-format.ts`.

| Part | Specification |
| --- | --- |
| Data | The two curves of DOMAIN ("The real chart"): month-end total of the checking accounts and of the savings accounts, in the reference currency, real up to the last complete month, then dated planned items only. No estimate (ADR-011). Values in minor units; labels formatted by the server with `Intl` |
| Without planned items | The whole chart is built, but each planned part shows only when there is something planned to draw: the dashed lines, the planned zone and its labels, the lowest planned balance and the horizon control. The Today rule stays (owner, 12 Nov 2026) |
| Plot | 280 px tall, margins top 28, right 8, bottom 36, left 52; 8 px inner padding |
| Lines | Stroke 2, round joins and caps. First series in `--chart-real` (ink), second in `--color-text-muted`. Solid up to today, dashed `6 5` after; both paths join exactly on today |
| Glow | `drop-shadow(0 0 5px)` of the line's own colour at 40 %, on the data lines only. Owner's request, kept low (see DECISIONS) |
| Markers | None at rest. For the month being read, a round marker on every series (11 px, filled with the series colour, 1.5 px `surface` outline) |
| Series names | At the start of each line, medium, with a 4 px `surface` halo, pushed at least 16 px apart |
| Planned zone | From today to the end on `surface-sunken`, labelled "Up to today" and "Planned ahead"; the labels hide when they do not fit |
| Today | A 1.5 px `--chart-today` rule and a pill on the month axis, sized to its word, `on-accent` text |
| Lowest planned balance | One direct label in medium ink with a halo, kept inside the planned zone |
| Vertical axis | Zero always included, about four integer ticks, compact currency labels (`€12K`, `12 k €`) from `formatAxisAmount` |
| Month axis | Last month placed first, then the first, then a rhythm counted from today; at least 52 px apart; never under the Today pill; first and last labels aligned on the plot edges |
| Tooltip | `bg-text text-surface` (inverted), `rounded-control`, `shadow-overlay`, caption size: the month and its kind ("Real", "Real, today", "Planned, dated"), then one row per series |
| Keyboard | The plot is a focusable group with a label and a hint. Focus starts on today. Arrows move one month, Home and End jump to the ends, Escape hides the reading. A polite live region announces keyboard and click reads, not pointer moves |
| Legend | Real (solid), Planned, dated (dashed), Today (blue), in caption muted text |
| Horizon | A segmented control (3, 6, 12 months ahead); the data table always shows the same months |
| Table | Month (as `<time>`), one column per series, right-aligned, and the kind of each month |

### Several simulations on one chart

Under Brume, the series colours, patterns and estimate band are those of [section 29](#29-brume-simulations-and-comparison).

Built for diagram 1 of the comparison (#240): `SimulationChart` in `src/charts/simulation-chart.tsx`, its table `SimulationTable` in `trajectory-table.tsx`, and the pure parts in `trajectory-geometry.ts` (`buildSimulationGeometry`, `restMarkerMonths`, `placeEndLabels`) and `month-window.ts` (zoom and pan). The month-end chart of Home and Overview (section 22) is a separate component. The measures are those of section 20.

| Rule | As built |
| --- | --- |
| Series | 1 to 4 simulated series after the real months; 0 or 5 throw a `RangeError`, as do values that do not cover the months. One chart per kind of account: the page stacks Checking and Savings |
| Data | `real`: the month ends before today; each simulation: its month ends from today's month to the last. Today's month is shared, and read once, only when every simulation ends it on the same value; otherwise each simulation shows its own, and the real line joins the first one |
| Real months | Drawn once, whatever the number of series, in `--chart-real` with the glow |
| Telling simulations apart | By position only, never by colour: the dash of the line, the round marker shape (at rest and when read) and the name at the end. The line style is not a prop: it follows the order of the series |
| Curves | Monotone (`curveMonotoneX`); each simulation starts on today with the tangent the whole line would have there, so the real line flows into the first simulation without an angle |
| Months | Spread edge to edge on the plot, without the inner padding of the trajectory chart (as the references) |
| Vertical axis | Zero always included, refitted to the months shown, about four integer ticks |
| Table | Every month whatever the zoom; a month every simulation shares is one centred cell across the simulation columns |

## 12. The holographic signature

> Superseded by section 29 (Brume). Kept for history.

Brume replaces it for brand moments with one mist behind the balance; simulations mark an estimate with a dashed outline on blocks and a `control` band after Today on charts, without a visible tag ([section 29](#29-brume-simulations-and-comparison)).

- **What it is:** soft radial fields of sky, aqua, rose and peach over a blue-to-sand base, blurred 28 px, clipped by their container, on a cream ground. The `holo` utility draws it on a `::before` layer and sets the text colour to ink.
- **Use it for:**
  - simulations and scenarios (anything estimated);
  - brand moments: the header, empty states, onboarding.

  A simulation card on the blur carries an "Estimate" tag, a translucent white pill with the word, so the meaning never rests on the colour.
- **Never:**
  - behind a real balance, a transaction or a chart of real data, except the fade of the comparison charts: over the last 64 px before the Today rule, where the blur comes in and the real line is ink (section 20, owner, 29 Nov 2026);
  - as a glow around an element;
  - under any text other than ink (muted grey falls to 2.74:1 on sky).
- **The logo on the blur** is the ink version: stem and half-disc in ink. The colour half-disc disappears into its own colours.

## 13. Logo and app icons

- **Variants** (`logo/`):
  - colour: ink stem, holographic half-disc, on light grounds;
  - colour reverse: white stem, on dark grounds;
  - black, white and mono (blue `#3555f6`): print and single colour.

  The wordmark and the two lockups (horizontal and vertical) come in the same five variants. The wordmark is "demain" in Host Grotesk Medium (weight 560), the text face until Brume (section 22), with the heading tracking (-0.02 em); its outlines are baked into the SVGs.
- **Clear space:** twice the gap of the symbol on every side.
- **Minimum size:** the symbol at 16 px, using the favicon cut below 24 px. The horizontal lockup at 96 px wide.
- **Favicon:** `logo/favicon.svg`, a 16 px cut on whole pixels. The stem turns white in dark mode (the file carries its own media query). It ships as `src/app/icon.svg`.
- **App icons:** colour reverse symbol on a `#090909` tile.
  - **Size and placement:** the symbol is 56 % of the tile height, centred vertically, and 3.125 % of the tile width right of its box centre (16 px at 512). The rounded side reads light, so a box-centred mark looks left; the owner set this by eye.
  - **Reuse:** apply the same proportions to any other tile that holds the symbol.

| File | Size | Shape | Use |
| --- | --- | --- | --- |
| `icons/icon-192.png`, `icons/icon-512.png` | 192, 512 | Tile with a 20 % radius, transparent corners | Manifest, `purpose` any |
| `icons/icon-maskable-512.png` | 512 | Square, opaque; the symbol stays inside the 80 % safe circle (0.380 of the size) | Manifest, `purpose` maskable |
| `icons/apple-touch-icon.png` | 180 | Square, opaque, no alpha | iOS home screen, as `src/app/apple-icon.png` |

The SVG sources are `logo/app-icon.svg` (rounded) and `logo/app-icon-full-bleed.svg` (square). `icons/manifest.ts` declares the name, `standalone` display, the light ground as background and theme colour, and the three manifest icons.

## 14. Voice

1. **Say what is real and what is planned.** "Planned, dated", "Real, today". Never present an estimate as a fact.
2. **Number first, words after.** "€2,480 left this month", not "You have €2,480 left this month".
3. **Plain verbs, no hype.** A button is a verb and an object: "Add transaction", "Import a statement", "Add expense of €42.00". Never "Submit" or "OK".
4. **Neutral about money.** No praise, no blame, no exclamation marks.
5. **Errors say what happened and what to do.** "The statement could not be read: no date column was found. Check that the file is the CSV export of your bank, then import it again."

Interface text is in English in the code and translated through the message files (`messages/en.json`, `messages/fr.json`). Write sentence case everywhere and let CSS uppercase the labels.

## 15. Accessibility checklist

Run through it for every new screen or component (WCAG 2.2 AA):

- [ ] One `<h1>` per page, headings in order, a skip link to the content.
- [ ] Every field has a visible `<label>`. The hint and the error are linked with `aria-describedby`, and an error starts with "Error:".
- [ ] Every interactive element is a native element where one exists (`button`, `a`, `input`, `select`, `dialog`, `details`). ARIA only for the custom pickers, following the APG patterns.
- [ ] Targets of 44 x 44 px or more.
- [ ] The focus ring is visible on every interactive element; the tab order follows the reading order; there is no focus trap except inside an open modal.
- [ ] No information by colour alone: signs, words, icons, line styles.
- [ ] New colour pairs are measured in both themes (4.5:1 text, 3:1 non-text) and added to DECISIONS.md.
- [ ] Every chart has its data table, a keyboard reading and a label.
- [ ] Amounts and dates come from `Intl`, from minor units.
- [ ] Works at 375 px wide with no horizontal page scroll, at 200 % zoom, and in both themes.
- [ ] Forms post without JavaScript; custom controls enhance native ones.
- [ ] A loading state shows shapes only, keeps the final size, sets `aria-busy` with one status message in words, hides its blocks with `aria-hidden`, and never moves the focus.
- [ ] Motion follows [section 6](#motion): tokens only, nothing rendered by the server starts hidden or offset in a `style` attribute, everything instant with `prefers-reduced-motion: reduce`, focus never waits for a motion.

## 16. Migrating the current classes

> Superseded by section 25 (Brume). Kept for history.

With `tailwind.css`, Tailwind's default palette, sizes, weights, radii and shadows no longer exist. Compiling `src/` against it shows 40 classes that stop compiling; replace them as follows.

| Current classes | Replacement |
| --- | --- |
| `border-neutral-500`, `border-neutral-400`, `hover:border-neutral-400` | `border-border-control`, `hover:border-text` |
| `border-neutral-900`, `focus-visible:border-neutral-900` | `border-text` (the focus ring comes from the base layer) |
| `border-neutral-300` | `border-divider` |
| `bg-blue-800 text-white`, `border-blue-800` (buttons) | `bg-primary text-on-primary hover:bg-primary-hover`: the primary action is ink, not blue |
| `bg-white`, `focus:bg-white` | `bg-surface`, `focus:bg-surface` |
| `text-neutral-900`, `focus:text-neutral-900` | `text-text` |
| `text-neutral-700` | `text-text-muted` |
| `text-red-800`, `border-red-800`, `aria-[invalid=true]:border-red-800` | `text-negative`, `border-negative`, `aria-[invalid=true]:border-negative` (with the 2 px invalid border) |
| `bg-red-800` | `bg-danger text-on-danger`, only on the confirm button of a destructive dialog |
| `text-green-800`, `border-green-800` | `text-positive`, `border-positive` |
| `text-blue-900` | `text-accent` if it means today or a link, otherwise `text-text` |
| `backdrop:bg-black/40` | `backdrop:bg-backdrop` |
| `shadow-lg` | `shadow-overlay`, floating layers only |
| `rounded`, `focus:rounded` | `rounded-control` (or `rounded-pill` on buttons) |
| `font-semibold` (69 uses) | `font-medium` |
| `font-normal` | `font-regular` |
| `font-mono` (2 uses) | Still compiles: it sets the text face, whose figures are tabular from the root |
| `text-xs`, `text-sm` | `text-label`, `text-caption` |
| `text-lg`, `text-xl` | `text-title` |
| `text-2xl` | `text-heading` |
| `fill-*`, `stroke-*` of `real-chart.tsx` | Gone with the trajectory chart, whose CSS module reads the tokens |
| `tabular-nums` (18 uses) | Still compiles; not needed, the root sets tabular figures |

`min-h-11`, `min-w-11`, the spacing utilities, flex and grid utilities, `sr-only` and the breakpoints are unchanged.

## 17. Planned items

The screens that manage planned items (DOMAIN, "Planned item and versions"): the list `/planned`, the create form and the edit page (the routes of the last two belong to the issues that build them). They are drawn on `components.html`, in the section "Planned items", one card per screen, wide and on a 375 px phone, with the numbers of this section. DECISIONS.md, "Planned items", records what the owner decided on 19 Nov 2026 and what this pass proposes.

**Rules for every screen**
- **Built from what exists.** Fields, Select, the date picker field, the type segments and choice chips of section 10, Checkbox, Disclosure, Table, notice, dialog and buttons. No new token and no new component: the page title, the group titles and the link in a table are styling of existing elements, and the chip and segment rules of the flow are shared, not copied. The one new composition is the phone list row (below), because five table columns do not fit 343 px.
- **Real values only.** These screens show what the user entered. No blur and no dashed line: the dash and the blur belong to projections (section 1, section 11). The only estimate is the one the user chooses: a rolling average, whose amount is called "Starting estimate" (ADR-011).
- **Amounts are typed without a sign.** The type (Out, In, Move, Interest) gives the sign (section 9, DOMAIN invariant 1). A figure shown after saving carries its sign (`-€650.00`, `+€2,450.00`) and a move carries none.
- **One primary action per screen**, ink. The primary save buttons are 52 px tall, as in section 10, and say a verb and a kind; the secondary saves of a card ("Save details", "Save end date") are 44 px. Red is only on the confirm button of a dialog (section 8).
- **Layout switch.** The pages follow the width of their container, not the viewport (section 6): from 640 px of container the form uses two columns and the list is a table; below, one column and rows. The phone reference is 375 px wide with 16 px gutters, so 343 px of content.
- **Colour.** Ink for what is chosen, red and green only on the type segments and the signed figures, always with the word or the sign. Blue is not used: nothing here means today.
- **Language.** Sentence case. A hint says the rule before the error has to (section 9). An error starts with "Error:" and an alert icon.
- **Page frame.** One `h1` of 28 px (`text-heading`), a back link "Planned items" above it on the form and edit pages (a link of 44 px), and `<title>` unique per page: "Planned items", "New planned item", the name of the item.

**Way in** (owner, 19 Nov 2026)
- A link "Planned items" in the calendar, and an entry in the wide sidebar (section 6, navigation). The phone tab bar keeps its four destinations, so the calendar link is the way in on a phone. Whether the "More" list of `/settings` also lists it is an open point.

### The list

**Wide (container of 640 px and more)**
- **Header:** `h1` "Planned items" on the left and the primary "Add planned item" (44 px) on the right, 24 px above the card.
- **Card:** `surface`, `rounded-card`, padding 24, holding a table (section 8): 48 px rows, hairlines, labels in 12 px uppercase `text-muted`, hover on `surface-sunken`. The caption is visually hidden, since the `h1` already names the table.
- **Columns:** Name, Schedule, Account, Next, Amount (right-aligned, tabular). The order reads as a sentence: what, how often, where, when, how much.
- **Name:** a link in ink, 44 px tall, underlined on hover and with the focus ring. The link is the row's way to the edit page; the row itself is not a target.
- **Schedule, in words:** "Once", "Monthly on day 5", "Monthly on the last day", "Every month", "Every 2 months", "Every quarter", "Every year", "Every week", "Every 3 weeks", followed by ", until 31 Dec 2027" when an end date is set. The business-day rule stays on the edit page. Words come first because a date alone does not say how often.
- **Account:** the account name, or "Current to Savings A" for a move (a word, no arrow icon).
- **Next:** the next occurrence, a date from `Intl`.
- **Amount:** the amount of the next occurrence, signed. A rolling average adds the pill "Average of 3" (6, 12) before the figure, so the word says that the figure follows the previous amounts.
- **Order:** by next date, earliest first.
- **Ended and cancelled:** a disclosure under the table, closed, "Ended and cancelled (2)", 24 px below it. Same columns; the Next cell holds the pill "Ended 31 Oct 2026" or "Cancelled" instead of a date. They are history, so they stay one click away and out of "what is still coming".

**Phone (under 640 px)**
- **Header:** `h1`, then the primary "Add planned item" at full width (44 px), 16 px apart.
- **Card:** padding 16. A list of rows of 64 px at least, with hairlines, each one a single link of the full width of the card (a target at least 64 px tall).
- **Row:** line 1 is the name (medium, ink) with the signed amount on the right (tabular); line 2 is 13 px `text-muted`: schedule, then "Average of 3" when it applies, then the account, then "Next 5 Dec", separated by " · ". It may wrap to a second line, and the row grows with it. 64 px is the 56 px of the recap rows in section 10 plus one 8 px step for the second line.
- **Ended and cancelled:** the same disclosure, with the same rows and the words "Ended" or "Cancelled" in place of the next date.

**Empty state**
- The inner-surface block of section 8, centred, padding 32 x 16: "No planned item yet. Add a bill or an income that comes back, and the calendar will show it ahead." and one secondary action, "Add planned item". Under Brume ([section 25](#25-brume-components-and-inner-pages), "Add dialog" and "Empty state"), the action opens the Add dialog; when no active account exists, the empty state asks for an account first and the header hides its button until an account exists.

### The create form

A card of at most 720 px, padding 24 (16 on a phone), with three groups. Each group has an `h2` of 20 px (`text-title`); groups are 32 px apart and fields 16 px apart. From 640 px of container the fields use two columns 16 px apart, and the fields marked "full" span both.

**Details**
- **Name** (full): text field. Hint "For example Rent or Salary." Required.
- **Type** (full): the four segments Out, In, Move, Interest of section 10, with their icons, under a visible legend "Type". Same component: the user already knows it from adding a transaction.
- **Account** and **Category (optional):** two Selects. Archived accounts are not offered (DOMAIN). Hint under Category: "A matched transaction without a category takes this one." For a move, Account becomes **From** and **To, the account that receives**, and the category goes, as in the add-transaction form. The From account is disabled in To.
- **Why Selects and not chips:** the list of accounts and categories has no fixed length, and a Select keeps the form short (section 9).

**Schedule**
- **First date:** the date picker field of section 9, not the Today and Yesterday chips. A series starts on any day, often ahead; the chips fit a transaction that already happened. Hint: "The first date it can fall on. It does not have to follow the rule below."
- **Repeats:** a Select of seven choices: "Does not repeat", "Monthly on a given day", "Monthly on the last day", "Every N months", "Every quarter", "Every year", "Every N weeks". They are the six `repetition_kind` of DOMAIN and the one-off. A count of occurrences is not drawn: DOMAIN has none, only an end date.
- **Number:** a field that appears only for "Monthly on a given day" (label "Day of the month", 1 to 31, hint "A short month uses its last day."), "Every N months" ("Months between dates") and "Every N weeks" ("Weeks between dates"). Whole numbers only: the exact-syntax rule of section 9 with digits and no separator, in the browser and in the schema.
- **End date (optional):** the date picker field, shown for a repeating item only. Hint: "The last date it can fall on. Leave it empty to go on."
- **If the date falls on a weekend:** a Select, "Keep the date", "Previous business day", "Next business day". Hint: "Saturday and Sunday only, public holidays are not known."

**Amount**
- **Amount mode** (full): two segments, "Fixed amount" and "Rolling average", the segmented control of section 8 with a hint "A rolling average follows the amounts of the previous occurrences. Nothing is estimated unless you choose it."
- **Amount** (fixed) or **Starting estimate** (rolling average): the amount field of section 9, right-aligned, `€` at the end in muted text, `inputmode="decimal"`, hint "Without a sign: the type sets the direction." In rolling mode the hint adds "Used until a previous amount exists."
- **Occurrences averaged:** shown in rolling mode only: three choice chips "3", "6", "12" under the legend, 3 by default. Chips of 44 px, ink when chosen. Only three values exist (DOMAIN), so chips beat a Select.
- **Provision** (full): a Checkbox row of 44 px, "Provision for this period", with the hint "Several transactions can settle it. What is left when the period ends disappears." Ticking it shows **Only transactions whose label contains** (optional), hint "Leave it empty to count every transaction of the same account and category." On "Does not repeat" the box stays, unavailable, with the hint "A provision needs a repetition." under it, linked by `aria-describedby`: a control that is silently disabled tells nothing. No one-off provision exists (owner, 19 Nov 2026).
- **Matching:** a Disclosure (section 8), closed, holding two fields in two columns: **Window, in days** (whole number, 5 by default, hint "A transaction may fall this many days before or after the planned date.") and **Tolerance, in percent** (digits and one comma or point, 2 decimals at most, from 0 to 100, 5 by default, `%` at the end, hint "How far the amount may differ. 0 means the same amount."). Closed, because the defaults suit most items (as "More details" in section 10). The tolerance is stored in basis points: the browser shows percent and the server turns it back, with the same rule on both sides (section 9).

**Save**
- A primary button of 52 px that says the verb and the kind: "Add planned expense", "Add planned income", "Add planned transfer", "Add planned interest". No amount in it: the amount is on the same screen. Pending: "Adding…" with `aria-busy`. The button is left-aligned with the fields on a wide form and full width on a phone.
- **Errors:** the invalid state of section 9 under each field, with "Error:" and the alert icon. On save, the browser checks the form and moves the focus to the first field in error with its message. A failure of the server shows one error line above the button, `role="alert"`.

| Field | Error |
| --- | --- |
| Name | Error: enter a name. |
| Amount | Error: invalid amount "12,": digits missing after the decimal separator. |
| Day, months, weeks | Error: the day is a whole number from 1 to 31. (months and weeks: a whole number, 1 or more) |
| End date | Error: the end date is on or after the first date. |
| Tolerance | Error: the tolerance is between 0 and 100 percent. |
| Provision on a one-off | Error: a provision needs a repetition. Choose how it repeats, or untick the provision. |
| Saving | Error: the planned item could not be saved. Try again. |

The messages and the rules behind them (an end date not before the first date, whole numbers of 1 or more, a tolerance between 0 and 100) are proposed: DOMAIN fixes none of them, and they wait for the owner's check (DECISIONS.md, open question 6). The errors card of `components.html` draws the name, the day, the amount, the tolerance and the saving error; the others follow the same pattern. The provision error is the one a form posted without JavaScript returns, since with JavaScript the box is unavailable on a one-off.

**Without JavaScript:** the Selects and dates are the native `select` and `input type="date"` (section 9); the number, the window and the label filter are always in the form and the server ignores those that do not apply to the chosen repetition and mode; the type and mode segments are native radios. The server checks every rule above and returns the errors with the form.

### The edit page

A column of cards at most 720 px wide, 16 px apart, padding 24 (16 on a phone). The header has a back link, an `h1` with the name, and under it a muted line with the schedule in words and, when it applies, the pill "Cancelled" or "Ended 31 Oct 2026".

**Details** (card)
- **Read-only facts (proposed):** type, account and first date in a definition list (section 8, the `kv` list), 13 px muted terms and ink values, under the hint "Fixed once created". Showing them as text makes the rule visible. DOMAIN does not say whether they can change: it is an open point (DECISIONS.md, open question 5).
- **Editable:** name, category, the provision checkbox with its label filter, and the "Matching" disclosure, with the rules of the create form. One secondary button, "Save details".

**Versions** (card)
- **Table** of the versions, oldest first, as a timeline: From, Repeats, Amount, Mode. From holds the date and, for the version in force, the pill "In effect", and for a later one "Upcoming". Repeats is in words and carries the business-day rule ("Monthly on day 5, next business day"). Mode is "Fixed" or "Average of 3". Under the table a hint: "For a rolling average, the amount is the starting estimate."
- **Scrolling:** the table sits in a region that scrolls sideways when needed (`tabindex="0"`, `role="region"`, an `aria-label` "Versions of Rent"), the only way to keep four columns of words on 343 px.
- **Change from a date:** a Disclosure under the table, "Change from a date". It holds the version fields of the create form (Repeats and its number, the weekend rule, the mode, the amount or starting estimate, the averaged occurrences), filled with the version in force, and a **Change from** date picker field first.
  - **Hint under Repeats:** "Changing how it repeats restarts the series from this date. Changing only the amount keeps the current rhythm." (DOMAIN, decisions of 19 Nov 2026, Q3 and Q5).
  - **Same day (proposed):** when the date is the one of an existing version, a notice of section 8 appears under the date, `role="status"`: "Warning: this replaces the version of 5 Sep 2026. Its values are lost." The primary button then says "Replace the version of 5 Sep 2026"; otherwise "Change from 15 Dec 2026". The notice carries a word, so the amber is not alone. DOMAIN does not say what a second version on the same day does. Replacing keeps one version per day, and on the first version it keeps the date of the first date, as DOMAIN Q5 asks. The owner confirms it (DECISIONS.md, "Planned items").
  - Matching and provision are not here: they belong to the item, not to a version.

**End date** (card, repeating items only)
- A date picker field "End date" with the hint "The last date it can fall on. Leave it empty to go on." and a secondary "Save end date". It is a card of its own because it changes the item, not a version.

**Stop or remove** (card)
- Two rows of one sentence and one secondary button, 16 px apart, with a hairline between them. Neither button is red: red is for the confirmation.
- **Cancel this planned item:** "Nothing more is planned from today. Occurrences already settled keep their transactions." (DOMAIN, Q4). On an item already cancelled the sentence "This planned item is cancelled." takes its place.
- **Delete:** "Deletes the planned item and its versions. No transaction changes." with the button "Delete". It exists only when no transaction is linked (owner, 19 Nov 2026): otherwise there is no button, and the sentence reads "This planned item cannot be deleted: 10 transactions are linked to it. Cancel it instead."
- **A cancelled item (proposed):** the header shows the pill "Cancelled" next to the schedule. Details stay editable (name, category), the versions table stays as a record, and "Change from a date" and "End date" are not offered, since nothing is planned after today. DOMAIN says only that a cancelled item produces nothing after today (Q4); the rest is an open point (DECISIONS.md, open question 8).
- **Both open the native dialog** (section 8): a title with the name ("Cancel Rent?", "Delete Rent?"), one sentence, "Keep it" (secondary, takes the focus first) and the red confirm button, "Cancel this planned item" or "Delete", on the right. The dismiss button never says "Cancel", so the two meanings never meet. Escape closes.

**Without JavaScript:** the disclosures are native `details`; the dialogs are native `dialog` opened by a script, and without it the two buttons post to a confirmation page with the same sentences.

### Measures

| Element | Wide | Phone |
| --- | --- | --- |
| Page gutter, content | 32 px, column of 720 px at most | 16 px, 343 px |
| Card padding | 24 | 16 |
| Gap between cards, groups, fields | 16, 32, 16 | 16, 32, 16 |
| List row | 48 px (table) | 64 px at least (link) |
| Field, Select, date field | 48 px | 48 px |
| Segment, chip, checkbox row, button, back link | 44 px | 44 px |
| Save button | 52 px, left-aligned | 52 px, full width |
| Columns in a form | 2, from 640 px of container | 1 |
| Text | `h1` 28, group title 20, body 15, hint 13, labels 12 | same |

### Checks
- **Contrast:** no new colour pair. Every pair used (hints and captions on `surface`, the pills on `control`, the signed figures on `surface` and on the hovered row, the notice, the error text, the destructive button) is in the table of `components.html`, in both themes.
- **Keyboard:** reading order is top to bottom, left to right; each Select and date picker follows section 9; the disclosures, the segments, the chips and the checkbox are native inputs; the focus returns to the button that opened a dialog.
- **Nothing by colour alone:** the sign, the word of a pill, "Error:", "Warning:", and the icon of each type.

**As built** (#327, 22 Dec 2026): `/planned` and `/planned/[id]/edit` use the template and components of [section 25](#25-brume-components-and-inner-pages), which wins over the frame, measures and colours above. Both pages take the default width (960 px), since each holds a table. The list keeps the columns Name, Type, Schedule, Account, Amount and Actions in a `DataTable` that stacks under 560 px, in place of the phone list row; the edit link is a round row action. The create form opens in an Add dialog ([section 25](#25-brume-components-and-inner-pages), "Add dialog") from the title row or the empty state, without group titles; when no active account exists, the empty state offers "Add an account" first. `PlannedAmount` writes every amount: uncoloured, + or − for a direction, no sign for a transfer. "In effect" and "Upcoming" are neutral pills, "Cancelled" is muted. The edit page has one primary button, "Save the change"; the other saves, Cancel and Delete are secondary. Field ids come from `useId`, since a page left behind stays in the document.

## 18. Calendar

**Brume.** [Section 26](#26-brume-calendar-to-pay-and-link) draws these screens in Brume (B03, #304, awaiting the owner's approval). The layouts, behaviour, copy, grid roles and keyboard model below stay, and so do the measures that section 26 does not restate; the look, the today mark, the phone glyph for below zero and the category dots of the wide cell come from section 26.

The month grid, the monthly line view, the actions on one occurrence, the "To pay" page, the "Link a transaction" page, the navigation entries they need, and the phone layout of all of them (issue #177, DOMAIN "Occurrence status", "Occurrence override", "The real chart", "Deposit ceiling and overflow"). They are drawn on `components.html`, in the section "Calendar", one card per screen, wide and on a 375 px phone, light and dark. DECISIONS.md, "Calendar", records who decided each point. The owner approved the rendered references on `components.html` on 24 Nov 2026: every value that DECISIONS.md still marks "Proposed" is accepted as rendered (approved as rendered on 24 Nov 2026). The "Link a transaction" page was designed after that approval and approved as drawn on 25 Nov 2026, with the scope and filters below (issue #178).

**Rules for every screen**
- **Built from what exists.** Select, the date picker field and its grid pattern, the exact-syntax amount field, Table, Pill, buttons, the native dialog, the segmented control and the count badge (sections 8 and 9). The new compositions are the day cell, its compact phone form, the view switch (two links in the track of a segmented control), the stacked line list, the card of the "To pay" page, the markup of the count badge, and the list and filters of the "Link a transaction" page. No new token.
- **Real values only, no estimation (ADR-011).** The balance of a day is computed from real transactions and dated planned items, nothing else. No figure on these screens is called an average or an estimate. An occurrence of a rolling-average item carries the pill "Average of 3" (6, 12) before its amount, as in section 17, because the user chose that rule.
- **Real and planned are told apart without colour.** Three signals, always together:

  | | Real | Planned |
  | --- | --- | --- |
  | Word | "Real" | "Planned" |
  | Text | `text-text` | `text-text-muted` |
  | Mark | Solid dot (6 px, `bg-text`) | Dashed hairline: a 12 px dash on a cell or a count, a `border-dashed` top border on a row (the dashed segment of section 11) and, on a phone cell, a hollow ring (6 px, 1.5 px `border-text-muted`) |

  The dash and the muted text mean "not real yet" here as in the chart; the word is what carries the meaning.
- **Statuses are words in a pill** (DOMAIN): Planned, Partial, Confirmed, Overdue, Cancelled. A pill is never a button (section 8). Colour (owner, 24 Nov 2026): every status is neutral (`bg-control text-text`) except **Overdue**, which stays the warning pill (`bg-warning-tint text-warning`) with its word. Amber therefore means "needs attention" on these screens (an overdue occurrence, the unplaced surplus, the ceiling line) and is no longer only the colour of the to-categorize queue; section 4 should say so when its colour rules are next edited (DECISIONS.md, open question 10). The count badge never uses it.
- **Money amounts** come from `Intl` from minor units (section 5), signed (`-€650.00`, `+€2,450.00`; a move carries no sign), regular weight, tabular. Real amounts are ink and planned amounts muted: green and red are not used on these screens, the sign says the direction. The one red is the words "Below zero" (money below zero is "negative" text, section 4). A currency other than the reference one is shown in its own symbol.
- **Dates** come from `Intl`: "Sat 21 Nov 2026" in headings, "Sat 21 Nov" in lists.
- **Layout switches follow the width of the page column (`main`), as in section 17**, not the viewport: the wide navigation switches on the app frame (section 6, 900 px), so a page in a 1280 px frame has about 1016 px, and one in a 900 px frame about 636 px. Header: wide from 640. Grid: wide from **744** (7 cells of 96 px, 6 gaps of 4 px and 48 px of card padding make 744 px; the frozen figure of 640 cannot hold 96 px cells). Lines: table from **880**, stacked list below. Form fields: two columns from 640 (section 17). To pay card: four columns from **768**, since the button column is 192 px so that "Mark as transferred" fits and the cards stay aligned. Link page: table from **640**, filters in one column under 768.
- **Targets, focus, text.** Every control is 44 x 44 px or more, the focus ring is the base 2 px `focus` outline with a 2 px offset, no text is under 12 px (`text-label`), nothing scrolls sideways at 375 px.
- **Page frame.** One `h1` of 28 px (`text-heading`) per page: "Calendar" (grid and lines), "To pay" and "Link a transaction". `<title>`: "Calendar, November 2026" (grid), "Calendar lines, November 2026", "To pay", "Link a transaction". Skip link and landmarks as in section 15.
- **Colour.** Ink for what is chosen and what is real. Blue is today only: the ring, the day number and the word "Today" of the grid and its details (section 4).

### Month header

Shared by the grid and the lines.

**Wide (container 640 px and more)**
- **Row 1:** `h1` "Calendar" on the left, and on the right two links side by side (`btn link`, 44 px, 4 px apart, wrapping when the line is full): "To pay (3)" and "Planned items" (the way in of section 17). The count of "To pay" is the number of occurrences in its "Due" section; its accessible name says it in words, `aria-label="To pay, 3 due"`, which starts with the visible text. The link is on every width, so a page column without the sidebar (under 900 px of app frame) still has the count (owner, 24 Nov 2026). `mb-6`.
- **Row 2:** one flex row, `gap-4`, wrapping, `items-end`:
  - **Month navigator:** previous icon button (44 px circle, `hover:bg-control`, `aria-label="Previous month, October 2026"`), the month name in an `h2` of 20 px (`text-title`, medium, `min-w-40` = 160 px, centred, `aria-live="polite"` so a change is announced), next icon button (`aria-label="Next month, December 2026"`). The icon is the `CaretDown` of the date picker head, turned 90 degrees (previous) and minus 90 (next), `aria-hidden`. Both buttons change the month shown and keep the view and the account.
  - **View switch** (`nav aria-label="Calendar view"`): two links "Grid" and "Lines" in the track of the segmented control (`rounded-pill bg-control p-[3px] gap-0.5`), 44 px items, `min-w-22` (88 px), `text-body font-medium`. The current one is ink (`bg-primary text-on-primary`) with `aria-current="page"`, the other `text-text-muted`, hover `text-text`. They are links (they change the URL), not radios, so they keep the look of section 8 and not its markup.
  - **Account selector** (`ml-auto`, 280 px): the Select of section 9. Label "Daily balance" (`text-caption font-medium`), hint "Real transactions and dated planned items only." (`text-caption text-text-muted`, `aria-describedby`), a 48 px control. Options: "Checking accounts, EUR" first and default (the active checking accounts in the reference currency, summed; owner, #172 Q1, 19 Nov 2026), then one option per account in its own currency ("Current, EUR", "Savings A, EUR", "Travel card, USD"). Without JavaScript it is the native select in a GET form with a secondary "Show" button.
- `mb-4` under the row.

**Phone (under 640 px)**
- Row 1: the `h1` and the two links, `gap-3`, the links wrapping under the title when 343 px is not enough.
- Navigator full width: previous at the left edge, next at the right edge, the month name centred between.
- View switch full width, two equal segments (`grid grid-cols-2`).
- Select full width (343 px), under the switch. Rows are 12 px apart.

### Month grid

**Structure.** A card (`bg-surface rounded-card`, padding 24 wide, 0 on the sides and 12 above and below on a phone) holding one `role="grid"` named by the month (`aria-label="November 2026"`): a header row of seven `role="columnheader"` and five or six `role="row"` of seven `role="gridcell"`. The week starts on the first day of the language (week data, ADR-025; the reference draws Monday first). Days outside the month are empty cells (no border, no content, not focusable). The weekday labels are `text-label` uppercase muted, the short name visible and the full name in `aria-label` ("Mon", "Monday"), 32 px tall.

**Wide cell (container 744 px and more)**
- **Box:** `min-w-24` (96 px) by `min-h-26` (104 px), `p-2` (8 px), `rounded-control`, `bg-surface`, a 1 px `divider` border, 4 px gap between cells (`gap-1`). The cell grows with its content and the whole row follows. The gap is 4 px so that the focus outline, 2 px wide and 2 px away, fills it exactly.
- **Content, top to bottom:**
  1. A line with the day number on the left (`text-caption font-medium`, tabular) and, on a today cell, the word "Today" on the right (`text-caption font-medium text-accent`).
  2. The end-of-day balance, right-aligned (`text-caption`, tabular, ink, signed: `€1,240.00`, `-€85.00`).
  3. When the balance is below zero, the words "Below zero" under it (`text-caption font-medium text-negative`, right-aligned). The sign alone is not enough.
  4. When a planned transfer leaves a surplus that fits nowhere, "Unplaced surplus" (`text-caption font-medium text-warning`, wrapping on two lines when the cell is narrow). The figure and the accounts are in the details (DOMAIN, deposit ceiling and overflow).
  5. At the bottom (`mt-auto`), the counts in words, one per line, only those above zero: "2 real" in ink, then "1 planned" in muted text preceded by the 12 px dashed mark (`inline-block w-3 border-t-[1.5px] border-dashed border-text-muted`, `aria-hidden`, 6 px before the text).
- **States:**

  | State | Treatment |
  | --- | --- |
  | Rest | As above |
  | Hover | `bg-surface-sunken`; cell colours do not change |
  | Today | A 1.5 px `accent` inner ring (`shadow-[inset_0_0_0_1.5px_var(--color-accent)]`, section 9), the day number in `text-accent` medium, the word "Today". `aria-current="date"` |
  | Selected | `bg-primary text-on-primary`, no hover. **Every element in it turns `on-primary`**: the number, the balance, the counts, the words "Below zero", "Unplaced surplus" and "Today", the dashed mark. The words carry the meaning, since red, amber and muted fail on the ink fill (3.65:1 and 2.67:1 for red) |
  | Selected and today | Drawn selected (ink fill, no ring), `aria-current="date"` still on the cell, the word "Today" still in it and in its name (as the date picker, ADR-025) |
  | Focus | The base outline (2 px `focus`, 2 px offset) on the cell, above its neighbours (`focus-visible:z-10`) |

**Compact cell (phone, container under 744 px)**
- **Box:** 49 x 56 px (343 px of content in seven columns), no gap, no border, `rounded-control`, `p-1` (4) on the sides and `pt-2` (8) above. Never narrower than 44 px, never scrolling sideways.
- **Content:** the day number (`text-caption font-medium`, centred, tabular), 4 px under it a row of at most three glyphs 3 px apart:
  - a solid dot, 6 px, `bg-text`: there are real entries;
  - a hollow ring, 6 px, 1.5 px `border-text-muted`: there are planned entries;
  - a short bar, 12 x 3 px, `rounded-pill bg-negative`: the balance is below zero.

  In the selected cell the glyphs are `on-primary` (the bar too). Glyphs are `aria-hidden` and always repeated in words (legend, name, details).
- **Today:** the same 1.5 px `accent` ring on the cell and the accent day number. The hollow ring glyph is another thing, 6 px inside the cell. The word "Today" is not drawn (there is no room): it is in the name and in the details heading. Hover does not exist on a touch screen; the selected cell is `bg-primary`.
- **Legend:** one line of `text-caption text-text-muted` above the weekday row, linked to the grid by `aria-describedby`: "Solid dot: real entries. Hollow ring: planned entries. Bar: below zero." (it sits above and not between the weekday row and the days because a paragraph inside a `grid` is not valid). It wraps on two lines at 343 px.
- **All the content lives in the details panel** (below), the main reading surface on a phone: the balance, the counts, "Below zero" and the unplaced surplus are not drawn in the cell.

**Name of a gridcell.** Visible content is hidden from the name by an `aria-label` that says everything, the figure formatted by `Intl` with the currency code (`currencyDisplay: "code"`), never by hand:

`{day} {month}[, today], end-of-day balance {amount}[, {n} real][, {n} planned][, no entries][, below zero][, unplaced surplus]`

Example, a negative balance: "21 November, today, end-of-day balance -85.00 EUR, 2 real, 1 planned, below zero, unplaced surplus". A day without entries says "no entries".

**Keyboard** (the model of the date picker, ADR-025). One tab stop: the grid is entered on one day (the selected day, else today, else the first of the month) with `tabindex="0"` (roving tabindex, every other cell `-1`), and Tab leaves it for the details panel.

| Key | Effect |
| --- | --- |
| Left, Right | A day before, a day after |
| Up, Down | A week before, a week after |
| Home, End | First and last day of the week |
| Page Up, Page Down | A month before, after (the day is kept or clamped to the last day of a shorter month); with Shift a year |
| Enter, Space | Select the day: the details panel shows it, the cell is `aria-selected="true"` and drawn selected |

Moving does not select, and a key that would leave the month stops on the first or last day of the month shown (the focus is clamped, the month is changed with the arrows of the header; the owner confirms this, the alternative being to change the month shown). The date arithmetic is `addDays` and `addMonths` of the date picker. There is no Escape: nothing opens.

**Day details** (under the grid, `mt-4`)
- **Card:** `bg-surface rounded-card`, padding 24 (16 on a phone), a `region` named by its heading. Reading order: heading, balance, entries.
- **Heading:** an `h3` of 20 px (`text-title`) with the date, "Sat 21 Nov 2026", and for today the word "Today" 8 px after it in `text-accent font-medium`. The heading line is a polite live region, so selecting a day is announced.
- **Balance:** the end-of-day balance first, in `text-amount` (36 px, regular, tabular), the words "End-of-day balance" under it in `text-label` uppercase muted. When below zero, "Below zero" in `text-body font-medium text-negative` follows the figure. An unplaced surplus adds the line "Unplaced surplus: €100.00 stays in Current, Savings B is full." (`text-caption text-warning`, the words of section 10). These lines are on phone and wide alike.
- **Entries:** the counts in words ("2 real, 1 planned") are the caption of the entries table (the heading of the list on a phone), so that its region is not named like the card; the entries follow. A day without entries says "No entries on this day." in muted text.
- **Entry, wide:** a grid of five columns, `grid-cols-[72px_minmax(0,1fr)_96px_112px_auto] gap-4 items-center`, `min-h-14` (56 px), a hairline above (`divider` for a real entry, 1 px `border-dashed border-border-control` for a planned one):
  1. The kind word, "Real" or "Planned" (`text-caption font-medium`, ink or muted);
  2. The description (`text-body font-medium`, ink or muted) over the account (`text-caption text-text-muted`); under them, for a planned income above a ceiling, the ceiling line (below);
  3. The status pill (a real transaction linked to an occurrence says "Confirmed"; an unlinked real transaction has no pill);
  4. The signed amount, right-aligned, tabular, preceded by "Average of 3" where it applies;
  5. The actions (section "Actions on an occurrence"), `gap-2`, only for the statuses that have them.
- **Entry, phone:** a stack, 12 px padding above and below and the same hairline: line 1 the description (medium) and the amount on the right; line 2 `text-caption`, the kind word, the account and the pill, wrapping; line 3 the actions, wrapping, each 44 px high.
- **Ceiling line:** a planned income above the ceiling of its account shows "Exceeds the declared ceiling of Savings A" under its description: `WarningCircle` icon (16 px, `aria-hidden`) and `text-caption text-warning`, the words being the signal (DOMAIN: an income is accepted with a warning, not routed).

### Monthly line view

The same header, then one card (`bg-surface rounded-card p-6`, `p-4` on a phone).

**Table (container 880 px and more)** (section 8, Table)
- **Caption** "November 2026" (medium), visible. Header cells in `text-label` uppercase muted, bottom-aligned, wrapping.
- **Columns, left to right:**

  | Column | Width | Content |
  | --- | --- | --- |
  | Date | 96 px | "Sat 21 Nov", on every row |
  | Description | flexible, 160 px at least | Medium, ink or muted. Under it the ceiling line, when it applies |
  | Account | 128 px | The account, "Current to Savings A" for a move |
  | Kind | 72 px | "Real" or "Planned", as a word |
  | Status | 104 px | The pill, for an occurrence or a linked transaction |
  | Amount | 104 px | Signed, right-aligned, tabular |
  | Balance at end of day | 144 px | Right-aligned, **on the last row of each day only**, with "Below zero" under it when negative (`text-caption font-medium text-negative`). The header says "Balance at end of day" in two lines |

- **Rows:** 48 px (more with the ceiling line), a `divider` hairline above, hover `bg-surface-sunken`, cells `px-3`, one day after another in date order. A real row is `text-text`; a planned row is `text-text-muted` with a 1 px `border-dashed border-border-control` top border instead of the `divider` one, and its Kind cell says "Planned". Money below zero shows its balance in ink with the word, never the colour alone.
- **Cancelled row:** muted text, the description struck through (`line-through`), and the pill "Cancelled". The strike is decoration: the pill is the status. Its only action is "Restore".
- **Action row:** under every occurrence that has actions, a row of its own (`td colspan="7"`, `pb-3`, no top border), the buttons right-aligned (`flex justify-end gap-2`, 44 px high). Seven columns have no room for three buttons, and a menu would be a new component. Rows that have none have no second row.

**Stacked list (container under 880 px, the phone)**
- A `ul` inside the card, each entry a `li` with 12 px padding above and below and the hairline (dashed for a planned one):
  1. Date (`text-caption text-text-muted`, 72 px wide) and description (medium) side by side, wrapping;
  2. The kind word, the pill and the amount (right-aligned) on one line, `gap-2`; the account (caption muted) under it;
  3. For the last entry of a day: "Balance after the day: €1,240.00" (`text-caption text-text-muted`, the figure ink), and "Below zero" next to it in `text-negative font-medium` when it applies;
  4. The actions, wrapping, each 44 px high.
- The list is a real list; the caption becomes an `h2`.

### Actions on an occurrence

| Status | Actions |
| --- | --- |
| Planned, Partial, Overdue | The button of the type (below), "Link a transaction", "Change" |
| Confirmed | None (a settled occurrence has no "Change": it must be unlinked first, #174 Q1, 19 Nov 2026) |
| Cancelled | "Restore" only |

- **Buttons:** secondary (`bg-control text-text`), 44 px, in lists and rows. The primary is for the one main action of a screen, and no screen of this section has one. Each one has a name that starts with its visible words and adds what it acts on, since several share a page: `aria-label="Mark as paid, Rent, 5 Nov 2026"`, "Link a transaction, Rent, 5 Nov 2026", "Change, Rent, 5 Nov 2026", "Restore, Rent, 5 Nov 2026".
- **The label follows the type** (owner, 24 Nov 2026): "Mark as paid" for an expense, "Mark as received" for an income, "Mark as transferred" for a transfer. It applies to the day details, the line view and its stacked list, To pay, the accessible names, the pending label and the toast. Interests are not planned items, so they have no button. Expenses, incomes and planned transfers are all listed on "To pay".
- **Mark as paid, received or transferred** records a transaction with the planned date and amount of the occurrence (the remaining amount of a partial one) and links it. The "To pay" page is where date and amount are corrected first. Pending: "Marking as paid…", "Marking as received…" or "Marking as transferred…", `aria-busy="true"`. A success toast (section 8) says "Success. Rent marked as paid.", "Success. Salary marked as received." or "Success. Savings transfer marked as transferred." and the row becomes Confirmed. A planned transfer follows the manual transfer flow, with the split shown before recording (#178 Q1, 19 Nov 2026); that step is the existing one of section 10 and is not redrawn here.
- **Link a transaction** opens a page of its own (owner, 24 Nov 2026), designed under "Link a transaction page" below.
- **Restore** removes the override at once, with no dialog (pending "Restoring…", toast "Success. Rent is back on its planned date." for a move, "Success. Rent is planned again." for a skip).

**The dialog "Change this occurrence"** (the native dialog of section 8)
- **Box:** `rounded-card bg-surface shadow-overlay p-6`, at most 420 px (343 px less than the viewport minus 32 on a phone), `bg-backdrop` backdrop, in the top layer. Title `h3` `text-title`: "Change this occurrence". Under it, one line of `text-caption text-text-muted` that names the occurrence: "Rent, planned for 5 Nov 2026".
- **Choice:** a fieldset with the visible legend "What to do" (`text-caption font-medium`) and a three-segment control, full width (`grid grid-cols-3`), native radios, "Move", "Change", "Skip", "Move" chosen first, 44 px segments, ink when chosen (section 8).
- **Fields**, shown for Move and Change and hidden for Skip: "Date" (the date picker field, prefilled with the date in force) and "Amount" (the exact-syntax amount field of section 9, right-aligned, the currency at the end, `inputmode="decimal"`, hint "Without a sign: the type sets the direction.", prefilled with the amount in force). The same errors as section 17 ("Error: invalid amount …", "Error: enter a date.").
- **Note**, always visible, `text-caption text-text-muted`: "Only this occurrence changes. The planned item and its other occurrences stay as they are." For Skip it adds "This occurrence will show as Cancelled."
- **Footer:** `mt-6`, right-aligned, `gap-2`: Cancel (secondary, **takes the focus first**), then Save (primary, ink). For an occurrence that already has an override, a link button "Restore" (`btn link`, `aria-label="Restore, back to the rule of the planned item"`) sits on the left (`mr-auto`) and restores it without saving. A server failure is one line above the footer, `role="alert"`: "Error: the occurrence could not be changed. Try again."
- Escape closes. The focus returns to the button that opened it. Success closes, with a toast ("Success. Rent moved to 8 Nov 2026.", "Success. Rent changed to €680.00.", "Success. Rent skipped.").

### To pay page

**Page** (`/planned/due`). `h1` "To pay" (`text-heading`). Under it one line (`text-body text-text-muted`, 8 px below): "Occurrences that are due. Check the date and the amount, then mark each one as paid, received or transferred." Then sections 32 px apart, each an `h2` of 20 px (`text-title`):
- **"Due"**: the unsettled, non-cancelled occurrences whose effective date is today or earlier (planned ones still in their matching window, partial ones and overdue ones), oldest first (owner, 25 Nov 2026).
- **"Due in the next 7 days"**: the following ones, in date order.

A section with nothing in it is not drawn. When both are empty, the inner-surface block of section 8 (`bg-surface-sunken rounded-control`, centred, padding 32 x 16, muted) says "Nothing to pay." and has no action.

**Item, wide (container 768 px and more)**
- **Card:** `bg-surface rounded-card p-4`, 12 px between cards, one grid, `grid-cols-[minmax(0,1fr)_176px_160px_192px] gap-4 items-end`. The last column is fixed so that the fields of every card line up whatever the label of the button:
  1. **What:** the description (`text-body font-medium`), the status pill beside it (Planned, Partial or Overdue), and under them `text-caption text-text-muted` the account and "Due Thu 5 Nov 2026";
  2. **Date:** the date picker field of section 9, 48 px, label "Date", prefilled with the planned date (the override date when there is one);
  3. **Amount:** the exact-syntax amount field, 48 px, right-aligned, the currency at the end, label "Amount" ("Remaining amount" for a partial occurrence, prefilled with what remains), prefilled with the planned amount, without a sign;
  4. **Button:** "Mark as paid", "Mark as received" or "Mark as transferred" by type, secondary, 44 px, filling its 192 px column, aligned with the bottom of the fields.
- **Names.** The visible labels stay short; each carries the item in a visually hidden suffix: "Date of Rent, due 5 Nov 2026", "Amount of Rent, due 5 Nov 2026", and the button `aria-label="Mark as paid, Rent, due 5 Nov 2026"` ("Mark as received, Salary, due 28 Nov 2026", "Mark as transferred, Savings transfer, due 21 Nov 2026").
- **After a click:** the transaction is created with the date and the amount in the fields. The card leaves, a toast says "Success. Rent marked as paid.", and the focus goes to the next card's button, or to the `h1` when none is left. Pending: "Marking as paid…". An error in a field uses the invalid state (section 9) and keeps the card.
- **All three types are listed** (owner, 24 Nov 2026): an expense, an income and a planned transfer, each with the button of its type; the card is the same. The reference shows one of each, and the sidebar badge and the header link count the "Due" section (3: Water bill, Internet and the Savings transfer of today).

**Item, phone (under 640 px)**
- A stacked card, `p-4`, 12 px between cards: line 1 the description (medium) and the pill; line 2 the account and the due date (caption muted); then Date and Amount, **full width** and 16 px apart; then the button of its type at **full width, 44 px** high.

### Link a transaction page

Opened by the button "Link a transaction" of an occurrence (owner, 24 Nov 2026: a page of its own, not a dialog), on `/planned/link?item=<id>&date=<nominal date>` with `back=grid` or `back=lines` for the way back. Drawn on `components.html`, section "Calendar: link a transaction", wide and phone, light and dark, plus the empty state on a phone. **Approved** as drawn by the owner on 25 Nov 2026 (issue #178), without the account select: the list is limited to the occurrence's own account. A planned transfer has no "Link a transaction" button, since a transfer is never linked by hand.

**Rules.** Only unlinked transactions are listed, since a transaction settles at most one occurrence (DOMAIN invariant 5), and only those of the occurrence's own account with the sign of what it expects; the server refuses any other account (owner, 25 Nov 2026). Built from the existing Select, the date picker field, Table, Pill and the secondary button. No new token.

**Page**, top to bottom (the page column is `cl-main`, as the other pages):
1. **Back link**: "Back to the calendar" (the grid or the line view the user came from, in the month of the occurrence), a `btn link` of 44 px with the caret of the date picker turned 90 degrees, `aria-hidden`. It comes first in the reading order, so that a keyboard or touch user does not cross a long list to leave.
2. **`h1`** "Link a transaction" (`text-heading`).
3. **The occurrence** (`mt-4`): a box `bg-surface rounded-card p-4` with a 1 px dashed `border-control` border, the mark of a planned thing (section 18, rules). Left: the description (`text-body font-medium`) with its status pill beside it (Planned, Partial or Overdue), and under it `text-caption text-text-muted` the account and "Planned for Fri 20 Nov 2026". Right, muted and tabular: the word "Planned" (`text-caption font-medium`) and the planned amount, signed ("-€29.90"; the remaining amount for a Partial one). It wraps under the left part on a phone.
4. **Filters** (`mt-6`, a GET `form` with `role="search"` named "Filter the transactions"): three labelled fields, 48 px, each with its visible label, and a secondary "Show" button that applies them.

   | Field | Control | Default |
   | --- | --- | --- |
   | Search | The text field of section 9, placeholder "Description" | Empty |
   | From | The date picker field | The start of the matching window of the item around the occurrence (the start of the period of a provision) |
   | To | The date picker field | The end of that window (the end of the period) |

   The user can widen the range, or clear a bound to list everything on that side (owner, 25 Nov 2026). Wide from 768 px of page column: one row, `grid-cols-[minmax(0,1fr)_176px_176px_auto] gap-4 items-end`. Under 768 px: one column, every field and the button at full width, 16 px apart.
5. **Count line** (`mt-6 mb-3`, `text-caption text-text-muted`, `role="status"` so a change is announced): "12 transactions" ("1 transaction", "0 transactions").
6. **The list**, in a card (`bg-surface rounded-card`, `p-6`, `p-4` on a phone). From 640 px of page column a Table (section 8) with a visually hidden caption "Unlinked transactions of Current, in EUR" (the currency code): Date ("21 Nov 2026"), Description, Account, Amount (signed, right-aligned, tabular) and a last column whose header is the visually hidden word "Action", holding the secondary button "Link" (44 px). Rows are 48 px at least, `divider` hairlines, hover `bg-surface-sunken`. These are real transactions: ink text, no dashed mark.
   Under 640 px a stacked list: line 1 the date (`text-caption text-text-muted`, 72 px) the description (medium) and the amount on the right; line 2 the account (`text-caption text-text-muted`); line 3 the "Link" button at full width, 44 px. 12 px between entries, a `divider` hairline above each.
7. **Empty state**: when nothing matches, the count line says "0 transactions" and the inner-surface block of section 8 (`bg-surface-sunken rounded-control`, centred, padding 32 x 16, muted) says "No unlinked transaction matches." and has no action.

**Names.** The button reads "Link" and is named `aria-label="Link, Pharmacy, 21 Nov 2026, -€18.50, to Internet due 20 Nov 2026"` (it starts with its visible word). The page `<title>` is "Link a transaction".

**After a click**: pending "Linking…" with `aria-busy="true"`; the link is recorded, the user returns to the calendar and a toast (section 8) says "Success. Pharmacy linked to Internet." and the occurrence is Confirmed. A failure is one line above the list, `role="alert"`: "Error: the transaction could not be linked. Try again."

**Focus and keyboard.** Reading order is back link, `h1`, occurrence, filters, count, list. Every control takes the base 2 px `focus` outline with a 2 px offset. The filters follow section 9 (Select and date picker keyboard models). The count line is announced when a filter changes the list.

### Navigation

Brume replaces the sidebar and the tab bar with one capsule; To pay leaves the navigation for a shortcut of the balance on Home and Overview ([section 22](#22-brume-the-identity-of-the-redesign), "Navigation"). The More list below stands.

**Decided by the owner.** The lists below come from the owner's answers on GitHub: issue #173, comment "Owner answers (19 Nov 2026)", Q1 (sidebar, tab bar, Transactions in the More list, a link to `/planned` in the calendar header), and issue #178, item 4 of its body (the sidebar entry of To pay with a count badge and a row in the More list); the due count on a phone was answered on 24 Nov 2026 (DECISIONS.md, open question 9). Section 6 and the ROADMAP row "Phone layout details" were updated when #173 landed, and again when Simulations joined the navigation (#244, section 19, "Way in").

**Wide sidebar** (container 900 px and more; 208 px column, items as section 6: 44 px, `px-3`, `gap-2.5`, icon and label, the current one raised on `surface` with `aria-current="page"`). Order:

| Entry | Icon | Note |
| --- | --- | --- |
| Overview | `ChartLine` | |
| Calendar | `CalendarBlank` | |
| Transactions | `ArrowsDownUp` | |
| Accounts | `Wallet` | |
| Imports | `TrayArrowDown` | |
| Planned | `Repeat` (new, section 7) | The way in of section 17, now also from the sidebar |
| Simulations | `ArrowsSplit` | Added in #244 (section 19, "Way in") |
| To pay | `Receipt` (new, section 7) | With a count badge: the number of occurrences in "Due" |
| To categorize | `Tray` | Kept from section 6, with its count (the issue's list omits it; placed at the end of the queues, approved as rendered on 24 Nov 2026) |

Settings stays at the foot (`GearSix`).

**Count badge** (section 8, "text on control"; the markup it was missing): `inline-flex items-center justify-center ml-auto min-w-6 rounded-pill bg-control px-2 py-0.5 text-caption font-medium text-text tabular-nums`, a status and not a target (no 44 px). The text is the number; a visually hidden word follows it so that the link reads "To pay, 3 due" (and "To categorize, 4"). The brand board draws a 28 px badge in `text-label`; this one is 13 px, as asked by the issue, and the board is the one to follow when they are unified.

**Phone tab bar**: Overview, Calendar, Accounts, Simulations (section 19, "Way in"), in the 343 px pill track with 52 px items (section 6), the current one in ink. Their icons are `ChartLine`, `CalendarBlank`, `Wallet`, `ArrowsSplit`. **Imports** (the first row, #244), **Transactions** and **To pay** are rows of the "More" list at the end of `/settings`, each with its icon; the "To pay" row carries the count badge. The Settings button of the top bar gets no badge, and neither does the tab bar. The due count on a phone is the link "To pay (n)" of the calendar header, next to "Planned items" (owner, 24 Nov 2026): the number is visible, and the name says it in words ("To pay, 3 due"). The row of "To pay" in the More list keeps its count badge. **Planned** has no tab and no row: the link "Planned items" of the calendar header stays its way in (#173 Q1).

What the older texts say. Section 6: "the tab bar holds Overview, Transactions, Accounts and Imports (owner, 12 Nov 2026). Calendar takes the place of Transactions and Simulations the place of Imports when they land", and the More list is "Balances, Categories, Rules, Currencies, Backup, Security". ROADMAP, "Phone layout details": "a floating tab bar (Overview, Transactions, Accounts, Imports until Calendar and Simulations land) and the other pages in the More list of `/settings`". Both are interim wording: the owner's comments of 19 Nov 2026 on #173 and #178 give the final lists above, with Transactions and To pay in the More list. Section 6 and the ROADMAP row were updated when #173 landed; nothing here is a second decision.

### Phone layout

- **Frame:** 375 px, 16 px gutters, 343 px of content, the top bar (logo, "Settings", "Add transaction") above and the floating tab bar below. Content ends 92 px above the bottom (the 64 px bar, its 12 px offset and 16 px of air) so the bar never hides the last card.
- **Order on a screen:** header, grid or list, details. The details panel follows the grid in the DOM, so one Tab from the grid reaches it.
- **No horizontal scroll** at 375 px and at 200 % zoom: the grid is seven fixed columns of 49 px, the table is a list, the fields are full width.
- **Light and dark:** tokens only, no `dark:` class. Every screen is drawn in both on `components.html`; the new pairs are in Checks.

### Measures

| Element | Wide | Phone |
| --- | --- | --- |
| Page gutter, content | 32 px, column of the app frame | 16 px, 343 px |
| Card padding | 24 | 16 (grid card: 12 above and below, 0 on the sides) |
| Header rows | 16 px apart, `mb-6` and `mb-4` | 12 px apart |
| Icon button, view link, Select row | 44 px circle, 44 px, 48 px | same |
| Month title | `text-title`, 160 px minimum | `text-title`, centred |
| View switch | 88 px items in a pill track | two equal segments, full width |
| Account selector | 280 px | 343 px |
| Weekday row | 32 px, `text-label` | 32 px |
| Grid breakpoint | container of 744 px and more (7 x 96 + 6 x 4 + 2 x 24) | under 744 px |
| Day cell | 96 x 104 px at least, `p-2`, `gap-1`, radius 12 | 49 x 56 px, no gap, radius 12 |
| Marks | dash 12 px, 1.5 px | dot 6 px, ring 6 px (1.5 px), bar 12 x 3 px |
| Today | 1.5 px `accent` inner ring | same |
| Focus | 2 px `focus` outline, 2 px offset | same |
| Day details entry | 56 px at least, five columns | stack, 12 px padding |
| Table row, action row | 48 px, 44 px buttons | list entry, 12 px padding |
| Balance column | 144 px | third line |
| Pill, count badge | 4 px 10 px, 2 px 8 px, 13 px | same |
| Dialog | 420 px, padding 24 | viewport minus 32 |
| To pay card | `p-4`, four columns (the last 192 px) from 768 px, 12 px apart | stacked, fields and button full width |
| Link page: occurrence box | `p-4`, 1 px dashed `border-control` | same, the amount wraps under |
| Link page: filters | One row, 48 px fields (240, 176 and 176 px fixed) from 768 px | One column, full width, 16 px apart |
| Link page: list | Table from 640 px, 48 px rows, "Link" 44 px | Stacked list, "Link" full width, 44 px |
| Sidebar | 208 px, 44 px items | |
| Tab bar | | 343 px track, 52 px items |
| Text | `h1` 28, section 20, body 15, caption 13, labels 12 | same |

### Checks
- **Contrast:** no new colour, but new pairs (cell, hovered cell, selected cell), every one in the table of `components.html`, light and dark. The page computes them live; the values from the tokens:

  | Use | Pair | Needs | Light | Dark |
  | --- | --- | --- | --- | --- |
  | Day number, "Today", ring | `accent` on `surface` | 4.5 and 3 | 5.55 | 5.48 |
  | The same on a hovered cell | `accent` on `surface-sunken` | 4.5 and 3 | 4.87 | 5.16 |
  | "Below zero", bar | `negative` on `surface` | 4.5 and 3 | 5.49 | 6.78 |
  | The same on a hovered cell | `negative` on `surface-sunken` | 4.5 | 4.82 | 6.39 |
  | Unplaced surplus, ceiling line | `warning` on `surface` | 4.5 | 5.61 | 11.19 |
  | The same on a hovered cell | `warning` on `surface-sunken` | 4.5 | 4.92 | 10.54 |
  | Overdue pill | `warning` on `warning-tint` | 4.5 | 4.54 | 7.87 |
  | Planned text, hollow ring, dash | `text-muted` on `surface` | 4.5 and 3 | 6.18 | 7.88 |
  | Planned row hovered, empty state | `text-muted` on `surface-sunken` | 4.5 | 5.42 | 7.42 |
  | Dashed row border | `border-control` on `surface` | 3 | 3.79 | 3.76 |
  | Count badge, neutral pill | `text` on `control` | 4.5 | 17.57 | 15.52 |
  | Selected cell, every element | `on-primary` on `primary` | 4.5 | 20.03 | 19.91 |
  | Focus ring next to a selected cell | `focus` on `primary` | 3 | 3.61 | 3.30 |
  | Result count of the Link page | `text-muted` on `bg` | 4.5 | 5.18 | 8.67 |
  | Dashed box of the occurrence | `border-control` on `bg` | 3 | 3.18 | 4.14 |

  The pair counts of section 1 and of DECISIONS.md ("148 pairs") are not recomputed here: they count the pairs of the three pages as they were.
- **Keyboard:** the grid is one tab stop, then the details panel; every key of the table above works; the month and the view switch are links and buttons; the dialog takes the focus on Cancel and returns it to its trigger; the To pay fields follow section 9 and the buttons come after their fields; on the Link page the back link comes first, the filters follow section 9 and each "Link" button is one tab stop.
- **Nothing by colour alone:** the words "Real" and "Planned", the status pill, "Below zero", "Unplaced surplus", "Exceeds the declared ceiling", "Today", the dashed mark, the dot, the ring and the bar (with their legend and their accessible name).
- **Motion:** none new. The selected segment of the view switch and the dialog follow section 6, and everything is instant under `prefers-reduced-motion`.
- **Real values only:** no blur, no estimate and no word "average" except the pill of a rolling-average item the user chose (ADR-011).

## 19. Simulations: scenarios and settings

The screens that manage simulations (DOMAIN, "Scenario and modification", "Estimated variable spending" and "Inputs of each modification type"): the list `/simulations`, the shared settings `/simulations/settings`, the scenario page `/simulations/[id]` for a draft and for a validated scenario, and the form of each of the 8 modification types (the routes of the forms belong to the issues that build them). They are drawn on `components.html`, in the section "Simulations", one card per screen and per form, wide (a container of 896 px) and on a 375 px phone, with the numbers of this section. DECISIONS.md, "Simulations", records the owner's decisions of 26 Nov 2026 (#217: D3, D7, D14, D15) and what this pass proposes. The comparison, its diagrams and the validation confirmation are in section 20. Their Brume look (widths, estimate block, popovers) is in [section 29](#29-brume-simulations-and-comparison).

The references use one synthetic today, **29 Nov 2026**, so that every "after today" hint and every example agrees; every name and figure is synthetic.

**Rules for every screen**
- **Built from what exists.** Fields, Select, the date picker field, segments, choice chips, Checkbox, Disclosure, Table, the phone list rows of section 17, notice, dialog, pill, buttons and the popover surface of section 8, plus the `holo` utility of `tailwind.css` and the "Estimate" pill of the brand board (section 12). No new token. Three compositions are new, each for a reason written where it is described: the modification row with its action row, the "Add a modification" list, and the estimate block.
- **The blur is for what is estimated, and never under a control.** Only the estimate block of the settings page and the result of a savings goal in target mode sit on the blur, in ink, with the "Estimate" pill (sections 1 and 12): both are estimates: an average of past spending, and a monthly amount computed from today's balances and estimates. Nothing interactive sits on it: the blue focus ring and the primary fill of the dark theme fall under 3:1 on the cream ground, which is why the brand board puts only text and its own ink button there. The list, the scenario page and the forms show what the user entered, so they are sharp, as in section 17. The regular payment of a loan is sharp too: it is computed from the inputs alone (D4, rule 3) and becomes the amount of a real planned item on validation.
- **Amounts are typed without a sign** (section 9, DOMAIN invariant 1, D7): the type gives the direction. A figure shown after saving carries its sign (`-€412.00`, `+€2,450.00`); a transfer carries none. The one signed change of these forms, the percentage of a category budget change, is typed without a sign next to two segments, "Lower" and "Raise", as the balance field of section 9 takes "Credit" and "Debit" (proposed).
- **Rates** (loan and interest) are typed in percent with two decimals at most, from 0 to 100, with `%` at the end, and stored in basis points: the exact-syntax rule of the tolerance field of section 17, in the browser and in the schema.
- **One primary action per screen**, ink. The save button of a form is 52 px and says a verb and a kind ("Add loan", "Save loan").
- **Layout switch.** As section 17: from 640 px of container the forms use two columns and the lists are tables; below, one column and rows. The phone reference is 375 px with 16 px gutters, so 343 px of content.
- **Colour.** Ink for what is chosen. Red and green on signed figures, with their sign, red on the delete icon, with its trash shape and its name (owner, 29 Nov 2026), besides the destructive confirm of a dialog and the error text of section 8. Amber only on the notice of a problem, with the word "Problem:". Blue is not used: nothing here means today.
- **Language.** Sentence case. Types and statuses are words: "Draft", "Validated on 12 Nov 2026", "Reference", "Loan". A hint says the rule before the error has to. An error starts with "Error:" and an alert icon.
- **Page frame.** One `h1` of 28 px (`text-heading`), a back link above it on every page but the list ("Simulations", or the name of the scenario on a form), and a unique `<title>`: "Simulations", "Estimation settings", the name of the scenario, "New loan, Buy a car", "Edit Car loan".

**Way in (D15, owner, 26 Nov 2026)**
- **Phone tab bar:** Overview, Calendar, Accounts, Simulations, with `ChartLine`, `CalendarBlank`, `Wallet`, `ArrowsSplit`, in the 343 px pill track with 52 px items of section 6, the current one in ink. Simulations takes the place of Imports.
- **More list of `/settings`:** Imports becomes its first row, with `TrayArrowDown`, before Transactions and To pay; the other rows keep their order.
- **Wide sidebar:** Simulations is added after Planned, with `ArrowsSplit`: Overview, Calendar, Transactions, Accounts, Imports, Planned, Simulations, To pay, To categorize, then Settings at the foot. Imports stays (section 6). The order of `src/app/navigation/app-shell.tsx` is kept, with one entry added.
- These lists replaced the interim wording of sections 6 and 18 when Simulations joined the navigation (#244).

### The list

**Wide (container of 640 px and more)**
- **Header:** `h1` "Simulations" on the left and the link "Estimation settings" (a link button of 44 px) on the right, 24 px above the first card.
- **New scenario** (under Brume, [section 25](#25-brume-components-and-inner-pages), "Add dialog"): "New scenario" is the primary button in the title row and opens an Add dialog holding the name field ("Name of the new scenario", hint "1 to 80 characters. For example Buy a car.") and "Create scenario"; the inline card of the earlier mockup is gone. Creating opens the new draft.
- **Scenarios** (card, padding 24): a table of section 8, 48 px rows, caption visually hidden ("Simulations"). Columns: Name, Status, Modifications (right-aligned, tabular), Actions (right-aligned).
  - **Name:** a link in ink, 44 px tall, as in section 17. It is the "Open" action: the row itself is not a target, and a second "Open" button would be a second tab stop to the same place.
  - **Status, in words, in a neutral pill:** "Reference", "Draft", "Validated on 12 Nov 2026".
  - **Modifications:** the number of modifications, children of a life event included ("3", "None").
  - **Actions** (owner, 29 Nov 2026: icons rather than words): the link button "Compare" (drafts only, D11), then three icon buttons of 44 px (section 8), 4 px apart: Rename (`PencilSimple`), Duplicate (`Copy`) and Delete (`Trash`, in `negative`). Each `aria-label` names the action and the scenario ("Rename Buy a car"). "Compare" stays a word: it opens another screen and no icon of the set says it without ambiguity. On a validated row the place of Rename stays empty (a 44 px slot, `aria-hidden`), so the Duplicate and Delete icons stay in the same columns from row to row.
  - **The constant-pace row comes first** (D14, DOMAIN: always available, not stored): name "Constant pace", status "Reference", modifications "None", no action besides its name, since it cannot be renamed, duplicated or deleted.
  - **Order:** the reference, then the drafts, then the validated scenarios, each newest first (proposed): drafts are the work in progress, validated ones are history.
- **Rename** opens the native dialog of section 8: title "Rename Buy a car", the name field with its value, "Keep it" (secondary, focused first) and "Rename" (primary). A one-field change fits the 420 px dialog; a page would be heavier (proposed).
- **Duplicate** acts at once and opens the copy, named `<name> (copy)` (D14); a success toast says "Success. Buy a car (copy) is a new draft."
- **Delete** opens the native dialog: title "Delete Buy a car?", one sentence, "Keep it" (focused first) and the red "Delete". For a draft: "The scenario and its 3 modifications are deleted. Nothing real changes." For a validated scenario: "The scenario and its 4 modifications are deleted. The 3 planned items it created stay, without a link to the scenario." (D14). The dismiss button never says "Cancel", as in section 17.

**Phone (under 640 px)**
- **Header:** `h1`, then the link "Estimation settings" and the primary "New scenario" button under it.
- **Scenarios:** a list of rows with hairlines, padding 12 0. Line 1: the name link (medium). Line 2: the status pill and, in 13 px `text-muted`, "3 modifications" (the pill has its own line because "Validated on 12 Nov 2026" next to a long name would wrap inside the pill). Line 3: "Compare" on a draft, then the icon buttons of the wide list, in the same order as the wide table, wrapping. A row is not one link, unlike section 17, because it holds its actions. The reference row has no line 3, and line 2 says "No modification. Always compared first."

**Empty state**
- The reference row stays (the constant pace is always there), and an empty state follows it inside the card: "No scenario yet. Create one to try a change without touching your plan." with the secondary "New scenario" button opening the Add dialog ([section 25](#25-brume-components-and-inner-pages), "Add dialog").

### Estimation settings

`/simulations/settings`, reached from the link of the list. A column of two cards, 16 px apart, at most 896 px wide since the table needs the room.

- **Header:** back link "Simulations", `h1` "Estimation settings", then a muted line: "Shared by every simulation, the constant pace included. A change for one scenario only is a category budget change." (D3).
- **Window** (card): a fieldset "Complete months averaged" with three choice chips "3", "6", "12" (44 px, ink when chosen, 3 by default, D3), the hint "The last complete months before this month, from the opening date of each account." and a secondary "Save window" (44 px). Three values only, so chips, as for the averaged occurrences of section 17.
- **Estimate lines** (card, `h2` "Estimate lines"):
  - **Estimate block** first: a block on the blur (`holo`, `rounded-control`, padding 16), not interactive, in ink: the label "Estimated variable spending" and the "Estimate" pill on one row, the total in `text-amount` ("-€1,002.00 a month"), and one sentence: "The sum of the estimates below, spread over the days of each month in every simulation. Never part of your trajectory." The total converts each line to the reference currency at the latest known rate (DOMAIN, Estimated variable spending); when a currency has no known rate, a last sentence in the block names it: "Left out of the total, no exchange rate known: GBP." (proposed, #245).
  - **Table** (section 8): Account, Category, Months used, Average, Estimate, Override, and an unlabelled last column for "Reset". Rows that hold a field are 64 px (a 48 px field and 8 px above and below). Its cells are 8 px apart on each side (instead of 12) so that its seven columns fit 848 px; "Months used" and "Not enough history" wrap. The table holds controls, so it stays on `surface`, off the blur.
    - **Category:** the category name, or "Uncategorized" for the line of an account's uncategorized spending (D1).
    - **Months used, in words:** "3 months", "2 months, since the opening on 12 Aug 2026" when the account is younger than the window (D2), or "None".
    - **Average:** the average of the months used, signed, tabular. A line with no complete month says "Not enough history" in this cell, in muted text, and "No estimate" in the Estimate cell (D2: the screen says so in words).
    - **Estimate:** the figure the simulations use: the average, or the override. An overridden line carries the neutral pill "Override" before the figure, as "Average of 3" does in section 17, so the word says where the figure comes from.
    - **Override:** an amount field of 48 px and 136 px, right-aligned, `€` at the end, typed without a sign, empty when there is none. Its label is visually hidden and names the line ("Override for Current account, Food"); the column heading is visible.
    - **Reset:** a link button "Reset" (accessible name "Reset Current account, Food") on lines that have an override, which removes it. No button on the other lines: nothing to reset.
  - **Save:** the primary "Save overrides" (52 px) under the table, left-aligned. Without JavaScript the form posts every field; an empty field removes nothing and sets nothing, and "Reset" posts the removal of its line.
- **Phone:** the window card unchanged (the chips fit). The table becomes a list of blocks with hairlines, padding 12 0: line 1 "Food, Current account" in medium; line 2 muted "3 months, average -€412.00"; line 3 "Estimate" and the figure (with the pill "Override" when it applies); then the override field at full width with its visible label "Override per month (optional)" and the hint "Without a sign.", and "Reset" under it when it applies. "Save overrides" is full width.

### The scenario page, draft

`/simulations/[id]` for a draft (D14: renamed, edited, duplicated, deleted, compared, validated).

- **Header:** back link "Simulations", `h1` with the name, then a line with the pill "Draft" and, in muted text, "4 modifications". Under it, 16 px apart, a row of actions: "Compare" (secondary, D11), then the icon buttons Rename, Duplicate and Delete of the list (Delete in `negative`), which open the dialogs of the list. "Validate" (secondary) sits between "Compare" and the icon buttons and opens the confirmation page of section 20.
- **Modifications** (card, `h2` "Modifications"): an ordered list (`ol`) in the order the modifications apply (D5), with hairlines between rows.
  - **Row:** line 1, the label in medium and, after it, the type in words in muted text ("Loan"); line 2, a one-line summary in 13 px `text-muted` that may wrap ("€12,000.00 over 48 months at 4.90 %, received 15 Jan 2027, paid from Current account"). Then the action row (below). Padding 12 0.
  - **Actions:** four icon buttons of 44 px, 4 px apart (owner, 29 Nov 2026): Move up (`ArrowUp`), Move down (`ArrowDown`), Edit (`PencilSimple`) and Delete (`Trash`, in `negative`), each with an `aria-label` that names the label ("Move Car loan up", "Delete Car loan"). From 640 px of container they sit on the right of the row, beside the label and the summary (a grid of `1fr auto`, 16 px apart); below, in a row under the summary. The first row has no Move up and the last no Move down: a button that can do nothing is not drawn, and a 44 px slot (`aria-hidden`) keeps its place so that the icons stay in columns. After a move, the focus stays on the same button of the moved row, and a polite status says "Car loan moved to position 2." On a phone this is the calendar's precedent (actions in a row of their own under the row they act on, section 18), since the icons beside a summary would leave it too little room on 343 px; drag handles would be a new component and drag is not a keyboard path.
  - **Problems (D6):** under the summary of an invalid modification, the notice of section 8, starting with "Problem:" in `text-warning` medium, then the reason in words and its effect: "Problem: the account Old savings is archived. This modification applies nothing until it is edited." The row keeps its actions so that it can be edited or deleted. The wording of every reason is in the table below (proposed).
  - **Life event:** its row has, in its action row, its own "Add to this event" button (secondary, with `CaretDown`), which opens the list of the 7 other types (no "Life event": a composite never holds another, D7). Its children are an `ol` under its summary, indented 24 px with a 1 px `divider` rule on their left, each with the same row and action row; "Move up" and "Move down" move a child among its siblings only. An event without children shows the problem "Problem: a life event needs at least one modification. Add one to this event."
  - **Delete** opens the native dialog: "Delete Car loan?", "The modification is deleted from Buy a car. Nothing real changes." For a life event: "The life event and its 2 modifications are deleted from Buy a car." "Keep it" is focused first, the red button says "Delete".
- **Add a modification:** the primary button of the page, under the list, with `CaretDown`. It is a disclosure button (`aria-expanded`, `aria-controls`) that opens the popover surface of section 8 (6 px under its trigger, `surface`, a 1 px `divider` border, `rounded-control`, `shadow-overlay`, padding 6, 320 px wide, the full width of the card on a phone) holding a list of 8 links of 44 px at least: "Subscription change", "One-off purchase", "Loan", "Income change", "Savings goal", "Interest projection", "Category budget change", "Life event". Each link has a second line in 13 px `text-muted` that says what it does ("Adds one outflow on a date."). Links, not an ARIA menu: each one goes to the page of its form, so the disclosure navigation pattern applies, Tab moves through them, and Escape closes the list and returns the focus to the button. No new component: it is the popover surface of section 8 with links in it.
- **Empty:** an inner-surface block in the card: "No modification yet. Add one to see how it changes the months ahead." The primary stays under it.
- **Phone:** header actions wrap ("Compare" and "Validate" at full width, stacked, the icon buttons under them); the icons of a modification go under its summary; the popover takes the width of the card.

**Problems in words (D6)** (proposed wording, one per `ModificationProblemReason`):

| Reason | Text after "Problem:" |
| --- | --- |
| `accountMissing` | the account of this modification no longer exists. |
| `accountArchived` | the account Old savings is archived. |
| `categoryMissing` | the category of this modification no longer exists. |
| `plannedItemMissing` | the planned item Music streaming no longer exists. |
| `plannedItemKind` | Rent is no longer an expense, so it cannot be changed here. (an income for an income change) |
| `accountKind` | Current account is not a savings account. |
| `dateNotAfterToday` | the start date 15 Nov 2026 has passed. Choose a date after today. (the date named by the type: start, purchase, date received, effective, first transfer). For a category budget change, whose start month may be the month of today (D7): the start month October 2026 has passed. Choose this month or a later one. |
| `parametersInvalid` | this modification cannot be read. Edit it, or delete it. (for a life event without children: a life event needs at least one modification. Add one to this event.) |
| `goalUnreachable` | the target cannot be reached: the ceilings of Savings A and its overflow accounts are too low. |
| `plannedItemEnded` | Salary ends before 1 Feb 2027, so it cannot be raised then. |

Each text ends with the effect: "This modification applies nothing until it is edited." The notice is a status, not an error of a field: the form of the modification shows the field errors of its own when it is edited.

### The scenario page, validated

`/simulations/[id]` for a validated scenario (D14: read only).

- **Header:** back link "Simulations", `h1` with the name, then the pill "Validated on 12 Nov 2026" and the muted line "Read only. Its changes are now planned items." Actions: the icon buttons Duplicate (which opens the new draft `<name> (copy)`) and Delete (in `negative`). No "Compare" (D11: its effects are already real) and no "Rename" (read only).
- **Modifications** (card): the same ordered list, children indented, without action row and without problem notice.
- **Planned items created** (card, `h2` "Planned items created"): a list of rows with hairlines, each a link of 44 px at least to the edit page of the planned item (section 17), with its name in medium and, in muted text, its schedule in words and its account ("Monthly on day 15, Current account"). A planned item deleted since is not listed; when none is left, the sentence "No planned item from this scenario is left."
- **Also changed** (in the same card, under a hairline, only when it applies): the planned items the validation ended or gave a version, then the notes of D13, one sentence each, with the values of the validation (recorded then, never recomputed). "Music streaming ends on 4 Jan 2027." for an ended item, "Salary is +€2,600.00 from 1 Feb 2027." for an item changed from a date, "The estimate of Food, Current account is €350.00 a month in the estimation settings." for a category budget change, and "Savings A interest is not converted: it stays an estimate in simulations." for an interest projection.
- **Delete** opens the dialog of the list for a validated scenario.

### The forms of the modifications

One page per form, reached from "Add a modification" and from "Edit" (the route belongs to the issue that builds it). The frame of section 17: back link with the name of the scenario, `h1` "New loan" (or "Edit Car loan"), a card of at most 720 px, padding 24 (16 on a phone), fields 16 px apart, two columns from 640 px of container, "full" fields spanning both. The save button is the primary of 52 px, left-aligned on a wide form and full width on a phone: "Add loan" on a new one, "Save loan" on an edit. Pending: "Adding…" with `aria-busy`.

**Every form** starts with **Label** (full): a text field, hint "1 to 80 characters. The name of the planned item it creates." (D7); for an interest projection and a category budget change, which create no planned item (D13), "1 to 80 characters. Its name in the scenario." Every date is the date picker field of section 9 with the hint "After today." (D7: `dateNotAfterToday`), except the start month of type 7. Every amount is the amount field of section 9 with the hint "Without a sign." completed by the direction ("It is an expense.", "It goes to the savings account.").

1. **Subscription change:**
   - **Subscription** (full): a Select of the planned items of kind `expense` ("Music streaming, monthly, -€9.99"), then "New subscription" as the last option. With "New subscription", **Account** and **Category (optional)** appear (two Selects).
   - **Becomes** (full): three choice chips "Monthly", "Yearly", "None", with the hint "From the start date, every occurrence is replaced. None stops it." Chips and not a Select: three values.
   - **Amount:** hidden for "None" (not disabled: there is nothing to enter, and the hint of the chips says why).
   - **Start date:** hint "After today. Monthly repeats on this day, Yearly on this date."
2. **One-off purchase:** **Account** and **Category (optional)** (Selects), **Date** ("After today."), **Amount** ("Without a sign. It is an expense.").
3. **Loan:**
   - **Principal** (amount), **Duration, in months** (whole number from 1 to 600, the integer rule of section 17), **Annual rate, in percent** (rate rule above), **Date received** ("After today. The first payment falls a month later, on the same day.").
   - **Paid from** (Select of the active accounts) and **Category of the payments (optional)**.
   - **The principal arrives on an account** (full): a Checkbox row of 44 px, hint "Leave it unticked for a purchase paid in instalments." Ticking it shows **Account that receives it** (Select).
   - **Regular payment** (full): text under the fields, not a field, in a definition list (`kv`, section 8): under the label "Regular payment": "Each month €275.81", "Payments 48, from 15 Feb 2027", "Last payment €275.71", "Interest in all €1,238.78". It is recomputed in the browser when a field changes (`loanSchedule`, the rule of the server), announced by a polite live region, and replaced by "Complete the principal, the duration, the rate and the date received to see the payment." while one of them, or the paying account, is missing or invalid: the dates of the payments need the date received (owner, 7 Dec 2026). The figures follow D4, rule 3 (the example of the references: 12,000.00 at 4.90 % over 48 months).
4. **Income change:**
   - **Income** (full): a Select of the planned items of kind `income`, then "New income". With "New income", **Account** and **Category (optional)** appear.
   - **Change** (full): two choice chips "New amount" and "End". With "New income", "End" is not offered and the hint says "A new income repeats monthly on the day of the effective date." (D7: an end has no meaning for a new income).
   - **New amount:** hidden for "End". Hint "Without a sign. It is an income."
   - **Effective date:** "After today. From this date, every occurrence takes the new amount, or stops."
5. **Savings goal:**
   - **From** (Select of the active accounts) and **To, the savings account** (Select of the accounts of kind `savings` only; the From account is not offered).
   - **First transfer** (date, "After today. Transfers repeat monthly on this day.").
   - **Goal** (full): two choice chips "Monthly amount" and "Target".
   - **Monthly amount:** **Amount per month** and **End date (optional)** ("Leave it empty to go on to the end of each simulation."). Under them (full), only when part of the transfers finds no room under the ceilings, the same block on the blur: "Left in the source account" and the "Estimate" pill, the surplus in `text-title` ("€120.00"), then "24 transfers, from 15 Dec 2026 to 15 Nov 2028, from today's balances and estimates. The ceilings of Savings A and its overflow accounts leave this part in Current account." (owner, 7 Dec 2026).
   - **Target:** **Target amount** ("The total of the savings account and its overflow accounts on the target date.", D8) and **Target date** ("The day of the first transfer or later.": a target on the day of the first transfer is one transfer, owner, 7 Dec 2026). Under them (full), the **result** on the blur: a block (`holo`, `rounded-control`, padding 16, not interactive) with "Monthly amount needed" and the "Estimate" pill, the figure in `text-title` ("€257.15 a month"), and "7 transfers, from 15 Dec 2026 to 15 Jun 2027, from today's balances and estimates." When a surplus stays in the source account, a last line says so: "€120.00 stays in Current account: the ceilings leave no room for it." (owner, 7 Dec 2026). When the goal is unreachable, the same block says in words "Unreachable: the ceilings of Savings A and its overflow accounts stay below €30,000.00." and no figure; when it is already reached, "Already reached: no transfer is needed." While a field is missing or invalid, a muted sentence off the blur takes its place: "Complete the accounts, the first transfer, the target amount and the target date to see the monthly amount."
   - **How the result is computed:** by the server, which evaluates the whole scenario with the goal at its place (last while it is new, D8: last of the scenario, or last child of the life event it is added to, owner, 7 Dec 2026), over 24 months from today, or up to the target date when it is later (owner, 7 Dec 2026). A target date past the longest horizon a comparison accepts (120 months, D12) is not searched while typing, since each candidate amount runs the projection day by day: the waiting sentence stays. It is asked again 400 ms after the last change, by a read-only server action that checks the session and reads the form with the rule of Save; an answer that arrives after a newer request is dropped. A polite live region announces the change.
6. **Interest projection:** **Savings account** (Select of kind `savings`), **Annual rate, in percent**, **Credited** (two choice chips "Monthly" and "Yearly", hint "Monthly: on the last day of each month. Yearly: on 31 December."), **Start date** ("After today."). A hint under the form: "Interest stays an estimate: it is not turned into a planned item on validation." (D13).
7. **Category budget change:**
   - **Account** (Select) and **Category** (Select of the categories, then "Uncategorized", D1). Under them a muted line: "Current estimate: -€412.00 a month (3 months)", or "No estimate yet: not enough history."
   - **From the month** (Select of months: "November 2026" first, the month of today, then the next 24, proposed). A Select and not the date picker: the input is a month, and the system has no month picker; a Select keeps to existing components.
   - **Change** (full): two choice chips "Percent" and "New monthly amount".
   - **Percent:** two segments "Lower" and "Raise" (section 8, the segmented control) and **Percent** (digits and one comma or point, two decimals at most, `%` at the end; from 0 to 100 for Lower, to 1000 for Raise, D7: -10000 to 100000 basis points). Hint "Lower 100 % means no more spending on this line."
   - **New monthly amount:** amount field, "Without a sign. Zero means no spending on this line."
8. **Life event:** **Label** only (hint "1 to 80 characters. For example Moving house."), and the hint "A life event groups 1 to 20 modifications that apply together. Add them from the scenario page." The save button says "Add life event". Its children are added from "Add to this event" on the scenario page (above), with the same forms, whose back link names the event.

**Errors:** the invalid state of section 9 under each field, with "Error:" and the alert icon. On save, the focus moves to the first field in error. A failure of the server shows one error line above the button, `role="alert"`.

| Field | Error |
| --- | --- |
| Label | Error: enter a label of 1 to 80 characters. |
| Scenario name | Error: enter a name of 1 to 80 characters. |
| Any amount | Error: invalid amount "12,": digits missing after the decimal separator. |
| Any date | Error: choose a date after today. |
| Duration | Error: the duration is a whole number of months, from 1 to 600. |
| Rate | Error: the rate is between 0 and 100 percent, with 2 decimals at most. |
| Percent | Error: lower by 100 percent at most. (raise: by 1000 percent at most) |
| Target date | Error: choose a target date on the day of the first transfer or after. (end date: or leave it empty) |
| To, the savings account | Error: choose a savings account other than the source account. |
| Subscription, income, account, category | Error: choose a subscription. (an income, an account, a category) |
| Saving | Error: the modification could not be saved. Try again. |

The messages are proposed: DOMAIN fixes the rules (D7), not the words. The errors card of `components.html` draws the label, the duration, the rate, the date and the saving error on the loan form.

**Without JavaScript:** the Selects and dates are the native ones (section 9); every field of a form is in the HTML and the server ignores those that do not apply to the chosen mode; the chips and segments are native radios; the loan payment and the savings goal result are computed by the server and shown after a post; "Add a modification" is a native `details` holding the links.

### Phone layout

- The frame of section 18: 375 px, 16 px gutters, 343 px of content, the top bar and the floating tab bar with Simulations current, the content ending 92 px above the bottom.
- No horizontal scroll at 375 px and at 200 % zoom: the tables become rows, the fields are full width, the action rows wrap, the popover takes the width of the card.
- **Light and dark:** tokens only, no `dark:` class. The blur keeps its cream ground in both themes (section 12); every card is drawn in both themes through the theme setting of `components.html`, and the navigation card draws both side by side.

### Measures

| Element | Wide | Phone |
| --- | --- | --- |
| Page gutter, content | 32 px, column of 896 px at most (forms: 720 px) | 16 px, 343 px |
| Card padding | 24 | 16 |
| Gap between cards, rows of the header, fields | 16, 16 (24 above the first card), 16 | 16, 8, 16 |
| List row, settings row | 48 px (table), 64 px with a field | rows of 12 px padding |
| Modification row | padding 12 0, icons on the right (`1fr auto`, 16 px apart) | padding 12 0, icons 8 px under the summary |
| Icon button, slot | 44 px circle, 4 px apart | same |
| Child indent of a life event | 24 px, 1 px `divider` rule | 16 px, same rule |
| Field, Select, date field, override field | 48 px (override 136 px wide) | 48 px, full width |
| Chip, segment, checkbox row, button, link button, back link | 44 px | 44 px |
| Save button | 52 px, left-aligned | 52 px, full width |
| "Add a modification" list | 320 px, links of 44 px at least, padding 6 | width of the card |
| Estimate block, goal result | padding 16, `rounded-control` | same |
| Pill | 4 px 10 px, 13 px | same |
| Dialog | 420 px, padding 24 | viewport minus 32 |
| Text | `h1` 28, `h2` 20, body 15, summary and hint 13, labels 12, estimate total `text-amount`, goal result `text-title` | same |

### Checks
- **Contrast:** one kind of pair is new on these screens: ink text on the holographic colours (the estimate block and the goal result, and the "Estimate" pill, whose translucent white only lightens the ground under ink). The delete icon uses `negative` on `surface` (5.49 light, 6.78 dark) and on `negative-tint` when hovered, both already measured; every other pair (hints and captions on `surface`, pills on `control`, signed figures on `surface` and on a hovered row, the notice and its "Problem:" word, the error text, the destructive button, the focus ring) is already in the table of `components.html`. The page computes the new ones live with the others, in both themes; the values from the tokens, the same in both themes since the blur keeps its ground:

  | Use | Pair | Needs | Light and dark |
  | --- | --- | --- | --- |
  | Text on the cream ground of the blur | `on-holo` on `holo-cream` | 4.5 | 18.44 |
  | Text on the sky field | `on-holo` on `holo-sky` | 4.5 | 8.88 |
  | Text on the blue base | `on-holo` on `holo-blue` | 4.5 | 11.26 |
  | Text on the aqua field | `on-holo` on `holo-aqua` | 4.5 | 15.57 |
  | Text on the rose field | `on-holo` on `holo-rose` | 4.5 | 14.01 |
  | Text on the peach field | `on-holo` on `holo-peach` | 4.5 | 10.96 |
  | Text on the sand base | `on-holo` on `holo-sand` | 4.5 | 15.93 |

- **Keyboard:** reading order is back link, `h1`, header actions, then each card top to bottom; in a table, the name link then the action buttons of its row; in a modification row, the actions after the summary; the Selects and date pickers follow section 9; the chips, segments and the checkbox are native inputs; the "Add a modification" button opens its list on Enter or Space, Tab walks the links, Escape closes it and returns the focus; dialogs take the focus on "Keep it" and return it to their trigger; after a move the focus stays on the moved row's button.
- **Nothing by colour alone:** status words in pills, the type of each modification in words, "Problem:", "Error:", "Override", "Not enough history", "No estimate", "Unreachable", the "Estimate" pill on the blur, signs on figures.
- **Motion:** none new. The popover, the dialog and the disclosure follow section 6, and everything is instant under `prefers-reduced-motion`.
- **Real and estimated:** the blur only under the estimate block and the goal result, never under a real balance, a control or a list (sections 1 and 12, ADR-011).

## 20. Simulations: comparison

The screen M3 exists for (DOMAIN, "Comparison and diagrams", D10 to D13; PRODUCT journeys 4 and 5): `/simulations/compare`, its four diagrams, and the validation of a draft. It is drawn on `components.html`, in the section "Simulations: comparison", wide (a container of 896 px) and on a 375 px phone, with the numbers of this section. DECISIONS.md, "Simulations: comparison", records D10 to D13, the owner's decisions of 29 Nov 2026 and what this pass proposes.

The references keep the synthetic world of section 19: today is **29 Nov 2026**, the horizon is 24 months (29 Nov 2026 to 30 Nov 2028), and every figure comes from one day-by-day model with the rounding of DOMAIN (D4). Their Brume look (series colours and patterns, estimate band, chart margins) is in [section 29](#29-brume-simulations-and-comparison). The constant pace and three drafts are compared:

| Simulation | Modifications | Line |
| --- | --- | --- |
| Constant pace | None, the reference (D11) | Solid, filled disc |
| Music yearly | Music streaming (`-€9.99` monthly on day 5) becomes yearly at `-€129.90` from 5 Jan 2027 | Dashed, ring |
| Buy a car | The draft of section 19: Car loan (`€275.81` a month from 15 Feb 2027), Car insurance (`€62.00` a month from 15 Jan 2027), Car mats (invalid: Old savings is archived), Car fund (7 transfers of `€257.15` to Savings A) | Dotted, half-filled disc |
| Save more | `€200.00` a month to Savings B from 15 Dec 2026 (ceiling `€1,600.00`, no overflow account), and Leisure lowered by 20 % from January 2027 | Dash-dot, ring with a dot |

**Rules for every part**
- **Built from what exists:** the frame and components of section 19 (Checkbox, choice chips, the date picker field, Table, Disclosure, notice, pills, buttons, toast), the chart rules of section 11 and the blur of section 12. No new token. The new compositions are the charts themselves, each described below.
- **Real and simulated.** The real months, up to today, are drawn once, flat and sharp, as the left part of the real chart of the app (D12, "Shared real history"). After the Today rule, the plot sits on the blur, clipped to the plot area: every simulation is an estimate (section 12). On the blur everything is ink (`--color-on-holo`): lines, markers, bars, ticks, the zero line, direct labels. Muted grey is never used there (2.74:1 on sky), nor the blue of today, nor a control or a focus ring.
- **Simulations told apart by position, never by colour** (owner, 29 Nov 2026): the reference first, then the drafts in the order of the URL. Position 1 is solid with a filled disc, 2 dashed (`6 5`) with a ring, 3 dotted (`0 5`, round caps) with a half-filled disc, 4 dash-dot (`8 4 0 4`) with a ring and a dot. Every marker is round (DECISIONS.md, "Trajectory chart"). The same sample (a 22 px line and its marker) heads each column of the indicators table, so the table is also the legend.
- **Every chart has its data table** under it, with the same rows and every simulation, in a Disclosure. The references draw them open; in the app they are closed by default (owner, 7 Dec 2026: four tables of 25 to 30 rows would make the page about ten screens long on a phone). Horizontal scroll happens only inside a table, in a focusable region with a label.
- **Signs in words and symbols.** Balances carry a minus when negative; income `+€2,450.00`, expenses `-€2,312.97`. Figures stay ink in the tables of the comparison (owner, 7 Dec 2026): many signed figures side by side, where red and green would make noise and the sign already says it. A total cost is a sentence, never a coloured figure.
- **One primary per screen.** The comparison has none: "Update comparison" and the "Validate" links are secondary. The confirmation page has one: "Validate <name>".

### The comparison page

`/simulations/compare`, reached from "Compare" on a draft (section 19, list and scenario page), which opens the comparison of that draft with the constant pace. `<title>`: "Compare simulations". Back link "Simulations", `h1` "Compare simulations", then a muted line: "The constant pace and 3 drafts, from 29 Nov 2026 to 30 Nov 2028."

**Order of the cards, wide and phone alike:** What to compare, Month-end balances (diagram 1), Indicators (diagram 4), Income and expenses per month (diagram 2), Expenses by category (diagram 3), Validate a draft. Curves first, then the figures, each table under its chart.

**The URL carries everything** (owner, 7 Dec 2026): `/simulations/compare?s=12&s=15&s=18&h=24&at=2027-06-30`, or `h=custom&end=2027-03-31`. The page is a GET form, so it works without JavaScript, can be bookmarked, and the back button returns to the previous choice. A refused URL renders the form with its errors and no diagram, never a partial comparison (DOMAIN, #220).

### What to compare

A card (`h2` "What to compare"), a GET form, two columns from 640 px of container (section 19), one below.

- **Drafts** (fieldset, left column): hint "1 to 3 drafts, each compared with the constant pace." First a row that is not a control: the line sample, "Constant pace" in medium and the neutral pill "Reference" (44 px tall, it cannot be removed, D11). Then one Checkbox row of 44 px per draft, newest first, each preceded by its line sample once ticked (the position follows the order of the ticked drafts). When 3 are ticked (`MAX_COMPARED_SCENARIOS`), the others are disabled (muted label, `surface-sunken` box) and the hint becomes "3 drafts chosen, the most a comparison holds. Untick one to choose another." A validated scenario is never listed (D11). Errors: "Error: choose 1 to 3 drafts." and, for a URL that names a validated or deleted scenario, "Error: Phone plan switch is not a draft, so it cannot be compared."
- **Horizon** (fieldset, right column): four choice chips "6 months", "12 months", "24 months", "Custom", hint "From today to the end of the month 6, 12 or 24 months ahead." (D12). 12 months by default (owner, 7 Dec 2026: one year shows a yearly payment and stays readable on a phone). "Custom" shows the date picker field **Ends on**, hint "From 29 Dec 2026 to 29 Nov 2036." (`addMonths(today, 1)` to `addMonths(today, 120)`, D12). The picker of section 9 takes these bounds: the days outside stay in the grid and focusable, in muted text struck through, with `aria-disabled="true"`, and Enter does nothing on them; its "Today" button is hidden when today is outside them. The server checks the same rule; error: "Error: choose an end date from 29 Dec 2026 to 29 Nov 2036."
- **Savings at** (date picker field): hint "A date in the horizon, from 29 Nov 2026 to 30 Nov 2028. Empty means its last day." Bounded by the range. A date left outside a new horizon is refused, never moved (DOMAIN, #220): the field shows "Error: choose a date from 29 Nov 2026 to 31 Mar 2027, inside the horizon." and the comparison is not drawn until it is fixed.
- **Update comparison** (secondary, 44 px), under both columns, left-aligned (full width on a phone). Changes apply on this button only, with or without JavaScript (proposed): one evaluation per decision, and ticking a box never redraws four charts under the reader's eyes.

**States.** A rate missing for a currency (`missingRates`) is a notice above the cards: "Problem: no rate from USD to EUR is known, so US account is left out of every total, curve and cost." Without any draft, the page shows an empty state with `ChartLine`, "No draft to compare yet. Create a scenario, then compare it with the constant pace." and the secondary "New scenario" button opening the Add dialog ([section 25](#25-brume-components-and-inner-pages), "Add dialog"). While it loads, each chart keeps its full size and each table its rows (section 11).

### Diagram 1, month-end balances

A card (`h2` "Month-end balances", muted line "The real months are shared and drawn once. Every simulation starts from today."), holding two charts stacked, 32 px apart (owner, 29 Nov 2026): **Checking** then **Savings** (`h3`, body size, medium), the two curves of `SimulationIndicators.monthEnds`.

| Part | Specification |
| --- | --- |
| Data | Real month ends before today (the months of the real chart of the app; the references draw 5), then one value per month of the range for each simulation, from `monthEnds` (the last month ends on the range end). Today's month is shared by every simulation |
| Plot | 280 px tall, margins top 28, right 120 (108 when the chart is under 560 px wide), bottom 36, left 52, as section 11 with a wider right margin for the names |
| Zero | Always on the axis, about four integer ticks, compact labels (`€5K`); the zero line in `border-control` on the card and in ink on the blur |
| Real months | One solid line in `--chart-real`, stroke 2, with the glow of section 11, up to today |
| Curves | Every line is a monotone cubic curve through the month ends (`curveMonotoneX` of `d3-shape`, ADR-012): rounded, yet never above or below the values between two months, so no peak or dip is invented (owner, 29 Nov 2026). At today, the tangent of each line comes from the months on both sides, so the real line flows into every simulation without an angle (owner, 29 Nov 2026: a smoother join) |
| Today | The 1.5 px `--chart-today` rule on the opaque blur (5.11:1 light, 3.04:1 dark on `holo-cream`), and the pill on the month axis, on the card, sized to its word |
| Blur | The `holo` layer from 64 px before the Today rule to the right edge of the plot, the height of the plot, clipped, with `rounded-control` corners on the right. It fades in over those 64 px and is fully opaque on the Today rule. The fade is organic: a mask of an eased ramp (8, 22, 45, 75 and 93 % at 12, 24, 36, 48 and 58 px) and three faint elliptic lobes (16 to 22 % opacity) at different heights in its right half, so the edge is only lightly irregular (owner, 29 Nov 2026: light, subtle; values proposed), so real and simulated join without a hard edge while the rule keeps the exact boundary (owner, 29 Nov 2026). The grid and the zero line keep their card style up to today; the glass "Estimate" pill 8 px right of the Today rule and 8 px from the top, on the full blur. Zone labels above the plot, muted on the card: "Up to today" (hidden when it does not fit) and "Simulated" |
| Simulation lines | Stroke 2, round joins and caps, ink, the dash of their position, all starting at today. In the dark theme the real line turns from `--chart-real` to ink between 35 and 45 % of the fade, left of the lobes, before today, where the ground is half way, so it never runs white on cream and keeps its contrast on both sides; in the light theme both are ink. A reading inside the fade or after it (crosshair and markers) is ink too. No glow (proposed: a glow on the blur blurs the dashes) |
| Markers at rest | 9 px round markers, ink, every 6 months from today, shifted by one month per position (months 6, 12, 18 for position 1, 7, 13, 19 for position 2, and so on), plus one at the end of each line. Lines that meet still show every shape along the shared path, as Constant pace and Music yearly on the savings chart, which are equal |
| Names at the end | In the right margin, on the card, `--color-text`, 12 px medium: the marker of the line, then its name, 10 px right of the plot, centred on the end value and pushed at least 16 px apart. A name longer than the margin is cut with an ellipsis, the full name in its `<title>`, the tooltip and the table |
| Month axis | The rule of section 11: the last month, the first, then a rhythm counted from today, at least 52 px apart, never under the Today pill |
| Zoom and pan | On the month axis only (owner, 29 Nov 2026, horizontal; vertical zoom is not offered, since the axis of a balance always includes zero, section 11). A row on the card above the plot: Zoom out (`Minus`) and Zoom in (`Plus`) icon buttons of 44 px, the link button "Show all", and a muted status "Showing February 2027 to January 2028" in a polite live region. Each step shows 1.6 times fewer or more months, 6 at least, around the month read or the middle. A trackpad pinch (ctrl and wheel) zooms around the pointer; dragging, a sideways scroll or Shift with an arrow (3 months) moves a zoomed view; a plain vertical scroll stays the page's. The vertical axis refits to the months shown, zero always kept. The month read stays in view: arrows past an edge move the view. Names at the end follow the last month shown; when today is out of view, the blur fills the plot (all simulated) or is absent (all real). The data table always holds every month |
| Reading | As section 11: a focusable group whose label names the chart and the range shown, and a hint ("Arrow keys move one month, Home and End go to the ends, plus and minus zoom on the months, Shift with an arrow moves the view, 0 shows every month, Escape hides the reading."). Focus starts on today, or on the first month shown when today is out of view. A crosshair (ink on the blur), one 11 px reading marker per line in the shape of its position, the inverted tooltip: the month, its kind ("Real, shared", "Today, shared", "Simulated"), then one row per simulation, or "Every simulation" for a real month. A polite live region announces keyboard and click reads. The focus ring goes around the whole chart, on the card |
| Legend | Under the chart, caption muted: "Real months solid, up to the blue Today rule. After it, on the blur, each simulation by its line, its round markers and its name at the end." |
| Table | Month (as `<time>`), one column per simulation, right-aligned, and the kind. A real month is one cell across the simulation columns, centred: "€3,120.45, every simulation" (proposed) |

The references show what the four lines say: Buy a car falls below zero in September 2027 and ends at `-€3,804.15` of checking; Save more ends highest; Constant pace and Music yearly stay within `€130.00` of each other, and their labels are pushed apart rather than overlapping.

### Diagram 4, the indicators

A card (`h2` "Indicators", with the "Estimate" pill beside it), a table of section 8, sharp and without the blur (owner, 7 Dec 2026: the blur stays on the charts; the pill says the figures are estimates) with a visually hidden caption "Indicators from 29 Nov 2026 to 30 Nov 2028, one column per simulation". One column per simulation (`ComparedSimulation`, in the order of the curves), headed by its line sample, its name and, in caption muted, "Reference" or "Draft". The row headers are the first column, sticky on the left when the table scrolls (proposed: on a phone the label stays in view). Cells wrap rather than widen the table at 896 px; their padding is 12 px.

| Row | Cell | References: Constant pace, Music yearly, Buy a car, Save more |
| --- | --- | --- |
| Final balance, "on 30 Nov 2028" | `finalBalance` | `€7,689.72`, `€7,659.69`, `€195.90`, `€9,299.59` |
| Minimum balance, "and its first day" | `minimum.amount`, then "on <date>" in caption muted | `€3,656.30` on 27 Jan 2027, `€3,536.39` on 27 Jan 2027, `-€2,153.93` on 27 Nov 2028, `€3,705.27` on 27 Dec 2026 |
| Savings at 30 Jun 2027 (the chosen date in the row header) | `savingsAt.amount` | `€2,200.00`, `€2,200.00`, `€4,000.05`, `€2,800.00` |
| Total cost, "outflows, against the constant pace" | `totalCost` in words (D10): "costs €30.03 more" when positive, "costs €1,609.87 less" when negative, "costs the same" at zero; "Reference" in muted text for the constant pace | Reference, costs `€30.03` more, costs `€7,493.82` more, costs `€1,609.87` less |
| Unplaced surplus, only when a goal of any simulation left some (`goals[].unplacedTotal`) | The sum, then "kept in Current account" (the source account, D8); "None" in muted text | None, None, None, `€4,200.00` |
| Problems, only when any simulation has one (`problems`) | "1 problem" and the label of the modification, a link to its notice under the table; "None" in muted text | None, None, 1 problem (Car mats), None |

Under the table, one notice per problem, with the sentence of section 19 prefixed by the simulation and the modification: "Problem: Buy a car, Car mats (One-off purchase): the account Old savings is archived. This modification applies nothing until it is edited." A goal that cannot be reached is the problem `goalUnreachable` with its sentence of section 19.

Music yearly shows the two facts of journey 4 at once: it costs `€30.03` more over 24 months, and its minimum falls `€119.91` lower in the month the yearly payment is made.

### Diagram 2, income and expenses per month

A card (`h2` "Income and expenses per month"). **Every simulation grouped by default** (owner, 30 Nov 2026): 2 to 4 simulations, bars grouped by month, each simulation told apart by the pattern of its position (1 to 4 in the order of the comparison, the reference first) and a direct label (its name in the right margin after a swatch of its pattern); income above zero, expenses below. **One simulation at a time stays possible** through a prop of the chart (`shownId`; absent means grouped), drawn as the "Chart" bullet describes (filled income, hatched expenses, constant-pace ticks, name in the right margin). The "Simulation shown" selector (choice chips, `bars=<id>`) moves to the page, issue #252; #241 delivers the prop only. Known limit of the grouped form: grouped bars of 4 simulations over 25 months are 200 bars, under 2 px each at 343 px; zooming (6 months at least) gives about 5 px per bar on a phone.

- **Grouped form (proposed, #241):** the bars of a month share 80 % of its slot, 1 px apart while each keeps 2 px, none wider than 14 px; patterns by position: 1 filled ink, 2 horizontal stripes (2 px ink lines every 4 px on the cream ground), 3 dots (2 px ink dots on a 4 px grid on the cream ground), 4 outlined (cream ground); every bar but the filled one has a 1 px ink outline; the 45 degree hatch is never a position pattern, since it means "expenses" when one simulation is shown; the names in the right margin are 20 px apart from 14 px under the top of the plot, each after a 10 by 12 px swatch of its pattern; the vertical axis is set by every simulation, so it does not move between the two forms. Legend of the grouped form: "Income above zero, expenses below. Each simulation by the pattern of its bars and its name on the right: filled, striped, dotted, then outlined."
- **Chart:** the plot of section 11 (280 px, the same margins), every month of the range after today, so the whole plot sits on the blur. A vertical axis symmetric around zero with compact labels. For each month: income above zero, a filled ink bar; expenses below zero, an ink bar hatched at 45° (2 px lines every 4 px on the cream ground) with a 1 px ink outline. Bars are 60 % of the month slot, from 3 to 14 px, their outer end rounded (a radius of half the bar, 5 px at most; the end on the zero line stays square) (owner, 29 Nov 2026). The zoom and pan of diagram 1 apply, the highlight band of the month read has 4 px corners. When a draft is shown, the constant pace of the same month is an ink tick, 8 px wider than the bar but at most 95 % of the month slot, on its income and on its expenses. Direct labels "Income" (below the "Estimate" pill) and "Expenses" (above the axis bottom), ink with a 4 px cream halo; the name of the simulation shown in the right margin, on the card.
- **Reading:** as diagram 1, a highlight band on the month read; the tooltip gives "Music yearly +€2,450.00 / -€2,618.88" then the constant pace.
- **Legend (single form):** "Income above zero, filled. Expenses below zero, hatched. A tick: the same month in the constant pace."
- **Table:** Month (the first, partial, with "from 29 Nov"), then a column group per simulation (`scope="colgroup"`) with Income and Expenses: 9 columns, scrolled inside the table on a phone. Every simulation is there, whichever is shown. Expenses are the outflows to outside the user's accounts, as the total cost; income the inflows from outside; a transfer between the user's accounts is neither.

### Diagram 3, expenses by category

A card (`h2` "Expenses by category"), muted line "From 29 Nov 2026 to 30 Nov 2028. The 6 categories with the largest amount in any simulation, in that order, then Other."

- **Small multiples, one group per simulation** (owner, 1 Dec 2026), two columns from 640 px of container, one below. Each group is a block on the blur (`holo`, `rounded-control`, padding 16, not interactive): the name of the simulation in medium and the "Estimate" pill on one row, then one row per category: the category name (7.5 em), an ink bar 10 px tall with fully rounded ends (owner, 29 Nov 2026), and the amount, 8 px apart. The groups name their simulation, so the bars need no pattern.
- **One order for every group** (owner, 1 Dec 2026): by the largest amount any compared simulation spends in the category, so that a category a draft adds or raises (the loan of Buy a car in Transport) is not hidden in Other, and the rows line up from group to group. Inside a group the bars are therefore not ranked by their own amount (Transport sits above Family in the constant pace). All bars share one scale.
- **Six categories, then "Other"** (owner, 1 Dec 2026): seven rows fit a group on a phone without a scroll; "Other" sums the rest and its table row names them ("Utilities, Telecom"). "Uncategorized" is a category like the others (D1).
- **No pie** (issue #239): angles need colour to be told apart and are hard to compare.
- **Table:** Category, then one column per simulation, the same seven rows.

### Validate a draft

**On the comparison:** the last card (`h2` "Validate a draft", muted line "Its modifications become planned items. The next page lists every change before anything is written."), one secondary link button per draft, "Validate Music yearly", wrapping, full width on a phone. Validating comes after comparing (journey 5), so the comparison offers it without a detour (proposed).

**On the draft page (section 19):** the header row becomes "Compare", then "Validate" (secondary, its accessible name ends with the scenario), then the icon buttons. On a phone both buttons are full width, stacked.

Both open the **confirmation page**, `/simulations/[id]/validate` (proposed route, a page as issue #239 asks): it reads `previewScenarioValidation` and writes nothing.

**Confirmation** (`<title>` "Validate Music yearly"): back link with the name of the scenario, `h1` "Validate Music yearly", the pill "Draft" and, muted, "1 modification".
- **Changes to your planned items** (card): muted line "In the order the modifications apply. Nothing is written until you validate.", then an ordered list of the `PlannedItemChange` of the plan, in its order (D5), with hairlines: line 1 the change in medium, line 2 in 13 px muted the details and, last, "From <label>, a <type in words>.":
  - `end`: "End Music streaming on 4 Jan 2027" / "Its occurrences from 5 Jan 2027 are no longer planned."
  - `create`: "New planned item Music streaming yearly" / "-€129.90 yearly on 5 Jan, from 5 Jan 2027, Current account, Leisure." For a loan, the last payment when it differs ("then €275.71 on 15 Jan 2031"); for a transfer, "from Current account to Savings B"; for a one-off item, "once on 20 Jan 2027".
  - `version`: "Salary becomes +€2,600.00 from 1 Feb 2027" / "Monthly on day 28, as now."
- **Not turned into planned items** (in the same card, under a hairline, only when the plan has `notes`):
  - `estimateOverride`: "Estimation settings: the estimate of Leisure, Current account becomes €280.00 a month, for every simulation, from today. The modification said from January 2027; the setting has no date." (D-A: the override applies from the validation on; the start month is only shown.)
  - `interestNotConverted`: "Savings A interest is not converted: it stays an estimate in simulations."
- **Actions:** the primary "Validate Music yearly" (52 px, left-aligned, full width on a phone), the hint "Then Music yearly is read only: it can be duplicated or deleted, no longer edited." (D14), then the link button "Keep it as a draft", back to the scenario. Pending: "Validating…" with `aria-busy`. A plan with no change and no note (a goal already reached) shows the sentence "Validating changes no planned item. Music yearly becomes read only." and keeps the button.

**Refusal** (D13: refused as a whole, every reason listed). When the plan has `problems`, the same page shows, instead of the changes and of the primary: a card `h2` "Buy a car cannot be validated", muted line "Nothing was changed. Edit or delete each modification below, then validate again.", then one row per problem: the label in medium and its type in muted text, the notice "Problem:" with its sentence, and a link button "Edit Car mats" to the form of the modification. The only action is the secondary link "Back to Buy a car".
- **Current reasons:** every `ModificationProblemReason` of D6 and `goalUnreachable` of D8 takes its sentence from the table "Problems in words" of section 19, unchanged, ending with "This modification applies nothing until it is edited."
- **Planned item write refusals (#275, open):** #275 will add reasons that the planned item functions raise when the plan is written. Their codes are not decided here. Each one is written with one pattern: "Problem: <planned item> cannot be <ended, changed or created> on <date>: <the reason in words>. Edit this modification, or the planned item." The reference draws the pattern with its placeholders in brackets.
- **Refused after "Validate":** when the server recomputes the plan inside its transaction and finds a problem the preview did not have, the page comes back with the error line of section 8 on top, `role="alert"`: "Error: Save for a flat could not be validated. Nothing was changed.", then the refusal card. The server never trusts a plan sent by the browser (DOMAIN).

**Result:** the scenario page, now read only (section 19, "The scenario page, validated"), with the pill "Validated on 29 Nov 2026", "Planned items created" and "Also changed" (the ended and changed items and the notes: "Music streaming ends on 4 Jan 2027."). A success toast says "Success. Music yearly is validated: 1 planned item ended, 1 created." The focus moves to the `h1`.

### Phone layout

- The frame of sections 18 and 19: 375 px, 16 px gutters, 343 px of content, cards with 16 px padding, so the charts are 311 px wide (151 px of plot with the 108 px right margin).
- Curves first, then the indicators, then diagrams 2 and 3; each table under its chart.
- No horizontal scroll at 375 px and at 200 % zoom, except inside a table, in its focusable region: the controls stack, the chips wrap, the category groups stack, the buttons are full width.
- **Light and dark:** tokens only. The blur keeps its cream ground in both themes, and everything on it stays ink; the real line, the names at the end and the tables follow the theme.

### Measures

| Element | Wide | Phone |
| --- | --- | --- |
| Page gutter, content | 32 px, column of 896 px at most | 16 px, 343 px |
| Card padding, gap between cards | 24, 16 | 16, 16 |
| Controls | two columns (`1fr 1fr`, 16 px apart) from 640 px of container | one column |
| Checkbox row, chip, date field, button | 44 px (date field 48 px) | same, button full width |
| Line sample | 34 by 12 px: a 22 px line and a 9 px marker | same |
| Chart | plot 280 px; margins 28, 120, 36, 52 | plot 280 px; margins 28, 108, 36, 52 |
| Charts of diagram 1 | 32 px apart, title 15 px medium, 8 px above | same |
| Line, marker at rest, reading marker | stroke 2, 9 px, 11 px | same |
| Names at the end | 12 px medium, 10 px from the plot, 16 px apart at least | same |
| Today rule, pill | 1.5 px; pill 20 px tall, 8 px of padding each side | same |
| Bars of diagram 2 | 60 % of the slot, 3 to 14 px, outer end radius half the bar (5 px at most); tick 2 px, bar width plus 8 px, at most 95 % of the slot; grouped (proposed): 80 % of the slot shared, 1 px apart, at most 14 px | same (about 6 px wide on 25 months) |
| Zoom row | icon buttons of 44 px, "Show all" link button, status caption muted, 8 px above the plot; 6 months at least | same, wrapping |
| Group of diagram 3 | padding 16, rows 8 px apart, bar 10 px, name column 7.5 em, two groups a row | one group a row |
| Tooltip | 180 to 260 px, padding 8 12, caption size | same |
| Table cell | padding 12, row headers sticky in the indicators | same, scroll inside the table |
| Confirmation | card of 720 px at most, primary 52 px, left-aligned | primary full width |
| Text | `h1` 28, `h2` 20, chart title 15, body 15, summary, hint and caption 13, axis and labels 12 | same |

### Checks

- **Contrast:** the pairs on the blur are the ink pairs of section 19 (`on-holo` on each holographic colour, 8.88 at the lowest, on sky); lines, markers, bars, ticks and the zero line need 3:1 there and get the same 8.88. New on the card: the real line on `surface`, the Today rule beside the blur and the Today pill, the inverted tooltip, and the muted axis, zone labels, disabled draft and struck-through day of the picker. `components.html` computes them live with the other pairs, in both themes: 114 pairs checked, 0 below threshold.

  | Use | Pair | Needs | Light | Dark |
  | --- | --- | --- | --- | --- |
  | Lines, markers, bars, zero line on the darkest field | `on-holo` on `holo-sky` | 3 | 8.88 | 8.88 |
  | Real line on the card | `chart-real` on `surface` | 3 | 20.03 | 18.10 |
  | Today rule on the card (diagram 2 and zoomed views) | `chart-today` on `surface` | 3 | 5.55 | 5.48 |
  | Today rule on the opaque blur | `chart-today` on `holo-cream` | 3 | 5.11 | 3.04 |
  | Today pill | `on-accent` on `chart-today` | 4.5 | 5.55 | 6.03 |
  | Chart tooltip | `surface` on `text` | 4.5 | 20.03 | 18.10 |
  | Axis, zone labels, disabled draft, day outside the horizon | `text-muted` on `surface` | 4.5 | 6.18 | 7.88 |

- **Keyboard:** reading order follows the cards. In the controls: the checkboxes, the chips (arrow keys inside the group), the date fields (section 9), "Update comparison". Each chart has its zoom row (two icon buttons and "Show all", disabled when they can do nothing) then one tab stop for the plot; arrows, Home, End and Escape read it, plus, minus, 0 and Shift with an arrow zoom and move it. Each table region is a tab stop for scrolling. The "Validate" links, then on the confirmation the primary and "Keep it as a draft".
- **Nothing by colour alone:** line styles, round marker shapes and names at the end; filled and hatched bars above and below zero; in the grouped form, the pattern of each position and the name with its swatch; ticks named in the legend; group headings in diagram 3; "Reference", "Draft", "Problem:", "Error:", "Estimate"; signs and words on every figure ("costs €30.03 more").
- **Grey scale:** every series is ink on the blur, so a grey-scale render reads the same; checked with the page in grey scale, light and dark, at 375 and 1280 px.
- **Real and estimated:** the blur only after the Today rule and under the category groups, never under the real months, a table, a control or a focus ring (sections 1 and 12, ADR-011).
- **Motion:** none new. Charts appear without animation (the line drawing of section 6 belongs to the trajectory chart of the overview); the Disclosures and the toast follow section 6.

### As built (#240)

Diagram 1 follows this section and the references measure for measure, with these differences, each traced to a rule:

- **Zoom buttons and "Show all" stay focusable when they can do nothing** (`aria-disabled="true"`, a click is ignored, muted text and the not-allowed cursor), instead of the native `disabled` of the references. A native `disabled` would drop the focus to the page when the last Zoom in step reaches 6 months under the keyboard (WCAG 2.4.3, `better-accessibility`: "`aria-disabled` only when it should stay focusable"). "Show all" loses its underline when it can do nothing, as the link button of section 8.
- **Today's month is shared only when every simulation ends it on the same value.** A modification dated before the end of the current month can set them apart; the chart and the table then show each value instead of hiding them behind "every simulation" (the kind reads "Today").
- **The months run edge to edge** on the plot, as in the references, without the 8 px inner padding of section 11.
- **The keyboard hint is read by assistive technology only**, as in the references; the legend stays visible under the chart.
- **Gestures add up before the view moves:** 40 px of pinch for one zoom step, the width of a month of sideways scroll for one month, so a trackpad pinch does not jump from one end to the other. The status is not announced while a drag crosses months, a click reads only its month (not today first), and a reading whose month a pan moves out of view is hidden until an arrow brings it back.

### As built (#241)

- Diagram 2 follows the owner decision of 30 Nov 2026 (grouped by default, `shownId` for one simulation, the selector in #252).
- No Today rule on diagram 2: every month shown is simulated, from today's month, so the blur fills the plot without a fade, as in the references; the Today rule row of the contrast table applies to the zoomed views of diagram 1 only.
- Today's month is the first bar, partial (counted from today), as the table row "from 29 Nov"; DOMAIN and `monthlyIncomeAndExpenses` cover today's month to the last month of the horizon, while the issue said "the months of the range".
- Income counts every inflow from outside the user's accounts, interest and a received loan principal included (DOMAIN, "income the inflows from outside").
- The zoom row, the wheel, the drag and the keyboard reading are shared with diagram 1 (`src/charts/month-zoom.tsx`).

### As built (#242)

- The shape follows the owner decision of 1 Dec 2026 (small multiples, one block per simulation), not the shape of the issue (one group per category with a patterned bar per simulation).
- The 6 categories, Other and the shared order are computed in the chart geometry (`buildCategoryRows`), not in the domain, and `expensesByCategory` keeps the signature of the issue.
- A category absent from a simulation is a zero row there, so the rows line up from block to block.
- When only one category is left after the first 6, it keeps its own row instead of an Other of one (seven rows at most either way).
- A tie in the order goes by category id, uncategorized last, as `expensesByCategory`.
- The blocks and the table are server components: each bar is an SVG rect with a percentage width (a style attribute would be refused by the content security policy), so nothing depends on the pixel width and there is no `useElementWidth`.
- One bar track for every row and every block: the rows of a block share the columns of its list (`subgrid`), and every amount cell holds a hidden copy of the widest amount of the chart, so a percentage gives the same length everywhere. The reference CSS sizes the amount column per row, which drew a 75 % bar at about 80 % next to a shorter amount.
- Category and simulation names wrap rather than being cut, as in the reference, since a cut name in a block that is not focusable could not be read in full by keyboard or touch.
- The table follows the table of diagram 2 (`BarTable`), on the same page: column headings in body text, row headings in medium, rows of about 38 px. The reference draws label-style uppercase muted headings, regular row headings and 48 px rows. To be aligned with the owner, for both tables at once.

### As built (#251)

The comparison page follows this section, with the owner decisions of 7 Dec 2026 (the `s`, `h`, `end` and `at` names; a sharp indicators table with the Estimate pill beside its title; tables closed, 12 months by default, ink figures, the total cost in words), and these differences:

- **Nothing submitted yet:** `/simulations/compare` without a query shows the form and the muted line "Choose 1 to 3 drafts and a horizon, then update the comparison.", no error. "Error: choose 1 to 3 drafts." comes once any of `s`, `h`, `end` or `at` is sent.
- **Draft order:** the drafts compared take the order of the list (newest first), whatever their order in the URL, which is the order a GET form sends the ticked boxes in; the samples, the curves and the columns then always agree with the form.
- **Disabled drafts only with JavaScript:** without it, a disabled box could not be enabled again by unticking another, so every draft stays choosable and the server refuses more than three.
- **Refusals in text:** an `s` that is not a positive whole number or names no scenario reads "Error: this scenario does not exist. Choose the drafts again."; a repeated id is compared once. A horizon other than 6, 12, 24 or custom reads "Error: choose 6, 12 or 24 months, or an end date from <min> to <max>." on the chips; a savings date that is not a calendar date reads "Error: enter a date as year, month and day.". Every refusal is checked before the comparison runs, so a savings date outside the horizon never reaches the domain.
- **Ends on without JavaScript:** the field is always in the form and hidden by CSS (`:has()` on the Custom radio) unless "Custom" is checked, so it appears with or without JavaScript and the form is `noValidate`: the server's text is the only refusal.
- **Unplaced surplus:** one line per source account, in the currency of that account ("€4,400.00 kept in Current account"); amounts of two accounts are never added.
- **Missing rate:** "Problem: no rate from USD to EUR is known, so every total, curve and cost leaves out US account.", one notice per currency, above the form, worded so that one or several accounts read the same.
- **Problems** reuse the sentences of section 19 with the scenario, the label and the type before them, and the "1 problem (Car mats)" cell links to the first notice of each modification.
- **Compare action:** in the list, the link button "Compare" before the icon buttons of a draft (accessible name "Compare <name>"); on the draft page, a secondary link button, full width on a phone. Validate (#253) is not there yet.
- **The "Estimate" pill of the indicators is the neutral pill of section 8,** not the glass tag of the blur: on the card, the glass tag has no visible shape in the light theme (55 % white on white). Its text is the same word.
- **Amounts never break after their minus sign** in the indicators (`white-space: nowrap` on each amount); a cell wraps between words only.
- **Compare in the table** keeps the actions on one line; only the scenario page header wraps them.
- **Date picker bounds:** the dialog opens on the chosen day, or today, moved to the nearest bound when outside them.

### As built (#252)

Diagrams 2 and 3 follow this section, in the order of the cards (What to compare, diagram 1, Indicators, diagram 2, diagram 3), each with its data table in a closed Disclosure, and with these differences:

- **"Simulation shown" is a row of links drawn as choice chips,** not radios: "Every simulation" (the grouped form, by default) then one chip per simulation in the order of the comparison. Each link keeps `s`, `h`, `end` and `at` and adds `bars=<id>`, so a choice applies at once, with or without JavaScript, and the page comes back to the card (`#compare-income-expenses`). The chosen chip is ink with `aria-current="true"`; each chip is a tab stop of its own (links, not an arrow-key group), with the focus ring of section 8 and a height of 44 px. A long name wraps inside its chip rather than being cut. The selector is not drawn on `components.html`.
- **A `bars` that names no compared simulation** (an unknown id, a draft no longer compared, an empty value) shows every simulation, without an error: it only chooses a view.
- **"Update comparison" drops `bars`:** a new set of drafts starts from the grouped form.
- **The first row of the table of diagram 2** gives the day and the short month without the year, in the order of the locale: "from Dec 7" in English, "depuis le 7 déc." in French, where the reference reads "from 29 Nov".

### As built (#253)

The validation follows "Validate a draft", with these differences:

- **The `<title>` is static,** "Validate a scenario | Demain", as on the scenario page: the name would need the database before the session is checked.
- **"From <label>, a <type>."** is one message per type, so French can give each type its article.
- **Dates and signs follow the app:** English dates read "Jan 5, 2027" and the yearly day "Jan 5"; an income amount carries a plus ("+€2,600.00"), an expense its minus. A repeating item with an end and no different last payment adds ", until <date>".
- **No blur and no "Estimate" tag:** what the page lists becomes real planned items (section 12, "Never"), as the references draw it.
- **A refused write** (the planned items refuse it, #275, or the plan changed since the page was read) redirects to the confirmation with `?refused=1`, which shows the error line on top of what the plan is now; it works without JavaScript.
- **The refusal card** keeps the "Draft" pill without the modification count, as the reference; the Edit link is under the notice on every width.
- **The heading of a validated scenario takes the focus** whenever its page opens, the way a validation arrives there, not only after one.

### As built (#295)

"Also changed" follows section 19, with these differences:

- **It is a record, not a recomputation:** the validation stores the names, dates and amounts it ended, changed and noted (DOMAIN, D13), so a planned item renamed or deleted since, or an estimate override changed since, leaves the sentences as they were.
- **Its heading is an `h3` "Also changed"** in body size, the text in 13 px, as "Not turned into planned items" on the confirmation; the hairline is a border, the sentences carry the meaning.
- **A line given two overrides** reads once, with the amount the settings hold (D-B).
- **A scenario validated before the record** shows no "Also changed", and no sentence explains it.
- **Dates and signs follow the app,** as in "As built (#253)": "Streaming ends on Jan 4, 2027." in English; the uncategorized line reads "Uncategorized".

## 21. Open points

These need action before the related work lands in `src/` (details in DECISIONS.md, "Open questions for the owner"):

- **Brume redesign:** Home and Overview are approved (sections 23 and 24). The owner answered seven of the eleven points of section 22, "Open", on 10 Dec 2026 (#301). Points 1 (the inner page template), 2 and 3 are drawn in [section 25](#25-brume-components-and-inner-pages) (B02, #303), approved by the owner on 11 Dec 2026. The calendar, To pay and Link a transaction are drawn in [section 26](#26-brume-calendar-to-pay-and-link) (B03, #304) and wait for the owner's approval. Simulations and the comparison are drawn in [section 29](#29-brume-simulations-and-comparison) (B06, #307), which answers point 8 for them, approved by the owner on 12 Dec 2026. Point 1 for the other screens, 8 and 11 are drawn and approved before the screens they touch are restyled, in the order of the milestone "Brume redesign" and the epic #337 (DECISIONS.md, open question 14).
- **Simulations:** the owner validates the rendered references of section 19 on `components.html`, with the values marked proposed (DECISIONS.md, "Simulations", and open question 12).
- **Charts, curves:** the comparison draws monotone curves and rounded blur and bars (owner, 29 Nov 2026); the trajectory chart of section 11 and its `react/` reference still draw straight segments. Aligning it is proposed, in its own change.
- **Simulations, comparison:** the owner validates the rendered references of section 20, with the values marked proposed (DECISIONS.md, "Simulations: comparison", and open question 13): the grouped form of diagram 2 (its patterns and bar widths, proposed in #241), the default horizon, the URL parameters, the route of the confirmation page, the tables closed by default. The refusals of #275 take the pattern of section 20 once their reasons are decided there.

- **Calendar:** the owner approved the rendered references of section 18 on 24 Nov 2026 and answered open question 9 of DECISIONS.md (the navigation, the due count on a phone, the Overdue pill, the labels by type, the dedicated page of "Link a transaction"). What remains: the "Link a transaction" page itself is to be validated on `components.html`; its route and the default date range of its filters are not decided; whether its account select may widen the list to the other accounts of the same currency is to be confirmed (DECISIONS.md, open question 11). Section 4 should name amber as "needs attention" when its colour rules are next edited (open question 10).

- **Planned items:** the way in on a phone, the fields that cannot change after creation, the limits DOMAIN does not give (months, weeks, window in days), the category of a planned item, and whether a cancelled item can be resumed are listed in DECISIONS.md, "Open questions for the owner", items 4 to 8 (item 4 is answered for the calendar link by #173 Q1). The owner also validates the rendered references of section 17 on `components.html`.

- **Motion on the references:** `components.html` shows the CSS part of section 6 (states, popovers, dialog, disclosure, step editor, flow steps, progress bar, toast in and out). The trajectory line drawing and the page entrance are specified but not drawn: `brand-board.html` would need its bundle rebuilt. They are checked in the app when the chart and the layout land.
- **Values to confirm:** the motion tokens are proposed by role, since the references are still images. The owner confirms them on `components.html` (DECISIONS.md, "Motion").
- **Shimmer values to confirm:** the 1500 ms cycle, the band tone (`control-hover`, since `control` equals `surface-sunken` in the light theme) and the `surface` tone of a block on the page ground are proposed; the owner confirms them on `components.html` (DECISIONS.md, "Motion").
- **Icons of `form-proposals.html`:** it keeps its hand-drawn icons, as the record of the proposals of 11 Nov 2026. `components.html` and `brand-board.html` use Phosphor.
- **Phosphor at 20 px:** its Regular stroke is 1.25 px at that size (1.5 px at 24 px). The owner judges it on `components.html`; drawing icons at 24 px would change the layouts.

## 22. Brume: the identity of the redesign

**Status.** Approved by the owner on 10 Dec 2026 on two rendered mockups, in both themes: [`../redesign/b-brume.html`](../redesign/b-brume.html) (Home, section 23) and [`../redesign/b-dashboard.html`](../redesign/b-dashboard.html) (Overview, section 24), which share [`../redesign/brume.css`](../redesign/brume.css). The record of the choice is in DECISIONS.md, "Redesign Brume".

**How it applies.** Every screen is built in Brume since 23 Dec 2026 (milestone "Brume redesign", epic #337); the "As built" notes say what is in place. For new work, this section wins where it disagrees with sections 1 to 16, and each rule it replaces carries a pointer here. Sections 17 to 20 keep their layouts, behaviour, copy and measures; their tokens map as in "Sections 17 to 20" below. What the two mockups do not draw is listed under "Open" at the end of this section, never guessed. Exact values not repeated here are those of `brume.css` and of the `<style>` of `b-dashboard.html`; the mockups load Outfit from Google Fonts and Phosphor from unpkg for preview only.

### Idea

A private bank at night (dark theme) or at dawn (light theme). A graphite or pale grey ground, lavender grey or graphite text, never pure white and never pure black. One mist made of the colours of the logo sits behind the balance. No shadow: depth comes from the surfaces and from dark glass capsules. Calm, airy, muffled. Weight 500 at most. The gradient of the logo's half-disc is the only thing kept from the previous identity, and the base of every colour.

### Principles

These replace principles 1, 2 and 5 of section 1. Principles 3 (never colour alone), 4 (number first) and 6 (WCAG 2.2 AA) stand.

1. **One mist, behind the balance only.** The mist is a brand moment: the hero of Home and the balance card of Overview, nowhere else, never animated. It carries no meaning, so it may sit behind the real balance (owner, 10 Dec 2026: a deliberate departure from principle 1 for the redesign).
2. **Colour only for categories and the two curves.** The interface is neutral. Colour appears on category marks (8 px dots and the segments of the category bar), on the two curves of the month-end chart and on the focus ring. Amounts are uncoloured: the sign gives the direction (`+`, and the minus sign U+2212), and an internal transfer has no sign and the `ArrowsLeftRight` icon. One exception: on the transaction screens, money in keeps a green (owner, 10 Dec 2026, #301 answer 7 B). They are the screens of B04 (#305): the transaction list and edit page, the to-categorize queue and the add-transaction flow. Money out stays uncoloured there, and Home and Overview stay uncoloured, as approved. The Brume value of that green (`positive`) is given in section 25. Blue no longer means today.
3. **No shadow.** `box-shadow` is not used. A card is `surface` on `bg`. What floats is glass: the shortcuts on the mist, the round buttons, the navigation capsule, the chart tooltip and its Today pill.

### Theme

- Two themes, dark (the reference) and light, on the same tokens: the light theme overrides values only.
- In the app the mechanism of section 3 stays: the `theme` cookie, `data-theme` rendered by the server, System by default through `prefers-color-scheme`, no script. The `localStorage` key and the head script of the mockups are a preview convenience.
- The top bar gains a theme button (`Moon` in dark, `Sun` in light, `aria-pressed`, name "Dark theme"). A switch never animates colours.
- **Decided** (owner, 10 Dec 2026, #301 answer 1 A): a two-state toggle, Light or Dark. It posts `setThemeAction` with the opposite of the theme on screen. When the stored preference is System, CSS shows the button that matches `prefers-color-scheme`, so no script is needed. System stays available in Settings, Appearance.

### Tokens

Names follow section 4 (the project convention); the mockup names are given to read `brume.css`. Colours in OKLCH.

| Token | In `brume.css` | Dark | Light | Use |
| --- | --- | --- | --- | --- |
| `--color-bg` | `--bg` | `oklch(0.145 0.002 286)` | `oklch(0.962 0.004 286)` | Page ground |
| `--color-surface` | `--surface` | `oklch(0.213 0.008 264)` | `oklch(0.993 0.002 286)` | Cards |
| `--color-surface-glass` (new) | `--surface-glass` | `oklch(0.213 0.008 264 / 40%)` | `oklch(0.993 0.002 286 / 55%)` | Glass, always with `backdrop-filter: blur(16px)` and a 1 px `border-glass` border |
| `--color-surface-capsule` (new) | | `oklch(0.213 0.008 264 / 70%)` | `oklch(0.993 0.002 286 / 55%)` | The navigation capsule, with the same blur and border as glass |
| `--color-text` | `--fg` | `oklch(0.854 0.012 286)` | `oklch(0.255 0.012 286)` | Text and amounts |
| `--color-text-muted` | `--fg-muted` | `oklch(0.64 0.02 277)` | `oklch(0.48 0.018 277)` | Small text: labels, details, dates, axis |
| `--color-text-dim` (new) | `--fg-dim` | `oklch(0.6 0.014 269)` | `oklch(0.6 0.014 269)` | 24 px and more only: minor units, the first half of a two-tone sentence. Under 24 px, minor units stay `text`. Also decorative separators hidden from assistive technology (the middle dot of the date line, `aria-hidden`) |
| `--color-divider` | `--line` | `oklch(1 0 0 / 7%)` | `oklch(0.255 0.012 286 / 9%)` | Hairlines between rows, baseline of a chart lane |
| `--color-border-glass` (new) | `--line-strong` | `oklch(1 0 0 / 12%)` | `oklch(0.255 0.012 286 / 15%)` | Border of glass, of round link buttons and of the "To categorize" tag; track of a meter |
| `--color-primary` | `--btn` | `oklch(0.854 0.012 286)` | `oklch(0.255 0.012 286)` | Filled pill button, current navigation item, selected segment |
| `--color-primary-hover` | `--btn-hover` | `oklch(0.9 0.012 286)` | `oklch(0.34 0.012 286)` | Hover of a filled button |
| `--color-on-primary` | `--on-btn` | `oklch(0.145 0.002 286)` | `oklch(0.985 0.003 286)` | Label on `primary` |
| `--color-control-hover` | `--hover` | `oklch(0.28 0.01 264)` | `oklch(0.255 0.012 286 / 6%)` | Hover of round buttons and navigation items |
| `--color-glass-hover` (new) | `--glass-hover` | `oklch(0.25 0.01 264 / 65%)` | `oklch(0.993 0.002 286 / 80%)` | Hover of a glass shortcut |
| `--color-focus` | `--ring` | `#9ac6f8` | `oklch(0.54 0.16 251)` | Focus ring and caret |
| `--color-selection`, `--color-on-selection` (new) | `--selection-bg`, `--selection-fg` | `#9ac6f8`, `on-primary` | `oklch(0.86 0.06 251)`, `text` | `::selection` |
| `--chart-savings` (new) | `--line-savings` | `#f1b28d` | `oklch(0.6 0.13 52)` | Savings curve |
| `--chart-checking` (new) | `--line-checking` | `#6eb1f8` | `oklch(0.55 0.16 251)` | Checking curve |
| `--mist-sky`, `--mist-aqua`, `--mist-rose`, `--mist-peach` (new) | same | `#6eb1f8`, `#bbebf6`, `#f2cee1`, `#f1b28d` | `oklch(0.72 0.13 251)`, `oklch(0.84 0.08 213)`, `oklch(0.82 0.08 345)`, `oklch(0.8 0.11 52)` | The mist only |
| `--mist-opacity`, `--mist-mobile-opacity` (new) | same | 0.8, 0.45 | 0.75, 0.6 | The mist only |
| `--mist-medium-opacity` (new, #316) | | 0.18 | 0.4 | The mist of Home from 761 to 960 px |

The dark values of the curves, the mist and the categories are the colours of the logo's half-disc: sky `#6eb1f8`, blue `#9ac6f8`, aqua `#bbebf6`, rose `#f2cee1`, peach `#f1b28d`, sand `#f9e1cf`. Their light values are darker so that a mark reaches 3:1 on `bg` and `surface`.

**Category marks.** Seven tokens, for 8 px dots and the segments of the category bar only, never on text or as a fill behind it. They are named by hue, so they fit any category; the mockups name them by category, and `brume.css` keeps those names:

| Token | In `brume.css` | Category on the mockups | Dark | Light |
| --- | --- | --- | --- | --- |
| `--cat-peach` | `--cat-housing` | Housing | `#f1b28d` | `oklch(0.6 0.13 52)` |
| `--cat-blue` | `--cat-groceries` | Groceries | `#9ac6f8` | `oklch(0.6 0.11 240)` |
| `--cat-aqua` | `--cat-transport` | Transport | `#bbebf6` | `oklch(0.6 0.1 213)` |
| `--cat-rose` | `--cat-subscription` | Subscriptions | `#f2cee1` | `oklch(0.6 0.14 345)` |
| `--cat-sand` | `--cat-provision` | Provision | `#f9e1cf` | `oklch(0.6 0.1 75)` |
| `--cat-sky` | `--cat-savings` | Savings | `#6eb1f8` | `oklch(0.55 0.16 251)` |
| `--cat-neutral` | `--cat-other` | Other, Leisure, Income | `text-dim` | `text-dim` |

**Decided** (owner, 10 Dec 2026, #301 answer 6 A): each category stores one colour key, chosen in the category form, from the closed set `peach`, `blue`, `aqua`, `rose`, `sand`, `sky` and `neutral` (the default). It takes one migration (B09, #310).

**Tokens of section 4 without a value above:** [section 25](#25-brume-components-and-inner-pages) gives `control`, `border-control`, `positive`, `negative`, `warning`, `danger`, `on-danger` and `backdrop` their Brume values, and removes `surface-sunken`, `accent`, `accent-tint`, the tints, `on-holo`, `chart-real`, `chart-planned` and `chart-today`, naming each replacement. `shadow-overlay` and `shadow-raised` are dropped (principle 3).

**Radii.** `--radius-big` 28 px for cards (24 px under 761 px), `--radius-capsule` 16 px for glass capsules (shortcuts, tooltip), a full pill for buttons, segmented controls, the navigation and tags, a circle for round buttons. No card inside a card.

### Measured contrast

Measured on the mockups on 10 Dec 2026 (WCAG 2.x relative luminance, alpha composited on the ground below).

| Pair | Dark | Light |
| --- | --- | --- |
| `text` on `bg`, on `surface` | 12.66, 11.26 | 14.16, 15.53 |
| `text-muted` on `bg`, on `surface` | 5.86, 5.21 | 5.85, 6.42 |
| `text-dim` on `bg`, on `surface` (24 px and more only) | 5.01, 4.46 | 3.53, 3.88 |
| `on-primary` on `primary` | 12.66 | 15.18 |
| `focus` on `bg`, on `surface` | 11.13, 9.90 | 4.54, 4.98 |
| `chart-savings`, `chart-checking` on `surface` | 9.63, 7.80 | 4.05, 4.79 |
| Category marks on `bg` (lowest) | 5.01 (`cat-neutral`) | 3.41 (`cat-aqua`) |
| Category marks on `surface` (lowest) | 4.46 (`cat-neutral`) | 3.75 (`cat-aqua`) |
| `divider`, `border-glass` | 1.15 to 1.43 | 1.19 to 1.34 |

Every text under 24 px reaches 4.5:1 in both themes. Hairlines and glass borders stay under 3:1: they never carry information alone, and a glass control is identified by its icon or its label (3:1 and 4.5:1 and more). A field border needs 3:1, so `border-glass` cannot be one: fields use `border-control` ([section 25](#25-brume-components-and-inner-pages)). Text over the mist is measured on the rendered mist, below.

**Text over the mist of Home** (#316, 15 Dec 2026; owner: the rendered mist is the measure). Lowest contrast between each text and the pixels painted under it, at 1440, 1280, 1024, 961, 768 and 375 px, with a balance of 10 and of 12 characters. `e2e/home.spec.ts` measures it again on every run.

| Text | Required | Dark | Light |
| --- | --- | --- | --- |
| Date, marker, "Available today" (`text-muted`) | 4.5 | 5.85 | 5.85 |
| h1 (`text`) | 4.5 | 8.34 (375 px) | 12.55 (375 px) |
| Balance (`text`) | 3 | 12.23 (768 px) | 13.64 (768 px) |
| Minor units and currency (`text-dim`) | 3 | 4.15 (768 px) | 3.16 (768 px) |
| Month-end sentence, `text-dim` | 3 | 4.84 (768 px) | 3.40 (768 px) |
| Month-end sentence, `text` | 3 | 5.08 (961 px) | 11.60 (961 px) |
| Lowest point (`text-muted`) | 4.5 | 5.19 (768 px) | 5.27 (768 px) |
| Shortcuts on glass (`text`) | 4.5 | 5.31 (961 to 1440 px) | 13.36 (961 to 1440 px) |

Three rules keep it: the mist drops to `--mist-medium-opacity` from 761 to 960 px, where the balance sits over it; a long balance takes a smaller size; the lowest point wraps at 36 % of the width.

**As built** (#312, 13 Dec 2026): the tokens of the app carry these values, with the type scale of section 25 (sizes and line heights in `tokens.css`, mapped per role in `globals.css`; the variants under 761 px come with the screens). The base layer sets `tabular-nums` on `:root`, `::selection` in `selection` and `on-selection`, `caret-color` in `focus`, `scrollbar-color` in `text-dim` on `bg`, and a 4 px underline offset on links.

### Typography

- **Face:** Outfit, weights 300, 400 and 500, one family. Self-hosted as a WOFF2 subset under the SIL Open Font License and loaded with `next/font/local`, like Host Grotesk today (section 2: never from a CDN). No weight above 500.
- **Source** (owner, 10 Dec 2026, #301 answer 10 A): the variable TTF and `OFL.txt` are downloaded once, at development time, from the `google/fonts` repository on GitHub, and subset with fontTools, a Python tool used in development only and not an npm dependency. The WOFF2 and the licence are committed; nothing is fetched at runtime.
- **Logo:** unchanged. The wordmark keeps its Host Grotesk outlines (section 13).
- **Figures:** `font-variant-numeric: tabular-nums` on the root.
- **French thousands separator:** `Intl` writes U+202F, which renders 0.147 em wide on the mockups: the groups of digits look glued. Keep the `Intl` output, as section 5 says: in the shipped subset, map U+202F to the glyph of the no-break space U+00A0 (the width approved on the mockups, which write U+00A0), with the same fontTools step as for Host Grotesk, and measure the width again after each font update. The amount parser does not change.
- **As built** (#311, 13 Dec 2026): `src/app/fonts/Outfit-Variable.woff2`, built by `scripts/fonts/build-outfit.py`. At 40 px, weight 300, "1&#x202F;296" and "1&#x00A0;296" both measure 103 px in Chromium, and "111" and "888" both 70.8 px with the root `tabular-nums` (`e2e/font.spec.ts`).
- **Dates** such as "10 déc." never break between the day and the month: dates in rows and sentences take `white-space: nowrap`.
- **Two-tone sentences:** the first half in `text-dim`, the figure in `text`, at 24 px and more only ("End of December, €11,660.87 planned.").

| Role | Home, wide | Overview, wide | Under 761 px |
| --- | --- | --- | --- |
| Balance "Available today" | `clamp(52px, 7.8vw, 112px)`, 300, line height 0.9, tracking -0.02 em | 72 px (64 px from 761 to 1100 px), 300, line height 0.95 | Home `clamp(48px, 13.8vw, 52px)`, Overview 44 px |
| Month-end sentence | `clamp(24px, 2.5vw, 36px)`, 300, line height 1.17 | 24 px, 300 | 24 px |
| Date and h1, on one line | 15 px, 400 (date `text-muted`, h1 `text`) | 15 px | 14 px |
| Section or card title (h2) | 36 px, 300, tracking -0.01 em | 20 px, 400, line height 28 px | Home 28 px, Overview 20 px |
| Subtitle in a card (h3) | | 15 px, 400, `text-muted` | 15 px |
| Account amounts | 40 px, 300 | 24 px, 300 | Home 28 px, Overview 24 px |
| Month figures | 40 px, 300 | 28 px, 300 | 24 px |
| List labels and list amounts | 17 px, 400 | 15 px, 400 | 15 to 16 px |
| Details, labels, dates, axis | 13 to 15 px, 400, `text-muted` | 13 px | 12 to 14 px |
| Add transaction button | 15 px, 500 | 15 px, 500 | Icon only |
| Navigation labels | 14 px, 400 | 14 px | 11 px under a 21 px icon |

### Space, layout and targets

- **Steps:** 4, 8, 12, 16, 20, 24, 28, 32, 48, 64, 96 px.
- **Page edge:** 32 px; 24 px on Overview from 761 to 1100 px; 16 px under 761 px.
- **Widths:** the mockups use media queries; the app keeps the container query on the app frame of section 6, with the same thresholds. Phone layout up to 760 px. The full navigation capsule is 909 px wide, so it shows from 961 px; from 761 to 960 px the four-item capsule is used and Settings moves to the top bar (measured: at 768 px the full capsule ran 70 px off each side). Home stacks its two lower blocks up to 1279 px; Overview uses 12 columns from 1101 px, two narrower pairs from 851 to 1100 px and one column up to 850 px.
- **Cards:** `surface`, radius 28 px (24 px under 761 px), no border, no shadow, `overflow: hidden`; padding 28 px on Overview, 40 px for the chart card of Home, 20 px under 761 px.
- **Glass:** `surface-glass`, `backdrop-filter: blur(16px)`, a 1 px `border-glass` border. Only for what floats: the shortcuts on the mist (radius 16), the round icon buttons, the navigation capsule (filled with `surface-capsule`), the chart tooltip (radius 16) and the Today pill.
- **Targets:** 44 x 44 px under 761 px. On wide screens a few visuals are smaller (the 36 px round link of a card, the 36 px segments of the horizon control); each keeps a 44 px hit area, as section 6 asks (the mockups draw them without it).
- **Focus:** a 2 px `focus` outline with a 2 px offset on every control. Surfaces of the browser follow the palette: `::selection`, `caret-color`, `scrollbar-color` (`text-dim` on `bg`), `text-underline-offset: 4px`.

### Top bar

- **Wide** (72 px high, no fill, over the mist): the horizontal lockup 28 px high (colour reverse in dark, colour in light), a link to `/` named "Demain, home", with `aria-current="page"` on Home only. At the right, 12 px apart: round glass buttons of 48 px for Hide amounts (`Eye`) and the theme, then the filled pill "Add transaction" (48 px high, padding 0 24 px, `Plus` icon).
- **Under 961 px:** Settings (`GearSix`) joins the round buttons. **Under 761 px** (64 px high, 16 px edges): the lockup 24 px high, round buttons of 44 px, 8 px apart, and "Add transaction" becomes a round filled `+` with that name.

### Hide amounts

New with the redesign. The `Eye` button has `aria-pressed` and the name "Hide amounts", which becomes "Show amounts" with `EyeSlash` once pressed. Pressed, every amount of the page is blurred by 7 px (`filter`), cannot be selected and is `aria-hidden="true"`; the blur fades in 180 ms.

**Decided** (owner, 10 Dec 2026, #301 answer 2 A): the choice is remembered in an `amounts` cookie for one year, like `theme`, rendered by the server and applied on every page, data tables and chart tooltips included.

**As built** (#314, 14 Dec 2026): every amount rendered as text goes through the `Amount` component (`src/components/amount.tsx`), in table cells, tooltips and live regions too. The root layout reads the cookie once and gives the state to `AmountsProvider` and to the top bar button (`src/app/amounts/amounts-toggle.tsx`). Hidden, `Amount` adds the `amount-hidden` class and `aria-hidden="true"`; the blur uses `--motion-duration-blur` and `--motion-ease-enter`, so it is immediate under reduced motion. An amount inside a translated sentence stays a part of its own (`fillTemplateParts` in `src/charts/trajectory-types.ts`, or `t.rich` with an `<amount>` tag). Never put an amount in an `aria-label`, a `title` or an SVG `<title>`: a hidden amount would still be read. Axis ticks and SVG labels are not wrapped (a `span` is not valid in SVG). Amount input fields stay readable.

### Navigation

These replace "Navigation, wide" and "Navigation, narrow" of section 6 (owner, 10 Dec 2026: one capsule at every width).

- One floating glass capsule, fixed, centred, 24 px above the bottom (16 px under 761 px).
- **From 961 px:** Overview, Calendar, Transactions, Accounts, Imports, Planned, Simulations, a 1 px vertical divider, then Settings as an icon button with its name. Items 44 px high, padding 0 16 px, a 19 px icon and a 14 px label in `text`; the capsule is 56 px high with a 6 px padding. The current item is a filled `primary` pill with `on-primary` text and `aria-current="page"`.
- **Up to 960 px:** Overview, Calendar, Accounts, Simulations. From 761 to 960 px they keep the wide items (a 19 px icon beside a 14 px label, 44 px high, a 56 px capsule), about 500 px wide and centred. Up to 760 px the capsule spans the width minus 16 px on each side and is 64 px high, with items 52 px high and a 21 px icon above an 11 px label. The other pages stay in the More list of `/settings` (section 6, unchanged).
- Content keeps 132 px (Home) or 120 px (Overview) under its last block, 100 px under 761 px, so nothing hides under the capsule.
- **Routes:** `/` is Home and `/dashboard` is Overview. The Overview item leads to `/dashboard`; the logo leads to `/` (owner, 10 Dec 2026).
- **To pay and To categorize** leave the navigation: their counts become the two shortcuts of the balance on Home and Overview ("7 transactions to categorize", "2 payments due").
- **A shortcut at zero** (owner, 10 Dec 2026, #301 answer 3 A): the glass capsule stays with words of done, "Rien à catégoriser" / "Nothing to categorize" and "Aucun paiement à régler" / "No payment due". It is not a link, has no arrow and its text is `text`: `text-muted` fell to 2.50:1 on the glass over the mist (owner, 15 Dec 2026, #316).
- **Icons** as drawn: Overview `SquaresFour`, Calendar `CalendarBlank`, Transactions `ArrowsLeftRight`, Accounts `Wallet`, Imports `UploadSimple`, Planned `CalendarCheck`, Simulations `ChartLine`, Settings `GearSix`.
- **As built** (#313, 14 Dec 2026): `src/app/navigation/app-shell.tsx` renders the top bar, the content, then the capsule, in that reading order (skip link, top bar, content, capsule). One list serves every width: the container query of the frame hides the `wideOnly` items under 961 px and the top bar Settings button from 961 px. The current item: `/dashboard` is Overview; `/planned/due` and `/planned/link` are Calendar, not Planned, since both are reached from the calendar header; `/` marks no item, the logo carries `aria-current`. Until B16, `/dashboard` renders the Home page. Toasts and the scroll padding keep 92 px above the bottom at every width (`--capsule-clearance`: 56 + 24 + 12 px wide, 64 + 16 + 12 px under 761 px). Round buttons come from `roundButtonClass("glass" | "filled")` in `src/components/round-button.ts`, a plain module so server components can call it. Two utilities of `globals.css` carry the shared rules: `glass` (the surface, its border and blur) and `motion-press` (the 0.97 press on `transform` only, never a colour, so a theme switch does not fade). The frame is the named container `frame`, so a round button keeps 48 px inside a narrower container of a page. The capsule sits at `z-index: 1`, under a menu opened from the content. Hover follows the issue: `glass-hover` on round glass buttons, `primary-hover` on the filled one, `control-hover` on capsule items. The theme button is a form of two submit buttons; `src/app/theme/theme-toggle.module.css` shows one from `data-theme`, or from `prefers-color-scheme` when it is absent.
- **As built** (23 Dec 2026): the capsule has its own fill, `surface-capsule` (the glass in light, 70 % in dark), and its labels are in `text`, not `text-muted`: with a primary button scrolled under it, `text-muted` on `surface-glass` fell to 2.34:1 in light and 1.08:1 in dark. `tests/design/capsule-contrast.test.ts` holds the 4.5:1.
- **As built** (#401, 25 Dec 2026): while an update is available, the Settings entry (top bar under 961 px, capsule from 961 px) carries an 8 px dot at the top end corner of the gear, in the colour of the icon (`currentColor`, so it keeps its contrast on the current item), drawn as a border so forced colours keep it visible, `aria-hidden="true"`; the link name carries it in words ("Settings, update available").

### Icons

Phosphor, **Light** weight (replacing Regular in section 7), 20 px, in `currentColor`. The table of section 7 keeps its other icons. A round link button carries `ArrowUpRight`; an internal transfer `ArrowsLeftRight`. One glyph is drawn: a six-branch asterisk in SVG (2 px stroke, 0.8 em, `aria-hidden`) between "Today" and "Month end", once per page.

### Motion

These replace the matching rows of section 6; its tokens, its "Never" list and its reduced-motion rule stand.

| Moment | Motion |
| --- | --- |
| Home and Overview load | None: everything is visible at once. The page fade of section 6 does not apply to them |
| Any other page loads | The page fade of section 6 stays, 200 ms (owner, 10 Dec 2026, #301 answer 5 B) |
| Press on a button or a link | `transform: scale(0.97)`, 120 ms, ease-out (replaces "size and position never change" for a press) |
| Hover, under `(hover: hover) and (pointer: fine)` only | Tone change to `control-hover`, `glass-hover` or `primary-hover` |
| Horizon segmented control | The selected pill slides in 200 ms, `cubic-bezier(0.23, 1, 0.32, 1)`, on `transform` |
| Horizon change | The planned part of the curves fades in over 160 ms |
| Chart tooltip | Opacity, 120 ms, ease-out |
| Hide amounts | The blur fades in 180 ms, ease-out |
| Theme switch | None |

**As built** (#313, 14 Dec 2026): `src/app/template.tsx` is a client component that reads the pathname and puts the `motion-enter` class on its wrapper except on `/` and `/dashboard` (`src/app/page-fade.ts`). The fade still runs from the stylesheet from the first paint, with no `style` attribute; a route group was not used, so the page folders stay where they are.

With `prefers-reduced-motion: reduce`, every duration is 0, fades included.

### The mist

- **Home:** one element behind the hero, 760 x 608 px, at the top right of the page: four radial gradients (`mist-sky`, `mist-aqua`, `mist-rose`, `mist-peach`) along a diagonal from the top right to the bottom centre, `filter: blur(40px)`, `opacity: var(--mist-opacity)`, and a mask that fades its first and last 120 px (a blur is cut at the box of its element; the mask hides the cut). Under 761 px: 500 x 280 px at `right: -100px; top: -40px`, blur 22 px, `--mist-mobile-opacity`, masked over its left half and its bottom.
- **Overview:** inside the balance card, clipped by its radius: 560 x 420 px at `right: -80px; top: -100px`, blur 40 px; under 761 px, 360 x 300 px at `right: -120px; top: -90px`, blur 32 px.
- Always `aria-hidden` and `pointer-events: none`, never animated. It replaces the holographic signature of section 12 for brand moments. Simulations mark an estimate with a dashed outline and a band after Today, without a visible tag ([section 29](#29-brume-simulations-and-comparison)).

### The month-end chart

On Home and Overview it replaces the trajectory chart of section 11. The rules of section 11 stand unless this list says otherwise.

- **Data:** unchanged (DOMAIN, "The real chart"; ADR-011): the month-end totals of the checking accounts and of the savings, real up to the last complete month, then dated planned items only.
- **Lanes:** two lanes stacked in one SVG and sharing the month axis, Savings on top and Checking below, each with its own vertical scale fitted to its values and its name written in the lane after an 8 px dot of its colour. No vertical axis and no grid, only the baseline of each lane in `divider`. The scale does not include zero: the chart shows the shape, and the values are read in the tooltip and the table (a departure from section 11, as rendered on the approved mockups).
- **Curves:** monotone, 1.5 px, `chart-savings` and `chart-checking`; solid for real months, dashed `5 5` for planned ones. No glow.
- **Today:** a 1 px `text-dim` rule and a glass pill "Today" (13 px); a round marker on each curve at the month of today.
- **Size:** 340 px high on Home (240 px under 761 px), 200 px on Overview (220 px under 761 px), drawn at the width of its container (`ResizeObserver` on the mockups), never a scaled viewBox. Months in 13 px `text-muted`; one month in two under 480 px.
- **Horizon:** a segmented control named "Months ahead", 3, 6 (default) and 12 months; the six real months always show. Under 1101 px on Overview and under 761 px on Home it spans the card width under the title, with 44 px segments.
- **Reading:** the plot is focusable; Left and Right move one month, Escape hides the reading. The glass tooltip gives the month in 15 px, its kind ("Real" or "Planned, dated") and both values with their names in 17 px.
- **Accessible:** `role="img"` with the label "Month-end balances of the checking accounts and the savings", and a data table with the same months. The mockups make it visually hidden; the app shows it in a Disclosure closed by default under the chart, "Voir les valeurs" / "See the values", like the tables of the comparison in section 20 (owner, 10 Dec 2026, #301 answer 4 A).
- **Hint** under the title: "Real values up to November, then dated planned items. Nothing else is estimated."

**As built** (#315, 15 Dec 2026): `MonthEndChart` (`src/charts/month-end-chart.tsx`), its table (`month-end-table.tsx`) and its pure geometry (`month-end-geometry.ts`). It takes the data `monthEndSeries` returns (`src/app/month-end-series.ts`, shared with the chart of section 11), ready strings, and no card: the page gives it. The stylesheet sets the plot height from the app frame and the SVG is drawn at the measured size. Three departures from the mockups: the Checking lane keeps at least 36 px for its curve (on 200 px the mockup left 12 px, a flat line); month names are spaced further than one in two when 12 planned months would print them over each other; the tooltip sits beside the month read instead of at a fixed share of the width. A lane name has a 4 px `surface` halo, since the Today rule can cross it on a phone. The planned curves fade only after a change of horizon, never at page load. When nothing is planned there is no horizon, no Today rule, and the markers stay on the last real month. The tooltip is a sibling of the SVG, because `role="img"` hides its children from assistive technology. The segmented control of [section 25](#25-brume-components-and-inner-pages) is built with it, in `globals.css`; its raised variant (the transaction type) keeps a `control` pill without shadow until section 27 is built, so red and green stay readable.

### Sections 17 to 20

Their layouts, behaviour, copy and measures stay. Their tokens keep their names and take the Brume values above. What Brume has not drawn stays Open:

| Used in sections 17 to 20 | Under Brume |
| --- | --- |
| Ink fill for a chosen chip, segment or date | `primary`, same meaning |
| Sidebar, tab bar, More list | The capsule above; the More list is unchanged |
| Blue for today (calendar cell, Today chip, chart rule) | The chart marks today with a glass pill and a `text-dim` rule; chips and days take the today mark of [section 25](#25-brume-components-and-inner-pages); the calendar draws it in [section 26](#26-brume-calendar-to-pay-and-link), under the day number of a wide cell and at the foot of a phone cell |
| Amber, red and green (needs attention, errors, money in and out) | `warning`, `negative` and `positive` of [section 25](#25-brume-components-and-inner-pages); green for money in on the transaction screens only (principle 2); red and amber always with a word or an icon |
| Holographic blur and "Estimate" tag (simulations) | A dashed `border-control` outline on blocks and a `control` band after Today on charts; no visible tag on simulation screens, the word kept for assistive technology ([section 29](#29-brume-simulations-and-comparison)) |
| `surface-sunken` panels and zones | `control` or a `divider` rule ([section 25](#25-brume-components-and-inner-pages); no card inside a card) |
| `shadow-overlay` on popovers, dialogs and toasts | Solid `surface-float` with a `border-glass` border for popovers and toasts, `surface` over `backdrop` for dialogs ([section 25](#25-brume-components-and-inner-pages)) |
| Fields and pickers of section 9 | [section 25](#25-brume-components-and-inner-pages), with the 3:1 `border-control` border |

### Open

Listed in section 21 and in the open questions of `docs/ROADMAP.md`. Each open point is drawn and approved before the related work lands in `src/`. The owner answered points 2 (in part), 4, 5, 6, 7, 9 and 10 on 10 Dec 2026 (#301); the answers are recorded in this section.

1. Answered for the template ([section 25](#25-brume-components-and-inner-pages), approved on 11 Dec 2026): the inner page template, dialogs, toasts, empty, error and loading states, and the system pages. Drawn for the calendar, To pay and Link a transaction in [section 26](#26-brume-calendar-to-pay-and-link) (B03, #304, awaiting the owner's approval), and for transactions, categories and the add-transaction flow in [section 27](#27-brume-transactions-categories-and-the-add-transaction-flow) (B04, #305, approved on 12 Dec 2026), and for imports and the import review in [section 28](#28-brume-imports-and-review) (B05, #306, approved on 12 Dec 2026), and for simulations and the comparison in [section 29](#29-brume-simulations-and-comparison) (B06, #307, approved on 12 Dec 2026). The other screens (accounts, planned items, settings) were composed on the template of section 25 with their issue (#322, #327, #333).
2. Answered in [section 25](#25-brume-components-and-inner-pages) (approved on 11 Dec 2026): `warning`, `negative`, `danger` and `positive`. Decided: money in keeps a green on the transaction screens (principle 2).
3. Answered in [section 25](#25-brume-components-and-inner-pages) (approved on 11 Dec 2026): fields with a 3:1 `border-control` border, solid `surface-float` for pickers and popovers, `surface` for dialogs.
4. Decided: a stored colour key per category ("Category marks").
5. Decided: a Light or Dark toggle, System in Settings ("Theme").
6. Decided: a one-year cookie, every page, tables and tooltips included ("Hide amounts").
7. Decided: the capsule stays, in words of done ("Navigation").
8. Answered for simulations in [section 29](#29-brume-simulations-and-comparison) (B06, #307, approved on 12 Dec 2026): the estimate signal is a dashed outline and a band after Today, meaning not yet real, with no visible tag. The today mark is chosen in [section 25](#25-brume-components-and-inner-pages) and drawn on the calendar in [section 26](#26-brume-calendar-to-pay-and-link) (answered for the calendar, awaiting the owner's approval).
9. Decided: shown in a closed Disclosure ("The month-end chart").
10. Decided: the page fade of section 6 stays on every page except Home and Overview ("Motion").
11. Closed (15 Dec 2026, #316): text over the mist, measured on the rendered mist ("Measured contrast").

## 23. Home (`/`)

**Status.** Approved by the owner on 10 Dec 2026 on [`../redesign/b-brume.html`](../redesign/b-brume.html), dark and light. The essentials, with air. The tokens, top bar, navigation, mist, chart and motion are those of section 22.

**Reading order:** the balance (where I am, where I will be), the shortcuts to handle, the accounts, the chart, what comes before month end, the current month. No simulation on this page: only real values and dated planned items.

**Wide composition** (1440 px):

1. **Top bar.** The logo carries `aria-current="page"`.
2. **Hero**, at least 600 px high, a grid of `1fr 320px` with a 64 px column gap, the mist behind it.
   - Top left: the date and the h1 on one line, separated by a middle dot in `text-dim` with `aria-hidden`.
   - Middle left: "Today", the asterisk, "Month end" (15 px `text-muted`, the marker of the two figures); "Available today" (15 px `text-muted`); the balance, its minor units and currency in `text-dim`.
   - Bottom left: the two-tone sentence on two lines at most; under it in 15 px `text-muted`, the lowest point of the checking account.
   - Bottom right: the two shortcuts, glass capsules of 320 x 78 px, 12 px apart, radius 16, text 17 px and a round 40 px `ArrowUpRight` at the right. They lead to the to-categorize queue and to the To pay page.
3. **Accounts** (h2, 96 px above): a list, not cards. Rows of 96 px at least, between `divider` hairlines, on a grid of `minmax(230px, 1fr) 220px minmax(200px, auto)` with 32 px gaps (`1fr 200px auto` with 24 px gaps and a 140 px meter from 761 to 960 px): the name in 17 px and the detail in 13 px `text-muted`; a 2 px meter, 200 px wide (track `border-glass`, fill `text`), for a savings account with a ceiling, with "Full" in 13 px when full; the amount in 40 px at the right.
4. **Month-end balances** (96 px above): the chart card, radius 28, padding 40, the h2 at the left and the horizon at the right, the hint in 15 px `text-muted`, the chart 340 px high.
5. **Two blocks** (96 px above), in columns of `7fr` and `5fr` with a 64 px gap, one above the other up to 1279 px:
   - **Upcoming to month end:** rows of 64 px between hairlines, on a grid of `72px 8px 1fr auto` with 12 px gaps: the date in 15 px `text-muted`, the category dot, the label in 17 px and its detail in 13 px `text-muted`, the amount in 17 px. A provision shows a 2 px meter of 78 px and "47 % left" under its detail. A transfer shows `ArrowsLeftRight` instead of a sign. Then a pill link "See the calendar", 44 px high, bordered `border-glass`.
   - **The current month:** a 2 x 2 grid of figures (label 13 px `text-muted`, value 40 px 300) with hairlines between them; then in 17 px `text-muted` the sentence on the largest outflow, the category in `text` 500 after its dot.
6. **Navigation capsule**, then 132 px of space.

**Under 761 px:** one column, 16 px edges, in the reading order. The hero loses its minimum height; the shortcuts span the width, 64 px high, 10 px apart. Sections are 64 px apart with h2 at 28 px. An account row puts the meter under the name and the 28 px amount at the right of both. The chart card takes radius 24 and padding 20, the horizon spans the width under the title, the chart is 240 px high. Upcoming rows are 68 px high at least, on `53px 8px 1fr auto` with 8 px gaps (`48px` under 391 px): the date in 13 px, the label and the amount in 15 px, the detail in 12 px.

**Copy.** French as approved; English proposed for `messages/en.json`.

| Element | French | English |
| --- | --- | --- |
| Page title | Accueil | Home |
| Date | Jeudi 10 décembre 2026 | Thursday, December 10, 2026 |
| Marker | Aujourd'hui, Fin du mois | Today, Month end |
| Balance label | Disponible aujourd'hui | Available today |
| Two-tone sentence | Fin décembre, 11 660,87 € prévus. | End of December, €11,660.87 planned. |
| Lowest point | Point bas du compte courant : 1 296,93 € le 28 déc. | Lowest point of the checking account: €1,296.93 on Dec 28. |
| Shortcuts | 7 transactions à catégoriser ; 2 paiements à régler | 7 transactions to categorize; 2 payments due |
| Shortcuts at zero (#301 answer 3) | Rien à catégoriser ; Aucun paiement à régler | Nothing to categorize; No payment due |
| Chart table disclosure (#301 answer 4) | Voir les valeurs | See the values |
| Section titles | Comptes ; Soldes de fin de mois ; À venir d'ici la fin du mois ; Décembre, au 10 | Accounts; Month-end balances; Upcoming to month end; December, to the 10th |
| Account details | Fin de mois prévue 1 296,93 € ; Plafond 22 950,00 € (rempli à 37 %) ; Plein · déborde vers Livret A | Planned month end €1,296.93; Ceiling €22,950.00 (37 % full); Full · overflows into Livret A |
| Horizon | Mois à venir : 3 mois, 6 mois, 12 mois | Months ahead: 3 months, 6 months, 12 months |
| Provision detail | Provision · reste 42,30 € sur 90,00 € ; 47 % restant | Provision · €42.30 left of €90.00; 47 % left |
| Transfer | Virement interne | Internal transfer |
| Month figures | Entrées, Sorties, Net du mois, Épargne du mois | In, Out, Net for the month, Saved this month |
| Largest outflow | La plus grosse sortie vient de Logement : 45 % des sorties. | The largest outflow is Housing: 45 % of outflows. |
| Links | Voir le calendrier ; Aller au contenu | See the calendar; Skip to content |
| Top bar | Demain, accueil ; Masquer les montants ; Afficher les montants ; Thème sombre ; Réglages ; Ajouter une transaction | Demain, home; Hide amounts; Show amounts; Dark theme; Settings; Add transaction |

**Accessibility.** One h1, an h2 per block, `header`, `nav` and `main`, a skip link, `aria-pressed` on the two toggles, a name on every icon button, the chart label and table of section 22. A meter is `role="img"` with its words ("Ceiling 37 % full", "Full"); the words are also written next to it. The two-tone sentence has no accessible name of its own: a paragraph cannot be named, and its visible words read well.

**As built** (#316, 15 Dec 2026): `src/app/page.tsx` and `src/app/home/`. Each block reads its own cached figures behind its own `Suspense`, so the titles paint first. `splitAmount` (`src/domain/money.ts`) cuts the balance into its whole and minor parts from `Intl.NumberFormat.formatToParts`. The h2 share the `section-title` utility with the Home variant of the month-end chart. The currencies without a rate are named under the month-end sentence (rate of today) and under the month figures (rate of the date of each flow), only when there are any: the two lists can differ, so they are not merged. An amount never wraps and is never cut: from 12 characters the balance goes down to 5.5 % of the width (10 % under 761 px), which also keeps its last figures out of the mist, and the four month figures share one fluid size, 40 px at most, smaller when one of them is that long. Without an open account, the list gives way to one sentence and the secondary "Add an account" button opening the Add dialog ([section 25](#25-brume-components-and-inner-pages), "Add dialog"). When upcoming items are empty and at least one open account exists, the upcoming list offers the secondary "Add a planned item" button; without an account it shows text only, since the accounts list already asks for one. Overview reuses these blocks with the `overview` variant (section 24).

## 24. Overview (`/dashboard`)

**Status.** Approved by the owner on 10 Dec 2026 on [`../redesign/b-dashboard.html`](../redesign/b-dashboard.html), dark and light. The data of Home plus the outflows by category and the recent transactions, in a dense grid: on a 1440 x 900 screen, the balance, the accounts, the chart and the upcoming items read without scrolling (bottom of row 2 measured at 805 px, target 812 px at most, above the capsule).

**Grid** (from 1101 px): 32 px edges, 12 columns, 24 px gaps, the cards of a row stretched to the same height.

0. Top bar. The logo has no `aria-current` here.
1. Title row: the date and the h1 "Overview" on one line, 8 px above and 16 px below.
2. Row 1: **Balance** (8 columns) and **Accounts** (4).
3. Row 2: **Month-end balances** (8) and **Upcoming to month end** (4).
4. Row 3: **The current month** (7) and **Recent transactions** (5).
5. 120 px of space for the capsule.

From 851 to 1100 px: 24 px edges, spans of 7 and 5, 7 and 5, then 6 and 6; the balance card puts its shortcuts in two columns under the figures and its balance at 64 px; the horizon spans the chart card under its title; the two halves of the current month stack. Up to 850 px: one column. Up to 760 px: 16 px edges and gaps, cards of radius 24 with a 20 px padding.

**Cards.** `surface`, radius 28, padding 28, no border, no shadow. Header: the h2 at the left; when the card leads to a page, a round link button at the right, 36 px (44 px under 761 px, and a 44 px hit area everywhere), a 1 px `border-glass` border, transparent, `ArrowUpRight` at 18 px, `control-hover` on hover. 16 px under the header.

- **Balance:** the mist inside. Left column, top to bottom: the Today marker with the asterisk (margin 16 below); "Available today" (8 below); the 72 px balance; 20 px; the two-tone sentence at 24 px; 6 px; the lowest point in 15 px `text-muted`. Bottom right, on the padding: the two glass shortcuts of Home at 300 x 64 px, 12 px apart. At least 292 px high.
- **Accounts:** round link "See accounts". Three rows of 64 px between hairlines (none under the last), on `1fr auto` with 16 px gaps: the name in 15 px, the detail in 13 px `text-muted`, then for a savings account a 2 px meter of 120 px, 6 px below; the amount in 24 px 300 at the right, centred. Under 761 px rows take their height with 14 px of vertical padding.
- **Month-end balances:** the chart of section 22, its hint in 13 px `text-muted` with 12 px below, 200 px high.
- **Upcoming to month end:** round link "See the calendar"; no link at the bottom. Rows of 48 px (64 px for a provision and its meter) between hairlines, on `48px 8px 1fr auto` with 12 px gaps (8 px under 761 px, rows of 60 px at least): the date in 13 px `text-muted`, the dot, the label in 15 px with its detail in 13 px under it, the amount in 15 px. The provision meter is 54 px wide.
- **The current month:** round link "See the synthesis" to `/synthesis` (owner, 10 Dec 2026, #301 answer 8 B; the name follows the other round links and is proposed); two equal halves, 32 px apart, without a rule between them; under 1101 px they stack, with a `divider` hairline between them and 20 px above and below it.
  - Left: the 2 x 2 figures of Home at 28 px (24 px under 761 px), then 20 px below, the sentence on the largest outflow in 15 px `text-muted`.
  - Right: the h3 "Outflows by category"; 12 px; a stacked bar 8 px high, radius 4, one segment per category in the order of the legend, its width proportional to the amount, 2 px between segments; 16 px; a legend of 32 px rows: the dot, the name in 15 px, the amount in 15 px aligned right, the share in 13 px `text-muted` in a 40 px column aligned right. The mockup shows four categories then Other, largest first; shares are rounded to sum to 100 %. The bar is `role="img"` with the label "Breakdown of December outflows by category"; the legend writes every value.
- **Recent transactions:** round link "See transactions". Six rows of 52 px, the grid of Upcoming. An uncategorized transaction has a hollow dot (1 px ring in `text-muted`) and, in place of its category, the tag "To categorize": 13 px `text`, 22 px high, padding 0 8 px, a pill bordered `border-glass`. The word carries the state.

**Copy.** Everything of Home that appears here keeps the same words; in addition:

| Element | French | English |
| --- | --- | --- |
| Page title | Aperçu | Overview |
| Card links | Voir les comptes ; Voir le calendrier ; Voir les transactions ; Voir la synthèse | See accounts; See the calendar; See transactions; See the synthesis |
| Subtitle and bar label | Sorties par catégorie ; Répartition des sorties de décembre par catégorie | Outflows by category; Breakdown of December outflows by category |
| Card title | Transactions récentes | Recent transactions |
| Tag | À catégoriser | To categorize |
| Others | Autres | Other |
| More upcoming items | 2 autres d'ici la fin du mois | 2 more before month end |
| Empty | Aucune sortie ce mois-ci. ; Aucune transaction pour l'instant. | No outflow this month. ; No transaction yet. |

**Accessibility.** As Home: one h1, an h2 per card and an h3 for the breakdown, `aria-current="page"` on the Overview item, a name on every round link, the chart label and table, no information by colour alone (every category is named, every share written).

**As built** (#317, 17 Dec 2026): `src/app/dashboard/`, on the blocks of `src/app/home/`. `src/app/home/variant.ts` gives each block the stylesheet of its page: both define the same sized classes. The balance card has an h2 "Balance" for screen readers only: the mockup starts on the Today marker and shows no title. Upcoming shows five rows, then how many are left until the month end, in words and without a link. The bar takes its widths from the amounts, not from the rounded shares, and its 2 px gaps are lines of the `surface` colour over the boundaries, because the content security policy refuses a style attribute. "To categorize" follows the rule of the queue: a transfer has no category and never waits for one. The mist fades to the left and the bottom through a mask, and takes the medium opacity from 761 to 1100 px and under 361 px: without it, the cents, the lowest point and the first shortcut fell under the AA contrast in dark. The closed "See the values" (#301 answer 4), which the mockup does not have, keeps its 48 px target but takes 20 px of the card padding: the bottom of row 2 is at 809 px with three accounts at 1440 x 900, 839 px when the chart names a currency without a rate. Its amounts stay uncoloured (#301 answer 7) and the page has no entrance fade (answer 5). Empty lists follow [section 25](#25-brume-components-and-inner-pages): Accounts offers "Add an account", Upcoming offers "Add a planned item" when an account exists, and Recent transactions offers "Add a transaction" (opening `/transactions/new`) when an account exists; without an account, only Accounts shows an add button.

## 25. Brume: components and inner pages

**Status.** Drawn on [`../redesign/b-components.html`](../redesign/b-components.html) (B02, #303), in both themes, at 375 and 1440 px; approved by the owner on 11 Dec 2026, after the review that brought the icon row actions and the sign control (DECISIONS.md, "Redesign Brume", rows "Component kit" and "Row actions and sign control"). It answers points 1 (the template of an inner page), 2 and 3 of section 22, "Open". Each screen of the milestone "Brume redesign" builds from this section; what a screen needs and this page does not draw is drawn with that screen.

**How it applies.** This section wins over sections 4, 6, 8 and 9 for new work, as section 22 does. The new tokens are appended at the end of [`../redesign/brume.css`](../redesign/brume.css), so Home and Overview do not change. Exact values not repeated here are those of the `<style>` of `b-components.html`. Every figure on the page is synthetic.

### Tokens

Names follow section 4. New tokens are marked; the last column gives what a removed token becomes.

| Token | In `brume.css` | Dark | Light | Use |
| --- | --- | --- | --- | --- |
| `--color-control` | `--control` | `oklch(0.255 0.009 264)` | `oklch(0.93 0.004 286)` | Fill of fields, secondary buttons, chips, tiles, notices, badges, skeleton blocks |
| `--color-control-fill-hover` (new) | `--control-fill-hover` | `oklch(0.29 0.01 264)` | `oklch(0.9 0.005 286)` | Hover of a `control` fill; active option of a list; skeleton band |
| `--color-border-control` | `--border-control` | `oklch(0.56 0.016 277)` | `oklch(0.58 0.014 277)` | Field and checkbox border (3:1 on `bg`, `surface` and `control`); the dashed border of the later tone and of the Estimate tag |
| `--color-surface-float` (new) | `--surface-float` | `oklch(0.25 0.009 264)` | `oklch(0.993 0.002 286)` | Lists, pickers, menus and toasts: solid, with a `border-glass` border |
| `--color-positive` | `--positive` | `oklch(0.8 0.11 158)` | `oklch(0.5 0.11 155)` | Money in, on the transaction screens only (principle 2 of section 22); the `+` of the sign control and of a signed field |
| `--color-on-positive` (new) | `--on-positive` | `var(--on-danger)` | `var(--on-danger)` | The sign on the chosen pill of the sign control, on `positive` or `negative` |
| `--color-negative` | `--negative` | `oklch(0.72 0.14 20)` | `oklch(0.52 0.17 27)` | Errors: the word "Erreur", its icon, an invalid field border; the Delete and Archive icon buttons; the `−` of the sign control and of a signed field |
| `--color-warning` | `--warning` | `oklch(0.84 0.11 82)` | `oklch(0.5 0.1 70)` | Needs attention: the word "Attention", its icon, the Overdue tag |
| `--color-danger` | `--danger` | `var(--negative)` | `var(--negative)` | Fill of the destructive button, in the confirmation dialog only |
| `--color-danger-hover` (new) | `--danger-hover` | `oklch(0.77 0.13 20)` | `oklch(0.46 0.17 27)` | Hover of the destructive button |
| `--color-on-danger` | `--on-danger` | `oklch(0.145 0.002 286)` | `oklch(0.985 0.003 286)` | Label on `danger` |
| `--color-backdrop` | `--backdrop` | `oklch(0.145 0.002 286 / 72%)` | `oklch(0.255 0.012 286 / 32%)` | Behind a dialog |
| `--radius-control` (new) | `--radius-control` | 16 px | 16 px | Fields, lists, pickers, notices, toasts, tiles |

In dark, red (hue 20) stays away from the peach category (hue 55) and amber (hue 82, chroma 0.11) from sand. In light, amber (hue 70) and sand (hue 75) share a chroma of 0.1 and look alike: the word or the icon that always comes with red and amber (owner, 10 Dec 2026) is what tells a state from a category mark, which is never on text.

**Removed, with their replacement:**

| Section 4 token | Under Brume |
| --- | --- |
| `surface-sunken` | `control`. No sunken panel: a zone inside a card is a `divider` rule or a `control` fill, never a card inside a card |
| `accent`, `accent-tint`, `on-accent` | Removed. Focus uses `focus`; today uses its mark (below); links are underlined `text` |
| `positive-tint`, `negative-tint`, `warning-tint`, `danger-tint` | Removed: no tinted fills. A notice is `control` with the state colour on its first word and its icon |
| `on-holo` | Removed with the holographic signature (the mist of section 22 replaces it and carries no text) |
| `chart-real`, `chart-planned` | `chart-checking` and `chart-savings` of section 22; planned is the dashed `5 5` stroke of the same colour |
| `chart-today` | The 1 px `text-dim` rule and the glass Today pill of section 22 |
| `shadow-overlay`, `shadow-raised` | Already dropped in section 22 (no shadow) |

### Measured contrast

Measured on the rendered page on 11 Dec 2026: each colour is painted on a 1 x 1 canvas and read back, alpha composited on its ground (WCAG 2.x relative luminance). The page recomputes the table at each theme switch.

| Pair | Dark | Light | Needs |
| --- | --- | --- | --- |
| `text` on `bg`, `surface`, `control`, `control-fill-hover`, `surface-float` | 12.66, 11.26, 10.07, 9.06, 10.22 | 14.16, 15.53, 12.82, 11.68, 15.53 | 4.5 |
| `text-muted` on `bg`, `surface`, `control`, `surface-float` | 5.86, 5.21, 4.66, 4.73 | 5.85, 6.42, 5.30, 6.42 | 4.5 |
| `on-primary` on `primary` | 12.66 | 15.18 | 4.5 |
| `on-danger` on `danger`, on `danger-hover` | 7.51, 9.05 | 5.78, 7.46 | 4.5 |
| `positive` on `bg`, `surface`, `control` (the `+` of a field) | 11.04, 9.82, 8.78 | 5.10, 5.59, 4.61 | 4.5 |
| `on-positive` on `positive` | 11.04 | 5.46 | 4.5 |
| `negative` on `bg`, `surface`, `control`, `surface-float` | 7.51, 6.68, 5.97, 6.06 | 5.40, 5.92, 4.89, 5.92 | 4.5 |
| `negative` icon on `control-hover` (hovered Archive) | 5.54 | 5.28 | 3 |
| `warning` on `bg`, `surface`, `control` | 12.05, 10.71, 9.58 | 5.47, 6.00, 4.95 | 4.5 |
| `border-control` on `bg`, `surface`, `control` | 4.25, 3.78, 3.38 | 3.83, 4.20, 3.47 | 3 |
| `primary` (a chosen chip or tile) on `control`, `bg`, `surface` | 10.07, 12.66, 11.26 | 12.82, 14.16, 15.53 | 3 |
| `focus` on `bg`, `surface` | 11.13, 9.90 | 4.54, 4.98 | 3 |

### Type scale

Outfit, one family. Weight 500 for buttons and for the first word of a notice or a toast, never more.

| Role | Size / line height | Weight | Under 761 px |
| --- | --- | --- | --- |
| `label` | 14 / 20 px | 400 | Same |
| `caption` | 13 / 18 px | 400 | Same |
| `body` | 15 / 22 px | 400 | Same |
| `title` (h2 of a card, dialog title) | 20 / 28 px | 400 | Same |
| `heading` (h1 of an inner page) | 36 / 40 px, tracking -0.01 em | 300 | 28 / 32 px |
| `amount` (amount in a list or a card) | 24 / 28 px | 300 | Same |
| `display` (a lone big figure) | 56 / 56 px, tracking -0.02 em | 300 | 48 / 48 px |

Home and Overview keep their own sizes (section 22, "Typography").

### Radii

`radius-control` 16 px for fields, lists, pickers, notices, toasts and tiles. A full pill for buttons, chips, segments and tags. A circle for round buttons and icon chips. `radius-big` 28 px for cards and dialogs (24 px under 761 px; an Add dialog becomes a full-screen sheet with no radius under 761 px). A checkbox 6 px, a list option 10 px.

### Components

Every state below is drawn on `b-components.html`; forced states carry an `is-hover`, `is-press` or `is-focus` class there for display only.

- **Buttons.** 44 px high, a pill, padding 0 20 px, 15 px at 500, an icon of 20 px 8 px from the label. Primary: `primary` with `on-primary`, hover `primary-hover`, one per screen. Secondary: `control`, hover `control-fill-hover`. Destructive: `danger` with `on-danger`, hover `danger-hover`, in the confirmation dialog only. Link: `text` underlined 1 px at 4 px, 2 px on hover, a 44 px hit area. Disabled: transparent, `border-glass` border, `text-muted`, `disabled`. Busy: `aria-busy="true"`, the label becomes "Ajout…" or "Archivage…", further clicks are ignored so a form is never sent twice. Press: `scale(0.97)`, 120 ms (section 22, "Motion").
- **Round buttons.** Glass: 48 px (44 px under 761 px), for what floats (the top bar). Plain: 44 px, transparent, `text-muted` icon, hover `control-hover` and `text`; inside a card, a field or a list header. Delete: the `Trash` icon in `negative`, always opening the dialog. Each has a name.
- **Row actions.** Icon buttons, never text links (owner, 11 Dec 2026): plain round buttons of 44 px, 4 px apart, `PencilSimple` to edit and `Archive` in `negative` to archive (an owner decision: archiving is shown in red, though it can be undone, so it reads as a removal from the active list). Each is named with its row ("Archiver Livret A"), and the archive one opens the confirmation dialog. A tooltip gives the verb: `surface-float`, `border-glass` border, radius 8 px, padding 4 10 px, 13 px `text`, 6 px above the button (aligned to the right edge for the last button of a row), shown on focus at once and on hover after 400 ms (under `(hover: hover) and (pointer: fine)`), a 120 ms fade and 4 px rise. In a stacked table row and on a phone list row the pair stays together, the stacked row's first icon aligned with the text (-12 px), the list row's pair under the amount.
- **Card links.** Round link: 36 px visible, `border-glass` border, `ArrowUpRight` 18 px, a 44 px hit area from a pseudo-element at -5 px of its padding box (34 px inside the 1 px border). Bordered pill link: 44 px, padding 0 18 px, glass, 15 px `text-muted`, to a neighbouring page.
- **Sign control.** The direction of an amount (an opening balance, a transaction amount) is chosen with two segments, `+` and `−` (U+2212), never the words Credit and Debit (owner, 11 Dec 2026: "on devrait pouvoir savoir quoi mettre du premier coup d'œil sans être obligé de lire quoi que ce soit"). Segments of 52 px (a 44 px hit area), the glyph at 22 px weight 300, accessible names "Crédit" and "Débit" on the radios and the same words as tooltips. The chosen pill is `positive` for `+` and `negative` for `−`, with the glyph in `on-positive`. The sign carries the meaning; the colour repeats it. The field repeats the sign: a 20 px `+` in `positive` or `−` in `negative` 16 px from its left edge, the amount left aligned after it (padding-left 40 px) and `€` at the right. This is a second exception to the uncoloured amounts of principle 2 of section 22, for the sign of an amount being entered only.
- **Segmented control.** Native radios in a `fieldset` with its 14 px legend. A glass track, padding 4 px, equal segments of 36 px (a 44 px hit area), 44 px under 761 px or at full width. The `primary` pill slides in 200 ms, `cubic-bezier(0.23, 1, 0.32, 1)`, on `transform`, in CSS only (`:has`).
- **Status tags.** 26 px, a pill, padding 0 10 px, `border-glass` border, 13 px, a 15 px icon. A status, never a button. Neutral in `text`; Cancelled and Archived in `text-muted`; Overdue in `warning` with its icon; Estimate with a dashed `border-control` border, the word kept; simulation screens show no visible Estimate tag ([section 29](#29-brume-simulations-and-comparison)).
- **Badges.** Count: 24 px, `control`, 13 px. Account badge: 32 px, `control`, a 22 px disc bordered `border-glass` with the account icon, 13 px.
- **Choice chips.** 44 px, a pill, padding 0 18 px, `control`, 15 px, a native radio or checkbox under it and the focus ring on the chip; chosen in `primary`; disabled transparent with a dashed `border-glass` border and `text-muted`. Tiles: 76 px high, 4 columns 8 px apart, radius 16 px, `control`, a 32 px disc bordered `border-glass`, an 18 px icon and a 13 px word; chosen in `primary`, the disc bordered `on-primary` at 40 %. Icon chips: a grid of 44 px circles, 8 px apart, each radio named after its icon.
- **Later tone.** A chip or tile for "later" (no date yet): transparent with a dashed `border-control` border and the `Tray` icon, hover `control-hover`; chosen in `primary` like the others. It comes first in its group.
- **Today.** Blue no longer means today. Its mark is a bar of 14 x 2 px in `currentColor`, radius 1 px, 7 px above the bottom of the chip or the day, with `aria-current="date"` on a day. On a chosen day the bar takes `on-primary`. The calendar uses the same mark ([section 26](#26-brume-calendar-to-pay-and-link)).
- **Category colour picker.** Keys `peach`, `blue`, `aqua`, `rose`, `sand`, `sky` and `neutral` (the default), as decided in section 22. Swatches of 24 px in a 44 px hit area, native radios named after their colour; chosen: a 2 px `text` ring at 3 px. The chosen name is written after the legend ("Couleur : Neutre"), so colour never carries the choice alone.
- **Fields.** 48 px, radius 16 px, `control` fill, a 1 px `border-control` border, padding 0 16 px, 15 px. Label 14 px `text` above, help and error 13 px, 6 px gaps, fields 20 px apart. Amounts right aligned, `€` in `text-muted`. Hover: `text` border. Focus: `text` border and the 2 px `focus` ring at 2 px. Invalid: `aria-invalid`, a 2 px `negative` border and the message "Erreur : ..." with `WarningCircle`, linked by `aria-describedby`. Disabled: no fill, `border-glass` border, `text-muted`, not focusable. Read only: no fill, `border-control` border, `text`, focusable. Password: a plain 44 px button inside the field, at the right.
- **Checkbox.** 20 px, radius 6 px, a 1.5 px `border-control` border; checked in `primary` with a 2 px `on-primary` tick; in a 44 px row.
- **Select list.** 6 px under the field, `surface-float`, `border-glass` border, radius 16 px, padding 6 px. Options 44 px, radius 10 px; active option `control-fill-hover` (an inner ring from the keyboard); chosen at 500 with `Check`; disabled in `text-muted`. Down, Up, Home and End move the active option (`aria-activedescendant` on the combobox), Enter or Space chooses it; Escape and a click outside close it.
- **Date picker.** 332 px, padding 12 px, round days of 44 px, `surface-float`. Today carries its mark; chosen in `primary`; hover `control-fill-hover`. A link "Aujourd'hui" at the foot, and "Effacer" before it when an optional date is set.
- **Floating surface.** Lists, pickers, menus and toasts are solid `surface-float`, not glass: in glass their text falls under 4.5:1 above a `primary` button (measured: `text-muted` at 4.15:1 even at 94 % opacity, in dark). In dark `surface-float` is one step lighter than `surface`, so a list over a card stands out; in light it equals `surface`, with the `border-glass` border. Glass stays for what floats with no choice text on it: the capsule, round buttons, shortcuts and the chart tooltip.
- **Notices.** `control`, radius 16 px, padding 14 16 px, a 20 px icon. The first word ("Attention :", "Erreur :") at 500 in the state colour with its icon, the rest in `text`. An error notice has `role="alert"`.
- **Field error.** 13 px `negative`, `WarningCircle` 16 px, under the field.
- **Toasts.** `surface-float`, `border-glass` border, radius 16 px, 420 px at most, padding 8 8 8 16 px. A 20 px icon with no disc: `CheckCircle` in `text`, `WarningCircle` in `negative`; "Succès." or "Erreur." at 500; a plain 44 px close button. The region sits 92 px above the bottom (capsule 24 + 56 + 12; 16 + 64 + 12 under 761 px). In: fade and 8 px rise, 200 ms; out: fade, 140 ms. The region is `aria-live="polite"`: a success toast is announced from it and leaves after 8 s (the timer pauses on hover and focus and starts again after); an error toast has `role="alert"` and stays.
- **Confirmation dialog.** A native `<dialog>`, its title naming the item, solid `surface`, radius 28 px, padding 28 px, 420 px at most, over `backdrop`. Title in `title`, text in `text-muted`, actions at the right: Cancel (focused first), then the destructive action. In: fade and 8 px rise, 200 ms. Escape closes it and focus returns to its opener.
- **Add dialog.** One shared client component (`AddDialog`, `src/app/add-dialog.tsx`) combining the trigger button (`Plus` icon, `aria-haspopup="dialog"`) and the form variant of the native `<dialog>` (`Modal` with `isForm`, `src/app/modal.tsx`). An add form is never displayed inline on a list page, nor further down the page.
  - **Box:** solid `surface` over `backdrop`, radius 28 px, at most 696 px wide (`max-w-174`, wide enough for a 640 px two-column form plus 28 px side padding) and `calc(100dvh - 2rem)` tall, scrolling inside (`overscroll-contain`). Under 761 px it becomes a full-screen sheet (`h-full w-full`, no radius, 16 px side padding).
  - **Header and body:** a sticky `surface` header holding the title in `title` (the same words as the button) and a plain 44 px close button (`X`, `DialogCloseButton`, tooltip "Close" placed below its right edge so it stays inside the scrolling dialog), then the form (`px-7 pt-1 pb-7`, `px-4 pb-6` under 761 px). The form is mounted only while the dialog is open, so each opening starts afresh and no hidden Motion state stays in the document.
  - **Placement:** `primary` in the title row of a page (`/accounts`, `/accounts/[id]/balances`, `/balances`, `/categories`, `/planned`, `/rules`, `/simulations`), and `secondary` in a card heading (`PageSection` `control`, on `/currencies` and in the vocabulary section of `/rules`) or in an empty state.
  - **Saving, errors and focus:** on open, focus moves to the first visible field of the form (`focusFirstField`), skipping the close button and hidden native fallbacks behind custom pickers. A successful server action closes the dialog (`useSavedAction`, which closes on a `null` result; creating a scenario navigates directly to the new draft). Field errors and general errors (`FormFooter`) stay in the dialog and keep it open. On close (close button, Escape or save), the native dialog returns focus to the button that opened it; when saving replaces an empty state and removes that button, focus moves to `#content` (`focusContentIfLost`, `preventScroll: true`) instead of falling back to `document.body`.
  - **Motion:** same 200 ms fade and 8 px rise on enter, 140 ms fade on exit, instant under `prefers-reduced-motion: reduce`.
  - **Exceptions:** adding a transaction stays the intercepted route `/transactions/new` ([section 27](#27-brume-transactions-categories-and-the-add-transaction-flow)); without an active account, that dialog replaces its empty state in place with the account form (`AccountFirst`), then switches to the transaction form once the account is saved, with no dialog over a dialog. Editing forms keep their own pages. The nested "New category" dialog inside the add-transaction flow is unchanged. Adding a modification to a scenario keeps its menu and its pages ([section 29](#29-brume-simulations-and-comparison)).
- **Disclosure.** A native `<details>` between two `divider` rules, a 48 px summary in 15 px, `CaretDown` 20 px turning 180 degrees in 200 ms; the content fades in, 200 ms. `edges` sets the rules: `both` by default, `top` when a button follows, `none` when the card or its list already separates it. The summary may hold two lines and a tag.
- **File field.** A secondary button that is the label of a visually hidden native input ("Choose a file", "Choose files" when several are taken), then the chosen name or the number of files in 13 px, truncated. With `isDropZone`, for a field that takes several, the whole field is a box with a dashed `border-control` border, radius 16 px, padding 16 px, that takes dropped files ("or drop them here"); while files are dragged over it, the border is `text` and the fill `control-hover`.
  - **Several files.** With `multiple`, each choice or drop adds to the files already there, and the same file (name, size and date) counts once. The button then reads "Add files" and the number of files is a polite live region. Under the field, outside the dashed border, a list with `divider` rules: rows of 64 px at least with the name (wraps anywhere), the size in 13 px `text-muted`, an optional plain `Eye` icon button "See" when `onPreview` is given, and a plain `X` icon button "Remove"; from 2 files, a secondary "Remove all" under the list. After a removal the focus goes to the next row, else to the field.
- **Empty state.** Inside the card, no fill of its own: a 48 px circle bordered `border-glass` with the page icon (or the icon of the missing prerequisite, such as `Wallet` for an account or `Tag` for a category), 15 px `text-muted` at 36 characters a line at most, and one optional secondary action (`action?: ReactNode`).
  - An empty list always offers the button that adds what is missing, opening its Add dialog (or `/transactions/new` for a transaction). Empty states with nothing to add (an empty to-categorize queue, "Nothing to pay", an empty Link search, an archived account's balances) show no action.
  - **One message at a time:** when a prerequisite is missing (no active account for planned items, balances, Summary balances, imports, transactions, synthesis or the calendar; no active category for categorization rules), the page shows a single empty state with the button for the prerequisite, and hides the title-row add button while the list is empty. The button for the item itself appears once the prerequisite exists.
- **Search and filters** (owner, 31 Dec 2026). On `/transactions`, the queue of `/categories` and both views of the calendar, above what is searched: a 48 px field with `MagnifyingGlass`, 448 px at most, then a secondary "Filtres" button with `SlidersHorizontal`, then the number of results and the "Tout effacer" link. Under 640 px of container the results go under the field; under 480 px the button shows only its icon. The button opens a panel of labelled fields, in columns of 180 px or more, closed on arrival; the number of active filters is a count badge on it, and part of its name ("Filtres, 2 actifs").
  - The page follows the text after a pause of 250 ms, and a filter at once. Both live in the address (`?q=`, `type`, `account`, `category`, `from`, `to`, `kind`), so a reload and Back give the same list.
  - **Typos:** a text is found whatever its case, its accents and the order of its words. When nothing holds it as typed, the near words count: one typo from 4 letters, two from 8, none in a word with a figure. The line then says "Aucun résultat exact. 2 résultats proches", so a near row is never taken for an exact one.
  - The number of results is a polite live region, there from the start. An empty result has no empty state of its own: the line says it, beside the way to clear.
  - Without JavaScript the form is not shown; an address with a search still gives its rows on `/transactions`.
- **Skeletons.** The card and its title stay; only the data become `control` pill blocks (12 px for a line, 20 px for an amount) at the size of the content, in the real markup for a table. A `control-fill-hover` band, 1500 ms, the only repeating motion; none under reduced motion. On the page ground the blocks are `surface`; a field becomes a 48 px block at radius 16, a button a 44 px pill.
- **Wide table.** Caption 13 px `text-muted` above; headers 13 px `text-muted`, 40 px, sentence case; rows 56 px between `divider` rules, hover `control-hover`; figures right aligned, tabular, uncoloured; actions as the icon buttons of "Row actions". The table scrolls inside its card, never the page. Under a 560 px card each row stacks: name and balance on top, then one label and value pair per column in 13 px, then the actions. The stacked table keeps explicit `table`, `row`, `columnheader` and `cell` roles, since `display: block` removes them.
- **List in a card.** Rows of 64 px between `divider` rules, the last with none; name 15 px, detail 13 px `text-muted`; amount in `amount` or 15 px; a status tag at the end. Under 521 px the tag moves under the amount. Money in is `positive` on the transaction screens only; money out stays `text` with the minus sign U+2212; an internal transfer has no sign and `ArrowsLeftRight`.
- **Rows on the ground.** As on Home: a `divider` rule on top and between rows, 80 px rows, no card. For a page with few items at its first level.

Motion follows section 22 and `animate`: hover tone changes only under `(hover: hover) and (pointer: fine)`, and every duration is 0 under `prefers-reduced-motion: reduce`.

- **As built** (#318, 14 Dec 2026): `buttonClass` lives in `src/components/button-class.ts`, a module without directive that a server component can import; `button.tsx` re-exports it. Hover goes through the `hover-fine` variant of `globals.css`. `motion-press` no longer scales under reduced motion, nor on a label whose input is disabled. `roundButtonClass("plain", tone)` replaces the three icon buttons (date picker, password, simulations) and the toast close button; `RoundLink` and `PillLink` are in `src/components/`. `Pill` has the tones neutral, muted, warning and estimate, with an `icon` (warning takes `Warning` by default); "To categorize" is neutral with `Tray`. For the chips, shape and tone are separate strings in `chip.ts`. These stay raw buttons: the Select, the date picker day cells, the chart zoom, the hidden submit of the estimates, the numeric keypad, the label suggestions and the "new category" tile (redrawn with the add flow, [section 27](#27-brume-transactions-categories-and-the-add-transaction-flow)). No colour transition: only the transform moves (decision of #313).
- **As built** (#319, 15 Dec 2026): `src/app/form-field.tsx` holds the look of a field: `CONTROL_CLASS`, `AMOUNT_CONTROL_CLASS` (right aligned), `CONTROL_BOX_CLASS` (no right padding, for a field with a button or a currency inside), `FIELD_LABEL_CLASS` and `FieldError`. The list option and the checkbox take their radius from `--radius-option` and `--radius-checkbox`. The borders change at once, without the 160 ms fade of the kit (decision of #313). The currency symbol is drawn only where the form already knows it (the estimates): elsewhere it depends on the chosen account, and comes with the screen that draws the sign control. The cells of the import row editor follow [section 28](#28-brume-imports-and-review) (#325).
- **As built** (#320, 15 Dec 2026): `Notice` takes `tone` (`warning` by default, `error` with `role="alert"`) and keeps `label` for "Problem:". `EmptyState` takes an optional `icon`: each screen issue passes its own, and only the empty queue of `/categories` has one so far (`Check`, [section 27](#27-brume-transactions-categories-and-the-add-transaction-flow)). Toasts keep two live regions, `status` for successes and `alert` for errors (ADR-015), instead of one `aria-live` region. `ConfirmationBody` in `src/app/modal.tsx` holds the message and the actions of every confirmation. The body of a `Disclosure` keeps the `text` colour, since it holds forms and tables. A skeleton block keeps the height of the text line it replaces around its 12 or 20 px pill, so nothing moves when the data arrives; the block of an h1 stays 28 px.

### Inner page template

- **Shell.** The top bar and the capsule of section 22. Home and Overview keep their own layouts.
- **Three content widths,** plus the page edge of 32 px (16 px under 761 px): narrow 640 px (forms, settings), default 960 px (lists, detail pages), wide 1376 px (tables, calendar, simulations). Today's pages (`max-w-2xl` to `max-w-7xl`) each take one of the three.
- **Title row.** A "Retour à ..." link when the page has a parent (`ArrowLeft` 20 px, 15 px `text-muted`, 44 px high), then the h1 in `heading` and the page actions at the right (secondary then primary, 12 px apart). Under 761 px the actions move under the title. 8 px above, 32 px under the row (24 px under 761 px).
- **Sections.** `surface` cards, the h2 in `title` with the round link at the right when it leads elsewhere, 24 px between cards (16 px under 761 px). A list section uses 64 px rows; a form section uses fields 20 px apart, two columns from a 640 px card, the primary button at the end.
- **Bottom clearance:** 120 px under the last block (100 px under 761 px), for the capsule.
- **Motion:** no fade of its own per section; the whole page fades in 200 ms (section 22).
- **Sample:** `/accounts` drawn wide (1440 px) and on a phone (375 px) on `b-components.html`: the title row with "Ajouter un compte" and the active accounts as a list card. The mockup drew the add form in a second card; in the app, every list page opens its add form in an Add dialog instead ("Add dialog" above).

### System pages

- **Error and not found:** under the top bar, no capsule (they have no place in the navigation). A 13 px kind line ("Erreur" with `WarningCircle` in `negative`, or "404"), the title in `heading`, the text in `text-muted` at 60 characters a line at most, one action: Try again (primary) for an error, Back to home for not found.
- **Sign in** (and the second factor and setup pages): outside the shell, on `bg`, the 28 px logo centred, a `surface` card of 400 px at most, radius 28 px, padding 32 px (20 px under 761 px), the title in `title`, the primary button at full width.

- **As built** (#321, 19 Dec 2026): `Page` (`width`: narrow, default, wide) renders the `main`, its edges and the gap between cards; `PageHeader` holds the h1, `BackLink` goes in its `back`; `PageSection` is a `surface` card with `card`, which a page turns on when it moves to the template. `AppShell` keeps the bottom clearance, so a page without the shell has none. The under 761 px rules of these components are media queries: signed out there is no `frame` container. `DataTable` sits in its own card, or straight in a `PageSection` card. `stacks` turns on the stacked rows: the page writes `data-label`, `data-cell` ("figure", "actions") and the roles on its cells, and the accounts page is the first to use it (#322). `SkeletonTable` follows the same sizes. The error and not-found pages share `src/app/system-page.tsx`, whose `data-system-page` makes the shell hide the capsule and its clearance (owner, 19 Dec 2026). Back to home is a secondary button; the link to home that the mockup also draws on the error page is left out, since the text asks for one action.
- **As built** (#322, 20 Dec 2026): `/accounts` keeps a real `DataTable` (headings, caption) in the card of its section; it stacks under 560 px, and its rows follow the list of the sample page: the name, a detail line and a 120 px gauge. The type and the currency sit under the name, and so does the reason why an account cannot be archived. A savings account with a ceiling shows its fill (words and gauge) in place of the word "Savings", at the balance of today as on Home, while the Balance column counts every transaction. Three round actions (edit, balances, archive) go through `RowActions` and `data-tip`; the pointer can rest on a tooltip and Escape closes it (`TooltipEscape`, WCAG 1.4.13). The sign control (+ and −) is built here: the words Credit and Debit stay for screen readers and the tooltip, the sign is not repeated in the field, and the field has no currency symbol. The type stays a `Select` and the currency a text field. Archived accounts sit in an open section, the cards are one column instead of 7 and 5, and "Active accounts" has no round link. Widths: default 960 px, edit page narrow (640 px). `FormRow` puts two fields side by side from a 584 px container.
- **As built** (#335, 23 Dec 2026): `/login`, `/login/totp` and `/setup` share `src/app/auth/sign-in-page.tsx`, which renders the `main`, the logo, the card and the h1. Measures of the sample: 24 px between the logo and the card, 20 px between the blocks of the card, a 16 px gutter. The compact radius is 24 px, as for every card. No mist behind the card (section 22: behind the balance only). The words above the form are `text-muted`. A refusal stays in the error toast, tied to no field: the server never says which part was wrong.
- **As built** (#333, 23 Dec 2026): `/settings`, `/security` and `/backup` are narrow pages (640 px) with a card per section; their forms stay 448 px wide at most. The theme choice stays in Settings, Appearance, beside the Light or Dark button of the top bar. The More list is a list in a card (64 px rows). `/backup` has one primary button, the encrypted snapshot: the JSON export and the restore are secondary, and the destructive button is in the restore dialog. The restore warning is a `Notice` in the attention tone. The enrolment of the second factor shows a link and a key in text, no QR code. `CARD_INTRO_CLASS` (`page-section.tsx`) is the introduction of a card.
- **As built** (#400, 24 Dec 2026): `/settings` ends with a "Danger zone" card after More, whose secondary button opens a confirmation dialog that asks for the password; the red fill is only on its confirm button. The first focus is not on Cancel but on the export link above the password: Cancel is at the end of a long dialog, and reaching it would scroll past what is erased.
- **As built** (#334, 23 Dec 2026): `/rules` and `/currencies` take the default 960 px width, `/synthesis` the wide one, its table in a "Month by month" card. Their tables scroll in their named region at every width and do not stack. `IconButton` (`src/components/icon-button.tsx`) is the plain round button of a row, with `IconButtonSlot` where a move is not possible. "Remove" on a vocabulary word is neutral with `X` and asks nothing, since the word can be restored below. The hint of the rate field keeps its example readable with Hide amounts on.
- **As built** (#438, 30 Dec 2026): `/rules` goes back to `/categories`, which links to it. A rule row has "Modifier" (`PencilSimple`, `RowActionLink`) between "Descendre" and "Supprimer". `/rules/[id]/edit` is a narrow page: the back link "Retour aux règles", the h1 "Modifier la règle", one intro sentence, and one card with the rule form and "Enregistrer les modifications". An archived category or account the rule already has stays in its list, worded as archived.
- **As built (Add dialogs):** `AddDialog` and `useSavedAction` (`src/app/add-dialog.tsx`), `Modal` with `isForm`, `DialogCloseButton` and `focusFirstField` (`src/app/modal.tsx`), and `focusContentIfLost` (`src/app/content-focus.ts`) replace inline add forms on `/accounts`, `/accounts/[id]/balances`, `/balances`, `/categories`, `/currencies` (where the rates form and table merge into one "Exchange rates" card), `/planned`, `/rules` (and its vocabulary section) and `/simulations`. `EmptyState` (`src/components/data-display.tsx`) takes `action?: ReactNode` so an empty state can render an `AddDialog` or a secondary link directly, including `/balances/summary`, `/imports` and `/synthesis`. See ADR-026.

### Copy

Words drawn on the page. Those marked new are not in `messages/` yet; the others already exist there.

| Where | French | English |
| --- | --- | --- |
| Later chip or tile | Plus tard | Later |
| Today chip, date picker link | Aujourd'hui | Today |
| Date picker link of an optional date | Effacer | Clear |
| Toast, success / error | Succès. / Erreur. | Success. / Error. |
| Notice, attention / error | Attention : / Erreur : | Warning: / Error: |
| Status tags | Brouillon, Validé (new), En retard, À régler, Payé (new), Annulé, Archivé (new), Estimation, À catégoriser | Draft, Validated (new), Overdue, To pay, Paid (new), Cancelled, Archived (new), Estimate, To categorize |
| Colour picker legend (new) | Couleur | Colour |
| Row action names and tooltips | Modifier {name}, Archiver {name}; tooltips Modifier, Archiver | Edit {name}, Archive {name}; tooltips Edit, Archive |
| Sign control (names and tooltips) | Crédit, Débit (shown as + and −) | Credit, Debit (shown as + and −) |
| Colour names (new) | Pêche, Bleu, Aqua, Rose, Sable, Ciel, Neutre | Peach, Blue, Aqua, Rose, Sand, Sky, Neutral |
| Confirmation dialog | Archiver {name} ? ; Annuler ; Archiver le compte | Archive {name}? ; Cancel ; Archive account |
| System pages | Une erreur est survenue ; Réessayer ; Page introuvable ; Retour à l'accueil | Something went wrong ; Try again ; Page not found ; Back to home |

### As built (#471)

- `CopyField` (`src/components/copy-field.tsx`): label, value in a `code` that wraps on a `control` panel, and a secondary "Copy" button that says "Copied" for 2 s. Where the clipboard is refused, the value is selected and "Press Ctrl+C" is shown.
- `StepProgress` is shared (`src/components/step-progress.tsx`), with the number of steps as a prop.
- `DefinitionList` takes `isStacked`: the term above its value, for answers that are sentences.
- The three checks of the bank application are each said by an icon and a word.

## 26. Brume: calendar, To pay and Link

**Status.** Drawn on [`../redesign/b-calendar.html`](../redesign/b-calendar.html) (B03, #304), in both themes, at 375, 768, 1024, 1280 and 1440 px. Proposed, awaiting the owner's approval on the rendered page (DECISIONS.md, "Redesign Brume", row "Calendar, To pay and Link"). It covers the four screens of [section 18](#18-calendar): `/calendar`, `/calendar/lines`, `/planned/due` and `/planned/link`, and answers point 1 of section 22, "Open", for them, and the calendar part of point 8.

**How it applies.** The layouts, behaviour, copy, grid roles and keyboard model of section 18 stay, and so do its measures except those restated here (cell height, the 752 px threshold, the day number, the card padding, the entry columns); this section gives their Brume look, built from the kit of [section 25](#25-brume-components-and-inner-pages). Where the two differ, this section wins for new work. Exact values not repeated here are those of the `<style>` of `b-calendar.html`, which copies the kit rules it uses from `b-components.html` and adds the calendar rules (prefixed `cal-`, `due-` and `link-`); `brume.css` does not change. Every figure on the page is synthetic. The dashed "Maquette" bar at the top of the mockup (links to the four screens, "Aucun compte courant", "Rien à régler") is a preview convenience, not part of the app.

### Rules for every screen

- **Width and shell.** The wide content width of section 25 (1376 px plus the 32 px page edge, 16 px under 761 px). The top bar and the capsule of section 22; Calendar is the current capsule item on the grid, the lines and the Link page. On To pay no item is current: To pay is a shortcut of Home and Overview, not a navigation item.
- **Title row** of section 25: the h1 in `heading` (36/40 px, 300; 28/32 px under 761 px), the page actions at the right, 32 px under the row (24 px under 761 px).
- **Amounts** are uncoloured, signed with `+` and the minus sign U+2212; an internal transfer has no sign and the `ArrowsLeftRight` icon, named "Virement interne". The green of money in is not used here (principle 2 of section 22; #301 answer 7). A planned amount is `text-muted`, a real one `text`, as in section 18.
- **Statuses** are the status tags of section 25 with the names of DOMAIN: Prévu, Partiel, Confirmé, En retard, Annulé. En retard is `warning` with the `Warning` icon (15 px); Annulé is `text-muted`; the others are `text`. A tag is never a button. "À échéance" and "Dans les 7 prochains jours" are the sections of To pay, not statuses.
- **Real and planned** keep the three signals of section 18, together: the word ("Réel", "Prévu, daté"), the muted text, and the dashed mark (a 1 px dashed `border-control` top border on a planned row; a 12 px dash of 1.5 px in `currentColor`, 6 px before the planned count of a cell).
- **Below zero** is the words "Sous zéro", 13 px, in `negative`. The unplaced surplus and the ceiling line keep the words and the `warning` colour of section 18; the mockup does not draw them again.
- **Category dots.** An 8 px dot in the category's colour token sits before each entry (day details, line table, stacked list), and a wide cell shows up to four. They are `aria-hidden`: they add the category at a glance, and none of these screens has to give the category (section 18 lists none), so nothing is lost without them.
- **Occurrence actions** keep their words ("Marquer comme payé", "Lier une transaction", "Modifier", "Rétablir comme prévu") on the secondary buttons of section 25, with the names of section 18. The icon row actions of section 25 stay for edit and archive rows: three verbs side by side need their words.
- **Motion:** nothing new. The page fade of 200 ms (section 22), the sliding pill of the view switch (200 ms, `cubic-bezier(0.23, 1, 0.32, 1)`), the dialog and the toasts of section 25, the press scale of 0.97, and a 160 ms tone change on a hovered cell under `(hover: hover) and (pointer: fine)`. Everything is instant under `prefers-reduced-motion: reduce`.

### Month header

- **Row 1:** the h1 "Calendrier"; at the right, 12 px apart, the bordered pill links of section 25 (44 px, padding 0 18 px, glass, 15 px `text-muted`): "À régler (4)", named "À régler, 4 à régler", and "Éléments planifiés".
- **Row 2**, 24 px above the grid, wrapping with 16 px gaps:
  - **Navigator:** plain round buttons of 44 px with `CaretLeft` and `CaretRight` (20 px; they replace the turned `CaretDown`), named "Mois précédent, novembre 2026" and "Mois suivant, janvier 2027"; between them the month in an h2 of 20/28 px at 400, 160 px at least, centred, `aria-live="polite"`.
  - **View switch:** the glass track of the segmented control of section 25 (padding 4 px, 1 px `border-glass` border) in a `nav` named "Vue du calendrier", holding the two links "Grille" and "Lignes": 88 px at least, 36 px visible with a 44 px hit area, the `primary` pill sliding under the current one (`aria-current="page"`).
  - **Account select:** the field of section 25, 280 px: the label "Solde quotidien" (14 px), a 48 px control with `CaretDown`, the hint "Uniquement les transactions réelles et les éléments planifiés datés." (13 px `text-muted`) under it, linked by `aria-describedby`. The navigator and the switch sit on the line of the control: 28 px and 27 px from the top of the row (the 20 px label and its 6 px gap).
- **Page column under 640 px:** one column, 12 px apart: the navigator full width (previous at the left edge, next at the right edge), the switch full width with two equal 44 px segments, the select full width.

### Month grid

- **Card:** `surface`, radius 28 px, padding 28 px. On a phone: 12 px above and below, 0 on the sides, radius 24 px, so that seven cells keep 49 px. The grid is wide from a page column of **752 px** (7 x 96 + 6 x 4 + 2 x 28; section 18 counted 744 with a 24 px padding).
- **Weekday row:** 32 px, 13 px `text-muted`, the short name in sentence case from `Intl` ("lun."), the full name in `aria-label`. No uppercase in Brume.
- **Wide cell:** 96 x 112 px at least (185 x 112 measured at 1440 px, 120 px in a row with two counts), radius 14 px, no fill, a 1 px `divider` border, 4 px between cells, padding 6 10 10 6 px. Top to bottom:
  1. The day number, 15 px, centred in a 36 x 36 px box at the top left (7 px from the cell edge). On today, "Aujourd'hui" (13 px, `text`) at the right of that line.
  2. The end-of-day balance, right aligned, 15 px `text` (13 px when the page column is under 1000 px, so "−1 234,56 €" fits 80 px), signed only when negative.
  3. "Sous zéro", 13 px `negative`, right aligned, when the balance is below zero.
  4. At the foot, 8 px at least below: the counts at the left, one per line, 13 px ("2 réelles" in `text`, then the dash and "1 prévue" in `text-muted`); at the right, up to four category dots of 8 px, 4 px apart, then "+2" in 13 px.
- **States:**

  | State | Treatment |
  | --- | --- |
  | Rest | No fill, `divider` border |
  | Hover (fine pointer) | `control` fill. Not `control-hover`: `text-muted` falls to 4.32:1 on it in dark, and keeps 4.66:1 on `control` |
  | Today | The today mark of section 25: a 14 x 2 px bar in `currentColor`, radius 1 px, 7 px above the bottom of the 36 px number box (4 px under the digits); the word "Aujourd'hui"; `aria-current="date"`. It replaces the 1.5 px `accent` ring of section 18 |
  | Selected | `primary` fill and border. Every element turns `on-primary`: the number, the bar, the balance, "Sous zéro", the counts, the dash and the category dots (pastel marks fall under 3:1 on `primary`) |
  | Selected and today | Drawn selected, the bar in `on-primary`, the word kept, `aria-current="date"` kept |
  | Focus | Wide cell: the 2 px `focus` outline at 2 px, over the 4 px gap and above the neighbours, on `surface` (9.90:1 dark, 4.98:1 light), never on the `primary` fill (1.14:1 in dark). Compact cell (no gap): the outline is inset by 2 px so it never spills onto a neighbour; on the selected cell it turns `on-primary` (12.66:1 dark, 15.18:1 light) |

- **Compact cell** (page column under 752 px): 49 x 56 px at 375 px, no border, no gap, radius 12 px, padding 8 4 0 px. The day number, 13 px, centred; 4 px under it, a row of glyphs 3 px apart, each 6 px:
  - a solid dot in `text`: real entries;
  - a hollow ring, 1.5 px `text-muted`: planned entries;
  - a diamond, a square of radius 1 px turned 45 degrees and scaled to 0.85, in `negative`: below zero.

  The diamond replaces the 12 x 3 px bar of section 18, because the today mark is now a bar too: the 14 x 2 px bar sits 7 px above the bottom of the cell (47 to 49 px), 11 px under the glyph row (30 to 36 px). In the selected cell every glyph turns `on-primary`. The legend above the weekday row changes with it (Copy, below). Balance, counts and words stay out of the compact cell, as in section 18.
- **Name, roles and keyboard:** unchanged from section 18 (one `role="grid"` named by the month, `columnheader`, `row`, `gridcell`; the name of a cell; one tab stop with a roving `tabindex`; the arrow, Home, End, Page Up and Page Down keys; Enter and Space select).

### Day details

- **One card** under the grid, 24 px below it: `surface`, radius 28 px, padding 28 px (20 px and radius 24 px under 761 px), a region named by its heading. A visually hidden `role="status"` line beside it receives the long date, so a selected day is announced without reading the whole card again. The entries are rows of this card, never a second card or a table card inside it. (The app draws them today as a line table under the card; the restyle, B27 #328, brings them inside.)
- **Heading:** an h3 of 20/28 px at 400 with the long date, "Mardi 8 décembre 2026"; on today, "Aujourd'hui" 8 px after it, 15 px `text-muted`.
- **Balance:** 40/44 px at 300 (32/36 px under 761 px), the minor units and the currency in `text-dim` (24 px and more, section 22); under it, 4 px below, "Solde de fin de journée" in 13 px `text-muted`, sentence case, and "Sous zéro" in 13 px `negative` beside it when it applies.
- **Entries:** 24 px below, the counts in words ("1 réelle, 1 prévue", 13 px `text-muted`, 12 px above the rows) name the list. Rows of 64 px at least, 10 px of vertical padding, between `divider` rules (a dashed `border-control` rule for a planned entry), on `8px minmax(0,1fr) 104px 128px 120px auto` with 16 px gaps: the dot; the name (15 px) over the account (13 px `text-muted`); the kind word (13 px); the tag; the amount (15 px, right aligned); the actions, 8 px apart. Under a 1280 px page column the actions take a second line, right aligned. Under 640 px a row stacks: the dot, the name and the amount; the account stays under the name; then the kind word and the tag; then the actions, left aligned, wrapping.
- **No entry:** "Aucune écriture ce jour-là." in 15 px `text-muted`, 24 px under the balance.

### Monthly line view

- **Wide** (page column of 880 px and more): one card, radius 28 px, padding 28 px, holding the wide table of section 25: the caption "Lignes de décembre 2026" (13 px `text-muted`), headers of 40 px in 13 px `text-muted`, rows of 56 px. Columns and widths of section 18; the description has its category dot 12 px before the name. A real row has a `divider` top border; a planned row a dashed `border-control` one and `text-muted` text, except the balance, which stays `text`. The balance sits on the last row of a day only, with "Sous zéro" (13 px `negative`) under it. The action row of section 18 stays: a cell over the seven columns, the secondary buttons right aligned, 8 px apart, 12 px under them, no top border. A cancelled row strikes its name, carries the tag "Annulé" and only "Rétablir comme prévu".
- **Stacked** (under 880 px): in the same card, the caption becomes an h2 of 13 px `text-muted`, then a list. Each entry, 12 px of vertical padding under its rule (dashed when planned), on `8px minmax(0,1fr) auto`: the dot; the date (13 px `text-muted`) and the name; the amount at the right; under them in 13 px `text-muted`, the kind word, the account and the tag; on the last entry of a day, "Solde en fin de journée" and the figure in `text`, "Sous zéro" 8 px after it; then the actions, left aligned.
- **Empty month:** the empty state of section 25 in the card, the `List` icon, "Aucune ligne ce mois-ci." and the secondary "Add a transaction" button (`AddTransactionLink`) opening `/transactions/new`.

### No checking account

When no checking account is active, the header stays and the grid or the table is replaced by one card with the empty state of section 25: the 48 px circle bordered `border-glass` with `Wallet`, "Aucun compte courant actif. Ajoutez-en un pour voir son solde quotidien." (15 px `text-muted`, 36 characters a line at most) and the secondary button "Ajouter un compte", which opens the Add dialog ([section 25](#25-brume-components-and-inner-pages), "Add dialog").

### To pay

- **Page:** the title row with the h1 "À régler" and the intro under it (15 px `text-muted`, 60 characters a line at most). Sections 32 px apart, each an h2 of 20/28 px at 400 ("À échéance", "Dans les 7 prochains jours"), then the cards, 12 px apart.
- **Card:** `surface`, radius 28 px, padding 24 px, on `minmax(0,1fr) 176px 160px 192px` with 16 px gaps, aligned to the bottom: the name (15 px) and its tag, over the account and "Échéance le mar. 8 déc. 2026" (13 px `text-muted`); the date field (48 px, the field of section 25 with `CalendarBlank` inside at the right); the amount field (48 px, right aligned, "€" in `text-muted`, no sign, "Montant restant" for a partial one); the secondary button of the type, filling its 192 px column. Under a 768 px page column the card is one column, padding 20 px, radius 24 px, the fields and the button full width.
- **Nothing to pay:** one card with the empty state of section 25, the `Receipt` icon and "Rien à régler.", no action. It replaces the `surface-sunken` block of section 18 (no sunken surface in Brume).
- **After a click:** the pending label ("Marquage comme payé…", `aria-busy="true"`), then the card leaves, the toast says "Internet marqué comme payé." and the focus goes to the next card's button, or to the h1 when none is left.

### Link a transaction

- **Back link** of section 25, "Retour au calendrier", with `ArrowLeft` (20 px) in place of the turned caret; then the h1 "Lier une transaction".
- **The occurrence:** a `surface` card, radius 28 px, padding 24 px (20 px and radius 24 px under 768 px), with a 1 px dashed `border-control` border, the planned mark. At the left the name (15 px) and its tag, over the account and "Prévu le mar. 8 déc. 2026" (13 px `text-muted`); at the right, in `text-muted`, "Prévu" (13 px) over the amount in `amount` (24/28 px at 300). Under 768 px the right part wraps under the left one, left aligned.
- **Filters**, on the ground, 24 px below: a `form` with `role="search"` named "Filtrer les transactions", on `minmax(0,1fr) 176px 176px auto` with 16 px gaps, aligned to the bottom: "Recherche" (placeholder "Description"), "Du", "Au" (date fields with `CalendarBlank`), all 48 px, and the secondary button "Afficher". Under a 768 px page column: one column, the button full width.
- **Count:** "3 transactions", 13 px `text-muted`, `role="status"`, 24 px above and 12 px below.
- **List:** one card, radius 28 px, padding 28 px, holding the wide table of section 25 with the visually hidden caption "Transactions non liées de Compte courant, en EUR": Date, Description, Compte, Montant (right aligned) and a last column whose hidden header is "Action", with the secondary button "Lier" named as in section 18. Under 640 px a stacked list: the date (13 px `text-muted`, 72 px), the name and the amount; the account under them; "Lier" full width, 44 px.
- **Nothing matches:** the empty state of section 25 in the list card, with "Aucune transaction non liée ne correspond." (the pattern of To pay; not drawn on the mockup).
- **After a click:** "Liaison…", then back to the calendar with the toast "Pharmacie liée à Internet."; the occurrence becomes Confirmé.

### The dialog "Modifier"

Drawn as the app builds it, which differs from section 18 (its Move, Change and Skip control was replaced by two optional fields in the code): the dialog of section 25 (`surface`, radius 28 px, padding 28 px, 420 px at most, over `backdrop`), the title "Modifier Internet, 8 déc. 2026" in 20/28 px, the line "Seule cette occurrence change. Les autres occurrences restent comme prévu." in `text-muted`, the fields "Nouvelle date (facultatif)" and "Nouveau montant (facultatif)" (right aligned, "€" at the end) with their hints, then left aligned, 12 px apart: "Enregistrer" (primary), "Ignorer cette occurrence" (secondary) and "Annuler" (link). For an occurrence with an override, "Rétablir comme prévu" (secondary) follows in its own form under a `divider` rule (not drawn). Escape closes it and the focus returns to its opener.

### Measured contrast

Measured on the rendered page on 11 Dec 2026 with the canvas method of section 25 (each colour painted on its ground and read back).

| Pair | Dark | Light | Needs |
| --- | --- | --- | --- |
| `text` on `surface` (number, balance, real text) | 11.26 | 15.53 | 4.5 |
| `text-muted` on `surface` (planned text, labels, counts) | 5.21 | 6.42 | 4.5 |
| `text`, `text-muted` on `control` (hovered cell) | 10.07, 4.66 | 12.82, 5.30 | 4.5 |
| `text-muted` on `control-hover` (rejected for the hover) | 4.32 | 5.73 | 4.5 |
| `negative` on `surface`, on `control` ("Sous zéro", diamond) | 6.68, 5.97 | 5.92, 4.89 | 4.5 |
| `warning` on `surface` (tag En retard) | 10.71 | 6.00 | 4.5 |
| `on-primary` on `primary` (selected cell, every element) | 12.66 | 15.18 | 4.5 |
| `border-control` on `surface`, on `bg` (dashed rules, occurrence card) | 3.78, 4.25 | 4.20, 3.83 | 3 |
| `focus` on `surface` (outline beside a cell) | 9.90 | 4.98 | 3 |
| `focus` on `primary` (why the outline never lies on the fill) | 1.14 | 3.12 | 3 |
| Category dots on `surface`, lowest | 4.46 (`cat-neutral`) | 3.75 (`cat-aqua`) | 3 |

### Copy

Every word comes from `messages/fr.json` and `messages/en.json` (`calendar.*`, `planned.due.*`, `planned.link.*`, the toasts of `feedback.*`), except:

| Where | French | English |
| --- | --- | --- |
| Phone legend (changed: "Barre" becomes "Losange") | Point plein : écritures réelles. Anneau creux : écritures prévues. Losange : sous zéro. | Solid dot: real entries. Hollow ring: planned entries. Diamond: below zero. |
| Transfer icon name (from section 22) | Virement interne | Internal transfer |

### Accessibility

- The grid keeps the roles, names and keyboard model of section 18. Every glyph, dot and the today bar are `aria-hidden`; what they show is in the name of the cell ("aujourd'hui", the counts, "sous zéro") and in the details.
- Nothing by colour alone: statuses are words (En retard with its icon), below zero is "Sous zéro" or the diamond with its legend, real and planned have their word and the dashed mark, today has the word, the bar and `aria-current="date"`.
- Targets: cells, buttons and links reach 44 x 44 px; the view switch links reach 44 px with a pseudo-element; fields are 48 px. Nothing scrolls sideways at 375 px.
- The month name, the day details and the count of the Link page are live regions; the To pay focus moves to the next button after a card leaves.
- Every amount carries the hide-amounts behaviour of section 22. While amounts are hidden, the name of a cell drops its balance clause. The amount fields of To pay are not blurred: they are controls the user types in.
- Each week row uses `display: contents` around its cells; older WebKit dropped the `row` role there, so the built grid must be checked with VoiceOver in Safari.

### Open for the owner

1. **Overdue in the grid.** Section 18 draws no overdue mark in a cell; the day reads "1 prévue" and its details say "En retard". A `Warning` mark in the cell would add behaviour: the owner decides.
2. **Category dots in the wide cell.** Asked by the issue, proposed as drawn (up to four, then "+n").

### Owner adjustments (2026-12-11)

These replace the matching rules above.

- Row and card actions are 44 px icon buttons, with the former label as accessible name and tooltip: mark `ph-check`, link `ph-link`, change `ph-pencil-simple`, restore `ph-arrow-counter-clockwise`, filter `ph-magnifying-glass`.
- Line view: actions are the last column of the entry row, so hover covers the whole entry. The table starts at a 1088 px page column.
- View switch: the two segments are icons, 56 px wide, with the name as accessible name and tooltip: Grille `ph-calendar-dots`, Lignes `ph-list`.
- Tooltips are the kit tooltip of section 25 (`surface-float`, 1 px `line-strong` border, radius 8 px, 13 px text, 6 px above the button), shown on keyboard focus at once and on hover after 400 ms under `(hover: hover) and (pointer: fine)`. A button at the right edge of a row or card aligns its tooltip to its own right edge. The tooltip text is hidden from assistive technology (`content: attr(data-tip) / ""`): the accessible name already says it. No native `title`.
- Date fields (To pay, the Link filters, the change dialog) are the picker field and date picker of section 25: a 48 px button showing the date in French ("8 déc. 2026", empty when optional and unset) with `CalendarBlank`, opening on a click anywhere in it a 332 px popover centred 6 px under the field (months in French, Monday first, 44 px round days, the chosen day in `primary`, today with the today bar, "Aujourd'hui" at the foot). Arrows move by a day or a week across months, Escape and a click outside close it, and the focus returns to the field. No native date input, so no browser format or picker.
- To pay card columns: `minmax(0,1fr) 176px 160px 44px`; Link filters: `minmax(0,1fr) 176px 176px auto` around the 44 px button. Both keep their 16 px gaps at every width.
- Line view hover: the `hover` fill covers the whole entry row, with 12 px inner padding at both ends and 12 px end radii; the description does not wrap.
- The account select applies as soon as an account is chosen, on the grid and on the lines, and keeps the focus; the magnifier button beside it is gone (owner, 31 Dec 2026). A choice made before hydration is applied when the page becomes interactive.
- One day is always selected, with its details open (owner, 31 Dec 2026). The calendar opens on today; another month opens on its first day. The month and the day last selected are kept for the browser tab: the links to the calendar (capsule, Home, Overview) lead back to that month, and the grid selects that day again without moving the focus. Once today is selected again, the calendar follows the current day.
- "Aujourd'hui" is the bordered pill link of section 25 between the navigator and the view switch (on the row of the switch under a 640 px page column). It shows the current month in the same view and for the same account, with today selected, and never leaves its place.
- The search of section 25 is under the month bar, on the entries of the month shown (label, category and accounts; filters on the kind and the category). The balances stay those of every entry. In the grid a day without a match turns `text-muted`, never faded, and its name says "aucune écriture trouvée". The search follows to the other view and to another month, not to another page of the app.
- Grid view from a 1180 px page column: day details are a 360 px sticky panel beside the grid (16 px gap, top aligned, its own scroll past the viewport height), so the end-of-day balance and the entries are read without scrolling. Below 1180 px they stay under the grid. In the panel, an entry stacks as on a phone (name and amount, then kind and tag, then the actions).

### As built (#328)

- `src/app/calendar/`: `/calendar` and `/calendar/lines`. `calendar-entry.tsx` holds what the two views share (amount, status, notes, "Below zero", row actions) and `day-details.tsx` the card of the chosen day.
- Each week of the grid stays a grid of its own with `role="row"`, instead of rows in `display: contents`, so that every browser keeps the rows for assistive technology.
- The switch between Grid and Lines does not slide: each view is a page, with its own address.
- A skipped occurrence shows the restore icon. It opens the same dialog as the pencil, with the choice to restore.
- The hover of a cell and of a row is `control`, not `control-hover`, which left muted text under 4.5:1.
- Only a planned transfer shows its two accounts and no sign. A recorded one keeps its sign: a calendar entry does not say that it is a transfer.
- The day panel is focusable (`tabIndex={0}`, named by its heading): beside the grid it scrolls, and Safari does not let the keyboard reach a scroll region by itself.
- An unplaced surplus is said once in the card of the day, under the balance; the lines view says it on the row.
- `DataTable` takes `roundsRows`: the fill of a hovered row is `control` and runs to rounded ends, here and on `/transactions`.
- With Hide amounts on, the name of a cell leaves the balance out, since a blurred amount must not be read either.

### As built (#329)

- To pay and Link follow the owner adjustments: icon buttons of 44 px for mark, link and show. `IconSubmit` (`src/components/icon-submit.tsx`) draws them. They stay at the right edge at every width, one column included, so that their tooltip never leaves the page.
- `OccurrenceSummary` and `OCCURRENCE_CARD_CLASS` (`src/app/planned/`) hold what the two pages share: the name, the tag, the detail line, and the card with its 768 px switch. `CurrencyAmountInput` (`src/app/amount-input.tsx`) is the amount field with its currency, used by the estimates too.
- Calendar stays the current capsule item on To pay, as built in #313 (section 22, "Navigation") and asked by #329, and not "no item" as written under "Rules for every screen".
- Link has no `PageSection`: the page and the mockup show no section title.
- While amounts are hidden, the name of a Link button drops its amount, and the surplus step blurs its own.
- An empty Link list shows `ArrowsLeftRight`, the icon of Transactions; an occurrence that takes no link any more shows `Receipt`.

## 27. Brume: transactions, categories and the add-transaction flow

**Status.** Drawn on [`../redesign/b-transactions.html`](../redesign/b-transactions.html) (B04, #305), in both themes, at 375, 768, 1024, 1280 and 1440 px. Approved by the owner on 12 Dec 2026, with the retouches written below ("Owner decisions (2026-12-12)"; DECISIONS.md, "Redesign Brume", row "Transactions, categories and add flow"). It covers `/transactions`, `/transactions/[id]/edit`, `/categories` (the to-categorize queue first, then the active categories, the archived ones and the new-category form), `/categories/[id]/edit` and every step of the add-transaction flow of [section 10](#10-add-transaction-flow), and answers point 1 of section 22, "Open", for them.

**How it applies.** The content, copy and behaviour of sections 9 and 10 and of the current screens stay, except where this section says otherwise; this section gives their Brume look, built from the kit of [section 25](#25-brume-components-and-inner-pages) with the owner adjustments of section 26 (icon row actions with tooltips, the picker date field). Where they differ, this section wins for new work. Exact values not repeated here are those of the `<style>` of `b-transactions.html`, which copies the kit rules it uses from `b-components.html` and adds the rules of these screens (prefixed `tx-`, `q-`, `cat-` and `flow`); `brume.css` does not change. Every figure is synthetic. The dashed "Maquette" bar (links to the screens, "Liste vide", "File vide", "Transaction liée", "Lignes en chargement", "Erreur de chargement", "Flux, date choisie", "Virement prévu") and the dashed loading note under the list are preview conveniences, not part of the app. The mockup loads batches of 8 rows after a 900 ms delay so the loading can be seen; the app loads 50.

### Colour of amounts on these screens

The owner's comment on #305 sets it, and it replaces the red minus of section 10 and the coloured sign control of section 25 inside these screens:

- Money in (income, interest) is `positive` with `+`: in the list, the queue, the flow display, the recap and the `+` prefix of the edit field.
- Money out is uncoloured with the minus sign U+2212, the display and the field prefix included.
- An internal transfer has no sign and the `ArrowsLeftRight` icon (18 px in a list, half the display size in the flow), named "Virement interne".
- "Plus tard" uses the later tone of section 25 (dashed `border-control`, `Tray`), not amber. The "À catégoriser" tag is a neutral section 25 tag with `Tray`.

### Opening the flow from the top bar

The "Ajouter une transaction" button of the top bar, on every page, is a link to a real route, `/transactions/new`, intercepted into a dialog over the current page when JavaScript runs.

- **Why a route under a dialog.** The route works without JavaScript (the expense, income and interest form of section 10 posts), survives a reload and a shared link, and gives Back a meaning. The dialog keeps the page the user was on in view and in memory, and returns the focus to the button on close: the button is on every page, and a full page change would lose the scroll position and the state of the page it was pressed on. A dialog alone would break reload and the no-JavaScript case; a route alone would lose the context.
- **Under 761 px of viewport:** a full-screen sheet (`surface`, no radius), the three steps of section 10. The header is 64 px: the title "Nouvelle transaction" (`title`) and a 44 px close button `X` named "Fermer" with its tooltip.
- **761 to 887 px:** a centred dialog, `min(480px, 100vw - 64px)`, radius 28 px, padding 28 px, still in three steps.
- **From 888 px:** the wide layout of section 10, `min(920px, 100vw - 64px)`, padding 32 px: at 888 px the content is 760 px, the threshold of section 10. Its height is at most `100dvh - 48px`; past it the dialog scrolls inside, the header stays.
- **The current list.** The `#new-heading` form under the list and the button shown under 900 px go away: the top bar button is the one way in.
- The new-category dialog of section 10 opens over the flow (top layer). On save the new tile is chosen and takes the focus, with no toast: the toast region sits under the open dialog and would be neither seen nor announced. On cancel the focus returns to the "Nouvelle catégorie" tile.
- **No active account:** the dialog shows an empty state (`Wallet`) with the secondary "Add an account" button (`AccountFirst`, `src/app/transactions/account-first.tsx`). Clicking it replaces the message in place with the account form (no dialog over a dialog) and focuses its first field; once saved, the refreshed dialog shows the transaction form. The account is saved without a toast (`createQuietAccountAction`), since the toast region sits under the open dialog.

### `/transactions`

- **Width:** wide (1376 px plus the page edge).
- **Title row:** the h1 "Transactions" and, at the right, the bordered link of section 25 "À catégoriser (3)" to `/categories`, named "À catégoriser, 3 transactions". At zero it reads "Rien à catégoriser". No second primary button: the top bar has the add action.
- **The card** "Toutes les transactions" holds the list.
- **From a 1088 px page column: the table** of section 25 (40 px head, 56 px rows), columns Date (88 px, `text-muted`), Libellé (the row header, `body` in `text`, after the 8 px category dot), Compte (200 px; a transfer reads "Compte courant vers Livret A"), Type (96 px), Catégorie (168 px; the name, or the "À catégoriser" tag), Mode de paiement (112 px, `text-muted`), Montant (128 px, right aligned, tabular figures) and the actions (104 px): `PencilSimple` "Modifier {libellé}" and `Trash` in `negative` "Supprimer {libellé}". A past transfer has no edit page (see "Transfers" below), so it only has "Supprimer le virement {libellé}". Hover fills the row with `control` and 12 px end radii.
- **Under a 1088 px page column: a list grouped by day.**
  - Each day opens with a 13 px `text-muted` heading, the long date ("Vendredi 11 décembre"), preceded by "Aujourd'hui" in `text` on today.
  - Rows are at least 64 px: the 8 px dot, the label (`body`, one line, ellipsis) over a 13 px detail (category, or the "À catégoriser" word with its 15 px `Tray`, then " · " and the account), and the amount at the right.
  - The whole row is a link to the edit page, named with its label, date, kind, amount and category followed by "Modifier": a phone has no room for two icon buttons per row, and Delete moves to the edit page.
  - A transfer row is not a link (no edit page, see "Transfers") and keeps its 44 px `Trash` button.
  - Rows are separated by 1 px `line` hairlines; hover fills `control` with a 12 px radius.
- **Delete** keeps the confirmation dialog and copy of today (Escape cancels it) ("Supprimer {libellé} ?", the balance sentence, Annuler with the focus, Supprimer in `danger`). After it, the toast "Transaction supprimée." and the focus on the card heading.
- **Empty:** when an active account exists, the empty state of section 25 with `ArrowsLeftRight`, "Aucune transaction pour l'instant." and the secondary button "Ajouter une transaction", which opens the flow. The sentence loses "Ajoutez la première ci-dessous": the form is no longer below. When no active account exists, the empty state shows `Wallet`, the prerequisite message and the secondary "Add an account" button opening the Add dialog ([section 25](#25-brume-components-and-inner-pages), "Add dialog").
- **Loading more:** the list loads by infinite scroll, below.

### Loading more transactions (infinite scroll)

The owner chose infinite scroll on #305 (12 Dec 2026), in place of the "Afficher plus" and pages options. The list starts with the latest transaction and a transfer is one row, "{from} vers {to}" without a sign, as the mockup draws them: before, the oldest came first and each leg had its row (owner, 20 Dec 2026, #323).

- **Batch:** the server renders the first 50 transactions; each load adds the next 50.
- **Trigger:** an `IntersectionObserver` on a sentinel after the last row, with a root margin of `0px 0px 600px 0px`: the next batch is asked for when the end of the list comes within 600 px of the viewport, so rows load only as they approach the visible area, never all at once. One request at a time; the sentinel is watched again after each batch.
- **Skeleton:** while a batch loads, three skeleton rows follow the last row, built from the kit skeleton blocks of section 25 (`sk`, 1500 ms shimmer): in the table, a 56 px row with a 12 px line per column and a 20 x 80 px amount block; in the phone list, a 64 px row with two lines and the amount block. They are `aria-hidden`. A user who scrolls faster than the load reaches the skeleton, never a blank gap. Under `prefers-reduced-motion: reduce` the shimmer stops and the blocks stay still.
- **Rows already loaded never move.** A batch is appended under them; a batch that starts in a day already shown on the phone continues that day's group.
- **Announcement:** the card carries `aria-busy="true"` during a load, and one polite live region, mounted once under the list, says "{count} transactions chargées." after each batch.
- **Focus kept:** loading never moves the focus; a focused row keeps it across the redraw.
- **Error:** a failed load replaces the skeleton with the error line of section 25 ("Erreur : Les transactions suivantes n'ont pas pu être chargées.", `WarningCircle`) and a secondary "Réessayer" button, centred under the list. The live region says the error once. "Réessayer" retries the same batch; the focus goes to the card heading while it loads, so it is not lost when the button leaves. Automatic loading stops until then, so a failing server is not asked again on every scroll.
- **Without JavaScript:** the sentinel holds an "Afficher plus" link to the same route with the next count (`?count=100`), which renders 50 more rows server side. The same URL count lets a reload and Back land with the rows already seen.
- **End:** after the last batch, a 13 px `text-muted` line "Toutes les transactions sont chargées." replaces the sentinel.

### `/transactions/[id]/edit`

- **Width:** narrow (640 px). The back link "Retour aux transactions", then the h1 "Modifier {libellé}" with, at the right of the title line, a 44 px `Trash` icon button in `negative` "Supprimer {libellé}" (tooltip "Supprimer"), which opens the delete dialog and returns to the list.
- **Form card,** one column, 20 px between fields: Compte (select), Date (the picker field of section 26), Type, Montant, Libellé, Note (facultatif), Catégorie (facultatif) with its hint, Mode de paiement (facultatif), then "Enregistrer les modifications" (primary, at the left).
- **Type** becomes a full-width segmented control of three (Dépense `ArrowUp`, Revenu `ArrowDown`, Intérêts `Percent`, 44 px), in place of the select: three choices are read at a glance and need one tap.
- **Montant** keeps the hint "Sans signe : le type donne le sens." and shows the sign as a 20 px prefix, 40 px left padding: `−` in `text` for an expense, `+` in `positive` otherwise. The field is right aligned in other forms; here the prefix needs the left.
- **Card "Élément prévu":** linked, the sentence "Liée à {name}, occurrence du {date}." and a 44 px secondary icon button `LinkBreak` "Détacher"; not linked, the select "Occurrence à lier" with a 44 px secondary icon button `Link` "Lier" on the same row, centred on it, and the hint under both; no candidate, today's sentence. After either action the focus goes to the card heading and a toast says it.

### Transfers

The owner's answer on #305 (12 Dec 2026): a transfer that has happened is fixed, a planned one can still change.

- **Past and verified transfers** (a recorded transfer in the list, its two legs written): no edit page. The row is not a link, has no `PencilSimple`, and keeps only "Supprimer le virement {libellé}", whose dialog deletes both legs. To correct one, the user deletes it and adds it again.
- **Planned transfers** (an occurrence of a planned transfer, in the calendar, To pay and Prévu): editable, because the amount of a coming transfer can change. Their "Modifier" opens the change dialog of section 26 on that occurrence: the title "Modifier {name}, occurrence du {date}", the sentence "Seule cette occurrence change. Les autres occurrences restent comme prévu.", the line `ArrowsLeftRight` "{from} vers {to}, prévu, {amount}", the field "Nouveau montant (facultatif)" with the hint "Sans signe : le type donne le sens. Laissez vide pour garder le montant prévu.", then Enregistrer (primary), "Ignorer cette occurrence" (secondary) and Annuler (link). Changing every occurrence stays on the planned item's own page. The mockup draws it at `#virement-prevu`.
- A planned occurrence that is matched to its real transfer becomes a past transfer and follows the first rule.

### `/categories`

- **Width:** default (960 px). The title row holds the bordered link of section 25 "Règles" to `/rules`, then the primary "Ajouter une catégorie" button opening an Add dialog ([section 25](#25-brume-components-and-inner-pages), "Add dialog"); there is no inline add-category card. Cards in this order, 24 px apart (16 px under 761 px):
  1. **"À catégoriser"** with a count badge, then one row per transaction.
  2. **"Catégories actives"** (when empty, the empty state of section 25 with `Tag` and the secondary "Ajouter une catégorie" Add dialog button).
  3. **"Catégories archivées (n)"**, a closed disclosure in its own card, shown only when there is one.
- **Queue row, from a 760 px card:** each item starts with a 44 px checkbox without a visible label ("Sélectionner {libellé}"), outside the row form, in a 32 px column (`margin-inline-start: -12px` so its 20 px box lines up with the card edge, 8 px from the form). The row form is a grid `minmax(0,1fr) 128px 260px 44px`, 16 px apart: the label over its 13 px detail ("11 déc. · Compte courant"), the amount (right aligned), the select "Choisir une catégorie" (48 px, named "Catégorie pour {libellé}"), and a 44 px secondary icon button `Check` "Catégoriser {libellé}" (tooltip "Catégoriser"). Rows are separated by hairlines, 16 px of padding (the first row keeps 16 px under the bar hairline).
- **The rule** sits under the row, full width: the checkbox "Créer une règle pour les prochains imports". Checked, it shows Condition and "Texte à rechercher" (pre-filled with the label) side by side, at most 608 px. The current "Créer aussi une règle" disclosure is merged into the checkbox: one control instead of two.
- **Queue row, under a 760 px card:** label and amount on one line (the row checkbox aligned with the label line), then the select with the check button beside it, then the rule.
- **Selection bar:** sticky at the top of the card (`surface` background, 1 px `divider` hairline under it; `position: static` under 480 px of viewport height). Line 1 holds "Tout sélectionner" (indeterminate when only some rows are checked, its 20 px box aligned with the row boxes) and the muted selection count in a permanent `role="status"` element. Once at least one row is checked, the bulk form mounts instantly (removed from the DOM when nothing is selected): from a 760 px card, a 260 px category select ("Catégorie pour les transactions sélectionnées"), the flexible checkbox "Créer une règle par libellé pour les prochains imports" and the primary button "Catégoriser {n} transactions" aligned on one 48 px line (an error under the select leaves the checkbox and button in place); under a 760 px card, one control per line, 8 px apart, select and button full width. Row controls keep a `scroll-margin-block-start` covering the sticky bar height so focus is never hidden under it.
- **While saving,** the button shows `CircleNotch` and is named "Catégorisation…". The row then leaves, the toast "Transaction catégorisée." is shown and the focus goes to the next row's select, or to the card heading when the queue is empty. Saving from the selection bar removes the bulk form with the selected rows, shows one toast with the number categorized, and lets `FocusKeeper` move focus to the next remaining row's select, or to the card heading when the queue is empty.
- **No category chosen:** the select is invalid (2 px `negative` border) with "Erreur : Choisissez une catégorie" under the row, and takes the focus.
- **Empty queue:** the empty state of section 25 with `Check` and today's sentence, "Rien à catégoriser : chaque transaction a une catégorie." The issue calls this state "Tout est catégorisé"; it is the state, not new copy.
- **Category row:** at least 64 px, `8px 32px minmax(0,1fr) auto`, 12 px apart: the 8 px dot in the category colour, a 32 px disc with its icon (18 px), the name over its colour name in 13 px `text-muted`, then `PencilSimple` "Modifier {name}" and `Archive` in `negative` "Archiver {name}". Archive keeps its dialog ("Archiver {name} ?", "Archiver la catégorie").
- **Archived rows** have the name in `text-muted` and one action, `ArrowCounterClockwise` "Réactiver {name}". The intro sentence of today opens the disclosure.
- **Category form** (the Add dialog, the edit page and the nested dialog of the flow): Nom, Icône (the 20 icon chips of section 25, 44 px, five per row in the dialog and as many as fit elsewhere, each with its name as tooltip and accessible name), Couleur (below), then "Ajouter la catégorie" or "Enregistrer les modifications".

### Colour picker of a category

Drawn only: B09 (#310) builds it.

- The swatches of section 25: a 24 px disc in a 44 px target, the chosen one ringed 2 px in `text` at 3 px.
- The closed set, in this order: `peach` Pêche, `blue` Bleu, `aqua` Aqua, `rose` Rose, `sand` Sable, `sky` Ciel, `neutral` Neutre (the default, chosen in a new form).
- The legend writes the chosen name, "Couleur : Neutre", so the choice never rests on colour alone; each swatch is a radio named with its colour.

### `/categories/[id]/edit`

Narrow width; the back link "Retour aux catégories", the h1 "Modifier {name}", one card with the category form and "Enregistrer les modifications".

### The flow, step by step

Section 10 holds, with these Brume values:

- **Type segments:** the segmented control of section 25 with four segments, neutral; the chosen pill is `primary`. Under 761 px each segment stacks its 20 px icon over a 12 / 14 px word, 52 px high: four words side by side on 335 px leave 84 px each, too narrow for icon and word in a row.
- **Amount display:** `display` (56 px, 48 px under 761 px, weight 300), centred, the sign before it (uncoloured `−` for an expense, `+` and the digits in `positive` for money in, the transfer icon in `text-muted`), the placeholder "0" and the `€` in `text-muted`. It is the text field of section 10; its focus ring is the 2 px `focus` outline 4 px out, radius 12 px. Hide amounts does not blur it.
- **Keypad:** 3 x 4 keys, 52 px high, on `control`, radius 16 px, 8 px apart, digits in `title` 300; hover `control-fill-hover`, press scale 0.97.
- **Step error:** "Suivant" with no amount marks the display with a 2 px `negative` bottom rule and shows, centred under it, the error line of section 25 with `WarningCircle`: "Erreur : Saisissez un montant supérieur à zéro." The current message ("Le montant doit être un entier non nul en unités mineures") speaks of minor units, which the user never sees. The label error keeps "Erreur : Le libellé est obligatoire".
- **Label suggestions:** dashed chips (`border-control`). The polite note "Catégorie définie sur {category} par vos règles." follows them.
- **Category grid:** the tiles of section 25, four columns, 76 px; "Plus tard" first in the later tone, "Nouvelle catégorie" last with a `Plus` disc.
- **Step 3:** recap rows of 56 px with 32 px discs and the "Modifier" text links; the date chips with the today bar on "Aujourd'hui", then a third chip "Choisir une date" (`CalendarBlank`) that opens the kit date picker of section 25 (month header with previous and next, 7-column grid of 44 px days, today underlined, "Aujourd'hui" link in the foot). From 761 px it is a popover, anchored under the chip by its right edge so it stays inside the dialog, entering with the 200 ms popover entrance; under 761 px it opens inline under the chips as a full-width sheet in the step, since a floating popover would cover the step on a phone. The chip is a button with `aria-haspopup="dialog"` and `aria-expanded`; on open the focus goes to the chosen day, arrows move by day and week, Enter chooses, Escape closes and returns the focus to the chip (Escape closes the picker before the flow), and a click outside closes it. A chosen day fills the chip in `primary` and writes the date ("4 déc. 2026"); choosing "Aujourd'hui" or "Hier" again resets it. The mockup draws it open at `#ajout-date`; account chips with `CreditCard` or `Coins`; the From account disabled in To (dashed); More details as the section 25 disclosure; the save button primary, 52 px, full width.
- **Above the ceiling:** the step of section 10 with the `warning` notice of section 25, the chips, and the confirm (primary) and Annuler (secondary) buttons, 52 px, full width and stacked. Its heading takes the focus.
- **Progress:** three 4 px segments, 4 px apart, radius 2 px, `control` track with a `primary` fill for steps reached; `aria-hidden`, since "Étape n sur 3" says it.
- **Motion** (the owner's retouches of 12 Dec 2026). One curve and one duration for the whole flow, `200ms cubic-bezier(0.23, 1, 0.32, 1)`, the value of the segmented pill of section 25, so the parts read as one object:
  - **Type pill:** on a type change the chosen pill slides to the new segment (a `transform` transition, the same mechanism and values as the Type control of the edit page), in step 1 and in the wide layout.
  - **Progress fill:** each segment holds a fill scaled with `scaleX` from 0 to 1, origin left, with the same curve; going back empties it the same way. Only `transform` animates.
  - **Step content:** on Suivant the new step enters from the right (`translateX(12px)` and opacity 0 to rest), on Retour from the left (`translateX(-12px)`); a save error that sends the user back to a step counts as Retour. The old step is replaced at once, not cross-faded: two steps stacked in one sheet would overlap. The step content leads and the progress fill moves with it; the heading is part of the step and has no motion of its own. Nothing is staggered: the flow is used several times a day.
  - The dialog keeps the 200 ms entrance of section 25.
  - **Reduced motion** (`prefers-reduced-motion: reduce`): the step keeps a 200 ms opacity fade without movement, the pill and the progress fill change without transition, dialogs only fade.

### Measured contrast

Measured on the rendered page on 12 Dec 2026, the same way as section 25. Pairs of section 25 already cover the rest.

| Pair | Dark | Light | Needs |
| --- | --- | --- | --- |
| `text-muted` on `hover` over `surface` (why rows hover in `control`) | 4.32 | 5.73 | 4.5 |
| `text-muted` on `control` (a hovered row, its date and detail) | 4.66 | 5.30 | 4.5 |
| `positive` on `control` (a hovered row's income) | 8.78 | 4.61 | 4.5 |
| `positive` on `surface` (amounts, the flow display) | 9.82 | 5.59 | 4.5 |
| `negative` on `surface` (`Trash`, error lines) | 6.68 | 5.92 | 3 for icons, 4.5 for text |
| Category dots on `surface`, lowest | 4.46 | 3.75 | 3 |
| `control` progress segment on `surface` | 1.12 | 1.21 | none: decorative and `aria-hidden` |

### Copy

Every word comes from `messages/fr.json` and `messages/en.json` (`transactions.*`, `categories.*`, `addTransaction.*`, `feedback.*`), except:

| Where | French | English |
| --- | --- | --- |
| Empty list (changed: the form is no longer below) | Aucune transaction pour l'instant. | No transactions yet. |
| Flow title and close button | Nouvelle transaction · Fermer | New transaction · Close |
| Amount error in the flow (replaces the minor-units message) | Saisissez un montant supérieur à zéro. | Enter an amount above zero. |
| Queue, no category chosen | Choisissez une catégorie | Choose a category |
| Shortcut on the list title row, at zero | Rien à catégoriser | Nothing to categorize |
| Shortcut name | À catégoriser, {count} transactions | To categorize, {count} transactions |
| Colour field and names | Couleur · Pêche, Bleu, Aqua, Rose, Sable, Ciel, Neutre | Colour · Peach, Blue, Aqua, Rose, Sand, Sky, Neutral |
| Category name required | Le nom de la catégorie est obligatoire | The category name is required |
| Toasts of the edit page and the category list | Modifications enregistrées. · Transaction détachée de l'élément prévu. · Transaction liée à l'élément prévu. · Catégorie créée. · Catégorie archivée. · Catégorie réactivée. | Changes saved. · Transaction unlinked from the planned item. · Transaction linked to the planned item. · Category created. · Category archived. · Category reactivated. |
| Transfer icon name (from section 22) | Virement interne | Internal transfer |
| List, after a batch (live region) | {count} transactions chargées. | {count} transactions loaded. |
| List, load error | Erreur : Les transactions suivantes n'ont pas pu être chargées. · Réessayer | Error: The next transactions could not be loaded. · Retry |
| List, end and no-JavaScript link | Toutes les transactions sont chargées. · Afficher plus | All transactions are loaded. · Show more |
| Date chip of step 3 | Choisir une date | Choose a date |
| Planned transfer line and field (the rest is section 26) | {from} vers {to}, prévu, {amount} · Nouveau montant (facultatif) · Laissez vide pour garder le montant prévu. | {from} to {to}, planned, {amount} · New amount (optional) · Leave empty to keep the planned amount. |

### Accessibility

- **Focus order in the flow.** On open, phone and centred dialog: the step heading; wide: the amount field. The close button comes first in the dialog, before the heading (Shift+Tab from it). Then, in reading order: type, amount, keypad, Suivant (step 1); label, suggestions, category tiles, Retour, Suivant (step 2); recap links, Quand, Compte (or De and Vers), Plus de détails, save (step 3). Wide: type, amount, label, suggestions, tiles, Quand, Compte, details, save. The dialog traps the focus (`showModal`); Escape closes it and the focus returns to the top bar button.
- **Announcements between steps.** One hidden polite live region stays mounted in the dialog, outside the part that is redrawn (a region inserted with its text already in it is not announced): it says "Étape n sur 3" at each step change and the rule-filled category note. The visible "Étape n sur 3" is `aria-hidden` so it is not read twice. Each step heading takes the focus (`tabindex="-1"`, no visible ring on a focused heading), so a screen reader reads the new step's title; the surplus heading takes the focus the same way. The typed amount is repeated, formatted, in a hidden polite region ("48,50 €") that is updated in place. An error moves the focus to its field, which carries `aria-invalid` and `aria-describedby` to its message.
- **Not by colour alone:** money in has its `+`, a transfer its named icon, "Plus tard" its word and icon, a category its name next to its dot, the colour picker its written name, statuses their words.
- **Targets:** every button, chip, tile, key, swatch and row action is at least 44 x 44 px; fields are 48 px; keys and the flow buttons 52 px. Nothing scrolls sideways at 375 px.
- **Names:** a phone row's link name gives the label, date, kind, amount and category; icon buttons carry their verb with the row's label, their tooltip hidden from assistive technology as in section 26.
- **Hide amounts** blurs every amount of the list and the queue (section 22); the amount fields of the flow and the edit page are controls and stay readable.
- **Infinite scroll:** `aria-busy` on the card while loading, the polite "{count} transactions chargées." after each batch, skeleton rows `aria-hidden`, the focus never moved by a load, and a "Réessayer" button and a no-JavaScript link so every row stays reachable.

### As built (#323)

The list, the edit page, the categories and the queue are built. What differs from the text above:

- **The add form** stays under the list, and the empty list keeps its link to it, until the flow of B23.
- **Year:** a date of another year than the current one shows its year, in the table and in the day headings.
- **Archived account:** its transactions have the "Archived account" tag in place of the actions, and their phone row is not a link, since the edit page refuses them.
- **Trigger:** the sentinel does not load from the upper half of the screen (top root margin `-50%`), so the batches do not push the add form away while it is used.
- **Focus on the card heading** does not scroll the page: after a delete or "Réessayer" far down the list, the reader stays where they were.
- **Without JavaScript:** the rows and the "Afficher plus" link are in a `noscript` next to the skeleton, because only a script can replace the fallback of a streamed section.

### As built (#324)

The add-transaction flow is built. What differs from the text above, or what it does not say:

- **Route:** `/transactions/new` is a page of its own (`src/app/transactions/new/`). The top bar link is intercepted by the `@modal` slot of the root layout (`src/app/@modal/(.)transactions/new/`), so with a script the flow opens in a dialog over the current page, which keeps its scroll and its state. The add form and its phone button leave `/transactions`; the empty list links to the route.
- **Dialog:** `AddTransactionDialog` follows the route: Close (using the shared `DialogCloseButton` of `src/app/modal.tsx`), Escape and Back all go back in the history, and the native dialog gives the focus back to the top bar button. Each opening starts a fresh form with the defaults of section 10. A save that returns no notice closes the dialog, so its toast is seen; a ceiling notice keeps it open. From 888 px the focus starts on the amount, below on the step heading. When no active account exists, `AccountFirst` shows the account form in place inside the same dialog before switching to the transaction form on save.
- **Ids:** the flow and the category form take their ids from `useId`: the dialog opens over pages whose own forms hold an `amount`, a `date` or a `name`, `/transactions/new` included, which Next.js can keep hidden in the document. The first focus and the focus of an error are looked for inside the dialog or by these ids.
- **New category:** created by `createQuietCategoryAction`, without the toast, which would sit under the dialog. The new tile is chosen and takes the focus once the category dialog has closed; Cancel gives the focus back to the "New category" tile.
- **Reduced motion:** the 200 ms opacity fade without movement applies to the steps and to the flow dialog only; the shared `Modal` keeps the instant change of section 6.
- **Announcements:** "Step n of 3" stays the polite live region of the progress, as before.
- **Surplus step:** the confirmation comes first and Cancel under it, both full width. Enter in a field of the step therefore confirms, where it cancelled before.
- **Without JavaScript:** the page renders the form in a `noscript` next to the skeleton (the fallback of a streamed section is only replaced by a script), and before hydration the form posts the server action itself. The page then shows the toast of the save; a refusal is not shown, since the state of the action is lost.

### Owner decisions (2026-12-12)

The owner approved the section on #305 with these retouches, all written above:

1. **Flow motion:** the type pill slides, the progress fill slides, and the step content slides by direction, with the values of "The flow, step by step".
2. **"Choisir une date"** opens the kit date picker, popover or inline sheet by width.
3. **Pagination:** infinite scroll, as in "Loading more transactions".
4. **Transfers:** past and verified ones have no edit page; planned ones stay editable, as in "Transfers".
5. **Search and filters** (31 Dec 2026): the search of section 25 is at the top of the list card, and of the queue card while the queue holds something. In the list, a transfer is found from either of its accounts, and the category filter has "À catégoriser". In the queue, "Tout sélectionner" takes only the rows found, a row that a new search hides is no longer selected, and the badge keeps the number of the whole queue.

## 28. Brume: imports and review

**Status.** First drawn on [`../redesign/b-imports.html`](../redesign/b-imports.html) (B05, #306) and approved by the owner on 12 Dec 2026, with the decisions written below ("Owner decisions (2026-12-12)"; DECISIONS.md, "Redesign Brume", row "Imports and review"). The review was rebuilt after that approval, when the import learned PDF and Excel statements: this section describes the screens as built, and the mockup shows the earlier review. It answers point 1 of section 22, "Open", for them.

**How it applies.** The screens are built from the kit of [section 25](#25-brume-components-and-inner-pages) with the owner adjustments of sections 26 and 27. Behaviour is in [DOMAIN](../../docs/DOMAIN.md#importing-files).

### Widths

`/imports`, `/imports/sort` and `/imports/review` all use the default width (960 px). Nothing on them is a wide table, so nothing needs the wide width. Each card is a query container: its content stacks on the width of the card.

### `/imports`

1. **Form card.** No title of its own. "Account" (starts on "Detect from the files" when there are two or more active accounts, or on the only active account otherwise, with a hint saying that statements of several accounts can be dropped at once and that choosing an account is only needed when the bank does not write it in its files), then "Files", the drop zone of section 25, with its hint above and the chosen files listed under it. Each chosen file row has a plain `Eye` icon button ("See {name}", tooltip "See") before its remove button: pressing it opens a wide dialog (full sheet on a phone) titled with the file name, which wraps anywhere. Nothing is recorded. While the file is read, the dialog shows a skeleton. Once read, a polite live region holds a definition list summary (period, movement count, starting and ending balances when present) and either the complete statement line (`CheckCircle`) or a warning notice with the gap; below it sits a stacking table of at most 200 rows (date, label, plain uncoloured amount, with a "To check" warning tag on unreadable rows) and a muted count of any remaining rows. A file that cannot be read shows an error notice only. A file added or removed discards the column mapping. The list stays when the user comes back from the review, and is empty once every file is imported. When the columns of a lone file are not found, the raw first rows and the column mapping appear under a `divider` rule. A polite region holds the reading progress and the errors. One primary button, "Continue".
2. **Last imports card**, only once there is one. One row per file, 64 px at least, `divider` rules: the file name (wraps anywhere), under it in 13 px `text-muted` the account, the number of movements and the period, and at the end the secondary "Undo this import" with its confirmation dialog. Under a 560 px card the row stacks. The result of an undo is a polite status in the card.

### `/imports/sort`

The h1 block with "Back to the import" and one intro sentence, then one card headed "Files grouped by account":

- A stacking table with one row per group: the group name (first title found among its files, or "No account number" for the last group), under it the number of files as the summary of a Disclosure listing their names; at the right, a 272 px select (the active accounts, then "Do not import"), which stacks under the group on a 560 px card or less. The rows have no hover fill: they do nothing by themselves.
- The secondary "Add an account" button (opening the Add dialog; a new account whose name matches a group title is proposed at once).
- Unreadable files listed apart as a warning notice and a Disclosure, left out of the sorting.
- A polite live region holding the reason that blocks the primary button (while a group has no choice, or while every group is set to "Do not import").
- The primary button, "Check {account} (1 of {total})" (held with `aria-disabled` while blocked), and the secondary "Cancel" (drops the sorting).

### `/imports/review`

The h1 block with "Back to the import" and, when reviewing a queue of several accounts, the progress line ("Account {position} of {total}: {account}") under the title, then cards 24 px apart (16 under 761 px), in this order. A card with nothing to say is not drawn.

1. **Result**, once something is imported.
2. **Summary**, while something is left to import.
3. **Transfers between your accounts**, when a row matches a recorded movement of another account.
4. **Overflow demand**, one card per account whose surplus has nowhere to go, with the status sentence of the choice under them.
5. **Entered payments**, one card per file that has a row to decide, named by its file when there are several.
6. **Planned items**, one card per imported file that has a match or a proposal.
7. **Classify by merchant.**
8. **Files.**

Before a file is imported, the screen asks one thing: press the import button. Classifying and opening a file are optional unless something holds the import.

**Summary card.** Heading: the number of movements to import, or "Everything is already imported", or "Nothing to import". Then, in order:

- Money in, Money out and Period as a `dl`: 13 px `text-muted` terms, `title` values. Three columns from a 640 px card, else two with the period under both.
- "The movements explain the final balance..." with `CheckCircle`, when every statement is complete.
- The duplicates, in `text-muted`.
- Notices: a file that could not be read (error), a difference with the balances of a statement, a period no file covers (warnings).
- "Account" and, only when a transfer needs it, "Savings account of the transfers", as fields. The account is disabled once a file is imported.
- Under them, in a polite live region, one warning notice per mismatched account when files still to import belong to another account than the chosen one (skipped while the account is the one settled on `/imports/sort`), each followed by a single secondary action ("Import into {account}" when that account is known, no file is recorded yet and every remaining file belongs to it; otherwise "Leave this file out" / "Leave these files out"), then one checkbox ("Import into {receiving} anyway") that releases the held import button.
- Then, when the account has no movement and its first statement writes a starting balance, a checkbox checked in advance: "Starting balance: {amount} on {date}, read in {name}." When the opening balance of the account is not 0, a second sentence in 13 px `text-muted`, inside the label, says which one is replaced. The line leaves once a file is imported.
- A file the ledger refused: its error notice and the list of reasons.
- The blockers (below), the buttons "Import {count} movements" (primary), "Go to {account} without importing" when another account follows (primary when nothing is left to import and no row is to fix, secondary otherwise), and "Cancel" (secondary; "Back to the import" when nothing is left and no account follows), a 13 px `text-muted` note that nothing is recorded before the click, with the number of movements left without a category, and, when another account follows, a 13 px `text-muted` caption linked to "Cancel" saying that cancelling also drops the next accounts while keeping what is already imported.

While it imports, the button reads "Importing…" and a status for assistive technology says which file of how many.

**Result card.** Heading: the number of movements imported, followed by a sentence saying how many transfers were linked when any were. Then, once no file is left to import, the comparison with the balance of the bank, run without asking: a polite status with `CheckCircle` when it matches. When the gap can be absorbed by the opening balance, the sentence says why and the button "Start from the balance of the bank" is primary. Otherwise the gap is a warning notice and the button "Keep this balance as a check" is secondary. Without a balance in the statements, the typed balance check sits in a closed Disclosure. Then the warnings of the import, and, once no file is left, "Continue with {account} ({position} of {total})" when another account follows (primary, secondary while the alignment is offered), "See the transactions" (primary when no account follows and no alignment is offered, secondary otherwise), "Classify {count} movements" and, when no account follows, "Import other files".

**Classify by merchant.** Heading with the secondary "Add a category" control, and one intro sentence. One row per label and direction, the largest sums first, 64 px at least between `divider` rules: label and number of movements, the signed sum, and a select of at most 17 rem (categories, "Savings: {account}", "Later", "Different choices"). Under a 640 px card the select takes its own line. The first 8 unclassified rows are shown, then "Show the {count} others" (secondary), which gives the focus to the first one revealed. Labels already classified sit in a closed Disclosure, and a row never changes list while the user is on it. Last, the checkbox "Remember these choices for the next imports", checked.

**Files card.** Heading: the number of files. One Disclosure per file, in date order, rules between them:

- **Summary:** the file name, under it in 13 px `text-muted` the movements, the period, the duplicates and "complete statement"; at the end a tag: "To check" (warning), "Imported", "Nothing new", "Left out" or "Import undone".
- **Closed by default.** It opens by itself when a row is to check or a new reading failed, and never closes under the user.
- **Content, in order:** reread error and "Read the file again"; chain and unplaced notices; the rows; the balance assertions of the period (when there is one to compare); "Columns of this file" (Disclosure, top rule only); "Leave this file out" or "Import this file after all" (secondary, when there are several files); after import, "Undo this import".
- **Rows.** Read as text, a grid `1fr auto 44px`, 64 px at least: the label, under it the date, the payment mode and the category, savings account, "Transfer with {account}" or "Duplicate" in 13 px `text-muted`, then "To check:" and the savings split; the signed amount; a round pencil button. An editor in use stays open when the amount being typed matches a transfer, until the focus leaves it. A linked transfer row and a duplicate keep an empty 44 px slot in place of the pencil; a duplicate is in `text-muted`. Rows to check come first under the heading "To check", the others under "Other movements".
- **Amounts are not coloured** on these screens: the signed text stays in `text`.

### The row editor

The pencil opens the row in place; "Done" (secondary) closes it and returns the focus to the pencil. A row with a problem is open from the start. It is a grid of labelled fields, four columns, `"label label date amount" "type target target mode" "state state state state"`, 12 px apart; under a 720 px card two columns, `"label label" "date amount" "type mode" "target target" "state state"`. The target is the category, or the savings account for a savings row. An error uses the line of section 25 with `aria-invalid` on the field.

### The column mapping at 375 px

- On `/imports` the raw first rows sit in a horizontally scrollable region named by its caption (keyboard focusable), so the page never scrolls sideways: the file decides the column count.
- The fieldset "CSV columns" (legend in `title`) is a two-column grid of 48 px selects, one column under a 640 px card. Amount, debit and credit stay shown together.
- In a review, "Columns of this file" is a grid of four selects, two under a 960 px card, one under 520 px.

### Signalling a blocking choice

- The import button is blocked while a file has a choice missing (a file of another account not confirmed, a row to fix, an entered payment to decide or chosen twice, a reread that failed, a surplus that fits nowhere) or a reading is in progress. Above it, a polite live region lists each reason, naming its file, as the section 25 warning notice. Colour is never the only signal: the word and the sentence say it.
- The button stays focusable and announced: `aria-disabled="true"` with `aria-describedby` to the notices and the note. Pressing it does nothing while blocked.
- **One primary per screen.** "Continue" on `/imports`, "Check {account} (1 of {total})" on `/imports/sort`, the import button on the review (or "Go to {account} without importing" when nothing is to import and no row is to fix), then on the result the alignment, else "Continue with {account} ({position} of {total})" when another account follows, else "See the transactions". Every other action is secondary.
- Inside narrow cards long button labels wrap on two centred lines instead of overflowing.

### Entered sign of a balance or a savings row

- The typed balance check uses the sign control of section 25: the amount field with a `+` or `−` prefix and `€` suffix, then the two-segment control `+` / `−` (each named "Credit" / "Debit", tooltip of the same word), whose pill is `positive` for `+` and `negative` for `−`. A savings row's side uses the same control, 44 x 32 px, in its amount field.
- Why the pills are coloured here while amounts are not: section 25 colours the sign of an amount being typed, a control state; the rule of these screens is about amounts shown. The owner kept the coloured pills (12 Dec 2026).

### Panels

- **Transfers between your accounts:** one checkbox for every transfer proven by the bank reference (indeterminate when only part of them are checked) over a closed Disclosure listing them one by one; a transfer whose reference fits several movements or several rows as a fieldset of radios with "Do not link"; under "To confirm", unchecked checkboxes for one candidate, and a fieldset of radios with "Do not link" when several candidates match. A recorded movement already taken by another row is disabled.
- **Planned items:** matched items as a list with a secondary "Undo" each; a pending group as radios (20 px ring in `border-control`, checked fills `btn` with an 8 px `on-btn` dot), then the secondary confirm button.
- **Undo of a file:** the secondary button, then the confirmation dialog of section 25 (Cancel takes the focus, the destructive action in `danger`), with the note on replaced entries.
- **Assertions of a file:** a summary and a table (`DataTable`, stacked under 560 px).
- **Entered payments:** one fieldset per row, radios "Replace" and "Keep both", the undo note after a replace choice.

### Empty and no-account states

- **No active account** on `/imports`: the empty state of section 25 with `Wallet`, the prerequisite sentence and the secondary "Add an account" button opening the Add dialog ([section 25](#25-brume-components-and-inner-pages), "Add dialog").
- **Nothing to review:** a card with the empty state, `UploadSimple`, the current sentence and a secondary link "Back to the import".

### Measured contrast

Measured on the rendered page on 12 Dec 2026 (canvas resolution of the tokens, as in section 25). Pairs of sections 25 and 27 cover the rest.

| Pair | Dark | Light | Needs |
| --- | --- | --- | --- |
| `warning` on `control` ("Attention :" in a notice) | 9.58 | 4.95 | 4.5 |
| `warning` on `surface` ("À vérifier :" under a row) | 10.71 | 6.00 | 4.5 |
| `negative` on `control` ("Erreur :" in the mapping notice) | 5.97 | 4.89 | 4.5 |
| `text-muted` on `surface` (hints, facts of a row or a file) | 5.21 | 6.42 | 4.5 |
| `text-muted` on `control` (labels and tags) | 4.66 | 5.30 | 4.5 |
| `on-positive` on `positive` (`+` pill) | 11.04 | 5.46 | 4.5 |
| `on-positive` on `negative` (`−` pill) | 7.51 | 5.78 | 4.5 |
| `border-control` on `surface` (radio ring, drop zone) | 3.78 | 4.20 | 3 |
| `border-control` on `control` (field edge) | 3.38 | 3.47 | 3 |

### Copy

Every word comes from `messages/fr.json` and `messages/en.json` (`imports.*`, `common.*`).

The link "Retour à l'accueil" leaves `/imports`: Imports is in the navigation capsule.

### Accessibility

- **Focus:** the h1 takes it on arrival on the review (`tabindex="-1"`, no visible ring). After the import it moves to the heading of the result, or of the summary when a file was refused. A change of account or of a column gives it back to its select, "Show the others" gives it to the first row revealed, a closed row editor to its pencil, an overflow choice to its status sentence, and the undo dialog to its button.
- **Announcements:** reading progress is a polite status, and so is the import progress. The blockers region is polite. The balance comparison is a status.
- **Not by colour alone:** blocking choices and errors are sentences, tags and row states have their words, the sign its `+` or `−` glyph and name.
- **Targets:** every button, checkbox (a 44 px label around the 20 px box), radio row and select is at least 44 px high; fields 48 px. One exception: the sign control of a savings row is 44 x 32 px. Nothing scrolls sideways at 375 px except the raw rows region, which is named and focusable.
- **Hide amounts** blurs shown amounts (counts are not amounts); amount fields are controls and stay readable.

### Owner decisions (2026-12-12)

The owner approved the section on #306 with these answers, all written above:

1. **Sign pills:** the +/− control keeps its `positive` and `negative` pills on these screens.
2. **Blocked import:** `aria-disabled` with `aria-describedby`, in place of `disabled`.
3. **Button roles:** one primary per screen, as in "Signalling a blocking choice".
4. **Back link:** "Retour à l'accueil" leaves `/imports`.

### As built

- `importBlockers` (`review-state.ts`) lists the reasons that block a file, in order; the summary draws one notice each. `Button` takes `blocked` for the `aria-disabled` look: the button keeps its focus and the caller ignores the press.
- `TextWithAmounts` (`src/components/amount.tsx`) wraps the amounts of a sentence made elsewhere (a split, the result of an import), and the cells of the first rows that read as an amount are wrapped too.
- `Radio` (`src/components/radio.tsx`) is the 20 px ring of the planned matches and the entered payments.
- The date button of the row editor keeps its `label-content-name-mismatch` (axe): this section does not cover it.

## 29. Brume: simulations and comparison

**Status.** Drawn on [`../redesign/b-simulations.html`](../redesign/b-simulations.html) (B06, #307), in both themes, at 375, 768, 1024, 1280 and 1440 px, with no horizontal scroll and no console error. Approved by the owner on 12 Dec 2026, after a first review that approved the menu surface and the estimate signal with changes and had the series colours and the desktop composition redrawn ("Owner decisions (2026-12-12)" below; DECISIONS.md, "Redesign Brume", row "Simulations and comparison"). It covers `/simulations` (form, table, phone list, empty state), `/simulations/[id]` (draft, its two popovers, validated), the modification forms (one-off purchase, savings goal, life event), `/simulations/settings`, `/simulations/[id]/validate` (confirmation and refusal) and `/simulations/compare` (reference plus up to three drafts). It answers point 8 of section 22, "Open", for simulations, and point 1 for these screens.

**How it applies.** Copy and measures stay those of [section 19](#19-simulations-scenarios-and-settings) and [section 20](#20-simulations-comparison), with their As built notes, except where this section says otherwise: the owner changed the composition of the comparison and of the settings, and some behaviours (below). Exact values not repeated here are those of the `<style>` and the script of `b-simulations.html`; `brume.css` does not change. Every figure and label is synthetic (today 29 Nov 2026); the preview data covers 12 months, and its horizon chips only change the intro text. The dashed "Maquette" bar (links to every screen, "Taux manquant", "Échec d'enregistrement", "contrastes") is a preview convenience, not part of the app; the "contrastes" screen measures the pairs below live on the rendered tokens.

### Widths and composition

- **Default (960 px):** the list, a scenario page (draft and validated).
- **Narrow (640 px):** the modification forms and the validate page, which are one column of fields or one list.
- **Wide (1376 px), split:** the comparison and the settings. From a 1120 px page column the page is two columns, 24 px apart: a **rail** of 336 px on the left (sticky, 16 px from the top) and the **main column** on the right. Below 1120 px the rail stacks above the main column.
- **Compact title row** on the split pages: back link, then the h1 with its one-line intro beside it (20 px under it before the content).
- **Measured target (owner, 12 Dec 2026):** at 1440 x 900 the choices, the key figures and the main chart of the comparison end above the navigation capsule (rail bottom 792 px, chart card bottom 790 px, capsule top 820 px), so nothing essential needs a scroll.

### Rules for every screen

- **Amounts are not coloured** on these screens: balances, deltas and per-month figures stay in `text`, signed with U+2212.
- **One primary per screen:** "Nouveau scénario" (opening the Add dialog, whose submit button is "Créer le scénario"), "Ajouter une modification", "Enregistrer", "Valider ce scénario". The comparison has none: it updates on change. Save buttons are the kit's 44 px (52 px in section 19).
- **Row actions** of the scenario table and of the modifications list are the kit's plain icon buttons (44 px, `data-tip` tooltip, accessible name in words); delete is `danger`. Move up and move down are plain icon buttons; the first row has no move up and the last no move down, an empty 44 px slot keeping the columns aligned.
- **Status pill:** the kit tag (26 px): "Référence", "Brouillon", "Validé le {date}".
- **Date fields:** the calendar icon of every date field opens the date picker of section 25 under its field (332 px, right-aligned to the field, `surface-float`, 44 px round days, the today mark, "Aujourd'hui" in the foot). The focus goes to the chosen day (or today); arrows move by a day or a week, Page Up and Page Down by a month, Home and End to the week edges, Enter picks, Escape closes; the focus returns to the icon. Picking fires the field's change.

### Saving on change (owner, 12 Dec 2026)

- **Choices save as soon as they change**, without a save button: the window 3 / 6 / 12 of the settings, and every choice of the comparison. The appearance, the language and the default payment mode of `/settings` follow the same rule (owner, 23 Dec 2026). `SavedChoice` (`src/app/saved-choice.tsx`) holds it for one choice; without a text of its own it says "Enregistré."
- **Status:** a polite status line under the choice: "Enregistrement…", then `Check` 16 px and "Enregistré : {n} mois." in `text-muted` 13 px, cleared after 4 s.
- **Error:** the previous choice is put back and the section 25 error notice appears under the choice, `role="alert"`: "Erreur : la fenêtre n'a pas été enregistrée. Le choix précédent est rétabli. Réessayez." It goes away at the next choice.
- **Not changed:** the overrides of the settings are exact-syntax amounts; they keep "Enregistrer les remplacements" (owner, 12 Dec 2026).

### The "Ajouter une modification" popover (the type picker)

There is no type picker page: an unknown or missing type is not found. The picker is the popover of the "Ajouter une modification" button (eight links) and of "Ajouter à cet événement" (seven, no life event inside a life event). Each link is a 44 px row with the type name in `text` and its one-line description in `text-muted`.

**Surface (approved, 12 Dec 2026):** solid `surface-float` with a 1 px `border-glass` border, radius 16, no shadow, the kit popover. Glass was measured and rejected: over the modifications list it drops `text-muted` to 4.15:1 (section 25). Escape closes it and returns the focus to its button; an outside click closes it.

### The life event (composite)

The life-event form is the label field and its hint. On the scenario page the event is one row with its children indented 24 px under a 1 px `line` rule on the left, then the "Ajouter à cet événement" button. A child with a problem carries the section 25 notice ("Attention :" in `warning`) under its row.

### The estimate signal (replaces the holographic blur)

A **dashed line means "not yet real"**, the same idea as the dashed later tone. The owner decided (12 Dec 2026) that the design and the Today rule say it: **no visible "Estimation" tag and no "Jusqu'à aujourd'hui" label** on these screens. This replaces criterion 8 of #307 ("the tag in words stays"). The word stays for assistive technology.

| Where (holo usage in `src/`) | Under Brume |
| --- | --- |
| Estimate block of the settings (`estimation-forms.tsx`) | `.estimate`: 1 px dashed `border-control` outline, radius 16, padding 16, no fill; head in `text` 16 px ("Dépenses variables estimées"), the figure in `title`, the note in `text-muted` 13 px |
| Goal result of the savings-goal form (`modification-form.tsx`) | The same block; the head carries a visually hidden ", estimation" |
| Simulated zone of the balance chart (`simulation-chart.tsx`) | A `control` band from Today to the right edge of the plot, under the Today rule and its glass pill |
| Simulated zone of the per-month bars (`bar-chart.tsx`) | The same band (every month shown is after today) |
| Category groups (`category-bars.tsx`) | Each group is an `.estimate` block, named "{simulation}, dépenses par catégorie, estimation" |
| Indicators pill | None; the table caption (visually hidden) says "Indicateurs estimés" |

For assistive technology: chart names end with "Les mois après aujourd'hui sont des estimations", the tooltip and the data tables name a simulated month "Estimation", and table captions say so.

### Series colours and patterns

- **Series 1, the reference, is `text`** (ink). **Drafts take the colours of the logo gradient** (owner, 12 Dec 2026: the logo must be the reference), in its order after the sky: aqua, rose, sand. Real months keep `chart-checking` (sky) and `chart-savings` (peach).

| Token | Dark | Light | Logo stop |
| --- | --- | --- | --- |
| `series-1` | `text` | `text` | |
| `series-2` | `oklch(.84 .1 205)` | `oklch(.5 .08 205)` | aqua `#bbebf6` |
| `series-3` | `oklch(.78 .1 350)` | `oklch(.5 .12 350)` | rose `#f2cee1` |
| `series-4` | `oklch(.88 .09 92)` | `oklch(.52 .09 80)` | sand `#f9e1cf` |

- **Why these values.** The logo stops are near-white pastels; each keeps its hue with chroma raised to about 0.1 so it reads as a line, and is darkened in the light theme to stay at least 4.49:1 on the band. The OKLab distance from each series to the ink, to the sky of real checking months and to the peach of real savings months is at least 0.091 (dark) and 0.104 (light), more than the closest existing category pair (0.063 dark, 0.05 light). These hues are shared with three category marks (transport, subscription, provision), but no category colour appears on these screens; identity is carried by the pattern, colour only helps.
- **Patterns, so colour is never needed** (`MAX_COMPARED_SCENARIOS = 3`, four styles). A position follows the order of the compared simulations (the reference first, then the checked drafts in list order):

| Position | Line (`SIMULATION_DASHES`) | Marker (r 4.5, 5.5 when read) | Bar |
| --- | --- | --- | --- |
| 0, reference | solid | filled disc | filled |
| 1 | dashed `6 5` | ring | horizontal stripes, 2 px in 4 (`pt-2`) |
| 2 | dotted `0 5` | half-filled disc | dots, r 1 every 4 px (`pt-3`) |
| 3 | dash-dot `8 4 0 4` | ring with a 1.6 px dot | outline only |

  Markers drawn on the band take a `control` ground ring instead of `surface`. In the single-series form of the per-month bars, income is filled, expenses hatched at 45° (`hatch-{n}`), and an ink tick marks the same month at the constant pace.
- **Names at the end of lines** are 12 px at weight 400, ellipsised to fit the right margin.

### `/simulations/compare`

- **Rail, "Que comparer":** the fieldset "Simulations": the hint "1 à 3 brouillons, chacun comparé au rythme constant. À droite, le solde final.", then one 48 px row per simulation, separated by a 1 px `line` rule: its `LineSample` (34 x 12; empty for an unchecked draft), the reference name with its "Référence" tag or the draft's checkbox and name, and its final balance right-aligned (a visually hidden "Solde final au {date} :" before it). The rows are the legend of every diagram. Then "Horizon" (chips 6, 12, 24 mois) and "Épargne au" (date field), then the polite status line.
- **Main column, card "Diagrammes":** the h2 and a three-part segment "Soldes", "Revenus et dépenses", "Catégories" (labels wrap on two lines in a narrow card) show one diagram at a time. Soldes: a two-part segment "Comptes courants", "Épargne" and, on the same row, the zoom controls; the chart (300 px), the legend sentence, then the data table in its closed Disclosure. Revenus et dépenses: the "Simulation affichée" chips, the bars, the legend, the table. Catégories: the intro, the groups (two columns from a 640 px card), the table.
- **Card "Indicateurs"** under it: the table of section 20, one column per simulation headed by its sample, plus a last row with a secondary "Valider" per draft (named "Valider {name}"); the problem notice under the table. The separate "Valider un brouillon" card is gone.
- **Updates on change (owner, 12 Dec 2026):** checking a draft, choosing a horizon or a date updates the rail, the diagrams and the indicators at once, keeps the choices in the URL (`s`, `h`, `at`, replaced, not pushed) and writes "Comparaison à jour : {names}." in the status line. Unchecking the last draft is refused: it stays checked and the error line "Erreur : gardez au moins un brouillon." appears, `role="alert"`. "Mettre à jour la comparaison" is removed.
- **Phone:** the rail stacks above the diagrams; nothing changes in the order.

### `/simulations/settings`

Split: the rail holds "Fenêtre" (chips 3, 6, 12 saved on change, hint ending "Enregistré dès le choix.", status, error notice) and, under it, the estimate block "Dépenses variables estimées"; the main column holds "Lignes d'estimation" (the seven-column table) and "Enregistrer les remplacements". Under 1120 px the rail stacks; under a 640 px card the table becomes the list of blocks of section 19.

### Charts

- **Right margin:** 168 px from a 900 px chart width, 120 px from 560 px, 108 px below (section 20 has 120). Measured: at 120 px "Rythme constant" was cut.
- **Today:** the 1 px `text-dim` rule and the glass pill of section 25, the pill kept inside the plot when zoomed.
- **Zoom (owner, 12 Dec 2026: working, with motion):** "Dézoomer", "Zoomer" (plain icon buttons) and "Tout afficher", then the range in `text-muted` ("De août 2026 à sept. 2027", polite). Zoom in removes 4 months around the month read (or the centre), down to 6 months; zoom out adds 4, up to all months; the limits carry `aria-disabled`. On the plot: plus and minus zoom, 0 shows all, Shift with an arrow pans by a month. The vertical scale stays the one of all months, so curves never jump; paths are clipped to the plot.
- **Motion of the zoom:** a button zoom interpolates the visible range in 240 ms with the strong ease-in-out `cubic-bezier(.77, 0, .175, 1)` (motion rules, on-screen movement), redrawing the curves each frame; a new zoom during the motion starts from the current range. Keyboard zoom is instant (a shortcut is repeated), and so is every zoom under `prefers-reduced-motion`.
- **Reading:** pointer and keyboard (arrows, Home, End) move a reading column within the visible range. The tooltip is the kit glass tooltip (radius 16, at most 300 px and the plot width minus 16): the month, its nature ("Réel, commun", "Aujourd'hui, commun" or "Estimation"), then one row per series on a grid `34px | name (wraps) | amount (no wrap)`; in a card under 420 px the amount goes under the name. It sits right of the column, or left when it would overflow. Data tables stay in closed Disclosures.

### Measured contrast

Measured on the rendered page on 12 Dec 2026 (canvas readback of the tokens, the "contrastes" screen of the mockup). Pairs of section 25 cover the rest.

| Pair | Dark | Light | Needs |
| --- | --- | --- | --- |
| `series-1` on `surface` / on the band | 11.26 / 10.07 | 15.53 / 12.82 | 3 |
| `series-2` on `surface` / on the band | 11.19 / 10.01 | 5.69 / 4.69 | 3 |
| `series-3` on `surface` / on the band | 8.39 / 7.51 | 6.28 / 5.18 | 3 |
| `series-4` on `surface` / on the band | 12.26 / 10.97 | 5.44 / 4.49 | 3 |
| `chart-checking` on `surface` (real months) | 7.80 | 4.79 | 3 |
| `chart-savings` on `surface` (real months) | 9.63 | 4.05 | 3 |
| `text-dim` Today rule on `surface` / on the band | 4.46 / 3.99 | 3.88 / 3.20 | 3 |
| `border-control` dashed outline on `surface` | 3.78 | 4.20 | 3 |
| `border-control` zero line on the band | 3.38 | 3.47 | 3 |
| `text` / `text-muted` on `surface-float` (popover, date picker) | 10.22 / 4.73 | 15.53 / 6.42 | 4.5 |
| `text` / `text-muted` in the glass tooltip over the band | 10.58 / 4.90 | 14.25 / 5.89 | 4.5 |
| `text-muted` on `surface` (axes, months, status, block notes) | 5.21 | 6.42 | 4.5 |

### Copy

Every word comes from `messages/fr.json` and `messages/en.json` (`simulations.*`, `comparisonChart.*`, `incomeExpenseChart.*`, `categoryChart.*`, `common.*`), except:

| Where | French | English |
| --- | --- | --- |
| `comparisonChart.legend` (the current text names a blue rule and a blur) | Mois réels en trait plein jusqu'à la règle Aujourd'hui. Après elle, chaque simulation se reconnaît à son trait, à ses repères ronds et à son nom en fin de ligne. | Real months solid, up to the Today rule. After it, each simulation by its line, its round markers and its name at the end. |
| Compare rail hint | 1 à 3 brouillons, chacun comparé au rythme constant. À droite, le solde final. | 1 to 3 drafts, each compared with the constant pace. On the right, the final balance. |
| Compare status | Comparaison à jour : {names}. | Comparison updated: {names}. |
| Last draft refused | Erreur : gardez au moins un brouillon. | Error: keep at least one draft. |
| Window hint, end | Enregistré dès le choix. | Saved as soon as you choose. |
| Window status | Enregistrement… / Enregistré : {n} mois. | Saving… / Saved: {n} months. |
| Window error | Erreur : la fenêtre n'a pas été enregistrée. Le choix précédent est rétabli. Réessayez. | Error: the window was not saved. The previous choice is back. Try again. |
| Diagram segment | Diagrammes : Soldes, Revenus et dépenses, Catégories | Charts: Balances, Income and expenses, Categories |

### Accessibility

- **Not by colour alone:** each series has a line style, a marker shape, a bar pattern and its name at the end of the line; problems have "Attention :" or "Erreur :" and a sentence.
- **Estimates without the visible tag:** chart names, tooltips, data tables and captions say "estimation" (above).
- **Saving on change:** the status is polite, the error is an alert and puts the previous choice back, so the screen never shows a choice that was not saved.
- **Popovers and date picker:** the button has `aria-expanded` and `aria-controls` (`aria-haspopup="dialog"` for the date picker); Escape closes and returns the focus.
- **Charts:** each balance plot is a focusable group with a name and the keyboard hint, backed by its data table; zoom controls are named, with `aria-disabled` at the limits. The income and expense bars are an image (`role="img"` with a name) backed by their table.
- **Targets:** buttons, chips (44 px), checkboxes (a 44 px label), popover rows, days and icon buttons are at least 44 px; fields 48 px. Nothing scrolls sideways at 375 px; the scenario table becomes a list under a 560 px container.
- **Hide amounts** blurs shown amounts, rail figures, tooltips and data tables included; fields stay readable.

### As built (#331)

The modification forms and the estimation settings are built. What differs from the text above, or what it does not say:

- **Estimate signal:** `EstimateBlock` (`src/components/estimate-block.tsx`) is the only drawing of `.estimate`. Its figure is `title` (20 px) on the settings page too, where the mockup draws 24 px. Its title is `text-body`, 15 px in the token scale.
- **Window:** a choice calls `saveEstimationWindowAction`, without a toast. The status "Saved" leaves after 4 s and the focus stays on the chip. A choice made before hydration is saved as soon as the page is interactive. The form keeps its own action, with its toast, for a browser that submits it on Enter.
- **Forms:** no `PageSection`: neither the page nor the mockup has a section title. Cancel stays beside Save, as in section 19.
- **Type picker:** it lives in `modification-list.tsx` and is restyled with the scenario page (B29, #330).
- **Hide amounts** does not blur the amounts written in the options of a native select, as on Link.
- **Empty estimate lines:** when there are no lines yet, the empty state shows `ArrowsLeftRight` and the secondary "Add a transaction" link to `/transactions/new`. Without an active account, it shows `Wallet` and the secondary "Add an account" button instead.

### As built (#332)

`/simulations/compare` and its charts are built. This section replaces the layout of section 20 ("Order of the cards", "Update comparison", "Validate a draft"). What differs from the text above, or what it does not say:

- **Custom horizon kept:** a fourth chip, "Custom", and its field "Ends on" (DOMAIN, D12), which the mockup does not draw. Choosing it starts from the end already shown.
- **Final balances:** every draft has one, compared or not, at the end of the chosen horizon. They are evaluated in groups of three that do not depend on the ticks, so a tick reads them from the cache.
- **Change at once:** the form is still a GET form, with "Update comparison" in a `noscript`. The choice shows at once and the old diagrams stay until the new ones are ready, without a skeleton. The status says the names once they are drawn and leaves after 4 s. A choice made before hydration is applied when the page becomes interactive. A horizon chosen before any draft is not an error: the page asks for the drafts.
- **Segments:** native radios read by the stylesheet (`charts-card.module.css`), so they work without JavaScript and keep their choice when the comparison changes. A link of "Simulation shown" replaces the address and always carries `bars` (`all` for every simulation): without JavaScript, the page then opens on that diagram. The rail keeps `bars` too.
- **Bars:** they keep the zoom, the keyboard reading and the tooltip of section 20 instead of the single image above, in a 300 px plot. Their vertical scale is the one of all the months, as for the balances.
- **Today:** the rule stands on the point of today's month, where the simulations start, and the band starts on it.
- **Zoom:** the shared range is `month-window.ts`; the pinch keeps its proportional step. A plot clips its drawing sideways.
- **Hide amounts** also blurs the amounts of the axes of these charts.
- **Shared pieces:** `SplitColumns` (`src/components/split-columns.tsx`) is the rail and the main column, here and on the settings; `PageSection` takes a `control` at the end of its heading row; `LineSample` (`src/charts/line-sample.tsx`) is the only drawing of a line and its marker.
- **No drafts:** the empty state shows `ChartLine` and opens the "New scenario" Add dialog directly (`AddScenario`).

### Owner decisions (2026-12-12)

The owner reviewed the first pass on #307 and approved the second ("approuve, a garde, b bouton"), with these answers, all written above:

1. **Estimate signal:** the dashed outline and the band stay; no visible "Estimation" tag and no "Jusqu'à aujourd'hui" label, the design and the Today rule say it (replaces criterion 8 of #307).
2. **Series colours:** taken from the logo gradient, not a violet family, and not ink only.
3. **Menu surface:** solid `surface-float`, approved.
4. **Date fields:** the calendar icon opens the date picker.
5. **Tooltip:** names and amounts never overlap, at 375 px as on desktop.
6. **Zoom:** working, with its motion.
7. **Comparison:** updates on change, no "Mettre à jour la comparaison".
8. **Desktop:** a real two-column composition for the comparison and the settings, with the essentials above the fold at 1440 x 900.
9. **Choices like the window:** saved on change, with a status and an error case.
10. **Band after Today:** kept (second pass, "a garde").
11. **Overrides of the settings:** keep their save button (second pass, "b bouton").

### As built (#330)

- `/simulations`, `/simulations/[id]` and `/simulations/[id]/validate`. The comparison, the settings and the modification form keep their former look until their own issues (B30, B31).
- The scenarios are one `DataTable` that stacks under 560 px, in place of a table and a separate phone list. The modification count leaves its column and joins the name there.
- `AddModificationMenu` is a native `details` with links, not an ARIA menu: Tab goes through the entries, Escape closes it and gives the focus back to the button.
- On the validation page a refused modification uses the error tone, as #330 asks, where the mockup draws the warning one. On the scenario page, still a draft, the same problem stays a warning.
- No estimate signal here: this section places it in the settings, the goal form and the charts, and none of these three pages shows an estimated figure as such.
- Amounts in the summaries keep the sign the app gives them, with a true minus; the mockup shows some without a sign. The hint of the name field stays above its control, as in every field of the app.
- `TextWithAmounts` takes several currencies, since the modifications of one scenario can use accounts in different ones.
- On `/simulations`, "New scenario" (`AddScenario`) opens in an Add dialog ([section 25](#25-brume-components-and-inner-pages), "Add dialog") from the primary button of the title row and from the empty state under the constant-pace row, with no inline form card.
