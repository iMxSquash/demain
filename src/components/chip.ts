// The choice chips of DESIGN.md section 25 ("Choice chips", components of b-components.html): a pill
// or a 76 px tile, `control` with no visible border, `primary` when chosen, pressed with
// `motion-press`. Shared by the choice chips, the date picker trigger drawn as a chip and the chips
// of the comparison. Shape and tone are separate strings so that two fills never meet on one
// element, where the stylesheet order, not the class order, would pick the winner.
const CHIP_BASE = "relative cursor-pointer items-center border motion-press";

export const CHIP_PILL_SHAPE = `${CHIP_BASE} inline-flex min-h-11 gap-2 rounded-pill px-4.5 text-body whitespace-nowrap`;
export const CHIP_TILE_SHAPE = `${CHIP_BASE} grid min-h-19 content-center justify-items-center gap-1.5 rounded-control px-1 py-2 text-center text-caption`;
/** A 44 px circle with only an icon (the icon of a category): its word is read, not seen. */
export const CHIP_ICON_ONLY_SHAPE = `${CHIP_BASE} grid size-11 place-items-center rounded-pill`;

/** The resting tone, and the hover of a chip that is not chosen. */
export const CHIP_FILL_CLASS = "border-transparent bg-control text-text";
export const CHIP_HOVER_CLASS = "hover-fine:bg-control-fill-hover";
/** "Later" (no date, no category yet): transparent and dashed; its hover is `control-hover`. */
export const CHIP_LATER_CLASS = "border-dashed border-border-control bg-transparent text-text";
export const CHIP_CHOSEN_CLASS = "border-transparent bg-primary text-on-primary";

export const CHIP_PILL_CLASS = `${CHIP_PILL_SHAPE} ${CHIP_FILL_CLASS}`;

/** The 32 px disc of a tile around its icon, bordered `border-glass`. */
export const CHIP_DISC_CLASS =
  "grid size-8 shrink-0 place-items-center rounded-pill border border-border-glass";

/** A round 44 px target around a 24 px swatch (the colour of a category): its word is read, not seen. */
export const CHIP_SWATCH_CLASS =
  "relative grid size-11 cursor-pointer place-items-center rounded-pill transition-colors";

/** The today mark (section 25, "Today"): a 14 x 2 px bar in `currentColor`, 7 px above the bottom. */
export const TODAY_MARK_CLASS =
  "after:absolute after:bottom-1.75 after:left-1/2 after:-ml-1.75 after:h-0.5 after:w-3.5 after:rounded-[1px] after:bg-current after:content-['']";
