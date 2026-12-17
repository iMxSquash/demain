import type { CategoryColor } from "../domain/category";
import { CATEGORY_COLOR_CLASS } from "./category-colors";

/** The 8 px dot of a category. Decorative: the category is always named next to it. */
export function CategoryDot({
  colorKey,
  className = "block",
}: {
  colorKey: CategoryColor;
  className?: string;
}) {
  return (
    <span
      className={`size-2 flex-none rounded-pill ${CATEGORY_COLOR_CLASS[colorKey]} ${className}`}
      aria-hidden="true"
    />
  );
}

/** The ring of what still has no category. Decorative too: the words "To categorize" go with it. */
export function HollowDot() {
  return (
    <span
      className="block size-2 flex-none rounded-pill border border-text-muted"
      aria-hidden="true"
    />
  );
}
