import { createElement, type ReactElement } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { BarChart, type BarChartProps } from "../../src/charts/bar-chart";
import { barMonthAt, buildBarGeometry } from "../../src/charts/bar-chart-geometry";
import {
  readBarMonth,
  type BarChartData,
  type BarSimulation,
} from "../../src/charts/bar-chart-types";
import { BarTable } from "../../src/charts/bar-table";
import { moveCursor } from "../../src/charts/cursor";
import { AmountsProvider } from "../../src/components/amount";

// Today's month (partial), then three months.
const KEYS = ["2026-11", "2026-12", "2027-01", "2027-02"];
const MONTHS = KEYS.map((key) => ({ key, label: `label-${key}`, tickLabel: `tick-${key}` }));
const NAMES = ["Constant pace", "Music yearly", "Buy a car", "Save more"];

function simulation(position: number): BarSimulation {
  const income = [0, 245_000, 245_000, 245_000];
  const expenses = [3_800, 231_297 + position * 1_000, 249_897, 231_297 - position * 500];
  return {
    id: `s${position}`,
    label: NAMES[position] ?? "",
    income,
    expenses,
    incomeLabels: income.map((value) => `+I${position}-${value}`),
    expenseLabels: expenses.map((value) => `-E${position}-${value}`),
  };
}

function data(count: number): BarChartData {
  return {
    months: MONTHS,
    simulations: Array.from({ length: count }, (_, index) => simulation(index)),
  };
}

const TEXT = {
  zoomIn: "Zoom in",
  zoomOut: "Zoom out",
  showAll: "Show all",
  zoomGroup: "Zoom, {chart}",
  range: "{from} to {to}",
  showing: "Showing {from} to {to}",
  income: "Income",
  expenses: "Expenses",
  simulated: "Simulated",
  legendGrouped: "Grouped legend.",
  legendSingle: "Single legend.",
  reading: "{name}: income {income}, expenses {expenses}",
};

function props(count: number, shownId?: string): BarChartProps {
  return {
    ...data(count),
    label: "Income and expenses per month",
    hint: "Arrow keys move one month.",
    currency: "EUR",
    locale: "en",
    text: TEXT,
    shownId,
  };
}

const renderChart = (count: number, shownId?: string) =>
  renderToString(createElement(BarChart, props(count, shownId)));
const bars = (markup: string, flow: string) =>
  markup.match(new RegExp(`<path[^>]*data-bar="${flow}"[^>]*>`, "g")) ?? [];

const GEOMETRY = {
  width: 640,
  height: 344,
  margin: { top: 28, right: 120, bottom: 36, left: 52 },
  minLabelGap: 52,
};

describe("BarChart", () => {
  it("one bar per month and per simulation with its pattern", () => {
    const markup = renderChart(4);
    const income = bars(markup, "income");
    const expenses = bars(markup, "expenses");

    // Today's month has no income: 3 months of income, 4 of expenses, for each simulation.
    expect(income).toHaveLength(3 * 4);
    expect(expenses).toHaveLength(4 * 4);
    for (const pattern of ["solid", "striped", "dotted", "hollow"]) {
      expect(income.filter((bar) => bar.includes(`data-pattern="${pattern}"`))).toHaveLength(3);
      expect(expenses.filter((bar) => bar.includes(`data-pattern="${pattern}"`))).toHaveLength(4);
    }
    // Every simulation is named beside the plot, not told apart by its pattern alone.
    for (const name of NAMES) expect(markup).toContain(`>${name}<`);
  });

  it("single simulation mode draws filled income, hatched expenses and constant-pace ticks", () => {
    const markup = renderChart(4, "s2");
    const income = bars(markup, "income");
    const expenses = bars(markup, "expenses");

    expect(income).toHaveLength(3);
    expect(income.every((bar) => bar.includes('data-pattern="solid"'))).toBe(true);
    expect(expenses).toHaveLength(4);
    expect(expenses.every((bar) => bar.includes('data-pattern="hatched"'))).toBe(true);
    // One tick on the income and one on the expenses of the constant pace, where it has them.
    expect(markup.match(/data-tick=/g)).toHaveLength(3 + 4);
    expect(markup).toContain(">Buy a car<");
    expect(markup).not.toContain(">Music yearly<");
  });

  it("draws no tick when the constant pace itself is shown", () => {
    expect(renderChart(4, "s0")).not.toContain("data-tick=");
  });

  it("refuses a shown simulation that is not compared", () => {
    expect(() => renderChart(2, "s3")).toThrow(/s3/);
  });

  it("is one named tab stop after its zoom controls, on the estimate band, with no style attribute", () => {
    const markup = renderChart(2);

    expect(markup).toContain('aria-label="Zoom, Income and expenses per month"');
    expect(markup.indexOf("Zoom in")).toBeLessThan(markup.indexOf('tabindex="0"'));
    expect(markup.match(/data-estimate-band=/g)).toHaveLength(1);
    expect(markup).not.toContain("holo");
    expect(markup).not.toContain(">Estimate<");
    expect(markup).not.toContain("style=");
  });
});

