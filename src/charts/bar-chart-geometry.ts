/**
 * Geometry of diagram 2 of the comparison (DESIGN.md sections 20 and 29): income above zero and expenses
 * below, per month, for every simulation grouped or for one alone. Scales come from `d3-scale`;
 * there is no rendering, so the layout is tested without a DOM (ADR-012).
 */

import { scaleLinear } from "d3-scale";

import type { BarPattern, BarSimulation } from "./bar-chart-types";
import { BAR_PATTERNS } from "./bar-chart-types";
import type { ChartMargin } from "./line-chart-geometry";
import { wholeMonths, type MonthWindow } from "./month-window";
import { placeMonthLabels, roundCoordinate, type TrajectoryGeometry } from "./trajectory-geometry";

export type BarFlow = "income" | "expenses";
const FLOWS: readonly BarFlow[] = ["income", "expenses"];

export interface BarGeometryInput {
  width: number;
  height: number;
  margin: ChartMargin;
  series: readonly Pick<BarSimulation, "income" | "expenses">[];
  /** Position of the simulation shown alone, or null for every simulation grouped. */
  shown: number | null;
  window: MonthWindow;
  minLabelGap: number;
}

export interface BarShape {
  position: number;
  month: number;
  flow: BarFlow;
  pattern: BarPattern;
  width: number;
  /** Rounded at the outer end, square on the zero line. */
  path: string;
}

/** The constant pace of a month, over the bar of the simulation shown. */
export interface BarTick {
  month: number;
  flow: BarFlow;
  x1: number;
  x2: number;
  y: number;
}

export interface BarGeometry {
  plot: TrajectoryGeometry["plot"];
  /** Width of one month: its bars are centred in it. */
  slot: number;
  /** Centre of every month of the range, inside the plot or not. */
  xs: number[];
  xTicks: TrajectoryGeometry["xTicks"];
  yTicks: TrajectoryGeometry["yTicks"];
  bars: BarShape[];
  ticks: BarTick[];
}

// One simulation: 60 % of the slot, from 3 to 14 px (owner, 29 Nov 2026).
const SINGLE_BAR = { ratio: 0.6, min: 3, max: 14 };
// Grouped (proposed): the bars of a month share 80 % of its slot, 1 px apart while each keeps
// 2 px, and none is wider than a single bar.
const GROUP = { ratio: 0.8, gap: 1, minWithGap: 2 };
const MAX_RADIUS = 5;
const TICK = { extra: 8, maxRatio: 0.95 };
// About four ticks on the 280 px plot, as diagram 1.
const Y_TICK_TARGET = 3;
// Domain of an axis with nothing but zeros, so that it still has a scale.
const FLAT_AXIS_MAX = 1;
// A non-solid bar has a 1 px outline drawn inside its width.
const OUTLINE_INSET = 0.5;

function barPath(x: number, width: number, zero: number, end: number): string {
  const r = Math.min(MAX_RADIUS, width / 2, Math.abs(zero - end));
  const inner = end < zero ? end + r : end - r;
  const p = roundCoordinate;
  return (
    `M${p(x)},${p(zero)}V${p(inner)}Q${p(x)},${p(end)} ${p(x + r)},${p(end)}` +
    `H${p(x + width - r)}Q${p(x + width)},${p(end)} ${p(x + width)},${p(inner)}V${p(zero)}Z`
  );
}

function barWidths(slot: number, shown: number | null, count: number) {
  if (shown !== null) {
    return {
      width: Math.min(SINGLE_BAR.max, Math.max(SINGLE_BAR.min, slot * SINGLE_BAR.ratio)),
      gap: 0,
    };
  }
  const inner = slot * GROUP.ratio;
  const withGap = (inner - GROUP.gap * (count - 1)) / count;
  const gap = withGap >= GROUP.minWithGap ? GROUP.gap : 0;
  return { width: Math.min(SINGLE_BAR.max, (inner - gap * (count - 1)) / count), gap };
}

