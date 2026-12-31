import { renderedElement } from "../../components/focus-after-removal";

/**
 * The heading of the day details, which takes the focus when they open. Its own module, so that
 * the line view can aim at it without loading the grid's client code.
 */
export const DAY_HEADING_SELECTOR = "[data-day-heading]";

/** The heading of the month, drawn by the controls and naming the section around them. */
export const MONTH_HEADING_ID = "calendar-month";

/** Where the focus goes when the row of a changed occurrence leaves the page (DESIGN section 6). */
const FOCUS_FALLBACK_SELECTORS = [DAY_HEADING_SELECTOR, "[data-focus-fallback]"];

/**
 * A server answer can take the row of an occurrence away (moved to another day, or settled and
 * listed through its transaction): the control that had the focus is gone and the focus would land
 * on the body. It goes to the nearest heading instead. Browser only.
 */
export function focusFallbackIfLost(): void {
  requestAnimationFrame(() => {
    const active = document.activeElement;
    if (active !== null && active !== document.body) return;
    for (const selector of FOCUS_FALLBACK_SELECTORS) {
      const target = renderedElement(selector);
      if (target !== undefined) {
        target.focus();
        return;
      }
    }
  });
}
