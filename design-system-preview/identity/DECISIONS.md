# Decisions

One line per choice, with the evidence that justifies it. Reference IDs are those of [00-reference-audit.md](00-reference-audit.md) (`01` to `03`, then capture times such as `07:20`). `DOMAIN` and `PRODUCT` point to `docs/DOMAIN.md` and `docs/PRODUCT.md`. "Owner" means a decision taken by the owner during review.

Version 2.2 (12 Dec 2026): the owner approved the Brume simulations and comparison of DESIGN.md section 29 (#307), after a review that removed the visible estimate tag, moved the series colours to the logo gradient and asked for a real desktop composition, saving on change and a working zoom. Recorded under "Redesign Brume".

Version 2.1 (11 Dec 2026): the owner approved the Brume component kit and inner page template of DESIGN.md section 25 (#303), after asking for icon row actions with a red archive and a + / − sign control in place of Credit and Debit. Recorded under "Redesign Brume".

Version 2.0 (10 Dec 2026): the Brume redesign. The owner asked for a complete redesign of the interface, keeping only the gradient of the logo, chose direction B (Brume graphite) among three rendered directions, asked for a light theme, a Home page at `/` and an Overview dashboard at `/dashboard`, and approved both pages as rendered, in both themes. Recorded under "Redesign Brume"; [DESIGN.md](DESIGN.md) sections 22 to 24 apply it, and open question 14 lists what is not drawn yet.

Version 1.1 (25 Nov 2026): the owner approved the "Link a transaction" page as drawn and answered open question 11 (issue #178, implementation): the routes `/planned/due` and `/planned/link?item=<id>&date=<nominal date>`, a list limited to the occurrence's own account with the sign of the occurrence and no account select, a date range prefilled with the matching window (or the period of a provision), and the "Due" section defined as the open occurrences dated today or earlier. Recorded under "Calendar".

Version 1.0 (24 Nov 2026): the owner approved the rendered references of `components.html` (approved as rendered on 24 Nov 2026) and answered open question 9. Recorded under "Calendar": the navigation of issues #173 and #178 (sidebar, phone tab bar, Transactions and To pay in the More list, a link to `/planned` in the calendar header), the due count on a phone (a link "To pay (n)" in the calendar header, no badge on the tab bar), the Overdue pill staying amber, the button labels by type ("Mark as paid", "Mark as received", "Mark as transferred"), and "Link a transaction" opening a page of its own. That page is designed in this version (`components.html`, "Calendar: link a transaction"; DESIGN.md section 18) and waits for its own validation. DESIGN.md section 6 and the ROADMAP keep their interim phone wording until #173 lands.

Version 0.9 (21 Nov 2026): the calendar, line view and To pay screens (issue #177): the month grid with its compact phone cell, the monthly line view, the actions on one occurrence and the dialog to change it, the To pay page, and the navigation entries they need. Under "Calendar", the only point marked as the owner's (19 Nov 2026) is that the design pass comes first; what the issue scope or a cited document states is marked "Issue #177", and every other choice is proposed and waits for the owner's validation on `components.html`. The navigation and the phone tab bar come from the proposal of issue #177, not from a decision of the owner: they conflict with DESIGN.md section 6 and ROADMAP (open question 9).

Version 0.8 (20 Nov 2026): the planned item screens (issue #176): the `/planned` list, the create form, the edit page with its versions, and the confirmations. The owner's decisions of 19 Nov 2026 are recorded under "Planned items"; every other choice there is proposed and waits for the owner's validation on `components.html`.

Version 0.7 (16 Nov 2026): the loading skeleton and its shimmer, the one motion allowed to repeat (owner's decision of 12 Nov 2026, issue #126). The band tone and the 1500 ms cycle are proposed and wait for the owner's validation on `components.html`.

Version 0.6 (12 Nov 2026): the owner's answers to the open points of the integration plan. Phosphor icons, a Settings page, an interim phone tab bar, Credit and Debit for balances, the import review as a page, a step for a transfer above a ceiling, the chart without planned items, a WOFF2 font, the migration in one pull request, `src/app/tokens.css` as the source after integration.

Version 0.5 (12 Nov 2026): motion. The owner asked for it, with the `motion` library, on states, floating layers, the add-transaction flow, the chart and pages; reduced motion turns it all off; content rendered by the server never starts in a hidden state that would make the page jump.

Version 0.4 (12 Nov 2026): the wordmark redrawn in Host Grotesk, a `shadow-raised` token, `font-mono` set to the text face, the token names kept, U+202F in the shipped font, and the wide layout of the add-transaction flow.

Version 0.3 (11 Nov 2026): Host Grotesk as the text face, a lighter dark control border, interaction tokens, the components, the add-transaction flow, the React trajectory chart, the Tailwind mapping, the appearance setting and the app icons. [DESIGN.md](DESIGN.md) is the specification that applies these decisions to the app.

Version 0.2 (11 Nov 2026). Version 0.1 (symbol "Pivot d", hand-drawn wordmark, no gradient) was rejected by the owner: misaligned bottoms, a visible seam between the half-circle and the bar, a wordmark with uneven spacing, and no graphic signature from the references.

## Brief

| Item | Content | Justification |
| --- | --- | --- |
| Positioning | A forward-looking personal budget, run on your own server, for people who want the next months to be legible. | PRODUCT, "Vision and essence" and "Target user" |
| Promise | See ahead, without guessing. | PRODUCT, idea 1 |
| Tone | Exact. Calm. Forward. | Exact: DOMAIN invariants 1 and 9. Calm: the flat product UI of 01, 08:16, 11:54. Forward: the name and the trajectory view |
| Must never evoke | Trading and speculation, luck, gamified saving, a bank's corporate shield, neon glow | DOMAIN (no estimation outside simulations); the glowing stock charts of 02 and 11:01; fintech clichés (logo-design library, payments-fintech summary). One exception asked by the owner: a soft halo on the trajectory lines, kept low (see Trajectory chart) |

## Symbol exploration

| Round | Direction | Result |
| --- | --- | --- |
| 1 | Pivot d, Today D, Overflow (`concepts/`) | Rejected by the owner (see above) |
| 2 | **A. Aube** (`concepts/round-2/concept-a-aube-*`) | **Selected by the owner**, with a gap added between the stem and the half-circle at the owner's request |
| 2 | B. Futurs: lowercase d with concentric rings | Rejected: reads as a target or a radar, rings merge at 16 px |
| 2 | C. Tuile: Neue Montreal d on a holographic tile | Not selected: a font letter, less ownable; it remains the strongest app-icon option if the owner reconsiders |
| 2 | Aube gap studies (`concepts/round-2/aube-w*-g*`) | Gap 16 closes at 16 px; gaps 24 and 32 stay open; 24 kept as the best balance with a 40 stem |

### Selection criteria, round 2 (out of 5)

| Criterion | A | B | C | How it was judged |
| --- | --- | --- | --- | --- |
| Distinctiveness | 4 | 2 | 3 | Against the payments-fintech conventions of the logo-design library |
| Legible at 16 px | 5 | 3 | 5 | True-pixel canvas test in the T3 browser |
| One colour | 4 | 3 | 5 | A is a plain D without the gap; the gap makes it ownable in one colour |
| Reference fit | 5 | 3 | 5 | A carries the holographic blur of 11:54 and 12:21 and the ink of the product UI |

## Logo construction

| Choice | Value | Justification |
| --- | --- | --- |
| Idea | Ink stem = what is real; gap = today; holographic half-disc = what comes, still an estimate | DOMAIN invariant 9 (the real trajectory contains no estimate) and the owner's request for the blur |
| Grid | 256 units | logo-design skill |
| Stem | 40 x 208 | 2.5 px at 16 px, above the 1/48 detail floor of the skill |
| Gap | 24 | Stays open at 16 px (tested); 0.6 x the stem |
| Half-disc | Right half of a circle of radius 104, diameter = stem height | Top and bottom on exactly the same lines as the stem, no overshoot (owner: the bottoms must align) |
| No seam | Monochrome variants are one path; colour variants put the stem and the half-disc in separate fills with a real gap between them | The seam of v0.1 came from two shapes touching; the gap removes any contact |
| Optical centre | 4 units left of the geometric centre, for the symbol on its own grid | The half-disc carries most of the mass (skill, optical corrections). Inside a tile the opposite holds, see App icon |
| Colour version | Ink stem, half-disc filled with the holographic gradient (blue to aqua to sand, with sky, rose and peach fields) | Graphic signature, see below |
| Colour reverse | White stem, same half-disc | For dark grounds and the app icon |
| On a holographic surface | Ink version (stem and half-disc in ink) | The gradient half-disc disappears on its own family of colours (found in the browser check of the header) |
| Black, white, mono | One flat colour, one path | Print and single-colour use; mono is the today blue `#3555f6` |
| Favicon | 16 px cut: stem 3, gap 2, half-disc of radius 7, from y 1 to 15, all on whole pixels; the stem turns white in dark mode | The master scaled to 16 px puts edges on half pixels (blurred in the test) |
| App icon | Colour reverse symbol on a `#090909` tile with a 20 % radius; symbol 56 % of the tile height, centred vertically, 16 px right of its box centre at 512 (3.125 % of the tile, scaled with it) | App-icon tiles of 12:59 and 13:19. Owner, by eye: the rounded side reads light, so a box-centred mark looks left; 6.7 px (area centroid) to 14 px were still short, 16 px approved |
| App icon files | `icons/icon-192.png` and `icon-512.png` (rounded tile, transparent corners); `apple-touch-icon.png` 180 and `icon-maskable-512.png` (square tile, no alpha: the platform applies its mask); sources `logo/app-icon.svg` and `logo/app-icon-full-bleed.svg`; `icons/manifest.ts` | Rendered by the browser engine from the SVG sources at each exact size. The maskable symbol reaches 0.380 of the size, inside the 0.40 safe circle |
| Wordmark | "demain" in Host Grotesk Medium (weight 560), converted to outlines with fontTools from the shipped variable file, tracking -0.02 em; the face has no kerning pair for these six letters. 800 units wide at 256 tall (Neue Montreal: 786). Until 12 Nov 2026 it was set in Neue Montreal Medium | Owner, 12 Nov 2026: redraw it in Host Grotesk rather than license Neue Montreal for a logo. The app's own face, free to ship; -0.02 em is the heading tracking, which also keeps the density of the earlier wordmark |
| Horizontal lockup | Symbol top on the d ascender, symbol bottom on the baseline, gap between symbol and word = 0.40 x the symbol height | Shared top and bottom lines; 0.45 looked loose in the render |
| Vertical lockup | Symbol over the wordmark at half scale, 36 units apart, both centred | Square placements |
| Clear space | Twice the gap on every side | A logo element, so it scales with the mark |
| Minimum size | Symbol 16 px (favicon cut below 24 px); horizontal lockup 96 px wide | Smallest sizes that passed the browser test |

## Graphic signature: the holographic blur

| Choice | Value | Justification |
| --- | --- | --- |
| Family | Sky `#6eb1f8`, blue `#9ac6f8`, aqua `#bbebf6`, rose `#f2cee1`, peach `#f1b28d`, sand `#f9e1cf`, cream ground `#f9f6e4` | Sampled in 12:21, 11:54, 12:47 (audit addendum). Owner chose this family over the violet and coral of the Pulse screens |
| Lilac left out | `#c6c7f5` not used | Keeps away from the generic violet-to-blue gradient excluded at the start |
| Rendering | Radial colour fields over a linear blue-to-sand base, blurred with `filter: blur(28px)` inside a clipped card | The fields of 11:54 and 12:21 are soft and bleed into each other |
| Meaning | The blur means "not real yet": simulations, scenarios, estimates, and brand moments (header, empty states, onboarding, the half-disc) | DOMAIN: estimates exist only in simulations; the real trajectory stays sharp |
| Never | Behind a real balance, a transaction or a chart of real data; as a glow around an element; under text other than ink | Glow excluded at the start; contrast (muted grey fails on the blur) |
| Text on the blur | Ink only (`--color-on-holo`), in both themes | 8.88:1 or more on every stop; `#616163` falls to 2.74:1 on sky |
| Estimate tag | Translucent white pill "Estimate" on simulation cards | Says it in words, not by colour alone |

## Palette

Every primitive keeps a hue sampled in the references. Where the sampled value failed WCAG AA, only the lightness was changed, and the original is named.

| Token | Value | Source | Adjustment |
| --- | --- | --- | --- |
| `--gray-0` | `#ffffff` | 07:20, 08:25, 12:47 card | none |
| `--gray-50` | `#f0f0f0` | 07:20 inner card | none |
| `--gray-100` | `#ebebeb` | 07:07, 07:32, 08:25 ground | none |
| `--gray-200` | `#dcdcdc` | 08:25 panel | hairline only |
| `--gray-500` | `#838383` | 06:44 label grey | fails as text, used for control borders (3.18:1 min) |
| `--gray-600` | `#616163` | 07:20 caption | none; replaces the failing greys of 07:07, 07:32, 06:44 |
| `--gray-800` | `#2e2e30` | one tone step up from `--gray-950` | hover and pressed state of the ink button (light theme) |
| `--gray-950` | `#080808` | 07:07 headline | none |
| `--night-0` to `--night-4`, `--night-8` | `#090909`, `#161616`, `#1c1c1c`, `#212121`, `#242424`, `#ababab` | 11:41, 01, 11:01, 12:59 | none |
| `--night-5` | `#2e2e2e` | one tone step up from `--night-4` | hover of a dark control |
| `--night-6` | `#727272` | 10:47 disc `#414141` | lifted to 3.2:1 on the dark control tone `--night-4`. It was `#676767`, which passed on the card (3.20:1) but gave only 2.74:1 against the field's own fill, so a dark field had no visible edge |
| `--blue-600` | `#3555f6` | 12:59, 13:19 `#3c5bf6` | darkened to 4.66:1 on `#ebebeb` |
| `--blue-400` | `#6f85f6` | 13:54 `#5973f5` | lightened to 4.70:1 on `--night-4` |
| `--green-700`, `--green-400` | `#3c7350`, `#70ce64` | 07:20 `#4d9366` darkened; 10:47 | as noted |
| `--red-700`, `--red-300` | `#bf3924`, `#e38388` | 08:25 `#e17261` darkened; 13:08 | as noted |
| `--amber-700`, `--amber-300` | `#826313`, `#eac86f` | 13:08 `#eac86f` darkened; 13:08 | as noted |
| State tints | `#e4f9f3`, `#f3e5d8` (11:54), others 12 to 16 % mixes | 11:54, 01 | as noted |
| `--holo-*` | see signature | 12:21, 11:54, 12:47 | none |
| Accent role | The blue marks today (chart rule and pill), focus and links; navigation selection is ink or white, so blue keeps one meaning | One saturated colour per screen: 02, 12:59, 13:19. The symbol no longer uses it: its "today" is the gap | none |
| Primary action | Ink | 06:44, 08:16, 12:21, 13:28 | none |
| States never by colour alone | Sign, word or position | 01, 02, 07:32, 11:54, 13:08; DOMAIN | none |

### Interaction tokens

Added with the components. Each one is a semantic token with a light and a dark value, so a state never hardcodes a colour.

| Token | Light | Dark | Use | Justification |
| --- | --- | --- | --- | --- |
| `--color-primary-hover` | `--gray-800` | `--gray-200` | Hover and pressed fill of the ink button | One tone step, faded over `--motion-duration-state` (see Motion) |
| `--color-control-hover` | `--gray-200` | `--night-5` | Hover of a secondary button, a keypad key, an icon button, a field's reveal button | Same rule |
| `--color-danger`, `--color-on-danger` | `--red-700`, `--gray-0` | `--red-300`, `--night-0` | Fill and label of the confirm button of a destructive action, only inside its dialog | Red stays rare, so it keeps its meaning |
| `--color-backdrop` | `rgb(8 8 8 / 0.45)` | `rgb(0 0 0 / 0.6)` | Behind a modal dialog | Dims the page without hiding where the user was |

### Contrast (computed, WCAG 2.x relative luminance)

Every pair is computed from the tokens in both themes. The three pages compute their own pairs live in the browser. The values below were recomputed from `tokens.css` with the same formula: 74 pairs per theme, 148 in total, 0 below threshold. Text needs 4.5:1; borders, rings, marks and chart lines need 3:1. Holographic pairs are the same in both themes.

#### Brand board (`brand-board.html`)

| Use | Foreground on background | Needs | Light | Dark |
| --- | --- | --- | --- | --- |
| Body text | `--color-text` on `--color-surface` | 4.5 | 20.03 | 18.10 |
| Body text on ground | `--color-text` on `--color-bg` | 4.5 | 16.80 | 19.91 |
| Muted text | `--color-text-muted` on `--color-surface` | 4.5 | 6.18 | 7.88 |
| Muted text on ground | `--color-text-muted` on `--color-bg` | 4.5 | 5.18 | 8.67 |
| Muted text on inner surface | `--color-text-muted` on `--color-surface-sunken` | 4.5 | 5.42 | 7.42 |
| Primary button | `--color-on-primary` on `--color-primary` | 4.5 | 20.03 | 19.91 |
| Link and accent text | `--color-accent` on `--color-surface` | 4.5 | 5.55 | 5.48 |
| Accent text on ground | `--color-accent` on `--color-bg` | 4.5 | 4.66 | 6.03 |
| Idle segment | `--color-text-muted` on `--color-control` | 4.5 | 5.42 | 6.76 |
| Count badge | `--color-text` on `--color-control` | 4.5 | 17.57 | 15.52 |
| Tooltip | `--color-surface` on `--color-text` | 4.5 | 20.03 | 18.10 |
| Label on accent | `--color-on-accent` on `--color-accent` | 4.5 | 5.55 | 6.03 |
| Text on holo sky | `--color-on-holo` on `--holo-sky` | 4.5 | 8.88 | 8.88 |
| Text on holo blue | `--color-on-holo` on `--holo-blue` | 4.5 | 11.26 | 11.26 |
| Text on holo aqua | `--color-on-holo` on `--holo-aqua` | 4.5 | 15.57 | 15.57 |
| Text on holo rose | `--color-on-holo` on `--holo-rose` | 4.5 | 14.01 | 14.01 |
| Text on holo peach | `--color-on-holo` on `--holo-peach` | 4.5 | 10.96 | 10.96 |
| Text on holo sand | `--color-on-holo` on `--holo-sand` | 4.5 | 15.93 | 15.93 |
| Positive amount | `--color-positive` on `--color-surface` | 4.5 | 5.58 | 9.22 |
| Positive pill | `--color-positive` on `--color-positive-tint` | 4.5 | 5.09 | 6.81 |
| Negative amount | `--color-negative` on `--color-surface` | 4.5 | 5.49 | 6.78 |
| Negative pill | `--color-negative` on `--color-negative-tint` | 4.5 | 4.58 | 5.30 |
| Warning text | `--color-warning` on `--color-surface` | 4.5 | 5.61 | 11.19 |
| Warning pill | `--color-warning` on `--color-warning-tint` | 4.5 | 4.54 | 7.87 |
| Control border | `--color-border-control` on `--color-surface` | 3 | 3.79 | 3.76 |
| Control border on ground | `--color-border-control` on `--color-bg` | 3 | 3.18 | 4.14 |
| Focus ring | `--color-focus` on `--color-bg` | 3 | 4.66 | 6.03 |
| Today line | `--chart-today` on `--color-surface` | 3 | 5.55 | 5.48 |
| Real line | `--chart-real` on `--color-surface` | 3 | 20.03 | 18.10 |
| Planned line | `--chart-planned` on `--color-surface` | 3 | 6.18 | 7.88 |
| Logo stem | `--logo-ink` on `--color-bg` | 3 | 16.80 | 19.91 |

#### Appearance setting in the app (#107)

Measured from `src/app/tokens.css` in both themes (WCAG 2.x relative luminance). The first four rows reuse pairs already listed above (Idle segment, Body text on control, Primary button); they are repeated because the segmented control is the first screen to use them together. The focus ring pairs are new: its 2 px offset plus its 2 px width are wider than the 3 px track padding, so the ring lands on the track and on the ground around it.

| Use | Foreground on background | Needs | Light | Dark |
| --- | --- | --- | --- | --- |
| Idle segment label | `--color-text-muted` on `--color-control` | 4.5 | 5.42 | 6.76 |
| Hovered segment label | `--color-text` on `--color-control` | 4.5 | 17.57 | 15.52 |
| Selected segment label | `--color-on-primary` on `--color-primary` | 4.5 | 20.03 | 19.91 |
| Selected pill against the track | `--color-primary` on `--color-control` | 3 | 17.57 | 15.52 |
| Focus ring over the track | `--color-focus` on `--color-control` | 3 | 4.87 | 4.70 |
| Focus ring over the ground | `--color-focus` on `--color-bg` | 3 | 4.66 | 6.03 |

#### Select picker (#119)

Measured from `src/app/tokens.css` in both themes with the same formula. The list sits on `surface` in a 1 px `divider` border (DESIGN.md, section 8). Rows 1 to 4 reuse pairs listed above; they are repeated because the picker is the first control to put them on the same list. Rows 5 and 6 are new.

| Use | Foreground on background | Needs | Light | Dark |
| --- | --- | --- | --- | --- |
| Option | `--color-text` on `--color-surface` | 4.5 | 20.03 | 18.10 |
| Active or hovered option | `--color-text` on `--color-control` | 4.5 | 17.57 | 15.52 |
| Disabled option | `--color-text-muted` on `--color-surface` | 4.5 | 6.18 | 7.88 |
| Check of the selected option | `--color-text` on `--color-control` | 3 | 17.57 | 15.52 |
| Keyboard ring on the active option | `--color-focus` on `--color-control` | 3 | 4.87 | 4.70 |
| Keyboard ring on a selected, inactive row | `--color-focus` on `--color-surface` | 3 | 5.55 | 5.48 |

Two things are not met by a ratio and are decided here. The `divider` border of the list reads 1.37:1 (light) and 1.12:1 (dark) against `surface`: it is not what tells the options apart (their text and the 44 px rows do), and `shadow-overlay` lifts the list from the page, so it stays the quiet hairline of every popover. The active option is `control` on `surface`, 1.14:1 and 1.17:1: tone alone is not enough to say which option is active, so the keyboard adds the 2 px `focus` ring (the only blue allowed besides today, DESIGN.md section 4) and a pointer hovers to the same tone while the pointer itself shows where it is. The selected option never relies on tone: it is medium weight with a check.

#### Components (`components.html`)

| Use | Foreground on background | Needs | Light | Dark |
| --- | --- | --- | --- | --- |
| Field text | `--color-text` on `--color-control` | 4.5 | 17.57 | 15.52 |
| Placeholder | `--color-text-muted` on `--color-control` | 4.5 | 5.42 | 6.76 |
| Hint | `--color-text-muted` on `--color-surface` | 4.5 | 6.18 | 7.88 |
| Field border | `--color-border-control` on `--color-surface` | 3 | 3.79 | 3.76 |
| Field border on its fill | `--color-border-control` on `--color-control` | 3 | 3.33 | 3.23 |
| Read-only border on card | `--color-border-control` on `--color-surface` | 3 | 3.79 | 3.76 |
| Focus ring on card | `--color-focus` on `--color-surface` | 3 | 5.55 | 5.48 |
| Focus ring on field | `--color-focus` on `--color-control` | 3 | 4.87 | 4.70 |
| Focus ring on ground | `--color-focus` on `--color-bg` | 3 | 4.66 | 6.03 |
| Error text | `--color-negative` on `--color-surface` | 4.5 | 5.49 | 6.78 |
| Invalid border | `--color-negative` on `--color-control` | 3 | 4.82 | 5.82 |
| Checked box | `--color-primary` on `--color-surface` | 3 | 20.03 | 18.10 |
| Check mark | `--color-on-primary` on `--color-primary` | 3 | 20.03 | 19.91 |
| Primary hover | `--color-on-primary` on `--color-primary-hover` | 4.5 | 13.55 | 14.52 |
| Secondary | `--color-text` on `--color-control` | 4.5 | 17.57 | 15.52 |
| Secondary hover | `--color-text` on `--color-control-hover` | 4.5 | 14.60 | 13.58 |
| Disabled label | `--color-text-muted` on `--color-surface-sunken` | 4.5 | 5.42 | 7.42 |
| Destructive button | `--color-on-danger` on `--color-danger` | 4.5 | 5.49 | 7.46 |
| Success word | `--color-positive` on `--color-surface` | 4.5 | 5.58 | 9.22 |
| Toast disc mark | `--color-positive` on `--color-positive-tint` | 3 | 5.09 | 6.81 |
| Error disc mark | `--color-negative` on `--color-negative-tint` | 3 | 4.58 | 5.30 |
| Warning notice text | `--color-text` on `--color-warning-tint` | 4.5 | 16.22 | 12.73 |
| Warning word | `--color-warning` on `--color-warning-tint` | 4.5 | 4.54 | 7.87 |
| Row hover | `--color-text` on `--color-surface-sunken` | 4.5 | 17.57 | 17.04 |
| Active option | `--color-text` on `--color-control` | 4.5 | 17.57 | 15.52 |
| Today in calendar | `--color-accent` on `--color-surface` | 4.5 | 5.55 | 5.48 |
| Chosen day | `--color-on-primary` on `--color-primary` | 4.5 | 20.03 | 19.91 |
| Skeleton block on card (decorative) | `--color-surface-sunken` on `--color-surface` | none | 1.14 | 1.06 |
| Skeleton band on block, proposed (decorative) | `--color-control-hover` on `--color-surface-sunken` | none | 1.20 | 1.25 |
| Skeleton band on block, as written in the issue (decorative) | `--color-control` on `--color-surface-sunken` | none | 1.00 | 1.10 |
| Skeleton block on the page ground, chosen (decorative) | `--color-surface` on `--color-bg` | none | 1.19 | 1.10 |
| Skeleton block on the page ground, not chosen (decorative) | `--color-surface-sunken` on `--color-bg` | none | 1.05 | 1.17 |
| Skeleton band on a block of the page ground (decorative) | `--color-control-hover` on `--color-surface` | none | 1.37 | 1.33 |

#### Data display in the app (#114)

Tables, pills, the count badge and the empty state add no foreground and background pair: each one reuses a pair of the tables above, measured in both themes.

| Use | Reused pair | Listed as | Light | Dark |
| --- | --- | --- | --- | --- |
| Column header and caption of a table on its card | `--color-text-muted` on `--color-surface` | Hint | 6.18 | 7.88 |
| Row text on hover | `--color-text` on `--color-surface-sunken` | Row hover | 17.57 | 17.04 |
| Neutral pill, count badge | `--color-text` on `--color-control` | Secondary | 17.57 | 15.52 |
| Warning pill | `--color-warning` on `--color-warning-tint` | Warning word | 4.54 | 7.87 |
| Empty state text | `--color-text-muted` on `--color-surface-sunken` | Disabled label | 5.42 | 7.42 |
| Empty state action | `--color-text` on `--color-control` | Secondary | 17.57 | 15.52 |
| Focus ring of the scroll region | `--color-focus` on `--color-surface` | Focus ring on card | 5.55 | 5.48 |

The hairline between rows (`--color-divider`) is a separator, not a component boundary, and carries no information. In the light theme `--color-control` and `--color-surface-sunken` are the same tone (`#f0f0f0`), so a neutral pill on a hovered row loses its outline there while its word keeps the Secondary ratio.

#### Add-transaction flow (`form-proposals.html`)

| Use | Foreground on background | Needs | Light | Dark |
| --- | --- | --- | --- | --- |
| Tile text on expense tint | `--color-text` on `--color-negative-tint` | 4.5 | 16.71 | 14.16 |
| Tile text on income tint | `--color-text` on `--color-positive-tint` | 4.5 | 18.26 | 13.36 |
| Expense tile border | `--color-negative` on `--color-surface` | 3 | 5.49 | 6.78 |
| Income tile border | `--color-positive` on `--color-surface` | 3 | 5.58 | 9.22 |
| Expense icon in its disc | `--color-negative` on `--color-negative-tint` | 3 | 4.58 | 5.30 |
| Income icon in its disc | `--color-positive` on `--color-positive-tint` | 3 | 5.09 | 6.81 |
| Today chip ring | `--color-accent` on `--color-surface-sunken` | 3 | 4.87 | 5.16 |
| Out icon on segment | `--color-negative` on `--color-control` | 3 | 4.82 | 5.82 |
| In icon on segment | `--color-positive` on `--color-control` | 3 | 4.90 | 7.91 |
| Later chip text | `--color-text` on `--color-warning-tint` | 4.5 | 16.22 | 12.73 |
| Later icon | `--color-warning` on `--color-warning-tint` | 3 | 4.54 | 7.87 |
| Chip and keypad text | `--color-text` on `--color-surface-sunken` | 4.5 | 17.57 | 17.04 |
| Selected chip | `--color-on-primary` on `--color-primary` | 4.5 | 20.03 | 19.91 |
| Minus on the amount field | `--color-negative` on `--color-control` | 3 | 4.82 | 5.82 |
| Plus on the amount field | `--color-positive` on `--color-control` | 3 | 4.90 | 7.91 |
| Muted segment label | `--color-text-muted` on `--color-control` | 4.5 | 5.42 | 6.76 |

## Typography

| Choice | Value | Justification |
| --- | --- | --- |
| Family | Host Grotesk, one variable file (weight axis 300 to 800), for headings, text, figures and controls | Owner's choice, among ten open neo-grotesks measured against Neue Montreal (the face named in 13:54). Instrument Sans was the other finalist; the owner found Host Grotesk better, and its files were removed |
| Licence | SIL Open Font License 1.1, no reserved font name, `fsType` 0: it can ship in the app and its Docker image, and be subset or extended | `fonts/OFL-HostGrotesk.txt`. Neue Montreal is a commercial face whose licence for an open source app is unknown |
| Proportions | x-height 0.496 em, cap height 0.700 em, x-height / cap 0.709, stem / cap 0.129; Neue Montreal: 0.510, 0.715, 0.713, 0.126 | Measured with fontTools. Lowercase is wider (1.050 against 0.938 of the x-height), so text reads a little more open |
| Weights | Regular 400, Medium 560, Bold 800 | Stem / cap height matched to Neue Montreal: 0.129 against 0.126 (Regular), 0.166 against 0.166 (Medium). 800 is the axis maximum (0.200; Neue Montreal Bold is 0.252) |
| Figures | Always tabular in this face: `tabular-nums` changes nothing, columns of amounts line up by default | Measured: every figure has the same advance |
| French thousands separator | The shipped file maps U+202F (narrow no-break space, used by `Intl` in French) to the face's thin space, U+2009, 0.15 em; the upstream file has no glyph for it | Owner's decision, 12 Nov 2026. Without it the browser borrowed the space from a fallback face, and its width depended on the system (15.4 px against 20 px in a serif fallback, for 100 px text; 15.0 px now). The `Intl` output stays standard and no code replaces it. A `cmap` entry only: no new glyph, so the variation tables are untouched |
| Wordmark | Host Grotesk Medium outlines, like the text | Owner, 12 Nov 2026 (see Logo) |
| Monospace | None: `font-mono` sets Host Grotesk | Owner, 12 Nov 2026. Its figures are already tabular, the usual reason for a monospace face. The two uses in `src/` show the TOTP secret and the backup codes, both base32 (A to Z, 2 to 7): the alphabet has no 0, 1, 8 or 9, so no monospace is needed to tell O from 0 or I from 1 |
| Fallback stack | "Helvetica Neue", Helvetica, Arial, sans-serif, after Host Grotesk | Closest neo-grotesks commonly installed |
| One family only | No display serif | The italic serifs of 11:41, 12:59, 13:54 are case-study titles |
| Amounts | Regular, tabular figures, minor units dimmed, sign written | 01, 07:20, 08:25, 11:01; 11:01, 12:21, 12:59, 13:28 |
| Labels | 12 px uppercase, 0.06 em tracking, medium; written in sentence case and uppercased by CSS | 07:20, 08:25; accented capitals (À, É) stay correct in French |
| Scale | 12, 13, 15, 20, 28, 36, 56 px; line height 1.45 up to 20 px, 1.1 from 28 px; tracking -0.02 em from 20 px | 07:20, 01, 08:03 |

## Grid, space, radii, elevation, icons

| Choice | Value | Justification |
| --- | --- | --- |
| Spacing | 4 px grid; card padding 24, card gaps 16; inside the narrow app mock, card padding 16 and gaps 12 | 01, 08:25, 08:16 |
| Mobile | One column under 768 px, 16 px side margin | 07:32, 10:47, 12:59 |
| Radii | Card 20, control 12, tile 20 %, pill fully rounded | Measured, see audit |
| Elevation | Tone only for cards; one soft wide shadow for floating layers; one small tight shadow, `--shadow-raised` (`0 1px 2px`, 8 % black in light, 40 % in dark), for a control lifted from its own track, today the selected type segment | 01, 07:20, 08:25, 11:01; 12:47. Raised: owner, 12 Nov 2026, "relief by shadow must be possible in some cases"; the dark value is stronger so the relief still shows on a dark track |
| Touch target | 44 px | Owner's accessibility rules |
| Motion tokens | Five durations, three easings, two offsets (see Motion) | Owner, 12 Nov 2026. Until then none were defined, since the references are still images |
| Icons | Phosphor Icons, Regular weight, through `@phosphor-icons/react`, 20 px, in a neutral disc; diagonal arrows for money in and out. Until 12 Nov 2026, hand-drawn line icons (1.5 stroke, round ends, 24 grid) | Owner, 12 Nov 2026: one maintained set rather than drawing each icon, including the navigation ones that were missing. Regular keeps the round ends and the light line of the references (13:19, 11:54, 12:47, 01, 10:47, 12:59); at 20 px its stroke is 1.25 px, judged on `components.html` |

## Components

Drawn on `components.html`, which also holds the add-transaction flow and the custom pickers. Each control keeps the behaviour the app already has (labels, linked errors, native dialog, toasts that name their kind); shape and colour are new.

| Choice | Value | Justification |
| --- | --- | --- |
| Button hierarchy | Ink primary, one per screen; neutral secondary on the control tone; text link for a third action; red only on the confirm button inside a destructive dialog | 06:44, 08:16, 12:21 (ink primary), 12:21 (neutral secondary), 13:19 (text action) |
| Button shape | Pill, 44 px tall, 16 px side padding, medium weight | 01, 07:32, 13:19 pills; 44 px target |
| Hover and pressed | One tone step (`--color-primary-hover`, `--color-control-hover`), faded over `--motion-duration-state`; the link thickens its underline | The tone says it; size and position never change, so nothing under the pointer shifts |
| Disabled | Explicit colours (muted text on the inner surface), never opacity | Opacity cannot be measured; these pairs pass 4.5:1 |
| Pending | Keeps its fill, the label becomes the ongoing verb ("Adding…"), `aria-busy="true"` | The button does not jump; assistive tech hears the state |
| Field anatomy | Label above, hint under the label, control, error under the control; the hint and the error are linked with `aria-describedby` | The app's `FormField`; long labels of today ("Amount (without a sign, the type sets the direction)") split into a short label and a hint |
| Field shape | 48 px tall, control tone fill, 1 px border at 3:1, control radius 12, 12 px side padding | 48 px like the table rows (01). Tone alone gives 1.1:1, so the border shows where the field is |
| Field states | Hover: border in ink. Focus: border in ink and a 2 px blue ring, 2 px offset. Invalid: 2 px red border and a message that starts with "Error:" and an alert icon. Disabled: inner surface, hairline border, muted text. Read-only: no fill, 3:1 border, ink text, still focusable | Focus is the only place besides today where blue appears; colour is never alone |
| Exact syntax | A field that expects an exact syntax refuses any other character as it is typed, pasted or dropped, says why in a polite live message, and flags an incomplete value when it is left. The server applies the same rule and stays the authority | Owner's rule. Amount: digits and one comma or point, decimals of the currency, spaces of a paste removed. Currency code: three letters, uppercased |
| Pickers | Custom select (WAI-ARIA select-only combobox) and date picker (dialog with a grid), drawn with the tokens; the browser's own pickers are not used | Owner's request. Full keyboard support: arrows, Home, End, Page Up and Down, Shift with Page for a year in the calendar, type-ahead in the list, Escape |
| Picker details | Options 44 px with a check on the selected one; calendar 332 px wide, 44 px round days, centred under its field, today with a blue ring and blue text, chosen day filled in ink, no hover on the chosen day | Owner: the selected date must not react to hover |
| Pickers without JavaScript | The server renders the native control; the script swaps it on load | The app's forms post without JavaScript today |
| Checkbox | 20 px box in a 44 px row, 6 px radius, 1.5 px border; checked is ink with a white tick | Blue already means today |
| Segmented control | Pill track on the control tone, 44 px segments; the selected segment is ink (the appearance setting) or raised on white (the transaction type, whose icons carry red and green) | 07:32 segmented control, 06:44 |
| Password | A 44 px icon button inside the field shows or hides the value, with one fixed label and `aria-pressed` | Owner's request; a changing label would be announced as a new control |
| File | The native input stays, hidden visually; a secondary button "Choose a file" and the file name show it | Keeps the native picker and its accessibility |
| Disclosure | Native `details`, 44 px summary between two hairlines, chevron turns on open | Rare options wait without leaving the page |
| Toast | Surface card, card radius, overlay shadow, tinted disc with the icon, the kind in words ("Success.", "Error."), a 44 px close button. Text sits in a slot two lines tall: one line centred, two lines fill it, more lines grow downwards with the disc and the button level with the first two. A success leaves after 8 seconds unless pointed at or focused; an error stays | Owner: one line centred, two lines centred on both, further lines must not shift the design |
| Notice | Warning tint, ink text, "Warning:" in the warning colour | The word says it, the colour repeats it |
| Empty state | Inner surface, centred text in muted, one secondary action | 11:54 empty states; voice rule "what to do" |
| Dialog | The native `dialog`, card radius, overlay shadow, backdrop token; Cancel takes the focus first, Escape closes, the destructive action is on the right | The app's `ConfirmActionButton` |
| Table | 48 px rows, hairlines between rows, uppercase label headers, figures right-aligned; a row hovers to the inner surface; income has a plus sign and the positive colour, expenses stay ink with their minus; status words in pills | 01, 11:54, 13:08 |
| Phone tab bar | Four destinations in a 343 px pill track, 52 px items, selected item in ink | 07:32. Width test: the longest candidate French label, "Vue d’ensemble" (77 px at 12 px), still fits the 80 px item; the page uses "Aperçu" |
| Settings page | `/settings` holds Appearance and Language, then links to Security and Backup; the sidebar ends with it | Owner, 12 Nov 2026: the sidebar of the board already ends with Settings, and the app had no such page |
| Phone tab bar, interim | Overview, Transactions, Accounts, Imports until Calendar (M2) and Simulations (M3) exist | Owner, 12 Nov 2026: the four most frequent tasks of M1; the planned destinations take their places when they land |
| Other pages on a phone | A Settings icon button in the top bar; `/settings` ends with a "More" list (Balances, Categories, Rules, Currencies, Backup, Security) | Owner, 12 Nov 2026, open to change after use: four tabs cannot hold every page, and Settings already gathers the rare ones |
| Navigation icons | `Scales`, `Tag`, `Funnel`, `CurrencyEur`, `Archive`, `ShieldCheck` for the pages outside the tab bar; `CalendarBlank` and `ArrowsSplit` for Calendar and Simulations | Owner, 12 Nov 2026, from the proposal; `ArrowsSplit` keeps the diverging paths of the board's earlier Simulations icon |
| Surplus button label | "Move €50.00, the rest to Savings B" | Owner, 12 Nov 2026: the longer label took two lines on a phone |
| Balance side | A balance that can be negative is typed without a sign, with a Credit or Debit segmented control | Owner, 12 Nov 2026, preferred to a minus sign: the amount keeps one syntax everywhere, and the side is a word, not a character |
| Import review | A page of its own instead of an 80rem dialog | Owner, 12 Nov 2026: a dialog stays at 420 px for a confirmation; a review needs a page |
| Transfer above a ceiling | A step in the add-transaction flow: what fits, what does not, where the surplus goes (another account, or kept in the source), a button that says the result | Owner, 12 Nov 2026, to keep transfers in the flow. DOMAIN: a manual transfer shows the split and lets the user choose. The server keeps computing the split |
| Appearance setting | System, Light, Dark as a segmented control of native radios, posted like the language switcher; stored in a `theme` cookie and rendered on the server as `data-theme` on `<html>` (no attribute for System) | Owner: the app has a light and dark setting. Server rendering means no flash of the other theme and no script |

## Add-transaction flow

Retained by the owner on 11 Nov 2026 from three proposals (`form-proposals.html`): A, one screen; B, three steps; C, a quick sheet with a keypad. The retained flow is also on `components.html`, in place of the old one-screen form.

| Choice | Value | Justification |
| --- | --- | --- |
| Goal | A usual expense needs only the amount, and a label if wanted: everything else has a default | Owner: simplify what the user enters, with colours and icons that are understood without reading |
| Three steps | 1. How much? 2. What for? 3. Check and save. A three-segment progress bar and "Step 1 of 3" read aloud | Proposal B's rhythm; one question per screen fits a phone |
| Step 1, from C | Type segments Out, In, Move, Interest with their icons; the amount in display size (56 px) with its sign drawn from the type (red minus, green plus); a 3 x 4 keypad of 52 px keys | Owner: keep C's start. The keypad can only produce a valid amount |
| Typed amount | The display is also a text field: it can be typed with a keyboard, keeps the same look and follows the same exact-syntax rule; it grows with its content | Owner: type the price by hand without changing C's display |
| Step 2, from B, unchanged | "What was it?" with suggestions from history (dashed chips), then a grid of category chips with icons, "Later" first | Owner: B's step 2 as it is. Picking a suggestion fills the category through the existing categorization rule, and says so |
| "Later" | An explicit category chip in amber: the transaction goes to the to-categorize queue | The app already queues uncategorized transactions; the user now sees it |
| Step 3, editable in place | Recap rows (amount and type, label and category) with "Edit", which opens the editor in the row; "Done" closes it and returns the focus | Owner: editing must not go back to an earlier step |
| When | Chips Today (blue ring while not chosen), Yesterday, and "Pick a date", which opens the date picker component | Owner: the calendar of the date picker component |
| Account | Account chips; a transfer replaces them with From and "To, the account that receives", and the From account is disabled in To | Owner: a transfer must choose the receiving account; the same account cannot be both |
| More details | Note and payment mode (Card, Transfer, Direct debit) inside a disclosure on step 3 | Owner: "More details" on step 3; rare fields stay out of the way |
| Colour meanings | Red and a down-right arrow for money out; green and an up-right arrow for money in; ink for a chosen chip; amber for Later; blue only on the Today chip | One meaning per colour, as in the identity |
| Save button | Says what will happen: "Add expense of €42.00"; a transfer names its destination, "Move €42.00 to Savings A" | Voice rule: a verb and an object |
| Wide layout | From 760 px of available width, one screen in two columns (amount, label and category on the left; date, account and save on the right), at most 920 px; no keypad, steps or recap; Save checks the amount and the label | Owner: a desktop version of the form. Proposal A (one screen) was the one suited to desktop; on a keyboard, steps only add clicks |

## Planned items

The screens of DESIGN.md section 17, drawn on `components.html` with existing components only. "Owner, 19 Nov 2026" marks what the owner decided before the design pass; "Proposed" marks what this pass chose and the owner has not yet validated.

| Choice | Value | Justification |
| --- | --- | --- |
| Way in | `/planned` is reached from a link in the calendar and from an entry in the wide sidebar | Owner, 19 Nov 2026. The calendar changes one occurrence (ROADMAP, M2); `/planned` changes the item behind it |
| Way in on a phone | The tab bar keeps its four destinations: the calendar link is the way in | Proposed, from the interim tab bar (owner, 12 Nov 2026). Whether `/planned` also joins the "More" list of `/settings` is an open question |
| Average windows | 3, 6 or 12 previous occurrences, 3 by default, offered as three choice chips | Owner, 19 Nov 2026. DOMAIN: `average_window` is 3, 6 or 12 |
| Provision | Only on a repeating item: there is no one-off provision. On a one-off the checkbox stays, unavailable, with the reason written under it | Owner, 19 Nov 2026. DOMAIN: `accepts_multiple_transactions` needs a repetition. A control that is silently disabled tells nothing |
| Deletion | "Delete" exists only when no transaction is linked to the item. Otherwise the page says why in a sentence and points to "Cancel this planned item" | Owner, 19 Nov 2026 (issue #180). A linked transaction must keep the item it settles |
| Amount | Typed without a sign: the type (Out, In, Move, Interest) gives the sign. The type segments are those of the add-transaction flow | DOMAIN invariant 1 and DESIGN section 9 (owner, 12 Nov 2026). One syntax for every amount |
| Amount mode | Two segments, "Fixed amount" and "Rolling average". The amount of the second is labelled "Starting estimate" and a hint says it is used until a previous amount exists | ADR-011: nothing is estimated unless the user chooses it. DOMAIN: the amount of a rolling average is its starting estimate |
| First date and end date | The date picker field, not the Today and Yesterday chips | Proposed. A series starts on any day, often in the future; the chips of the add-transaction flow suit a transaction that already happened |
| Repetition | A select of seven choices, then a number field only for "Monthly on a given day", "Every N months" and "Every N weeks" | Proposed, from DOMAIN `repetition_kind` and `repetition_value`. There is no count of occurrences in DOMAIN, so none is drawn |
| Matching | A closed disclosure "Matching" with the window in days (5) and the tolerance in percent (5), both with exact-syntax rules | Proposed. DOMAIN defaults suit most items, so they stay out of the way, as "More details" in the add-transaction flow |
| Real values only | The list and the forms use no blur and no dashed line | Proposed. They show what the user entered, not a projection (DESIGN section 1). The dash belongs to the trajectory chart |
| List, wide | A table with a name, the schedule in words, the account, the next date and the amount, 48 px rows | Proposed. DESIGN section 8 table; the schedule in words is read before any date |
| List, phone | Two-line rows of 64 px instead of a table: name and amount, then schedule, account and next date | Proposed. Five columns do not fit 343 px; the recap rows of the add-transaction flow (56 px) are the precedent, one line taller here |
| Ended and cancelled | Behind a disclosure under the list, each with a word in a pill | Proposed. The list answers what is still coming; history stays one tap away |
| Versions | A table of the versions with the word "In effect" or "Upcoming" in a pill, inside a scrolling region that takes the focus | Proposed. Versions are compared across columns, so the table stays a table on a phone |
| Change from a date | A disclosure holding the version fields. A same-day version triggers a warning notice, and the button then says "Replace the version of 1 Jan 2026" | Proposed. DOMAIN does not say what a second version on the same day does; replacing keeps one version per day. To be confirmed by the owner |
| Cancel and delete | Each opens the native dialog, Cancel taking the focus first. The dismiss button says "Keep it", never "Cancel", so the two words never meet | The app's `ConfirmActionButton` and the Dialog row above. Red stays on the confirm button only |
| Save button | Says the verb and the kind: "Add planned expense". It carries no amount | Voice rule, as the add-transaction save button. The amount is already on the same screen |

## Calendar

The screens of DESIGN.md section 18, drawn on `components.html` with existing components only. "Owner, 19 Nov 2026 (issue comments)" marks an answer the owner gave in a comment titled "Owner answers (19 Nov 2026)" on the issue named; "Owner, 19 Nov 2026" marks what the text of issue #177 attributes to the owner (the design pass comes first); "Owner, 24 Nov 2026" marks what the owner answered in review on that date; "Issue #177" marks what the issue scope or a cited document states; "Proposed" marks what the design pass chose. The owner approved the rendered references on 24 Nov 2026, so every value still marked "Proposed" is accepted as rendered (approved as rendered on 24 Nov 2026). The "Link a transaction" page, designed afterwards, was approved as drawn on 25 Nov 2026, with the changes of the owner listed in its row.

| Choice | Value | Justification |
| --- | --- | --- |
| Design first | The calendar screens are designed on `components.html` before any code under `src/` | Owner, 19 Nov 2026 (issue #177) |
| Approval | The rendered references of `components.html` (every Calendar card, light and dark, wide and phone) are approved | Owner, 24 Nov 2026 (review). Values marked "Proposed" below are accepted as rendered |
| Screens | The month header with the "Grid" and "Lines" links and the account selector of the daily balance, the month grid with the day details, the monthly line view, the actions on an unsettled occurrence, the "To pay" page and its sidebar entry with a count badge, the navigation and the phone layout, light and dark | Issue #177 (scope list) |
| Statuses | Planned, Partial, Confirmed, Overdue and Cancelled, each a word in a pill | Issue #177 (scope list). DOMAIN, "Occurrence status": never colour alone |
| No estimation | No figure of these screens is estimated: real transactions and explicitly dated planned items only | Issue #177 (scope list). ADR-011 and DOMAIN, "The real chart" |
| Navigation | Sidebar Overview, Calendar, Transactions, Accounts, Imports, Planned, then To pay; phone tab bar Overview, Calendar, Accounts, Imports; Transactions goes to the More list of `/settings`, where To pay is also a row; a link to `/planned` in the calendar header | Owner, 19 Nov 2026 (issue comments): #173 comment "Owner answers (19 Nov 2026)", Q1, and the body of #178, item 4. It wins over the interim wording of DESIGN.md section 6 and ROADMAP, "Phone layout details", which stay as they are until #173 updates the ROADMAP row; for the calendar those two texts are superseded once it is implemented |
| Sidebar, "To categorize" | Kept, with its count, after "To pay" | Proposed, approved as rendered on 24 Nov 2026. The issue's list omits it; DESIGN.md section 6 and the brand board keep it |
| Icons | `Repeat` for Planned and `Receipt` for To pay, added to DESIGN.md section 7 | Proposed. Neither page nor section names one; `Tray` is to categorize and `CalendarBlank` is Calendar, so neither can be reused |
| Count badge | `rounded-pill bg-control text-text`, padding 2 8, `text-caption`, tabular, a hidden word after the number ("3 due") | Proposed. DESIGN.md section 8 ("text on control") had no markup. The board draws 28 px in `text-label`; this one follows the issue's measures |
| Count of "To pay" | The occurrences in the "Due" section, not those of the next 7 days. "Due" holds the unsettled, non-cancelled occurrences whose effective date is today or earlier: planned ones still in their matching window, partial ones and overdue ones | Owner, 25 Nov 2026 (issue #178). A badge counts what needs action now, as "To categorize" does |
| Real and planned | Real: ink, the word "Real", a solid dot. Planned: muted text, a dashed hairline, the word "Planned" (a hollow ring on a phone cell) | Proposed. The dashed segment of the trajectory chart, DESIGN.md section 11; DOMAIN, "The real chart": never by colour alone |
| Status pill colour | Neutral for every status except Overdue, which stays the warning pill (amber) with its word | Owner, 24 Nov 2026. Amber now means "needs attention" on these screens and is no longer only the to-categorize queue; DESIGN.md section 4 should say it when its colour rules are next edited (question 10). Blue and red fills stay out |
| Month header | `h1` "Calendar", two links ("To pay (n)" and "Planned items"), a month navigator of two 44 px icon buttons around an `h2`, a two-link view switch in the track of a segmented control, a Select "Daily balance" | Section 17 gives the "Planned items" link to the calendar (owner, 19 Nov 2026) and #173 Q1 confirms it (owner, 19 Nov 2026, issue comments). Links, not radios, since the switch changes the URL (proposed, approved as rendered on 24 Nov 2026) |
| Due count on a phone | A link "To pay (n)" in the calendar header, next to "Planned items", named in words for assistive technology ("To pay, 3 due"); no badge on the tab bar or on the Settings button; the To pay row of the More list keeps its count badge. The link is on every width, since the header is shared | Owner, 24 Nov 2026. Drawn on every width as a proposed consequence: a page column without the sidebar has no other count |
| Account selector | "Checking accounts, EUR" (the active checking accounts in the reference currency) by default, then one option per account in its own currency | Owner, 19 Nov 2026 (issue comments): #172 comment "Owner answers (19 Nov 2026)", Q1. The Select pattern and the hint are proposed |
| Grid, wide | Seven columns, cells of 96 x 104 px at least, padding 8, gap 4, from a container of 744 px | Proposed. Seven cells of 96 px, six gaps of 4 px and 48 px of card padding make 744 px, so the 640 px of the form switch cannot hold them without scrolling sideways |
| Cell content | Day number, end-of-day balance, counts in words ("2 real", "1 planned"), "Below zero" in text, "Unplaced surplus" in text | Proposed. Issue #177 scope; DOMAIN, "Deposit ceiling and overflow": the unplaced surplus is flagged in the calendar |
| Today | The 1.5 px accent inner ring, the accent day number and the word "Today" | Proposed, from DESIGN.md section 9 (today in the date picker) |
| Selected day | Ink fill, every element in `on-primary` | Proposed. Red, amber and muted text fail on the ink fill (3.65:1 for red), so the words carry the meaning there |
| Keyboard | One tab stop (roving tabindex), arrows, Home and End by week, Page Up and Page Down by month (Shift a year), Enter and Space select, keys that leave the month change the month shown | The date picker of ADR-025, as the issue asks. Not a new rule |
| Compact cell | A phone cell of 49 x 56 px with the day number and up to three glyphs: a solid dot for real entries, a hollow ring for planned ones, a short bar for below zero, and a legend in words above the weekday row | Proposed, approved as rendered on 24 Nov 2026. Seven columns of 343 px leave 49 px, too little for the wide cell and for 12 px text, so the content moves to the day details. The legend is above and not between the weekday row and the days because a paragraph inside a `grid` is not valid |
| Accessible name of a day | One label: the day, "today", the end-of-day balance with the currency code, the counts in words, "below zero", "unplaced surplus" | Proposed. The compact cell shows less than it says |
| Day details | A card under the grid: the date and "Today", the balance in `text-amount`, the counts as a title, then the entries with Real or Planned, a status pill, the amount and the actions | Proposed. The main reading surface on a phone |
| Line view | A table (caption "November 2026"; Date, Description, Account, Kind, Status, Amount, Balance at end of day), 48 px rows, the balance on the last row of each day, from a container of 880 px; a stacked list below | Proposed. Section 8 table; seven columns need about 856 px with the card padding |
| Planned income above a ceiling | A line under its description, "Exceeds the declared ceiling of Savings A", with a warning icon and `text-warning` | Proposed. DOMAIN: the income is accepted with a warning |
| Cancelled | A muted, struck-through description and the pill "Cancelled"; its only action is "Restore" | Proposed. The strike is decoration, the word is the status |
| Actions | The button of the type ("Mark as paid" for an expense, "Mark as received" for an income, "Mark as transferred" for a transfer), "Link a transaction" and "Change", as secondary 44 px buttons; a settled row has none, and no "Change"; the actions of a table row sit in a row of their own under it | Labels by type: owner, 24 Nov 2026. No "Change" on a settled occurrence: owner, 19 Nov 2026 (issue comments), #174 comment "Owner answers (19 Nov 2026)", Q1. Secondary style: proposed, approved as rendered on 24 Nov 2026. The primary is the one main action of a screen, and none of these screens has one; seven columns have no room for three buttons and a menu would be a new component |
| Button labels by type | "Mark as paid", "Mark as received", "Mark as transferred" on To pay, the line view, the day details, the stacked lists, the accessible names, the pending label and the toast; the confirm button of To pay follows the same label. Interests are not planned items, so they have no button | Owner, 24 Nov 2026. A planned transfer follows the manual transfer flow with its split step (#178 Q1, owner, 19 Nov 2026, issue comments), which is not redrawn |
| Link a transaction | A page of its own, not a dialog, on `/planned/link?item=<id>&date=<nominal date>`. Heading, the occurrence on top (description, account, planned date and amount, status pill, the word "Planned"), filters (search, from, to, and a "Show" button since the filters are a GET form), a count line, a table of unlinked transactions with a "Link" button per row, the empty state "No unlinked transaction matches.", a link "Back to the calendar" (the view the user came from, in the month of the occurrence), a stacked list on a phone. The list holds the unlinked transactions of the occurrence's own account with its sign only, and the server refuses any other account: there is no account select. From and To start as the matching window of the item around the occurrence (the period of a provision), and the user can widen them or clear one. A planned transfer has no such link, since a transfer is never linked by hand | Page: owner, 24 Nov 2026. Layout approved as drawn, route, scope and date range: owner, 25 Nov 2026 (issue #178). Only unlinked transactions are listed (DOMAIN invariant 5: a transaction settles at most one occurrence) |
| Change dialog | The native dialog of 420 px, "Change this occurrence", a "Move", "Change", "Skip" segmented choice, a date and an amount field, a note that only this occurrence changes, Cancel (focused first) and Save, and a link button "Restore" when an override exists | Proposed, from the scope of issue #177 and DOMAIN, "Occurrence override" |
| To pay | Sections "Due" then "Due in the next 7 days", a card per occurrence (expense, income or planned transfer) with the date and the amount prefilled and editable and the button of its type; "Nothing to pay." when both are empty. Four columns from 768 px, the last one 192 px so that "Mark as transferred" fits and the cards align | Proposed from the scope of issue #177, approved as rendered on 24 Nov 2026 (the 768 px breakpoint and the 192 px column are a consequence of the owner's labels and are drawn on the references). Which occurrences are listed: owner, 24 Nov 2026, implied by the labels by type. Prefilled with the remaining amount for a partial occurrence (DOMAIN) |
| Phone tab bar | Overview, Calendar, Accounts, Imports; Transactions and To pay in the More list, the badge on the To pay row only | Owner, 19 Nov 2026 (issue comments, #173 Q1 and #178 item 4). See the Navigation and Due count rows |

## Simulations

The screens of DESIGN.md section 19, drawn on `components.html` with existing components only (issue #238). "Owner, 26 Nov 2026 (#217)" marks a decision of the owner recorded by #217, with its number (D3, D7, D14, D15), as DOMAIN and ROADMAP cite it; "Proposed" marks what this design pass chose and the owner has not yet validated. The comparison, its diagrams and the validation confirmation are in "Simulations: comparison".

| Choice | Value | Justification |
| --- | --- | --- |
| Shared settings (D3) | The estimation window (3, 6 or 12 complete months, 3 by default) and the estimate overrides are settings shared by every simulation, the constant pace included, on one page `/simulations/settings`. A change that belongs to one scenario is a category budget change (type 7) | Owner, 26 Nov 2026 (#217), DOMAIN "Estimated variable spending" and "Scenario and modification" |
| Inputs of each type (D7) | Every modification has a label of 1 to 80 characters, the name of the planned item it creates; amounts are typed without a sign and the type gives the direction; the fields of each of the 8 types are those of DOMAIN "Inputs of each modification type" | Owner, 26 Nov 2026 (#217). The forms of DESIGN.md section 19 list them field by field |
| Life of a scenario (D14) | A draft can be renamed, edited, duplicated, deleted, compared and validated. A validated scenario is read only: it shows its modifications, its validation date and the planned items it created, and can be duplicated into a draft `<name> (copy)` or deleted. Deleting a scenario keeps the planned items it created | Owner, 26 Nov 2026 (#217), DOMAIN "Scenario and modification" |
| Navigation (D15) | Phone tab bar Overview, Calendar, Accounts, Simulations (`ArrowsSplit`); Imports becomes the first row of the More list of `/settings` (`TrayArrowDown`); the wide sidebar keeps Imports and adds Simulations after Planned | Owner, 26 Nov 2026 (#217). DESIGN.md section 6 and ROADMAP "Phone layout details" already state it; section 19 draws it |
| Blur and "Estimate" pill | Only on two blocks that hold estimated figures and no control: the total of the estimate lines on the settings page and the result of a savings goal in target mode. The lists, the scenario page and the forms are sharp | Proposed. DESIGN.md sections 1 and 12 reserve the blur for estimates; the blue focus ring and the primary fill of the dark theme fall under 3:1 on the cream ground, so no control sits on it, as on the brand board |
| Loan payment | Shown as sharp text (a `kv` list), not on the blur | Proposed. It is computed from the inputs alone (D4, rule 3) and becomes the amount of a real planned item on validation, so it is not an estimate |
| List, open | The name of a scenario is the link that opens it; no separate "Open" button | Proposed. As the planned item list of section 17: a second target to the same place adds a tab stop |
| Actions as icons | Rename and edit (`PencilSimple`), Duplicate (`Copy`), Delete (`Trash`), Move up and Move down (`ArrowUp`, `ArrowDown`) are 44 px icon buttons with an `aria-label` that names the action and its object; "Compare" stays a word | Owner, 29 Nov 2026 (review of #238). "Compare" stays a word as proposed: it opens another screen and no Phosphor icon says it without ambiguity |
| Delete in red | The Delete icon is drawn in `negative` and hovers to `negative-tint`; it opens the confirmation dialog, whose confirm button keeps the destructive fill | Owner, 29 Nov 2026 (review of #238). `negative` on `surface` is 5.49:1 in light and 6.78:1 in dark (already measured: "Error text"); the trash shape and the name say it without the colour |
| List, actions | "Compare" (drafts only, D11) first; an empty 44 px slot in place of Rename on a validated row; the constant pace first, "Reference", with no action | Proposed. The constant pace is always available and not stored (DOMAIN) |
| List, order | The reference, then the drafts, then the validated scenarios, each newest first | Proposed. Drafts are the work in progress, validated scenarios are history |
| Rename | The native dialog with one field | Proposed. One field fits the 420 px dialog of section 8 |
| Settings table | Account, Category ("Uncategorized" for the line without category), Months used in words, Average, Estimate (with the pill "Override" when an override applies), an override field per line, "Reset" on overridden lines only; "Not enough history" and "No estimate" in words on a line without a complete month | Proposed, from D1 and D2 (DOMAIN). Cells 8 px apart instead of 12 so seven columns fit 848 px |
| Modification rows | An ordered list in the order the modifications apply, label and type in words, a one-line summary, then the Move up, Move down, Edit and Delete icons, on the right of the row from 640 px and under the summary below; the first has no Move up, the last no Move down, and a 44 px slot keeps the columns | Icons: owner, 29 Nov 2026. Placement: proposed. On a phone the calendar's action row (section 18) is the precedent; a button that can do nothing is not drawn; drag would be a new component without a keyboard path |
| Problems (D6) | A warning notice under the summary, "Problem:" then the reason in words and "This modification applies nothing until it is edited."; one sentence per `ModificationProblemReason` in DESIGN.md section 19 | Proposed wording. DOMAIN fixes the reasons (D6, D8, D13), not the words. The word "Problem:" carries the meaning, the amber is not alone |
| Add a modification | A disclosure button (the primary of the page) over the popover surface of section 8 holding 8 links, each with a one-line description; inside a life event, "Add to this event" lists the 7 other types | Proposed. Each item goes to a form page, so links (the disclosure navigation pattern), not an ARIA menu; no new component. A composite never holds another (D7) |
| Life event children | Indented 24 px (16 on a phone) under the event with a 1 px divider rule; moves stay among siblings | Proposed. D5: the children apply at the position of the parent, in their own order |
| Validated page | The read-only list, "Planned items created" as links to their edit pages, and "Also changed" for the notes of D13 (estimate override, interest not converted); "Duplicate" and "Delete", no "Compare" and no "Rename" | D14 and D11 (owner, 26 Nov 2026, #217); the layout is proposed |
| Percent of a category budget change | Typed without a sign, with two segments "Lower" and "Raise"; 0 to 100 for Lower, to 1000 for Raise | Proposed, from the balance field of DESIGN.md section 9 ("Credit" and "Debit"). D7 stores -10000 to 100000 basis points |
| Start month of a category budget change | A Select of months, from the month of today and the next 24 | Proposed. The input is a month and the system has no month picker; the range of 24 months is not in DOMAIN |
| Rates | Percent with two decimals, 0 to 100, stored in basis points | D7 (0 to 10000 basis points); the exact-syntax rule is the one of the tolerance field (section 17) |
| Error messages | The table of DESIGN.md section 19 | Proposed. D7 fixes the rules, not the words |

**Contrast.** The only new pairs are ink text (`--color-on-holo`) on the holographic colours, under the two estimate blocks. They are the pairs of the brand board, theme-independent since the blur keeps its cream ground: cream 18.44, sky 8.88, blue 11.26, aqua 15.57, rose 14.01, peach 10.96, sand 15.93 (4.5 needed). `components.html` computes them live with its other pairs: 100 pairs checked, 0 below threshold.

## Simulations: comparison

The comparison, its diagrams and the validation of DESIGN.md section 20, drawn on `components.html` with existing components and the chart rules of section 11 (issue #239). "Owner, 26 Nov 2026 (#217)" marks a decision recorded by #217, with its number; "Owner, 29 Nov 2026" a decision the owner gave for this pass; "Proposed" what this pass chose and the owner has not yet validated. The figures of the references come from one synthetic day-by-day model with the rounding of DOMAIN (D4).

| Choice | Value | Justification |
| --- | --- | --- |
| Indicators (D10) | Totals of the active accounts in the reference currency, converted with the latest known rate; a currency without a rate is left out and named; the minimum searched from today and dated on its first day; checking and savings curves by account kind; total cost = external outflows from today, scenario minus constant pace, positive when the scenario costs more | Owner, 26 Nov 2026 (#217), DOMAIN "Scenario evaluation pipeline". The table shows `SimulationIndicators` and `ComparedSimulation.totalCost` as they are |
| Comparison (D11) | 2 to 4 simulations: the constant pace, always first and not removable, and 1 to 3 drafts (`MAX_COMPARED_SCENARIOS`); a validated scenario is never compared | Owner, 26 Nov 2026 (#217) |
| Horizon (D12) | Presets 6, 12 and 24 months ending on the last day of the month; a custom end from `addMonths(today, 1)` to `addMonths(today, 120)`, the same rule in the browser and on the server; the real months drawn before today are those of the real chart | Owner, 26 Nov 2026 (#217). The date picker takes the bounds and keeps the days outside visible, focusable and not choosable |
| Validation (D13) | Refused as a whole with every reason when a modification is invalid (D6) or a goal unreachable (D8); otherwise the plan of `PlannedItemChange` (`create`, `end`, `version`) and `ValidationNote` (`interestNotConverted`, `estimateOverride`) is shown before the confirmation and recomputed by the server | Owner, 26 Nov 2026 (#217), with D-A to D-C (owner, 27 Nov 2026, #231): the override applies from the validation on, its start month is only shown |
| Diagram 1, two charts | "Checking" then "Savings", stacked; the shared real months drawn once, solid; 2 to 4 simulations told apart by line style (solid, dashed, dotted, dash-dot), point markers and a direct label at the end of each line, never by colour alone; each chart with its data table | Owner, 29 Nov 2026 |
| Markers at rest | Round markers are shown at rest on the comparison (every 6 months, shifted one month per simulation, and at the end), unlike the trajectory chart, where they appear only for the month being read. All stay round: filled disc, ring, half-filled disc, ring with a dot | Markers: owner, 29 Nov 2026 (decision 1); round shapes: the trajectory chart rows ("every point must be round"). Their rhythm (every 6 months, shifted one month per simulation) and the four shapes: proposed, so that lines that meet still show each shape |
| Dash style means the simulation | On the comparison, the dash identifies the simulation; real against simulated is carried by the Today rule, the blur after it and the zone labels, not by solid against dashed as on the trajectory chart | Proposed, derived from decision 1 (owner, 29 Nov 2026), which gives the line styles to the simulations; DESIGN.md section 11 tells real and planned apart by the line style and a zone, and here the zone and the Today rule alone do it |
| Rounder charts | Monotone curves through the month ends (never above or below the values between two months), `rounded-control` corners on the blur, bars with a rounded outer end (half the bar, 5 px at most) and category bars with fully rounded ends | Owner, 29 Nov 2026 (review of the references). The curve is `curveMonotoneX` of `d3-shape` (ADR-012); the radii are proposed |
| Join at today | One tangent at today for the real line and each simulation, from the months on both sides; the blur fades in over 64 px before today with a light, subtle organic edge (an eased ramp and three faint lobes, 16 to 22 % opacity, at different heights) and is fully opaque on the Today rule; in the dark theme the real line turns to ink between 35 and 45 % of the fade, left of the lobes | Owner, 29 Nov 2026: a smoother transition, the blur starting before today and at full opacity on it, with an organic edge that stays light and subtle. This makes an exception to "never behind a real balance" (DESIGN.md section 12) for the last 64 px before today. Proposed: the width of 64 px, the ramp and lobes, and the colour stops (the lobes stay right of the switch, so the real line never runs white on a light ground); the Today rule on cream is 5.11:1 light and 3.04:1 dark (3 needed) |
| Zoom and pan | Horizontal only, on the month axis: Zoom out, Zoom in, "Show all" and a status above the plot; a trackpad pinch; dragging, a sideways scroll or Shift with an arrow to move; plus, minus and 0 on the focused chart; 6 months at least, steps of 1.6; the vertical axis refits to the months shown and keeps zero | Owner, 29 Nov 2026 asked for zoom and pan, "horizontally and/or vertically". Vertical zoom is left out (proposed): the axis of a balance always includes zero (DESIGN.md section 11), and a vertical zoom that keeps zero adds nothing to the refit. Controls and gestures: proposed |
| Disabled zoom controls (#240) | Zoom out, Zoom in and "Show all" keep their place in the tab order when they can do nothing: `aria-disabled="true"`, the click ignored, muted text, no underline on "Show all" | Revises the "Proposed" controls of "Zoom and pan" (owner, 30 Nov 2026, allows a revision backed by a front skill). `better-accessibility`: `aria-disabled` when the control should stay focusable; a native `disabled` drops the focus to the page when the last Zoom in step is pressed from the keyboard (WCAG 2.4.3) |
| Today's month in a comparison (#240) | Shared, read once and written once in the table, only when every simulation ends it on the same value; otherwise one value per simulation and the kind "Today" | Not a design choice but the data: `monthEnds` gives each simulation its own end of the current month, which a modification dated before it can change. Hiding a difference behind "every simulation" would misstate an estimate |
| Blur on the charts | Clipped to the plot after the Today rule (1 px right of it); everything on it in ink; the Today rule, the names at the end, the axes, the tooltip and the focus ring on the card | Proposed. Section 12: only ink on the blur; muted grey is 2.74:1 on sky and the dark blue of today would sit on cream. The ink pairs measure 8.88:1 at the lowest |
| Names at the end | In a right margin of 120 px (108 under 560 px of chart), on the card, pushed 16 px apart, cut with an ellipsis beyond the margin with the full name in the tooltip and the table | Proposed. A name of 80 characters cannot fit; the margin keeps the names off the blur and readable in both themes |
| No glow on simulation lines | The real line keeps the glow of section 11; the lines on the blur have none | Proposed. A glow on the blur thickens the dashes and the dots that tell the simulations apart |
| Diagram 2, grouped by default (#241) | Every compared simulation as bars grouped by month, a pattern per position (filled, striped, dotted, outlined) and its name in the right margin; one simulation at a time through the `shownId` prop of the chart, with filled income, hatched expenses and the constant pace as ticks; the "Simulation shown" selector (choice chips, `bars=<id>`) belongs to the page, #252; the data table keeps every simulation | Owner, 30 Nov 2026, replacing one simulation at a time (proposed on 29 Nov). The patterns, the 80 % group width and the swatches are proposed in #241. Grouped bars are under 2 px each over 25 months at 343 px; zooming to 6 months gives about 5 px |
| Diagram 3, small multiples | One block on the blur per simulation, with its name; one category order for every block, by the largest amount any simulation spends; 6 categories then "Other"; one scale; no pie | Owner, 1 Dec 2026. Named groups need no pattern; the shared order lines rows up between groups and keeps a category a draft adds (the loan in Transport) out of Other; seven rows fit a phone. The issue rules out the pie |
| "Simulation shown" (#252) | Links drawn as choice chips above diagram 2: "Every simulation" by default, then one per simulation; `bars=<id>` kept with `s`, `h`, `end` and `at`; an unknown `bars` shows every simulation; one tab stop per chip | Owner, 8 Dec 2026 (#252): an immediate effect that works without JavaScript, which radios in a GET form cannot give without a submit. The table keeps every simulation whichever is shown |
| Indicators table | One column per simulation headed by its line sample (the table is also the legend); total cost in words ("costs €30.03 more", "costs €1,609.87 less", "costs the same", "Reference"); Unplaced surplus and Problems rows only when any; row headers sticky when the table scrolls; sharp, without the blur, the "Estimate" pill beside the title of the card | Owner, 7 Dec 2026 (#251): the wording, and a sharp table with the pill; the blur stays on the charts. The sign of D10 becomes words so the figure needs no colour |
| Figures in ink | Signed figures of the comparison tables stay ink, with their sign | Owner, 7 Dec 2026 (#251). Many signed figures side by side; red and green would add noise where the sign and the words already say it |
| Tables open in the references, closed in the app | Each data table in a Disclosure, closed by default in the app | Owner, 7 Dec 2026 (#251). Four tables of 25 to 30 rows would make the phone page about ten screens long; the references open them so the owner sees them |
| Controls in the URL | A GET form: `s` (repeated), `h` (6, 12, 24 or `custom`) with `end`, `at`; applied by "Update comparison" only, with or without JavaScript; a refused URL shows the form with its errors and no diagram | Owner, 7 Dec 2026 (#251): the names `h` and `at` (those `parseHorizon` already reads), not `horizon` and `savings`. One evaluation per decision; DOMAIN refuses a savings date outside the horizon rather than moving it (#220) |
| Default horizon | 12 months; "Savings at" empty means the last day of the horizon | Owner, 7 Dec 2026 (#251). One year shows a yearly payment and stays readable at 375 px; journey 4 picks 24 itself |
| Where "Validate" lives | On the draft page, between "Compare" and the icon buttons (section 19 reserved the place), and in a last card of the comparison, one secondary link per draft | Proposed. Journey 5 validates after comparing; a secondary keeps one primary per screen |
| Confirmation page | `/simulations/[id]/validate`: the changes in words in the order they apply, then the notes, the primary "Validate <name>", the hint that the scenario becomes read only, "Keep it as a draft" | Page: issue #239. Route and wording: proposed |
| Refusal | The same page with "<name> cannot be validated", one row per problem with the sentence of DESIGN.md section 19 and "Edit <label>"; no primary; after "Validate", the error line "Error: <name> could not be validated. Nothing was changed." on top | Proposed wording, from D13 (every reason listed) |
| Refusals of #275 | One pattern, no code: "Problem: <planned item> cannot be <ended, changed or created> on <date>: <the reason in words>. Edit this modification, or the planned item." | Owner, 29 Nov 2026: a generic pattern, the reasons and codes belong to #275 |
| Result | The read-only scenario page with the toast "Success. Music yearly is validated: 1 planned item ended, 1 created."; the focus on the `h1` | Proposed wording; the read-only page is D14 (section 19) |

**Contrast.** The pairs on the blur are the ink pairs of "Simulations" (8.88:1 at the lowest, on sky), which also serve the 3:1 of lines, markers, bars and the zero line. New on the card: the real line (20.03 light, 18.10 dark), the Today rule beside the blur (5.55, 5.48) and its pill (5.55, 6.03), the inverted tooltip (20.03, 18.10), and the muted axis and labels (6.18, 7.88). `components.html` computes them live: 112 pairs checked, 0 below threshold.

## Trajectory chart

The React reference in `react/` (hand-written SVG with `d3-scale` and `d3-shape`, as ADR-012). It replaces the board's single-total chart: where the board differs, this section wins.

| Choice | Value | Justification |
| --- | --- | --- |
| What it draws | Month-end balance of each account (Checking in ink, Savings in muted grey), real up to today, then dated planned items only | DOMAIN and ADR-011: no estimation in the real trajectory |
| Real and planned | Solid line up to today, dashed (6 5) after; the planned zone sits on the inner surface with "Up to today" and "Planned ahead", hidden when they do not fit | Never colour alone: the dash and the zone say it |
| Series names | Written at the start of each line, with a halo, pushed apart when they collide | A legend far from the line is slower to read; the old "Checking" label collided with the minimum label |
| Zero baseline | Always on the axis, integer ticks only, about four ticks, compact labels (`€12K`, `12 k €` in French) | A balance read from another baseline misleads; same rule as `src/charts/line-chart-geometry.ts` |
| Markers | None at rest; round markers on every series appear only for the month being read (hover or keyboard) | Owner: static points looked machine-made, and every point must be round |
| Glow | A soft halo in each line's own tone (`drop-shadow` 5 px, 40 %), on the two data lines only | Owner's request. It goes against "never a neon glow", so it is kept low; the today rule, the legend and the zone have none |
| Today | Blue rule and a pill on the month axis, sized to its word | 12:59 blue pill; the pill sits where dates are read |
| Lowest planned balance | One direct label, kept inside the planned zone | The figure a forward-looking budget is checked for |
| Month labels | The last month first, then the first, then a rhythm counted from today; never under the Today pill; the first and last aligned on the plot edges | Two labels must never overlap at 375 px |
| Reading | Inverted tooltip (month, kind, value per series), crosshair; arrow keys, Home, End and Escape when focused; focus starts on today; a polite live region announces keyboard and click reads only | 12:47 tooltip; WCAG 2.1.1 |
| Data table | The same months and values, with the kind of each month, under the chart | DOMAIN: every chart has an equivalent data table |
| Width | Drawn at the element's real pixel width, re-measured when the font loads | Text keeps 12 px at every size, no horizontal scroll |

## Implementation

| Choice | Value | Justification |
| --- | --- | --- |
| Tailwind v4 | `tailwind.css` imports Tailwind and `tokens.css`, then declares the names with `@theme inline reference`: utilities read the tokens (`bg-surface` gives `var(--color-surface)`) and the values exist only in `tokens.css` | One source of values; the dark theme follows without `dark:` |
| Default theme removed | Tailwind's palette, sizes, weights, radii and shadows are reset: only identity values compile | An off-system class fails to build instead of shipping |
| Spacing | Not mapped: Tailwind's 0.25rem step is the 4 px grid (`p-6` is 24 px, `min-h-11` is 44 px) | Nothing to translate |
| `dark:` variant | Same selectors as `tokens.css` (system preference unless `data-theme="light"`, or `data-theme="dark"`) | Should almost never be needed |
| Checked | 41 utilities compared with their token in six states (system light or dark, attribute absent, light or dark): no difference | Browser check of a demo page |
| Theme preference code | `src/app/theme/theme-preference.ts` (allowlist, attribute for `<html>`), `actions.ts` (server action, as `setLocaleAction`) and `theme-switcher.tsx` (the control, rendered in the header), with tests in `tests/app/theme/` | Landed in #107; the root layout reads the cookie and renders `data-theme` |
| Token names | Kept, so utilities read `bg-bg`, `text-text`, `text-text-muted` | Owner, 12 Nov 2026: each utility names its token, at the cost of some repetition |
| Migration | Adopting the mapping is a migration: 40 classes of `src/` stop compiling (`font-mono` now compiles). DESIGN.md lists their replacements. It lands in the same pull request as `tailwind.css` | Counted by compiling `src/` against both stylesheets, 12 Nov 2026. Tailwind drops an unknown class silently, so the build would pass on an unstyled app; owner, 12 Nov 2026: one pull request rather than a transitional stylesheet |
| Font file | A WOFF2 subset of the shipped TTF, with U+202F still mapped to the thin space | Owner, 12 Nov 2026, as DESIGN.md preferred; the mapping is checked after conversion |
| Source of the tokens | `src/app/tokens.css` once integrated; the copy in this folder stays as the reference pages were validated | Owner, 12 Nov 2026: one place to change a value in the app |
| Chart without planned items | Every part is built; the planned parts show only when there is something planned | Owner, 12 Nov 2026: build the chart of DESIGN.md now, it fills in when planned items arrive (M2) |

## Motion

Asked by the owner on 12 Nov 2026, after the plan to apply the identity had kept "Motion: none". The references are still images, so no value can be sampled from them: each one is chosen for its role, as written below, and the owner confirms them on `components.html`. Every motion has one purpose; a motion without one is not added.

| Choice | Value | Justification |
| --- | --- | --- |
| Library | `motion` (npm), behind `LazyMotion`, for what the browser mounts: entrances and exits of layers, flow steps | Owner's choice, among CSS only, the library, or both. Exits need the element to stay until its motion ends, which `AnimatePresence` does. A dependency: added in its own pull request with an ADR |
| CSS for the rest | Transitions for states, keyframes in the stylesheet for what the server renders | They need no JavaScript, keep the server components server-side, and are allowed by the content security policy |
| Nothing rendered by the server starts hidden | No initial state in a `style` attribute or in Motion's `initial` for content in the HTML; `initial={false}` on Motion components rendered by the server | Owner, 12 Nov 2026: the page must never show its final state and then jump. `style-src` carries a nonce only (`src/security-headers.ts`), so a style attribute from the server is blocked, and the state would only arrive with the script |
| State, 120 ms | Hover, press, check, selection fade from one tone to the next | Short enough to read as the answer to the action, long enough to soften a tone step that used to snap |
| Exit 140 ms, enter 200 ms | Layers leave faster than they arrive | What leaves no longer matters; what arrives is read |
| Step 260 ms, offset 24 px | A flow step slides from the side the user goes to | The direction says forward or back; 24 px is visible on a 375 px phone without crossing the screen |
| Draw 600 ms | The trajectory line drawn once, left to right, real then planned | Reads the timeline in its own order, once: the longest motion allowed, so nothing else lasts more, except the cycle of the shimmer, which repeats |
| Shimmer 1500 ms (proposed) | One sweep of a soft band over a loading skeleton, with `--motion-ease-move`, repeated while the content loads. The only repeating motion | Owner, 12 Nov 2026: a skeleton that does not move reads as a broken page, one that moves says the app is working. 1.5 s is slow enough to stay calm and read as a sweep, fast enough that a load of one or two seconds shows a full pass; under 5 s so the cycle is never mistaken for a long autoplay. No new easing: the standard one already eases both ends, which leaves a short rest between sweeps. Limits: it runs only while loading and ends when the content replaces the skeleton; no other colour, no glow, no holographic tint; pure CSS from the first paint; never beside content being read; at 0 ms under reduced motion, where a zero active duration applies nothing and the band stays outside its block, so the skeleton is static |
| Shimmer band tone (proposed) | `--color-control-hover` over `--color-surface-sunken` | The issue asks for `control`, but `control` and `surface-sunken` are both `gray-50` in the light theme: the band would measure 1.00:1 and never show. `control-hover` is the next tone up in both themes (`gray-200`, `night-5`) and already exists. The owner confirms or chooses another token on `components.html`, which draws both |
| Skeleton block tone | `surface-sunken` on a card, `surface` on the page ground | Found in the app, on the first render of a loading page: titles and fields sit on the ground, where `surface-sunken` reads 1.05:1 in the light theme and the skeleton looked broken. `surface` reads 1.19:1 there (1.10:1 in dark, against 1.17:1 for `surface-sunken`, a loss accepted to keep one rule in both themes). Same order of faintness as a block on a card (1.14:1 and 1.06:1). Owner to confirm |
| Skeleton content | Blocks only for data that is really loading, as shapes with no figure, label or amount. Everything static (title, section heading, back link, intro, caption, column heading, hint) is drawn as it is. A heading or caption that holds data (an account name, a currency, columns that are accounts) is a block | Owner, 16 Nov 2026, after seeing titles drawn as blocks: a fake loading of what never changes reads as a page that is not ready, and the skeleton would hide what the user can already read. No invented data (DOMAIN, `CLAUDE.md`) |
| Skeleton structure | A page draws its static parts at once and loads each section of data behind its own `Suspense` boundary; the skeleton of a section is built from the same components as the loaded section (the real table head, the same section) | Owner, 16 Nov 2026: no duplicate of the page that could drift, each element shows as soon as it is ready, and the skeleton stays faithful to the page once loaded |
| Skeleton size | Same as the final content: table in the real markup with 48 px rows, chart with its 280 px plot | The content replaces the skeleton without moving anything (CLS under 0.1) |
| Skeleton accessibility | `aria-busy="true"` on the loading region (never on the page's `main`, whose headings stay readable), one visually hidden polite status message in words that is added once the page is hydrated (a live region already filled in the first markup is usually not announced), blocks `aria-hidden`, focus never moved | Meaning never rests on the motion or the tone alone (WCAG 2.3.3, 1.4.1) |
| No pause control | None for the shimmer | WCAG 2.2.2 exempts motion that is essential, and a loading indicator shown while the content cannot be used is. The cycle itself is under 5 s, but a slow load lasts longer, so the argument rests on the exception, not on the cycle. Open point for the owner |
| Easings | Decelerate in, accelerate out, standard between two states | The usual pairing for things that arrive and leave; no spring, no overshoot, to stay calm |
| Offset 8 px | Layers and pages rise as they fade in | Says where the layer comes from without travelling |
| Reduced motion | Every duration and offset at 0, fades included | Owner's rule: motion is off under reduced motion, not merely softened. Nothing carries meaning through motion alone (WCAG 2.3.3) |
| Never | Counting figures, bounce, parallax, scroll motion, loops (except the shimmer above), motion on the holographic signature or the chart glow, input that waits for a motion | A real amount is shown as it is (principle 1); a loop or an autoplay over 5 seconds would need a pause control (WCAG 2.2.2), which the shimmer does not because it is essential while loading |
| Tailwind | Default easings and animations reset; `transition-*` utilities read the state tokens | An off-system easing fails to compile, like an off-system colour; `duration-*` still compiles and is refused in review |

## Voice, five rules

| Rule | Justification |
| --- | --- |
| Say what is real and what is planned | DOMAIN invariant 9, ADR-011 |
| Number first, words after | 07:32, 08:03 |
| Plain verbs, no hype | Owner's convention: buttons are a verb and an object |
| Neutral about money | Brief "Calm" |
| Errors say what happened and what to do | Owner's conventions; overflow review flow of DOMAIN |

## Brand board elements

Since version 0.3 the board shows the React trajectory chart (`react/preview/board.tsx`, bundled inline by `react/preview/build-board.mjs`) with two accounts that add up to the total balance. The trajectory rows below record how the chart evolved; the Trajectory chart section above is the current rule, so the ring markers and the single total line no longer apply.

| Element | Justification |
| --- | --- |
| Holographic header with the ink lockup and the promise | Brand moment, owner's request for the blur |
| Exploration, round 2 | Shows the three directions and why A was kept |
| Construction diagram (dashed full circle, top and bottom lines, "gap 24, today") | Makes the alignment and the idea visible |
| Clear space, minimum sizes, app icon | Logo-design guidelines |
| Signature section with a sample and use / never rules | Defines when the blur may appear |
| Swatches with a 1 px hairline; contrast table computed in JavaScript | Light swatches would vanish otherwise; values cannot drift from the CSS |
| Dashboard: balance, trajectory, account with ceiling, planned items stay on white | Real data stays sharp (DOMAIN) |
| Dashboard: simulation card and empty scenario state on the blur, with an "Estimate" tag | Estimates and brand moments carry the signature (DOMAIN, PRODUCT idea 2) |
| Trajectory: solid real line, dashed planned line with ring markers, blue today rule, data table | DOMAIN: never colour alone; every chart has a data table |
| Trajectory merged with the total balance: one card, the number first, the chart under it | 08:16 ("Monthly burn" figure over its chart), 07:32 ("net this month" over the cash-flow chart); voice rule "number first" |
| Trajectory drawn in script at the real pixel width, 12 px text at every size, no horizontal scroll on mobile | The fixed viewBox scaled the text and forced a 520 px scroll at 375 px |
| Y axis with three to five round values (`€12k`), recessive hairlines, tabular figures | dataviz skill: recessive grid and axes; a balance needs a scale to be read |
| Planned zone: the area after today on the inner-surface grey, labelled "Up to today" and "Planned ahead" | DOMAIN: real and planned must read apart without colour; the zone repeats what the dash says |
| Today as a blue pill on the month axis, not a label at the top | The old top label collided with the line; the pill sits where the eye reads dates (12:59 blue pill) |
| One direct label: the lowest planned balance | The figure a forward-looking budget is checked for; dataviz rule: selective direct labels, never a number on every point |
| Hover crosshair and an inverted tooltip (month, kind, balance, change from the previous month); arrow keys, Home and End when focused, read aloud through a polite live region | 12:47 dark value tooltip; dataviz skill: hover layer by default; WCAG 2.1.1 keyboard |
| Horizon control "3 months, 6 months, 12 months", the data table follows it | 07:32 segmented control (Month, Quarter, Year); the table always matches what is drawn |
| Month labels thin out by width; sparse labels carry the short year ("Jul 26", "Jul 27") | Two Julys must never look alike on a 12-month horizon at 375 px |
| Navigation, wide (container 900 px and more): left sidebar, icon and label, selected item raised on white, "To categorize" with its count, Settings at the foot | 08:16 sidebar (selected item on a lighter pill, settings grouped at the foot); the to-categorize queue is an M1 feature (DOMAIN) |
| Navigation, narrow: logo and a round "Add transaction" button on top, a floating tab bar at the bottom, four destinations, selected tab in ink | 07:32 floating bottom bar, 12:59 bottom nav with one filled pill; ink rather than blue because blue already means today |
| Selected state is a filled shape plus `aria-current`, never colour alone; every target 44 px or more | Owner's accessibility rules |
| The switch is a container query on the mock, not a media query | The mock is narrower than the page; it behaves like the app would in the same width |
| Synthetic amounts | CLAUDE.md: no personal financial data |

## Redesign Brume

Mockups in [`../redesign/`](../redesign/): `a-encre.html`, `b-brume.html` and `c-pixel.html` (the three directions, one Home screen each, the same content), then `b-dashboard.html`; `brume.css` holds the tokens and the components shared by the two Brume pages. Every figure on them is synthetic.

| Choice | Value | Justification |
| --- | --- | --- |
| Scope | A complete redesign of every screen in a premium fintech style; only the gradient of the logo's half-disc is kept, as the base of every colour | Owner, 10 Dec 2026 |
| Directions | A. Encre: light and dense, ink actions, the gradient on one balance card like an iridescent bank card. B. Brume: dark graphite, one mist of the logo colours behind a large thin balance, glass capsules, no shadow. C. Pixel: near black with a white "paper" section, square corners, a balance card of dark grooved metal with a pixel mosaic | Three mockups built in parallel from one shared brief and one style sheet each |
| Direction chosen | **B. Brume** | Owner, 10 Dec 2026, who hesitated with A |
| Two pages | `/` is Home, the essentials of B with air; `/dashboard` is Overview, the same direction with everything readable at once on a wide screen, as A did | Owner, 10 Dec 2026 |
| Overview content | Home's blocks plus the outflows by category and the recent transactions | Owner's answer, 10 Dec 2026 ("Categories and transactions") |
| Navigation | One floating capsule at every width | Owner's answer, 10 Dec 2026 ("Capsule everywhere") |
| Routes | The Overview item leads to `/dashboard`, the logo to `/`; the h1 of `/` becomes "Home" | Owner, 10 Dec 2026 |
| Themes | Dark and light | Owner, 10 Dec 2026 ("a light theme will be needed"). B was drawn dark only; the light values were added and measured |
| Mist behind a real balance | Allowed for the redesign, against principle 1 of DESIGN.md | Owner, 10 Dec 2026: a departure from the previous identity is accepted within a complete change |
| Approval | Home and Overview approved as rendered, dark and light, at 375 and 1440 px | Owner, 10 Dec 2026 ("perfect, you understood the direction I wanted") |
| Light category colours | Lightness 0.6 (0.55 for Savings) instead of 0.68 to 0.8. Changed after the approval, then confirmed by the owner on 10 Dec 2026 | The approved light values reached 1.70 to 2.82:1 on the grounds; DESIGN.md principle 6 asks 3:1 for marks. Now 3.41:1 and more |
| Breakpoints | Phone layout up to 760 px; four-item capsule from 761 to 960 px; Home's lower blocks stacked up to 1279 px. Changed after the approval, at widths the approval did not cover | Measured on the mockups after the approval: at 768 px the full capsule (909 px) ran 70 px off each side, Home's hero overflowed from 701 to 740 px and its month figures were clipped up to 1279 px |
| Thousands separator | U+202F mapped to the glyph of U+00A0 in the shipped Outfit subset | U+202F renders 0.147 em wide in Outfit (measured); the mockups were approved with U+00A0. Same approach as Host Grotesk (Version 0.4) |
| Font | Outfit, 300 to 500, self-hosted | One family, the light weights the direction needs; SIL Open Font License; nothing is fetched from a CDN by the app |
| Component kit (B02, #303) | `b-components.html` and DESIGN.md section 25: state colours (`positive` green for money in on the transaction screens only, red and amber always with a word or an icon), a 3:1 `border-control` field border, solid `surface-float` for popovers and toasts, tokens of section 4 removed with their replacement, the type scale, `radius-control` 16 px, a 14 x 2 px bar as the today mark, the later tone, the inner page template (640, 960 and 1376 px) and the system pages. Approved by the owner on 11 Dec 2026 | Contrast measured on the rendered page in both themes (DESIGN.md section 25, "Measured contrast"). Popovers are solid because glass text measured 4.15:1 above a primary button. Red moved to hue 20, away from the peach category. Owner comment of 10 Dec 2026 on #303 for the green |
| Row actions and sign control (B02, #303) | Row actions are icon buttons (`PencilSimple`, `Archive`), the archive one in `negative`, each with a 44 px target, a name with its row and a tooltip. Credit and Debit become a `+` / `−` segmented control, the chosen pill `positive` or `negative`, the sign repeated in the field. Approved by the owner on 11 Dec 2026 | Owner review of `b-components.html` on 11 Dec 2026: the text links read poorly in the wide table and archive is to be red; the Credit / Debit words had to be read, the owner wants it understood at a glance. Contrast measured in both themes (DESIGN.md section 25) |
| Calendar, To pay and Link (B03, #304) | `b-calendar.html` and DESIGN.md section 26: the Brume month grid (96 x 112 px wide cell, uncoloured end-of-day balance, counts, up to four category dots), the 14 x 2 px today bar in place of the accent ring, a diamond for below zero on the phone cell, statuses as section 25 tags with the DOMAIN names, day details as one card, the line view, To pay and Link a transaction on the inner page template. Proposed, awaiting owner approval | Layout, behaviour, copy and keyboard model of section 18 kept; only the look changes. Contrast measured on the rendered page in both themes (section 26, "Measured contrast"); the cell hover uses `control` because `text-muted` measured 4.32:1 on `control-hover` in dark |
| Transactions, categories and add flow (B04, #305) | `b-transactions.html` and DESIGN.md section 27: the list as a wide table from a 1088 px page column and a day-grouped list of row links below it, Delete on the edit page, the edit type as segments, the queue row with its inline select, check button and rule checkbox, category rows with dot and disc, the colour picker on the closed set of seven keys, and the add-transaction flow opened from the top bar as a dialog over the `/transactions/new` route (full screen under 761 px, 480 px to 887 px, the 920 px wide layout from 888 px). Money in `positive` with `+`, money out and transfers uncoloured. Retouches of the owner's review: the flow's type pill, progress fill and step content slide (200 ms, `cubic-bezier(0.23, 1, 0.32, 1)`, 12 px by direction, opacity only under reduced motion); "Choisir une date" opens the kit date picker (popover from 761 px, inline sheet below); the list loads by infinite scroll (batches of 50, 600 px ahead, skeleton rows, "{count} transactions chargées.", "Réessayer" on error, an "Afficher plus" link without JavaScript); past and verified transfers have no edit page, planned transfers stay editable through the section 26 change dialog. Approved by the owner on 12 Dec 2026 | Owner comment and answers on #305 (12 Dec 2026) for the colours, the motion, the date picker, infinite scroll and the transfer rule; content, copy and behaviour of sections 9 and 10 kept. A route under a dialog keeps reload, Back and the no-JavaScript form, and the page the user was on. Rows hover in `control` because `text-muted` measured 4.32:1 on `hover` in dark (section 27, "Measured contrast") |
| Imports and review (B05, #306) | `b-imports.html` and DESIGN.md section 28: `/imports` at the default width (960 px) and the review at the wide width (1376 px); order, overflow demand and each file as cards, everything inside a file card as rule-separated zones (no card in a card); the ten-column row table from a 1374 px viewport, stacked rows with visible column labels below it; a blocked import shown by "Attention :" notices above an `aria-disabled` button tied by `aria-describedby`; one primary per screen ("Prévisualiser" primary, panel submissions secondary); the +/− sign control keeps its `positive` and `negative` pills while shown amounts stay uncoloured; "Retour à l'accueil" leaves `/imports`. Approved by the owner on 12 Dec 2026 | Owner answers on #306 (12 Dec 2026) for the sign pills, `aria-disabled`, the button roles and the back link; content, copy and behaviour of the current import screens kept. Wide is the only kit width that shows the full table; `aria-disabled` keeps the button reachable and says why it is blocked (section 28, "Signalling a blocking choice") |
| Simulations and comparison (B06, #307) | `b-simulations.html` and DESIGN.md section 29: the estimate signal is a dashed `border-control` outline on blocks and a `control` band after Today on charts, with no visible "Estimation" tag and no "Jusqu'à aujourd'hui" label (the word kept for assistive technology); the reference in ink and the drafts in the logo gradient after the sky (aqua, rose, sand: `series-2` to `series-4`), told apart by line, marker and bar patterns; the add-modification popover on solid `surface-float`; the comparison and the settings in a split wide layout (a 336 px sticky rail and a main column from a 1120 px page column), one diagram at a time, the essentials above the fold at 1440 x 900; the comparison updates on change without a button; the estimation window saves on change with a status and an error that restores the previous choice, while the overrides keep their save button; working zoom (240 ms, instant from the keyboard and under reduced motion); every date icon opens the date picker; tooltip rows on a grid. Approved by the owner on 12 Dec 2026 | Owner answers on #307 (12 Dec 2026): first pass reviewed (menu approved, signal kept without the tag, violet series and the stretched phone layout refused), second pass approved with the band kept and the override button kept. Series contrast at least 4.49:1 on the band in both themes, OKLab distance at least 0.091 to the ink and to the real-month lines (section 29, "Measured contrast") |
| Icons | Phosphor Light instead of Regular | The thin strokes of the direction; same set and package |
| Shadows | None | Direction B: depth from surfaces and glass |
| Theme button | A two-state Light or Dark toggle in the top bar, posting `setThemeAction` with the opposite of the theme on screen; with System stored, CSS shows the button matching `prefers-color-scheme`; System stays in Settings, Appearance | Owner, 10 Dec 2026, #301 answer 1 A |
| Hide amounts | Remembered in an `amounts` cookie for one year, rendered by the server, on every page, data tables and chart tooltips included | Owner, 10 Dec 2026, #301 answer 2 A |
| Shortcut at zero | The capsule stays, not a link, no arrow, `text-muted`: "Rien à catégoriser" / "Nothing to categorize", "Aucun paiement à régler" / "No payment due" | Owner, 10 Dec 2026, #301 answer 3 A |
| Month-end chart table | Shown in a Disclosure closed by default under the chart, "Voir les valeurs" / "See the values" | Owner, 10 Dec 2026, #301 answer 4 A |
| Entrance motion | The 200 ms page fade of DESIGN.md section 6 stays on every page except Home and Overview | Owner, 10 Dec 2026, #301 answer 5 B (the recommendation was no fade anywhere) |
| Category colour | A stored colour key per category, chosen in the category form, from `peach`, `blue`, `aqua`, `rose`, `sand`, `sky` and `neutral` (the default); the tokens of section 22 are named by hue (`--cat-housing` becomes `--cat-peach`); one migration | Owner, 10 Dec 2026, #301 answer 6 A |
| Money in | Green stays for money in on the transaction screens (the screens of B04, #305); amounts stay uncoloured elsewhere, Home and Overview included; the Brume value of the green comes with B02 (#303) | Owner, 10 Dec 2026, #301 answer 7 B (the recommendation was no colour anywhere) |
| Synthesis | Reached by a round link from the Overview card "The current month"; no row in the More list of `/settings` | Owner, 10 Dec 2026, #301 answer 8 B |
| Home figures | Available today, planned month end and lowest point of the checking account as defined in #301, question 9; B07 (#308) writes them into `docs/DOMAIN.md` | Owner, 10 Dec 2026, #301 answer 9 A |
| Font source | Outfit variable TTF and `OFL.txt` downloaded once from `google/fonts`, subset with fontTools in development only; WOFF2 and licence committed, nothing fetched at runtime | Owner, 10 Dec 2026, #301 answer 10 A |
| Tracking | GitHub milestone "Brume redesign" holding B00 to B35 (#301 to #336), worked in the order of the epic #337 | Owner, 10 Dec 2026, #301 answer 11 A |
| Brume integrated in the app | 23 Dec 2026: every screen is on Brume; the holographic utility, the shadow tokens and the unused tokens of the previous identity are deleted, and a guard test refuses their return (B35, #336) | Epic [#337](https://github.com/iMxSquash/demain/issues/337) |

Contrast pairs of Brume are in DESIGN.md section 22, "Measured contrast".

## Open questions for the owner

1. **Trademark.** No clearance search was done for the symbol or the name.
2. **Gradient in print.** The colour symbol uses four gradients; print and embroidery should use the black, white or mono masters.
3. **Roadmap.** The dark theme (#107) and the phone navigation (#112) are recorded as decided in `docs/ROADMAP.md`.
4. **Planned items, phone.** Is `/planned` reached from the calendar link only, or also from the "More" list of `/settings` (ROADMAP, phone navigation)? Answered for the calendar link (#173 comment "Owner answers (19 Nov 2026)", Q1: a link to `/planned` in the calendar header); the answers name no More row for Planned, so none is drawn.
5. **Planned items, fields that cannot change.** The edit page shows the type, the account and the first date as read-only text. DOMAIN does not say whether they can change after creation.
6. **Planned items, limits and messages not in DOMAIN.** The largest number of months or weeks between dates, and the largest matching window in days, are not documented. The forms refuse zero and a non-integer, and nothing more until DOMAIN says. The error messages and their rules (an end date not before the first date, a tolerance between 0 and 100 with 2 decimals, the "could not be saved" line) are proposed too, as is the same-day replacement of a version.
7. **Planned items, category.** DOMAIN gives a planned item a category (`category_id`, nullability not stated) while a transfer has none (DOMAIN, transactions). The form follows the add-transaction form: no category for a move, an optional one for the other types. A provision matches the same category, so a provision without a category is also undocumented.
8. **Planned items, cancel.** DOMAIN has no way back from a cancelled item, and says only that it produces nothing after today. The edit page offers no way back, and no "Change from a date" or "End date" on a cancelled item.
9. **Calendar, navigation and proposed points. Answered.**
   - **A. Approval** (owner, 24 Nov 2026): the rendered references of `components.html` are approved. Every value marked "Proposed" in "Calendar" is accepted as rendered (approved as rendered on 24 Nov 2026): the compact phone cell with its three glyphs, the secondary style of the actions, the grid breakpoint of 744 px, the action row under a table row.
   - **B. Navigation** (owner, 19 Nov 2026, issue comments: #173 "Owner answers (19 Nov 2026)" Q1 and the body of #178, item 4): sidebar Overview, Calendar, Transactions, Accounts, Imports, Planned, then To pay; phone tab bar Overview, Calendar, Accounts, Imports; Transactions goes to the More list of `/settings` and To pay is also a row there (#178); a link to `/planned` in the calendar header. The proposal of #177 therefore wins over the interim wording of ROADMAP "Phone layout details" and DESIGN.md section 6. Also: the daily balance covers the active checking accounts in the reference currency with an account selector (#172 Q1), and a settled occurrence has no "Change" button (#174 Q1).
   - **C. Due count on a phone** (owner, 24 Nov 2026): a link "To pay (n)" in the calendar header, next to "Planned items", with the count in words for assistive technology ("To pay, 3 due"); no badge on the tab bar or on the Settings button; the More list row of To pay keeps its count badge.
   - **D. Overdue pill** (owner, 24 Nov 2026): stays warning (amber) with its word; the other statuses stay neutral. Amber is no longer only the to-categorize queue (see question 10).
   - **E. Button labels by type** (owner, 24 Nov 2026): "Mark as paid" (expense), "Mark as received" (income), "Mark as transferred" (transfer). Expenses, incomes and planned transfers are all listed on To pay; interests are not planned items and have no button.
   - **F. "Link a transaction"** (owner, 24 Nov 2026): opens a page of its own, designed in DESIGN.md section 18 ("Link a transaction page") and on `components.html`.
   What remains for the owner: nothing of the navigation conflict. The ROADMAP row and DESIGN.md section 6 still carry the interim wording; updating them belongs to #173 and is not done here. The Link page was approved on 25 Nov 2026 (question 11), and question 10 below is new.
10. **Colour rules, section 4.** DESIGN.md section 4 describes amber as the to-categorize queue. Answer D makes it "needs attention" (an overdue occurrence, the unplaced surplus, the ceiling line). Section 4 should say so when its colour rules are next edited; it was not edited in this pass.
11. **Link a transaction, scope of the list. Answered** (owner, 25 Nov 2026, issue #178): the list is limited to the occurrence's own account and sign, with no account select, and the server refuses any other account; the routes are `/planned/due` and `/planned/link?item=<id>&date=<nominal date>`; From and To start as the matching window of the item around the occurrence, or the period of a provision, and can be widened. The question was: the page lists unlinked transactions of the occurrence's account by default, and its account select holds the accounts of the same currency. Should the select be able to widen the list to the other accounts of that currency, or should the list be limited to the occurrence's own account? The route and the default date range of the filters are also not decided; the implementing issue confirms the route, and the owner chooses the range.
12. **Simulations, proposed points.** The rendered references of DESIGN.md section 19 wait for the owner's approval, with every value marked "Proposed" in "Simulations": the place of the blur, the list actions and order, the modification rows and their problem sentences, the "Add a modification" list, the Lower and Raise segments of a percentage, the Select of months and its range of 24 months, and the error messages.
13. **Simulations, comparison, proposed points.** The rendered references of DESIGN.md section 20 wait for the owner's approval, with every value marked "Proposed" in "Simulations: comparison": the blur clipped to the plot and the names in the right margin, the rhythm and shapes of the markers and the dash no longer meaning planned, the radii, the organic fade of 64 px before today and its colour stops, the zoom controls and gestures, horizontal zoom only, diagram 2 grouped by default (owner, 30 Nov 2026), with its patterns, group width and swatches proposed in #241, and one simulation at a time with ticks for the constant pace through a prop, the indicators wording, the figures in ink, the tables closed by default, the URL parameters and the default horizon of 12 months, the place of "Validate", the route `/simulations/[id]/validate` and the wording of the confirmation, the refusal and the toast. The figures of the references follow DESIGN.md section 19 (Music streaming at `€9.99` a month), so the yearly plan of journey 4 costs `€30.03` more over 24 months, not less: the issue's "costs 51.96 less" was an example of the wording, kept as "costs €1,609.87 less" for Save more.
14. **Brume, what is not drawn.** Home and Overview are approved; the owner answered seven of the eleven points of DESIGN.md section 22, "Open", on 10 Dec 2026 (#301, recorded under "Redesign Brume"). The component kit, the colours of attention, error and destruction, fields and floating layers, the today mark and the inner page template are drawn in DESIGN.md section 25 (B02, #303), approved by the owner on 11 Dec 2026. The simulation screens and the estimate signal are drawn in DESIGN.md section 29 (B06, #307), approved by the owner on 12 Dec 2026. Still to draw and approve before the screens they touch are restyled: the composition of each other screen and text over the rendered mist. The order is the milestone "Brume redesign" and the epic #337.
