/**
 * Geometry of the trajectory chart: month-end balances, real up to today and
 * planned after it. Scales and paths come from `d3-scale` and `d3-shape`; there
 * is no rendering, so the layout is tested without a DOM. See ADR-012 and
 * DOMAIN, "The real chart".
 */

import { scaleLinear } from "d3-scale";
import { curveMonotoneX, line } from "d3-shape";

import type { ChartMargin, ChartPoint } from "./line-chart-geometry";
import { wholeMonths, type MonthWindow } from "./month-window";

/** Where a month stands against today. */
export type MonthKind = "real" | "today" | "planned";

export type LabelAnchor = "start" | "middle" | "end";

export interface TrajectoryGeometryInput {
  /** Real pixel width of the plot, so text keeps its size at every width. */
  width: number;
  height: number;
  margin: ChartMargin;
  categoryCount: number;
  /** Index of the current month: real up to it, planned after it. */
  todayIndex: number;
  /** One month-end value per category, in minor units. */
  series: readonly { id: string; values: readonly number[] }[];
  /** Room a month label needs, its own width plus the space around it. */
  minLabelGap: number;
  /** Half the width of the Today pill, which no month label may touch. */
  todayLabelHalfWidth: number;
}

export interface TrajectoryPoint extends ChartPoint {
  kind: MonthKind;
}

export interface TrajectorySeriesGeometry {
  id: string;
  points: TrajectoryPoint[];
  realPath: string;
  plannedPath: string;
}

export interface TrajectoryGeometry {
  xs: number[];
  /** Distance between two months. */
  step: number;
  /** Month labels under the axis, anchored so that they stay inside the plot. */
  xTicks: { index: number; x: number; anchor: LabelAnchor }[];
  yTicks: { value: number; y: number }[];
  plot: { left: number; right: number; top: number; bottom: number };
  series: TrajectorySeriesGeometry[];
}

// The first and last points sit this far inside the plot, so a marker is never
// cut by its edge.
const INNER_PADDING = 8;
const Y_TICK_TARGET = 4;
// Domain of an axis with nothing but zeros, so that it still has a scale.
const FLAT_AXIS_MAX = 1;
const COORDINATE_DIGITS = 2;

export function roundCoordinate(value: number): number {
  const factor = 10 ** COORDINATE_DIGITS;
  return Math.round(value * factor) / factor;
}

// Zero is always on the axis: a balance read from another baseline misleads,
// and how far a balance stays from zero is what a budget is checked for.
function valueExtent(values: readonly number[]): [number, number] {
  const low = Math.min(0, ...values);
  const high = Math.max(0, ...values);
  return low === high ? [0, FLAT_AXIS_MAX] : [low, high];
}

export function monthKind(index: number, todayIndex: number): MonthKind {
  if (index < todayIndex) return "real";
  return index === todayIndex ? "today" : "planned";
}

interface Span {
  from: number;
  to: number;
}

function overlaps(a: Span, b: Span): boolean {
  return a.from < b.to && b.from < a.to;
}

// The last month of the horizon is labeled first, then the first month, then
// months counted from today outwards at a steady rhythm. A label is kept only
// if the span it really covers, once anchored, clears the Today pill and the
// labels already placed. The first and last labels align on the plot edges. Today's month is
// left to the Today pill, unless `labelToday` (a chart without the pill).
export function placeMonthLabels(
  input: Pick<
    TrajectoryGeometryInput,
    "categoryCount" | "todayIndex" | "minLabelGap" | "todayLabelHalfWidth"
  > & { labelToday?: boolean },
  xs: readonly number[],
  step: number,
  plot: TrajectoryGeometry["plot"],
): TrajectoryGeometry["xTicks"] {
  const { categoryCount, todayIndex, minLabelGap } = input;
  const lastIndex = categoryCount - 1;
  const todayX = xs[todayIndex] ?? plot.left;
  const pill = { from: todayX - input.todayLabelHalfWidth, to: todayX + input.todayLabelHalfWidth };
  const every = Math.max(1, Math.ceil(minLabelGap / step));
  const rhythm = xs
    .map((_, index) => index)
    .filter((index) => Math.abs(index - todayIndex) % every === 0);

  const placed: { index: number; x: number; anchor: LabelAnchor; span: Span }[] = [];
  for (const index of [lastIndex, 0, ...rhythm]) {
    if (
      (index === todayIndex && input.labelToday !== true) ||
      placed.some((label) => label.index === index)
    )
      continue;
    const anchor: LabelAnchor = index === 0 ? "start" : index === lastIndex ? "end" : "middle";
    const x =
      anchor === "start" ? plot.left : anchor === "end" ? plot.right : (xs[index] ?? plot.left);
    const from = anchor === "start" ? x : anchor === "end" ? x - minLabelGap : x - minLabelGap / 2;
    const span = { from, to: from + minLabelGap };
    const isUnderPill = input.labelToday !== true && overlaps(span, pill);
    if (isUnderPill || placed.some((label) => overlaps(span, label.span))) continue;
    placed.push({ index, x, anchor, span });
  }
  return placed
    .sort((a, b) => a.index - b.index)
    .map(({ index, x, anchor }) => ({ index, x, anchor }));
}

