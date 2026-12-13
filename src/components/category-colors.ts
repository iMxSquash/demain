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
