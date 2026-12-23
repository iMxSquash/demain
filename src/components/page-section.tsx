import type { ReactNode, Ref } from "react";

import { SURFACE_CARD_CLASS } from "./card-class";
import { INTRO_CLASS } from "./page-header";

/** The introduction of a card, closer to its heading than the 20 px between the blocks of the card. */
export const CARD_INTRO_CLASS = `-mt-3 ${INTRO_CLASS}`;

/**
 * A titled section of a page. The heading never depends on the data, so a page can show it at once
 * and let `Suspense` hold only what is loading; the loading fallback and the loaded content both
 * sit in this same section, so the layout is the same before and after.
 * The space between sections is the gap of `Page`.
 */
export function PageSection({
  id,
  heading,
  badge,
  control,
  takesFocus = false,
  headingRef,
  card = false,
  children,
}: {
  id: string;
  heading: string;
  /** Right after the heading, such as a `CountBadge`. */
  badge?: ReactNode;
  /** At the far end of the heading row, or under the heading when it does not fit beside it. */
  control?: ReactNode;
  /** The heading receives the focus when the control that had it leaves the page. */
  takesFocus?: boolean;
  /** The same, for a client component that moves the focus itself. */
  headingRef?: Ref<HTMLHeadingElement>;
  /**
   * The `surface` card of DESIGN.md section 25. A page turns it on when it moves to the inner page
   * template: the others still put their own cards in the section. A `DataTable` inside drops its card.
   */
  card?: boolean;
  children: ReactNode;
}) {
  const isFocusable = takesFocus || headingRef !== undefined;

  return (
    <section
      aria-labelledby={id}
      data-card={card ? "" : undefined}
      className={`flex min-w-0 flex-col gap-5 ${card ? `skeleton-card ${SURFACE_CARD_CLASS}` : ""}`}
    >
      <div
        className={`flex items-center gap-3 ${control === undefined ? "" : "flex-wrap justify-between"}`}
      >
        <h2
          id={id}
          ref={headingRef}
          tabIndex={isFocusable ? -1 : undefined}
          className={isFocusable ? "text-title outline-none" : "text-title"}
        >
          {heading}
        </h2>
        {badge}
        {control}
      </div>
      {children}
    </section>
  );
}
