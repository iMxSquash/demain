/**
 * Geometry of the month-end chart (DESIGN.md section 22, "The month-end chart"): two lanes that
 * share the month axis, Savings on top and Checking below. Pure, so the layout is tested without
 * a DOM. See ADR-012.
 */

import { scaleLinear } from "d3-scale";

import type { ChartPoint } from "./line-chart-geometry";
import { commandsOf, roundCoordinate } from "./trajectory-geometry";
import type { TrajectoryMonth, TrajectorySeries } from "./trajectory-types";

export const HORIZONS = [3, 6, 12] as const;
export type Horizon = (typeof HORIZONS)[number];
export const DEFAULT_HORIZON: Horizon = 6;

const REAL_MONTHS_SHOWN = 6;

export type MonthEndLane = "savings" | "checking";

export interface MonthEndData {
  /** The real months, then every planned month the server read. */
  months: TrajectoryMonth[];
  /** Index of the last real month: the current month comes right after it. */
  todayIndex: number;
  series: (Omit<TrajectorySeries, "id"> & { id: MonthEndLane })[];
}

/** The last real months and the planned months of the horizon: what the plot and the table show. */
export function visibleMonthEnd(data: MonthEndData, horizon: Horizon): MonthEndData {
  const start = Math.max(0, data.todayIndex + 1 - REAL_MONTHS_SHOWN);
  const end = data.todayIndex + 1 + horizon;
  return {
    months: data.months.slice(start, end),
    todayIndex: data.todayIndex - start,
    series: data.series.map((entry) => ({
      ...entry,
      values: entry.values.slice(start, end),
      valueLabels: entry.valueLabels.slice(start, end),
    })),
  };
}

/** The current month, or the last real one when nothing is planned. */
export function currentMonthIndex(data: MonthEndData): number {
  return Math.min(data.todayIndex + 1, data.months.length - 1);
}

export interface LaneGeometry {
  points: ChartPoint[];
  realPath: string;
  /** Starts on the last real point, so the two parts join. */
  plannedPath: string;
  /** Vertical position of the line under the lane. */
  baseline: number;
  /** Baseline of the text that names the lane. */
  nameY: number;
}

export interface MonthEndGeometry {
  left: number;
  right: number;
  xs: number[];
  /** Distance between two months. */
  step: number;
  /** Null when no month is planned: there is no current month to draw the rule before. */
  todayX: number | null;
  /** Indexes of the months that carry a label. */
  labelIndexes: number[];
  lanes: Record<MonthEndLane, LaneGeometry>;
}

// Measures of the approved mockup (design-system-preview/redesign/b-brume.html).
const NARROW_EDGES_WIDTH = 500;
const EDGES = { wide: { left: 44, right: 24 }, narrow: { left: 18, right: 16 } };
const AXIS_HEIGHT = 38;
const LANES_TOP_RATIO = 0.11;
const LANES_SPLIT_RATIO = 0.57;
const SAVINGS_NAME_OFFSET = 14;
const SAVINGS_PLOT_OFFSET = 20;
const SAVINGS_PLOT_GAP = 14;
const CHECKING_NAME_OFFSET = 32;
const CHECKING_PLOT_OFFSET = 36;
// The mockup leaves the Checking curve 12 px on a plot of 200 px, which reads as a flat line.
const MIN_CHECKING_PLOT = 36;

const THIN_LABELS_WIDTH = 480;
// Room a month name needs, so that 12 planned months never print names over each other.
const MIN_LABEL_GAP = 40;

const SCALE_PADDING = 0.08;

// Fitted to the values, without zero (DESIGN.md section 22): the chart shows the shape, the
// values are read in the tooltip and the table.
function laneScale(values: readonly number[], top: number, bottom: number) {
  const low = Math.min(...values);
  const high = Math.max(...values);
  // Equal values sit in the middle of their lane.
  const padding = (high - low) * SCALE_PADDING || 1;
  return scaleLinear()
    .domain([low - padding, high + padding])
    .range([bottom, top]);
}

export function buildMonthEndGeometry(
  data: MonthEndData,
  { width, height }: { width: number; height: number },
): MonthEndGeometry {
  const { todayIndex } = data;
  const count = data.months.length;
  const edges = width < NARROW_EDGES_WIDTH ? EDGES.narrow : EDGES.wide;
  const left = edges.left;
  // Never left of the first month, even before the element has a width.
  const right = Math.max(left, width - edges.right);
  const step = count > 1 ? (right - left) / (count - 1) : 0;
  const xs = data.months.map((_, index) => roundCoordinate(left + index * step));

  const top = Math.round(height * LANES_TOP_RATIO);
  const checkingBaseline = height - AXIS_HEIGHT;
  const savingsBaseline = Math.min(
    Math.round(height * LANES_SPLIT_RATIO),
    checkingBaseline - CHECKING_PLOT_OFFSET - MIN_CHECKING_PLOT,
  );

  function lane(
    id: MonthEndLane,
    frame: { top: number; bottom: number; baseline: number; nameY: number },
  ): LaneGeometry {
    const values = data.series.find((entry) => entry.id === id)?.values ?? [];
    const scale = laneScale(values, frame.top, frame.bottom);
    const points = values.map((value, index) => ({
      x: xs[index] ?? left,
      y: roundCoordinate(scale(value)),
    }));
    // One curve cut on the last real month: both parts share its tangent there.
    const commands = commandsOf(points);
    const last = points[todayIndex];
    const planned = commands.slice(todayIndex + 1);
    return {
      points,
      realPath: commands.slice(0, todayIndex + 1).join(""),
      plannedPath:
        last === undefined || planned.length === 0 ? "" : `M${last.x},${last.y}${planned.join("")}`,
      baseline: frame.baseline,
      nameY: frame.nameY,
    };
  }

  const labelEvery = Math.max(
    width < THIN_LABELS_WIDTH ? 2 : 1,
    step > 0 ? Math.ceil(MIN_LABEL_GAP / step) : 1,
  );

  return {
    left,
    right,
    xs,
    step,
    todayX: todayIndex < count - 1 ? roundCoordinate(left + (todayIndex + 0.5) * step) : null,
    labelIndexes: xs.map((_, index) => index).filter((index) => index % labelEvery === 0),
    lanes: {
      savings: lane("savings", {
        top: top + SAVINGS_PLOT_OFFSET,
        bottom: savingsBaseline - SAVINGS_PLOT_GAP,
        baseline: savingsBaseline,
        nameY: top + SAVINGS_NAME_OFFSET,
      }),
      checking: lane("checking", {
        top: savingsBaseline + CHECKING_PLOT_OFFSET,
        bottom: checkingBaseline,
        baseline: checkingBaseline,
        nameY: savingsBaseline + CHECKING_NAME_OFFSET,
      }),
    },
  };
}

const TOOLTIP_GAP = 12;

/** Left edge of the tooltip: after the month read, before it when there is no room, always inside. */
export function tooltipLeft(x: number, tooltipWidth: number, width: number): number {
  const after = x + TOOLTIP_GAP;
  if (after + tooltipWidth <= width) return after;
  return Math.max(0, x - TOOLTIP_GAP - tooltipWidth);
}