describe("readBarMonth", () => {
  it("reads every simulation when grouped, the one shown then the constant pace otherwise", () => {
    const grouped = readBarMonth(data(3), 1, null, TEXT);
    const single = readBarMonth(data(3), 1, 2, TEXT);
    const reference = readBarMonth(data(3), 1, 0, TEXT);

    expect(grouped.rows.map((row) => row.label)).toEqual(NAMES.slice(0, 3));
    expect(single.rows.map((row) => row.label)).toEqual(["Buy a car", "Constant pace"]);
    expect(reference.rows.map((row) => row.label)).toEqual(["Constant pace"]);
    expect(single.rows[0]?.value).toBe("+I2-245000 / -E2-233297");
    expect(single.announcement).toEqual([
      "label-2026-12, Simulated. ",
      "Buy a car",
      ": income ",
      { amount: "+I2-245000" },
      ", expenses ",
      { amount: "-E2-233297" },
      ". ",
      "Constant pace",
      ": income ",
      { amount: "+I0-245000" },
      ", expenses ",
      { amount: "-E0-231297" },
      ".",
    ]);
  });
});

describe("assertBarData", () => {
  it("refuses no month, a negative amount and an amount that is not an integer", () => {
    const negative = simulation(0);
    negative.expenses = [-1, 0, 0, 0];
    const fraction = simulation(0);
    fraction.income = [0.5, 0, 0, 0];

    expect(() => renderChart(0)).toThrow(/1 to 4 simulations, got 0/);
    expect(() =>
      renderToString(createElement(BarChart, { ...props(1), months: [], simulations: [] })),
    ).toThrow(/at least one month/);
    expect(() =>
      renderToString(createElement(BarChart, { ...props(1), simulations: [negative] })),
    ).toThrow(/positive integers/);
    expect(() =>
      renderToString(createElement(BarChart, { ...props(1), simulations: [fraction] })),
    ).toThrow(/positive integers/);
  });
});

/** Renders an element with amounts hidden, as the root layout does when the cookie says so. */
function renderHidden(element: ReactElement): string {
  // eslint-disable-next-line react/no-children-prop -- the provider's props type requires `children`
  return renderToString(createElement(AmountsProvider, { hidden: true, children: element }));
}

describe("BarTable", () => {
  it("hides every figure of the table when amounts are hidden", () => {
    const markup = renderHidden(
      createElement(BarTable, {
        ...data(2),
        text: { caption: "Table", month: "Month", income: "Income", expenses: "Expenses" },
      }),
    );
    const cells = markup.slice(markup.indexOf("<tbody")).match(/<td[^>]*>.*?<\/td>/g) ?? [];

    expect(cells).toHaveLength(MONTHS.length * 2 * 2);
    for (const cell of cells) {
      expect(cell).toMatch(/<span data-amount="" class="amount-hidden" aria-hidden="true">/);
    }
  });

  it("the table has the same rows", () => {
    const markup = renderToString(
      createElement(BarTable, {
        ...data(4),
        firstMonthNote: "from 29 Nov",
        text: {
          caption: "Income and expenses per month",
          month: "Month",
          income: "Income",
          expenses: "Expenses",
        },
      }),
    );
    const body = markup.slice(markup.indexOf("<tbody"));

    expect(body.match(/<tr/g)).toHaveLength(MONTHS.length);
    for (const month of MONTHS) expect(body).toContain(`<time dateTime="${month.key}">`);
    expect(body).toContain("from 29 Nov");
    expect(markup.match(/<colgroup/g)).toHaveLength(1 + 4);
    expect(markup.match(/scope="colgroup"/g)).toHaveLength(4);
    expect(markup).toContain("+I2-245000");
    expect(markup).toContain("-E3-3800");
    // The table scrolls inside a named region a keyboard reaches.
    expect(markup).toMatch(
      /<div[^>]*role="region"[^>]*aria-label="Income and expenses per month"[^>]*tabindex="0"/,
    );
  });
});