export function buildTrajectoryGeometry(input: TrajectoryGeometryInput): TrajectoryGeometry {
  const { width, height, margin, categoryCount, todayIndex } = input;
  const plot = {
    left: margin.left,
    right: width - margin.right,
    top: margin.top,
    bottom: height - margin.bottom,
  };
  const first = plot.left + INNER_PADDING;
  const last = plot.right - INNER_PADDING;
  const step = categoryCount > 1 ? (last - first) / (categoryCount - 1) : 0;
  const xs = Array.from({ length: categoryCount }, (_, index) =>
    roundCoordinate(categoryCount > 1 ? first + index * step : (first + last) / 2),
  );

  const yScale = scaleLinear()
    .domain(valueExtent(input.series.flatMap((entry) => entry.values)))
    .nice(Y_TICK_TARGET)
    .range([plot.bottom, plot.top]);
  const toY = (value: number) => roundCoordinate(yScale(value));
  const toPath = line<ChartPoint>()
    .x((point) => point.x)
    .y((point) => point.y);

  return {
    xs,
    step: roundCoordinate(step),
    xTicks: placeMonthLabels(input, xs, step, plot),
    // Amounts are integers in minor units: a fractional tick has no meaning.
    yTicks: yScale
      .ticks(Y_TICK_TARGET)
      .filter(Number.isInteger)
      .map((value) => ({ value, y: toY(value) })),
    plot,
    series: input.series.map((entry) => {
      const points = entry.values.map((value, index) => ({
        x: xs[index] ?? first,
        y: toY(value),
        kind: monthKind(index, todayIndex),
      }));
      return {
        id: entry.id,
        points,
        realPath: toPath(points.slice(0, todayIndex + 1)) ?? "",
        // The planned part starts on today, so the two parts join.
        plannedPath: todayIndex < points.length - 1 ? (toPath(points.slice(todayIndex)) ?? "") : "",
      };
    }),
  };
}

/** The month nearest to a horizontal position in the plot, for the pointer. */
export function monthAt(geometry: Pick<TrajectoryGeometry, "xs" | "step">, x: number): number {
  const lastIndex = geometry.xs.length - 1;
  if (geometry.step === 0) return 0;
  const index = Math.round((x - (geometry.xs[0] ?? 0)) / geometry.step);
  return Math.min(Math.max(index, 0), lastIndex);
}

/* ---- Comparison of simulations (DESIGN.md sections 20 and 29, diagram 1) ---- */

export interface SimulationGeometryInput {
  width: number;
  height: number;
  margin: ChartMargin;
  /** Index of today's month: the real months come before it, the simulations start on it. */
  todayIndex: number;
  /** Real month-end values, one per month before today. */
  real: readonly number[];
  /** One list per simulation, from today's month to the last month. */
  simulations: readonly (readonly number[])[];
  /** The months shown: they fill the plot, the others lie outside it. Between two zooms its ends
   * fall between two months. */
  window: MonthWindow;
  minLabelGap: number;
  todayLabelHalfWidth: number;
  /** The Today pill is off the month axis, so today's month is labelled like the others. */
  labelToday?: boolean;
  /** The vertical axis fits every month, not only those shown: a zoom never moves the curves. */
  fitsEveryMonth?: boolean;
}

