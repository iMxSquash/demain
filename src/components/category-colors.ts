import type { CategoryColor } from "../domain/category";

// One utility for each key of the closed set, written out so that Tailwind compiles it: the CSP
// forbids a `style` attribute, so the swatch cannot read the token through a variable.
export const CATEGORY_COLOR_CLASS: Record<CategoryColor, string> = {
  peach: "bg-cat-peach",
  blue: "bg-cat-blue",
  aqua: "bg-cat-aqua",
  rose: "bg-cat-rose",
  sand: "bg-cat-sand",
  sky: "bg-cat-sky",
  neutral: "bg-cat-neutral",
};

/** The same colours for an SVG shape. */
export const CATEGORY_FILL_CLASS: Record<CategoryColor, string> = {
  peach: "fill-cat-peach",
  blue: "fill-cat-blue",
  aqua: "fill-cat-aqua",
  rose: "fill-cat-rose",
  sand: "fill-cat-sand",
  sky: "fill-cat-sky",
  neutral: "fill-cat-neutral",
};
