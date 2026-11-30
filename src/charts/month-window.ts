/**
 * The months a comparison chart shows when it is zoomed on its month axis (DESIGN.md section 20,
 * "Zoom and pan"). Pure, so the zoom is tested without a DOM. A window is inclusive at both ends.
 */

export interface MonthWindow {
  first: number;
  last: number;
}

export type ZoomDirection = "in" | "out";

export const MIN_VISIBLE_MONTHS = 6;
// Each step shows this many times fewer or more months.
const ZOOM_FACTOR = 1.6;
const MIN_SPAN = MIN_VISIBLE_MONTHS - 1;

export function fullWindow(count: number): MonthWindow {
  return { first: 0, last: Math.max(0, count - 1) };
}

export function isZoomed(window: MonthWindow, count: number): boolean {
  return window.last - window.first < count - 1;
}

export function canZoomIn(window: MonthWindow): boolean {
  return window.last - window.first > MIN_SPAN;
}

// The same number of months, moved inside the range.
function clampWindow(first: number, span: number, count: number): MonthWindow {
  const start = Math.min(Math.max(0, first), Math.max(0, count - 1 - span));
  return { first: start, last: start + span };
}

/**
 * Zooms around `centre` (the month read, or the pointer), which keeps its place on the axis; the
 * middle of the window when there is none.
 */
export function zoomWindow(
  window: MonthWindow,
  count: number,
  direction: ZoomDirection,
  centre?: number,
): MonthWindow {
  const span = window.last - window.first;
  const factor = direction === "in" ? 1 / ZOOM_FACTOR : ZOOM_FACTOR;
  const nextSpan = Math.round(
    Math.min(count - 1, Math.max(Math.min(MIN_SPAN, span), span * factor)),
  );
  const middle = centre ?? (window.first + window.last) / 2;
  const first = Math.round(middle - ((middle - window.first) * nextSpan) / Math.max(1, span));
  return clampWindow(first, nextSpan, count);
}

export function panWindow(window: MonthWindow, count: number, months: number): MonthWindow {
  return clampWindow(window.first + months, window.last - window.first, count);
}

/** The window moved just enough for `index` to be in it, or the same window when it already is. */
export function showMonth(window: MonthWindow, index: number): MonthWindow {
  const span = window.last - window.first;
  if (index < window.first) return { first: index, last: index + span };
  if (index > window.last) return { first: index - span, last: index };
  return window;
}
