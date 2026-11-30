import { describe, expect, it } from "vitest";

import {
  buildSimulationGeometry,
  placeEndLabels,
  restMarkerMonths,
  simulationMonthAt,
  type SimulationGeometryInput,
} from "../../src/charts/trajectory-geometry";

// The plot is 400 wide (x from 50 to 450) and 200 tall (y from 20 to 220). Six months: two real,
// then today (index 2) and three more simulated months, so a month is 80 px.
const FRAME = { width: 460, height: 250, margin: { top: 20, right: 10, bottom: 30, left: 50 } };

function input(overrides: Partial<SimulationGeometryInput> = {}): SimulationGeometryInput {
  return {
    ...FRAME,
    todayIndex: 2,
    real: [1_000, 3_000],
    simulations: [
      [2_000, 4_000, 5_000, 6_000],
      [2_000, 1_000, 500, 800],
    ],
    window: { first: 0, last: 5 },
    minLabelGap: 40,
    todayLabelHalfWidth: 0,
    ...overrides,
  };
}

// The points of an SVG path, in order: the start, then each control and end point.
function pathPoints(path: string): [number, number][] {
  return [...path.matchAll(/(-?[\d.]+),(-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])]);
}

describe("buildSimulationGeometry", () => {
  it("spreads the months shown over the whole plot, edge to edge", () => {
    const geometry = buildSimulationGeometry(input());

    expect(geometry.xs).toEqual([50, 130, 210, 290, 370, 450]);
    expect(geometry.todayX).toBe(210);
  });

  it("places the months outside a zoomed view outside the plot", () => {
    const geometry = buildSimulationGeometry(input({ window: { first: 1, last: 3 } }));

    expect(geometry.xs[1]).toBe(50);
    expect(geometry.xs[3]).toBe(450);
    expect(geometry.xs[0]).toBeLessThan(50);
    expect(geometry.xs[5]).toBeGreaterThan(450);
  });

  it("the axis includes zero", () => {
    const geometry = buildSimulationGeometry(input());

    expect(geometry.yTicks.map((tick) => tick.value)).toContain(0);
    expect(geometry.yTicks[0]?.y).toBe(220);
  });

  it("refits the vertical axis to the months shown, zero always kept", () => {
    const wide = input({ simulations: [[2_000, 2_500, 3_000, 900_000]] });
    const zoomed = buildSimulationGeometry({ ...wide, window: { first: 0, last: 4 } });
    const values = zoomed.yTicks.map((tick) => tick.value);

    expect(values).toContain(0);
    expect(Math.max(...values)).toBeLessThan(10_000);
    expect(Math.max(...buildSimulationGeometry(wide).yTicks.map((t) => t.value))).toBeGreaterThan(
      800_000,
    );
  });

  it("draws the real line once, from the first month to today", () => {
    const geometry = buildSimulationGeometry(input());
    const points = pathPoints(geometry.realPath);

    expect(points[0]?.[0]).toBe(50);
    expect(points.at(-1)?.[0]).toBe(210);
  });

  it("starts every simulation on today and ends it on the last month", () => {
    const geometry = buildSimulationGeometry(input());

    expect(geometry.lines).toHaveLength(2);
    for (const line of geometry.lines) {
      const points = pathPoints(line.path);
      expect(line.path.startsWith("M210,")).toBe(true);
      expect(points.at(-1)?.[0]).toBe(450);
    }
  });

  it("joins the real line and the first simulation with one tangent at today", () => {
    const geometry = buildSimulationGeometry(input());
    const real = pathPoints(geometry.realPath);
    const simulated = pathPoints(geometry.lines[0]?.path ?? "");
    const [inX, inY] = real.at(-2) ?? [0, 0];
    const [todayX, todayY] = real.at(-1) ?? [0, 0];
    const [outX, outY] = simulated[1] ?? [0, 0];

    expect(simulated[0]).toEqual([todayX, todayY]);
    expect((todayY - inY) / (todayX - inX)).toBeCloseTo((outY - todayY) / (outX - todayX), 1);
  });

  it("never invents a peak between two months", () => {
    const geometry = buildSimulationGeometry(input());
    const ys = pathPoints(geometry.lines[0]?.path ?? "").map(([, y]) => y);
    const values = geometry.lines[0]?.points.slice(2).map((point) => point.y) ?? [];

    expect(Math.min(...ys)).toBeGreaterThanOrEqual(Math.min(...values) - 0.01);
    expect(Math.max(...ys)).toBeLessThanOrEqual(Math.max(...values) + 0.01);
  });

  it("draws no real line and starts on today when no real month comes before it", () => {
    const geometry = buildSimulationGeometry(
      input({ todayIndex: 0, real: [], simulations: [[1_000, 2_000, 1_500, 3_000, 2_500, 4_000]] }),
    );

    expect(geometry.realPath).toBe("");
    expect(geometry.lines[0]?.path.startsWith("M50,")).toBe(true);
  });

  it("draws a single simulated month after today as a straight segment", () => {
    const geometry = buildSimulationGeometry(
      input({
        todayIndex: 0,
        real: [],
        simulations: [[1_000, 2_000]],
        window: { first: 0, last: 1 },
      }),
    );

    expect(geometry.lines[0]?.path).toMatch(/^M50,[\d.]+L450,[\d.]+$/);
  });

  it("gives each simulation a point on every month, the real ones shared", () => {
    const geometry = buildSimulationGeometry(input());

    expect(geometry.lines[0]?.points).toHaveLength(6);
    expect(geometry.lines[0]?.points[1]).toEqual(geometry.lines[1]?.points[1]);
    expect(geometry.lines[0]?.points[3]).not.toEqual(geometry.lines[1]?.points[3]);
  });

  describe("blur", () => {
    it("fades in over 64 px before today and runs to the right edge", () => {
      expect(buildSimulationGeometry(input()).blur).toEqual({ from: 146, to: 450, faded: true });
    });

    it("starts on the plot edge without a fade when today is on it", () => {
      const geometry = buildSimulationGeometry(input({ window: { first: 2, last: 5 } }));

      expect(geometry.blur).toEqual({ from: 50, to: 450, faded: false });
    });

    it("fills the plot when every month shown is simulated", () => {
      const geometry = buildSimulationGeometry(input({ window: { first: 3, last: 5 } }));

      expect(geometry.blur).toEqual({ from: 50, to: 450, faded: false });
    });

    it("is absent when every month shown is real", () => {
      const geometry = buildSimulationGeometry(
        input({
          todayIndex: 4,
          real: [1, 2, 3, 4],
          simulations: [[5, 6]],
          window: { first: 0, last: 3 },
        }),
      );

      expect(geometry.blur).toBeNull();
    });
  });
});