export function buildBarGeometry(input: BarGeometryInput): BarGeometry {
  const { width, height, margin, series, shown, window } = input;
  const count = series[0]?.income.length ?? 0;
  const plot = {
    left: margin.left,
    // A chart with no room yet (a hidden container) draws an empty plot, never negative sizes.
    right: Math.max(margin.left, width - margin.right),
    top: margin.top,
    bottom: height - margin.bottom,
  };
  const slot = (plot.right - plot.left) / (window.last - window.first + 1);
  const xs = Array.from({ length: count }, (_, month) =>
    roundCoordinate(plot.left + slot * (month - window.first + 0.5)),
  );

  // Every simulation and every month set the axis, so it does not jump from one simulation shown to
  // another, nor when the months are zoomed (DESIGN.md section 29, "Zoom").
  const peak = Math.max(0, ...series.flatMap((entry) => [...entry.income, ...entry.expenses]));
  const high = peak === 0 ? FLAT_AXIS_MAX : peak;
  const yScale = scaleLinear()
    .domain([-high, high])
    .nice(Y_TICK_TARGET)
    .range([plot.bottom, plot.top]);
  const toY = (value: number) => roundCoordinate(yScale(value));
  const zero = toY(0);

  const drawn = shown === null ? series.map((_, position) => position) : [shown];
  const { width: barWidth, gap } = barWidths(slot, shown, drawn.length);
  const groupWidth = drawn.length * barWidth + (drawn.length - 1) * gap;
  const bars: BarShape[] = [];
  const ticks: BarTick[] = [];
  const tickWidth = Math.min(slot * TICK.maxRatio, barWidth + TICK.extra);
  const reference = shown === null || shown === 0 ? undefined : series[0];

  // Between two zooms, a month cut by an edge of the plot is drawn too: the chart clips it.
  for (let month = Math.floor(window.first); month <= Math.ceil(window.last); month += 1) {
    const centre = xs[month] ?? plot.left;
    drawn.forEach((position, rank) => {
      const entry = series[position];
      if (entry === undefined) return;
      const left = centre - groupWidth / 2 + rank * (barWidth + gap);
      for (const flow of FLOWS) {
        const value = entry[flow][month] ?? 0;
        if (value === 0) continue;
        const pattern: BarPattern =
          shown === null
            ? (BAR_PATTERNS[position] ?? "solid")
            : flow === "income"
              ? "solid"
              : "hatched";
        const inset = pattern === "solid" || barWidth <= 1 ? 0 : OUTLINE_INSET;
        const x = roundCoordinate(left + inset);
        const drawnWidth = roundCoordinate(barWidth - 2 * inset);
        const end = toY(flow === "income" ? value : -value);
        bars.push({
          position,
          month,
          flow,
          pattern,
          width: drawnWidth,
          path: barPath(x, drawnWidth, zero, end),
        });
      }
    });
    if (reference === undefined) continue;
    for (const flow of FLOWS) {
      const value = reference[flow][month] ?? 0;
      if (value === 0) continue;
      ticks.push({
        month,
        flow,
        x1: roundCoordinate(centre - tickWidth / 2),
        x2: roundCoordinate(centre + tickWidth / 2),
        y: toY(flow === "income" ? value : -value),
      });
    }
  }

  const visible = wholeMonths(window);
  const visibleXs = xs.slice(visible.first, visible.last + 1);
  const xTicks = placeMonthLabels(
    {
      categoryCount: visibleXs.length,
      // The rhythm of the labels is counted from today's month, the first of the range.
      todayIndex: -visible.first,
      minLabelGap: input.minLabelGap,
      todayLabelHalfWidth: 0,
      labelToday: true,
    },
    visibleXs,
    slot,
    // The first and last labels align on the centres of their bars, as the references.
    { ...plot, left: visibleXs[0] ?? plot.left, right: visibleXs.at(-1) ?? plot.right },
  ).map((tick) => ({ ...tick, index: tick.index + visible.first }));

  return {
    plot,
    slot: roundCoordinate(slot),
    xs,
    xTicks,
    yTicks: yScale
      .ticks(Y_TICK_TARGET)
      .filter(Number.isInteger)
      .map((value) => ({ value, y: toY(value) })),
    bars,
    ticks,
  };
}

/** The month whose slot holds a horizontal position in the plot, among the months shown. */
export function barMonthAt(geometry: BarGeometry, window: MonthWindow, x: number): number {
  const { first, last } = wholeMonths(window);
  if (geometry.slot <= 0) return first;
  const index = Math.floor(window.first + (x - geometry.plot.left) / geometry.slot);
  return Math.min(Math.max(index, first), last);
}
