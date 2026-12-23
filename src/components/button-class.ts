// The button classes of DESIGN.md section 25, "Buttons". A plain module, not a client one, so a
// server component can draw a link or a label as a button (`Button` itself is client code).

/** `icon` is the secondary button with only an icon: give it an sr-only name and a `data-tip`. */
export type ButtonVariant = "primary" | "secondary" | "icon" | "link" | "destructive";

// The transparent border keeps the disabled `border-glass` from moving the label. The press is
// `motion-press` (transform only); the focus ring is the global one.
const BASE_CLASS =
  "inline-flex min-h-11 min-w-11 items-center justify-center gap-2 border border-transparent text-body whitespace-nowrap motion-press disabled:cursor-not-allowed";
// Disabled is transparent with a border, never opacity: opacity cannot be measured (section 8).
const FILLED_CLASS =
  "rounded-pill px-5 font-medium disabled:border-border-glass disabled:bg-transparent disabled:text-text-muted";

// `not-disabled:`, not `enabled:`: a link or a label is never `:enabled`, and must still hover.
// `not-aria-disabled:` keeps a pending button (aria-disabled, still focusable) from hovering.
const VARIANT_CLASS: Record<ButtonVariant, string> = {
  primary: `${FILLED_CLASS} bg-primary text-on-primary not-disabled:not-aria-disabled:hover-fine:bg-primary-hover`,
  secondary: `${FILLED_CLASS} bg-control text-text not-disabled:not-aria-disabled:hover-fine:bg-control-fill-hover`,
  icon: "size-11 flex-none rounded-pill bg-control text-text disabled:border-border-glass disabled:bg-transparent disabled:text-text-muted not-disabled:not-aria-disabled:hover-fine:bg-control-fill-hover",
  destructive: `${FILLED_CLASS} bg-danger text-on-danger not-disabled:not-aria-disabled:hover-fine:bg-danger-hover`,
  link: "rounded-[4px] px-0.5 font-regular text-text underline decoration-1 underline-offset-4 not-disabled:not-aria-disabled:hover-fine:decoration-2 disabled:text-text-muted disabled:decoration-border-glass",
};

/** A button refused for now: the look of a disabled one, over the fill of its variant. */
export const BLOCKED_CLASS =
  "aria-disabled:cursor-not-allowed aria-disabled:border-border-glass aria-disabled:bg-transparent aria-disabled:text-text-muted";

/** Lets a long label wrap on centred lines in a container under 520 px (DESIGN.md section 28). */
export const WRAPPING_LABEL_CLASS =
  "@max-[520px]:py-3 @max-[520px]:text-center @max-[520px]:leading-5 @max-[520px]:whitespace-normal";

/** The classes of a variant, for an element that looks like a button but is not one (a link, a label). */
export function buttonClass(variant: ButtonVariant): string {
  return `${BASE_CLASS} ${VARIANT_CLASS[variant]}`;
}

/** A link whose label can be long: it wraps instead of leaving its card. */
export const WRAPPING_LINK_CLASS = `${buttonClass("link")} whitespace-normal!`;