describe("restMarkerMonths", () => {
  const full = { first: 0, last: 29 };

  it("marks every 6 months from today, shifted one month per position, and the end", () => {
    expect(restMarkerMonths(5, 29, 0, full)).toEqual([11, 17, 23, 29]);
    expect(restMarkerMonths(5, 29, 1, full)).toEqual([12, 18, 24, 29]);
    expect(restMarkerMonths(5, 29, 3, full)).toEqual([14, 20, 26, 29]);
  });

  it("keeps only the months shown, and the end only when it is shown", () => {
    expect(restMarkerMonths(5, 29, 0, { first: 10, last: 20 })).toEqual([11, 17]);
  });
});

describe("placeEndLabels", () => {
  it("keeps names 16 px apart at least, in the order of their lines", () => {
    expect(placeEndLabels([100, 105, 300], 308)).toEqual([100, 116, 300]);
    expect(placeEndLabels([105, 100], 308)).toEqual([116, 100]);
  });

  it("moves the names up when the lowest would leave the plot", () => {
    expect(placeEndLabels([300, 305], 308)).toEqual([292, 308]);
  });
});

describe("vertical axis of the comparison", () => {
  it("keeps about four ticks, as the references: -€5K, €0, €5K, €10K", () => {
    const geometry = buildSimulationGeometry(
      input({ real: [312_045, 328_410], simulations: [[368_900, -380_415, 649_959, 548_972]] }),
    );

    expect(geometry.yTicks.map((tick) => tick.value)).toEqual([-500_000, 0, 500_000, 1_000_000]);
  });
});

describe("simulationMonthAt", () => {
  it("finds the nearest month shown under the pointer, kept inside the view", () => {
    const view = { first: 1, last: 3 };
    const geometry = buildSimulationGeometry(input({ window: view }));

    expect(simulationMonthAt(geometry, view, 240)).toBe(2);
    expect(simulationMonthAt(geometry, view, 10)).toBe(1);
    expect(simulationMonthAt(geometry, view, 900)).toBe(3);
  });
});