describe("buildBarGeometry", () => {
  const series = data(4).simulations;

  it("the axis includes zero", () => {
    const geometry = buildBarGeometry({
      ...GEOMETRY,
      series,
      shown: null,
      window: { first: 0, last: 3 },
    });
    const values = geometry.yTicks.map((tick) => tick.value);

    expect(values).toContain(0);
    // Symmetric around zero, so income and expenses read on one scale.
    expect(Math.min(...values)).toBe(-Math.max(...values));
    expect(Math.max(...values)).toBeGreaterThanOrEqual(249_897);
  });

  it("the cursor moves by month", () => {
    const window = { first: 0, last: 3 };
    const geometry = buildBarGeometry({ ...GEOMETRY, series, shown: null, window });

    let cursor: number | null = null;
    const visited: number[] = [];
    for (const key of ["Home", "ArrowRight", "ArrowRight", "ArrowRight", "ArrowRight"]) {
      cursor = moveCursor(key, cursor, 3);
      if (cursor !== null) visited.push(barMonthAt(geometry, window, geometry.xs[cursor] ?? 0));
    }

    expect(visited).toEqual([0, 1, 2, 3, 3]);
    // A month is its whole slot: both edges of the second slot read the second month.
    expect(barMonthAt(geometry, window, geometry.plot.left + geometry.slot + 0.5)).toBe(1);
    expect(barMonthAt(geometry, window, geometry.plot.left + 2 * geometry.slot - 0.5)).toBe(1);
  });

  it("zoom limits the months drawn", () => {
    const geometry = buildBarGeometry({
      ...GEOMETRY,
      series,
      shown: null,
      window: { first: 1, last: 2 },
    });

    expect(new Set(geometry.bars.map((bar) => bar.month))).toEqual(new Set([1, 2]));
    expect(geometry.slot).toBe((640 - 52 - 120) / 2);
  });

  it("sizes a single bar at 60 % of its slot, from 3 to 14 px, with a tick 8 px wider", () => {
    const wide = buildBarGeometry({ ...GEOMETRY, series, shown: 1, window: { first: 0, last: 3 } });
    const narrow = buildBarGeometry({
      ...GEOMETRY,
      width: 52 + 120 + 40,
      series,
      shown: 1,
      window: { first: 0, last: 3 },
    });

    expect(wide.bars.find((bar) => bar.flow === "income")?.width).toBe(14);
    expect(wide.ticks[0] && wide.ticks[0].x2 - wide.ticks[0].x1).toBe(22);
    // 10 px slots: a 6 px bar, and a tick capped at 95 % of the slot.
    expect(narrow.bars.find((bar) => bar.flow === "income")?.width).toBe(6);
    expect(narrow.ticks[0] && narrow.ticks[0].x2 - narrow.ticks[0].x1).toBe(9.5);
  });

  it("keeps a single bar at 3 px at least, and draws nothing negative on a plot with no room", () => {
    const tiny = buildBarGeometry({
      ...GEOMETRY,
      width: 52 + 120 + 16,
      series,
      shown: 1,
      window: { first: 0, last: 3 },
    });
    const none = buildBarGeometry({
      ...GEOMETRY,
      width: 0,
      series,
      shown: null,
      window: { first: 0, last: 3 },
    });

    expect(tiny.bars.find((bar) => bar.flow === "income")?.width).toBe(3);
    expect(none.slot).toBe(0);
    expect(none.bars.every((bar) => bar.width >= 0)).toBe(true);
  });
});
