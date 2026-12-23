import { describe, expect, it } from "vitest";

import { barMonthAt, buildBarGeometry } from "../../src/charts/bar-chart-geometry";
import {
  blendWindow,
  fullWindow,
  stepWindow,
  wholeMonths,
  type MonthWindow,
} from "../../src/charts/month-window";
import {
  buildSimulationGeometry,
  endOfLine,
  simulationMonthAt,
} from "../../src/charts/trajectory-geometry";

// DESIGN.md section 29, "Zoom". 18 months: 5 real ones, today, then 12 simulated.
const COUNT = 18;
const TODAY = 5;
const FRAME = { width: 960, height: 300, margin: { top: 28, right: 168, bottom: 36, left: 52 } };
const months = (window: MonthWindow) => window.last - window.first + 1;

describe("stepWindow", () => {
  it("removes 4 months around the month read, which keeps its place", () => {
    expect(stepWindow(fullWindow(COUNT), COUNT, "in", 0)).toEqual({ first: 0, last: 13 });
    expect(stepWindow(fullWindow(COUNT), COUNT, "in", 17)).toEqual({ first: 4, last: 17 });
  });

  it("zooms around the middle when no month is read", () => {
    expect(stepWindow(fullWindow(COUNT), COUNT, "in")).toEqual({ first: 2, last: 15 });
  });

  it("stops at 6 months, then adds 4 up to every month", () => {
    let window = fullWindow(COUNT);
    const shown = [];
    for (let step = 0; step < 4; step += 1) {
      window = stepWindow(window, COUNT, "in", TODAY);
      shown.push(months(window));
    }
    expect(shown).toEqual([14, 10, 6, 6]);

    for (let step = 0; step < 4; step += 1) window = stepWindow(window, COUNT, "out", TODAY);
    expect(window).toEqual(fullWindow(COUNT));
  });

  it("keeps every month of a range shorter than 6 months", () => {
    expect(stepWindow(fullWindow(4), 4, "in")).toEqual(fullWindow(4));
  });
});

describe("a zoom on its way", () => {
  const between = blendWindow({ first: 0, last: 17 }, { first: 2, last: 15 }, 0.25);

  it("shows the months between the two views", () => {
    expect(between).toEqual({ first: 0.5, last: 16.5 });
    expect(wholeMonths(between)).toEqual({ first: 1, last: 16 });
  });

  const simulation = Array.from({ length: COUNT - TODAY }, (_, index) => 2_000 + index * 100);
  const input = {
    ...FRAME,
    todayIndex: TODAY,
    real: [1_000, 1_200, 1_400, 1_600, 1_800],
    simulations: [simulation],
    minLabelGap: 52,
    todayLabelHalfWidth: 0,
    labelToday: true,
    fitsEveryMonth: true,
  };

  it("draws a chart whose ends fall between two months", () => {
    const geometry = buildSimulationGeometry({ ...input, window: between });

    expect(geometry.xs[0]).toBeLessThan(geometry.plot.left);
    expect(geometry.xs[1]).toBeGreaterThan(geometry.plot.left);
    expect(geometry.xTicks.every((tick) => tick.index >= 1 && tick.index <= 16)).toBe(true);
    expect(simulationMonthAt(geometry, between, 0)).toBe(1);
    expect(simulationMonthAt(geometry, between, FRAME.width)).toBe(16);
    expect(simulationMonthAt(geometry, between, geometry.xs[7]!)).toBe(7);
  });

  it("ends a line between its two months, and on its month once there", () => {
    const { lines } = buildSimulationGeometry({ ...input, window: between });
    const { points } = lines[0]!;

    expect(endOfLine(points, between)).toBeCloseTo((points[16]!.y + points[17]!.y) / 2, 5);
    expect(endOfLine(points, fullWindow(COUNT))).toBe(points[17]!.y);
  });

  it("draws the bars of a month cut by the edge, and reads whole months only", () => {
    const geometry = buildBarGeometry({
      ...FRAME,
      series: [{ income: simulation, expenses: simulation }],
      shown: null,
      window: { first: 1.4, last: 7.4 },
      minLabelGap: 52,
    });

    expect(new Set(geometry.bars.map((bar) => bar.month))).toEqual(
      new Set([1, 2, 3, 4, 5, 6, 7, 8]),
    );
    expect(barMonthAt(geometry, { first: 1.4, last: 7.4 }, 0)).toBe(2);
    expect(barMonthAt(geometry, { first: 1.4, last: 7.4 }, FRAME.width)).toBe(7);
  });
});

describe("the vertical axis of the comparison", () => {
  const spike = Array.from({ length: COUNT - TODAY }, (_, index) => (index === 12 ? 900_000 : 500));
  const zoomed = { first: 0, last: 9 };

  it("stays the one of every month when the balances are zoomed", () => {
    const input = {
      ...FRAME,
      todayIndex: TODAY,
      real: [1, 2, 3, 4, 5],
      simulations: [spike],
      minLabelGap: 52,
      todayLabelHalfWidth: 0,
      fitsEveryMonth: true,
    };

    expect(buildSimulationGeometry({ ...input, window: zoomed }).yTicks).toEqual(
      buildSimulationGeometry({ ...input, window: fullWindow(COUNT) }).yTicks,
    );
  });

  it("stays the one of every month when the bars are zoomed", () => {
    const input = {
      ...FRAME,
      series: [{ income: spike, expenses: spike }],
      shown: null,
      minLabelGap: 52,
    };

    expect(buildBarGeometry({ ...input, window: zoomed }).yTicks).toEqual(
      buildBarGeometry({ ...input, window: fullWindow(spike.length) }).yTicks,
    );
  });
});

describe("the month of today on the axis", () => {
  it("is labelled when the Today pill is not on it, whatever the width of the pill", () => {
    const input = {
      ...FRAME,
      todayIndex: TODAY,
      real: [1, 2, 3, 4, 5],
      simulations: [Array.from({ length: COUNT - TODAY }, () => 1)],
      window: fullWindow(COUNT),
      minLabelGap: 52,
      todayLabelHalfWidth: 38,
    };
    const labelled = (labelToday: boolean) =>
      buildSimulationGeometry({ ...input, labelToday }).xTicks.map((tick) => tick.index);

    expect(labelled(true)).toContain(TODAY);
    expect(labelled(false)).not.toContain(TODAY);
  });
});
