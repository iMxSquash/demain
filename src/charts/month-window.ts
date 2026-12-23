/**
 * The months a comparison chart shows when it is zoomed on its month axis (DESIGN.md sections 20,
 * "Zoom and pan", and 29, "Charts"). Pure, so the zoom is tested without a DOM. A window is
 * inclusive at both ends.
 */

export interface MonthWindow {
  first: number;
  last: number;
}

export type ZoomDirection = "in" | "out";

const MIN_VISIBLE_MONTHS = 6;
// Each step of a pinch shows this many times fewer or more months.
const ZOOM_FACTOR = 1.6;
// Each step of a button or a key removes or adds this many months.
const ZOOM_STEP = 4;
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
 * `span` intervals around `centre` (the month read, or the pointer), which keeps its place on the
 * axis; the middle of the window when there is none.
 */
function resizeWindow(
  window: MonthWindow,
  count: number,
  wantedSpan: number,
  centre?: number,
): MonthWindow {
  const span = window.last - window.first;
  const nextSpan = Math.round(Math.min(count - 1, Math.max(Math.min(MIN_SPAN, span), wantedSpan)));
  const middle = centre ?? (window.first + window.last) / 2;
  const first = Math.round(middle - ((middle - window.first) * nextSpan) / Math.max(1, span));
  return clampWindow(first, nextSpan, count);
}

/** One step of a pinch: 1.6 times fewer or more months around `centre`. */
export function zoomWindow(
  window: MonthWindow,
  count: number,
  direction: ZoomDirection,
  centre?: number,
): MonthWindow {
  const factor = direction === "in" ? 1 / ZOOM_FACTOR : ZOOM_FACTOR;
  return resizeWindow(window, count, (window.last - window.first) * factor, centre);
}

/** One step of a zoom button or key: 4 months fewer or more around `centre`. */
export function stepWindow(
  window: MonthWindow,
  count: number,
  direction: ZoomDirection,
  centre?: number,
): MonthWindow {
  const change = direction === "in" ? -ZOOM_STEP : ZOOM_STEP;
  return resizeWindow(window, count, window.last - window.first + change, centre);
}

/** The window on the way from one to another, at `progress` from 0 to 1: its ends are not whole. */
export function blendWindow(from: MonthWindow, to: MonthWindow, progress: number): MonthWindow {
  const blend = (a: number, b: number) => a + (b - a) * progress;
  return { first: blend(from.first, to.first), last: blend(from.last, to.last) };
}

/** The first and last whole months of a window whose ends may fall between two months. */
export function wholeMonths(window: MonthWindow): MonthWindow {
  return { first: Math.ceil(window.first), last: Math.floor(window.last) };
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