export interface SimulationLineGeometry {
  /** One point per month of the range, the real months shared by every line. */
  points: ChartPoint[];
  /** From today to the last month. */
  path: string;
}

export interface SimulationGeometry {
  /** Horizontal position of every month of the range, inside the plot or not. */
  xs: number[];
  step: number;
  todayX: number;
  plot: TrajectoryGeometry["plot"];
  xTicks: TrajectoryGeometry["xTicks"];
  yTicks: TrajectoryGeometry["yTicks"];
  /** The real months, from the first one to today, drawn once. */
  realPath: string;
  lines: SimulationLineGeometry[];
  /** The simulated zone with a lead-in: from `from` to `to`, over 64 px before today when `faded`. */
  blur: { from: number; to: number; faded: boolean } | null;
}

/** Width of the lead-in of the simulated zone before the Today rule. */
const BLUR_FADE = 64;
// d3 picks a step of 1, 2 or 5 per power of ten for this many intervals: about four ticks with
// the plot of 280 px, the axis of the references (a step of 5K over -4K to 6.5K, not 2K).
const SIMULATION_Y_TICK_TARGET = 3;
const REST_MARKER_EVERY = 6;
const END_LABEL_GAP = 16;

const toCurve = line<ChartPoint>()
  .x((point) => point.x)
  .y((point) => point.y)
  .curve(curveMonotoneX)
  .digits(COORDINATE_DIGITS);

// The commands of a path from `toCurve`: a move, then one curve or line per segment.
// A monotone curve takes the tangent of a point from the months on both sides, so every segment
// of the whole line is the same whatever is drawn around it: the real line and each simulation
// are cut from one curve at today and join there with one tangent. The simulation restarts with
// a move on today, so its dashes start there.
function commandsOf(points: readonly ChartPoint[]): string[] {
  if (points.length < 2) return [];
  return toCurve(points as ChartPoint[])?.match(/[MLC][^MLC]*/g) ?? [];
}

/** One curve cut at `index`: the months up to it, then the rest, which starts again on it. */
export function splitCurve(
  points: readonly ChartPoint[],
  index: number,
): { before: string; after: string } {
  const commands = commandsOf(points);
  const cut = points[index];
  const after = commands.slice(index + 1);
  return {
    before: index === 0 ? "" : commands.slice(0, index + 1).join(""),
    after: cut === undefined || after.length === 0 ? "" : `M${cut.x},${cut.y}${after.join("")}`,
  };
}

const TOOLTIP_GAP = 12;

/**
 * Left edge of a tooltip beside the month that spans `from` to `to`: after it, before it when there
 * is no room, always inside `width`.
 */
export function tooltipLeft(
  { from, to }: { from: number; to: number },
  tooltipWidth: number,
  width: number,
): number {
  const after = to + TOOLTIP_GAP;
  return Math.max(0, after + tooltipWidth > width ? from - TOOLTIP_GAP - tooltipWidth : after);
}

function valueAt(input: SimulationGeometryInput, line: readonly number[], month: number): number {
  return month < input.todayIndex
    ? (input.real[month] ?? 0)
    : (line[month - input.todayIndex] ?? 0);
}

