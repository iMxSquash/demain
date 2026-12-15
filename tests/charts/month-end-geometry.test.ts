import { describe, expect, it } from "vitest";

import {
  buildMonthEndGeometry,
  currentMonthIndex,
  HORIZONS,
  tooltipLeft,
  visibleMonthEnd,
  type MonthEndData,
} from "../../src/charts/month-end-geometry";
import { monthAt } from "../../src/charts/trajectory-geometry";

const HOME = { width: 1000, height: 340 };

/** `real` real months then `planned` planned ones, with the given values or a rising line. */
function dataOf(real: number, planned: number, checking?: number[], savings?: number[]) {
  const indexes = Array.from({ length: real + planned }, (_, index) => index);
  const entry = (id: "checking" | "savings", values: number[]) => ({
    id,
    label: id,
    tone: id === "checking" ? ("primary" as const) : ("secondary" as const),
    values,
    valueLabels: values.map((value) => `${id} ${value}`),
  });
  return {
    months: indexes.map((index) => ({
      key: `m${index}`,
      label: `month ${index}`,
      tickLabel: `${index}`,
    })),
    todayIndex: real - 1,
    series: [
      entry("checking", checking ?? indexes.map((index) => 100_000 + index * 1_000)),
      entry("savings", savings ?? indexes.map((index) => 900_000 + index * 5_000)),
    ],
  } satisfies MonthEndData;
}

const startOf = (path: string) => /^M([\d.-]+),([\d.-]+)/.exec(path)?.slice(1).map(Number);
const endOf = (path: string) => /([\d.-]+),([\d.-]+)$/.exec(path)?.slice(1).map(Number);

describe("visibleMonthEnd", () => {
  it.each(HORIZONS)("keeps the six last real months and %i planned ones", (horizon) => {
    const shown = visibleMonthEnd(dataOf(10, 12), horizon);

    expect(shown.months.map((month) => month.key)).toEqual(
      Array.from({ length: 6 + horizon }, (_, index) => `m${index + 4}`),
    );
    expect(shown.todayIndex).toBe(5);
    expect(shown.series[0]?.values).toHaveLength(6 + horizon);
    expect(shown.series[0]?.valueLabels[0]).toBe("checking 104000");
  });

  it("keeps every real month when there are fewer than six", () => {
    const shown = visibleMonthEnd(dataOf(2, 12), 3);

    expect(shown.months).toHaveLength(5);
    expect(shown.todayIndex).toBe(1);
  });
});

describe("currentMonthIndex", () => {
  it("is the first planned month, or the last real one without planned months", () => {
    expect(currentMonthIndex(dataOf(6, 3))).toBe(6);
    expect(currentMonthIndex(dataOf(6, 0))).toBe(5);
  });
});

describe("buildMonthEndGeometry", () => {
  it("fits the scale of each lane to its own values, without zero", () => {
    const data = dataOf(2, 1, [100_000, 120_000, 110_000], [900_000, 905_000, 910_000]);
    const { lanes } = buildMonthEndGeometry(data, HOME);

    const checking = lanes.checking.points.map((point) => point.y);
    const savings = lanes.savings.points.map((point) => point.y);
    // The middle value of each lane is halfway between its extremes: a scale with zero, or one
    // shared by the lanes, would squeeze them together.
    expect(checking[2]).toBeCloseTo(((checking[0] ?? 0) + (checking[1] ?? 0)) / 2, 1);
    expect(savings[1]).toBeCloseTo(((savings[0] ?? 0) + (savings[2] ?? 0)) / 2, 1);
    expect((checking[0] ?? 0) - (checking[1] ?? 0)).toBeGreaterThan(50);
    expect((savings[0] ?? 0) - (savings[2] ?? 0)).toBeGreaterThan(80);
    // Savings above its baseline, Checking between the two baselines.
    expect(Math.max(...savings)).toBeLessThan(lanes.savings.baseline);
    expect(Math.min(...checking)).toBeGreaterThan(lanes.savings.baseline);
    expect(Math.max(...checking)).toBeLessThan(lanes.checking.baseline);
  });

  it("draws equal values in the middle of their lane", () => {
    const { lanes } = buildMonthEndGeometry(dataOf(2, 1, [0, 0, 0], [5, 5, 5]), HOME);

    for (const lane of [lanes.checking, lanes.savings]) {
      expect(new Set(lane.points.map((point) => point.y)).size).toBe(1);
      expect(lane.realPath).not.toContain("NaN");
    }
  });

  it("starts the planned path on the last real point", () => {
    const { lanes } = buildMonthEndGeometry(
      dataOf(3, 3, [5, 1, 9, 3, 7, 2], [1, 2, 4, 8, 16, 32]),
      HOME,
    );

    for (const lane of [lanes.checking, lanes.savings]) {
      const last = lane.points[2]!;
      expect(endOf(lane.realPath)).toEqual([last.x, last.y]);
      expect(startOf(lane.plannedPath)).toEqual([last.x, last.y]);
      // A monotone curve, not straight segments.
      expect(lane.realPath).toContain("C");
      expect(lane.plannedPath).toContain("C");
    }
  });

  it.each(HORIZONS)("spaces the months evenly for a horizon of %i", (horizon) => {
    const { xs, left, right } = buildMonthEndGeometry(
      visibleMonthEnd(dataOf(6, 12), horizon),
      HOME,
    );

    expect(xs).toHaveLength(6 + horizon);
    expect(xs[0]).toBe(left);
    expect(xs.at(-1)).toBe(right);
    const gap = (right - left) / (5 + horizon);
    xs.slice(1).forEach((x, index) => expect(x - xs[index]!).toBeCloseTo(gap, 1));
  });

  it("puts the today rule halfway between the last real month and the current one", () => {
    const { xs, todayX } = buildMonthEndGeometry(dataOf(6, 6), HOME);

    expect(todayX).toBeCloseTo((xs[5]! + xs[6]!) / 2, 1);
  });

  it("labels one month in two under 480 px, every month from 480 px", () => {
    const data = dataOf(6, 3);

    expect(buildMonthEndGeometry(data, { width: 479, height: 240 }).labelIndexes).toEqual([
      0, 2, 4, 6, 8,
    ]);
    expect(buildMonthEndGeometry(data, { width: 480, height: 240 }).labelIndexes).toHaveLength(9);
  });

  it("drops more labels when 12 planned months leave no room for a name", () => {
    const { xs, labelIndexes } = buildMonthEndGeometry(dataOf(6, 12), { width: 303, height: 240 });

    for (let rank = 1; rank < labelIndexes.length; rank += 1)
      expect(xs[labelIndexes[rank]!]! - xs[labelIndexes[rank - 1]!]!).toBeGreaterThanOrEqual(40);
  });

  it("draws no today rule and no planned path without planned months", () => {
    const { todayX, lanes } = buildMonthEndGeometry(dataOf(6, 0), HOME);

    expect(todayX).toBeNull();
    expect(lanes.checking.plannedPath).toBe("");
    expect(lanes.checking.realPath).toContain("C");
  });

  it("starts the planned path on the only real month", () => {
    const { lanes } = buildMonthEndGeometry(dataOf(1, 3), HOME);

    expect(startOf(lanes.checking.plannedPath)).toEqual([
      lanes.checking.points[0]!.x,
      lanes.checking.points[0]!.y,
    ]);
  });

  it("stays finite for one month and before the element has a width", () => {
    for (const geometry of [
      buildMonthEndGeometry(dataOf(1, 0), HOME),
      buildMonthEndGeometry(dataOf(6, 6), { width: 0, height: 0 }),
    ])
      for (const point of [...geometry.lanes.checking.points, ...geometry.lanes.savings.points]) {
        expect(Number.isFinite(point.x)).toBe(true);
        expect(Number.isFinite(point.y)).toBe(true);
      }
  });

  it.each([200, 220, 240, 340])("leaves the Checking lane room to read at %i px", (height) => {
    const { lanes } = buildMonthEndGeometry(dataOf(6, 6), { width: 600, height });

    const ys = lanes.checking.points.map((point) => point.y);
    expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan(25);
  });

  it("finds the month under the pointer", () => {
    const geometry = buildMonthEndGeometry(dataOf(6, 6), HOME);

    expect(monthAt(geometry, geometry.xs[4]! + geometry.step * 0.4)).toBe(4);
    expect(monthAt(geometry, -50)).toBe(0);
    expect(monthAt(geometry, 5_000)).toBe(11);
  });
});

describe("tooltipLeft", () => {
  it("sits after the month, or before it when there is no room", () => {
    expect(tooltipLeft(100, 200, 1000)).toBe(112);
    expect(tooltipLeft(900, 200, 1000)).toBe(688);
  });

  it("stays inside a plot too narrow for either side", () => {
    expect(tooltipLeft(150, 200, 303)).toBe(0);
  });
});