export function buildSimulationGeometry(input: SimulationGeometryInput): SimulationGeometry {
  const { width, height, margin, todayIndex, window } = input;
  const count = todayIndex + (input.simulations[0]?.length ?? 0);
  const plot = {
    left: margin.left,
    right: width - margin.right,
    top: margin.top,
    bottom: height - margin.bottom,
  };
  const span = window.last - window.first;
  const step = span > 0 ? (plot.right - plot.left) / span : 0;
  const toX = (month: number) =>
    roundCoordinate(
      span > 0 ? plot.left + (month - window.first) * step : (plot.left + plot.right) / 2,
    );
  const xs = Array.from({ length: count }, (_, month) => toX(month));

  const visible = wholeMonths(window);
  const fitted = input.fitsEveryMonth === true ? { first: 0, last: count - 1 } : visible;
  const shown: number[] = [];
  for (let month = fitted.first; month <= fitted.last; month += 1) {
    // A real month is the same in every line: counted once.
    const lines = month < todayIndex ? input.simulations.slice(0, 1) : input.simulations;
    for (const values of lines) shown.push(valueAt(input, values, month));
  }
  const yScale = scaleLinear()
    .domain(valueExtent(shown))
    .nice(SIMULATION_Y_TICK_TARGET)
    .range([plot.bottom, plot.top]);
  const toY = (value: number) => roundCoordinate(yScale(value));

  const curves = input.simulations.map((values) => {
    const points = xs.map((x, month) => ({ x, y: toY(valueAt(input, values, month)) }));
    return { points, ...splitCurve(points, todayIndex) };
  });
  const lines = curves.map(({ points, after }) => ({ points, path: after }));
  // The real line is the part of the first simulation, the reference, up to today.
  const realPath = curves[0]?.before ?? "";

  const todayX = toX(todayIndex);
  const blurFrom = Math.min(Math.max(todayX - BLUR_FADE, plot.left), plot.right);
  const visibleXs = xs.slice(visible.first, visible.last + 1);
  const todayShown = todayIndex >= window.first && todayIndex <= window.last;
  const xTicks = placeMonthLabels(
    {
      categoryCount: visibleXs.length,
      todayIndex: todayIndex - visible.first,
      minLabelGap: input.minLabelGap,
      todayLabelHalfWidth: todayShown ? input.todayLabelHalfWidth : 0,
      ...(input.labelToday === undefined ? {} : { labelToday: input.labelToday }),
    },
    visibleXs,
    step,
    plot,
  ).map((tick) => ({ ...tick, index: tick.index + visible.first }));

  return {
    xs,
    step: roundCoordinate(step),
    todayX,
    plot,
    xTicks,
    yTicks: yScale
      .ticks(SIMULATION_Y_TICK_TARGET)
      .filter(Number.isInteger)
      .map((value) => ({ value, y: toY(value) })),
    realPath,
    lines,
    blur:
      plot.right - blurFrom > 1
        ? { from: blurFrom, to: plot.right, faded: todayX - BLUR_FADE > plot.left }
        : null,
  };
}

/**
 * Months of the round markers drawn at rest on the line at `position` (0 to 3): every 6 months
 * from today, shifted one month per position so that lines that meet still show each shape, and
 * the last month. Only the months shown.
 */
export function restMarkerMonths(
  todayIndex: number,
  lastIndex: number,
  position: number,
  window: MonthWindow,
): number[] {
  const months: number[] = [];
  for (
    let month = todayIndex + REST_MARKER_EVERY + position;
    month < lastIndex;
    month += REST_MARKER_EVERY
  ) {
    if (month >= window.first && month <= window.last) months.push(month);
  }
  if (window.last === lastIndex) months.push(lastIndex);
  return months;
}

/**
 * Vertical positions of the names at the end of the lines, in the order given: centred on their
 * line, pushed 16 px apart at least, and moved up together when the lowest would pass `bottom`.
 */
export function placeEndLabels(ys: readonly number[], bottom: number): number[] {
  const order = ys.map((y, index) => ({ y, index })).sort((a, b) => a.y - b.y);
  for (let rank = 1; rank < order.length; rank += 1) {
    const previous = order[rank - 1];
    const current = order[rank];
    if (previous !== undefined && current !== undefined && current.y - previous.y < END_LABEL_GAP)
      current.y = previous.y + END_LABEL_GAP;
  }
  const overflow = Math.max(0, (order.at(-1)?.y ?? 0) - bottom);
  const placed = new Array<number>(ys.length);
  for (const item of order) placed[item.index] = item.y - overflow;
  return placed;
}

/** The height of a line at the right end of the months shown, between two months during a zoom. */
export function endOfLine(points: readonly ChartPoint[], window: MonthWindow): number {
  const before = points[Math.floor(window.last)]?.y ?? 0;
  const after = points[Math.ceil(window.last)]?.y ?? before;
  return before + (after - before) * (window.last % 1);
}

/** The month nearest to a horizontal position in the plot, among the months shown, for the pointer. */
export function simulationMonthAt(
  geometry: SimulationGeometry,
  window: MonthWindow,
  x: number,
): number {
  const { first, last } = wholeMonths(window);
  if (geometry.step === 0) return first;
  const index = Math.round(window.first + (x - geometry.plot.left) / geometry.step);
  return Math.min(Math.max(index, first), last);
}
