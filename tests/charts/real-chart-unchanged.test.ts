import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { RealChartView } from "../../src/app/real-chart-view";
import { TrajectoryChart } from "../../src/charts/trajectory-chart";
import { buildTrajectoryGeometry } from "../../src/charts/trajectory-geometry";
import { TrajectoryTable } from "../../src/charts/trajectory-table";
import type { TrajectorySeries } from "../../src/charts/trajectory-types";

// The comparison chart extends the trajectory module: the real chart of the app must keep
// its exact output. These snapshots were recorded before the comparison was added.

const TEXT = {
  real: "Real",
  realToday: "Real, today",
  planned: "Planned, dated",
  upToToday: "Up to today",
  plannedAhead: "Planned ahead",
  today: "Today",
  caption: "Month-end totals",
  month: "Month",
  kind: "Kind",
  horizonLegend: "Horizon",
  horizonOptions: { 3: "3 months", 6: "6 months", 12: "12 months" },
};
const KEYS = [
  "2026-01",
  "2026-02",
  "2026-03",
  "2026-04",
  "2026-05",
  "2026-06",
  "2026-07",
  "2026-08",
  "2026-09",
  "2026-10",
  "2026-11",
  "2026-12",
  "2027-01",
  "2027-02",
  "2027-03",
  "2027-04",
  "2027-05",
];
const MONTHS = KEYS.map((key) => ({ key, label: `label-${key}`, tickLabel: `tick-${key}` }));
const CHECKING = [
  120_000, 98_000, 143_500, 110_000, -20_000, 64_000, 152_000, 131_000, 88_000, 97_500, 140_000,
  121_000, 76_000, 59_000, 102_000, 133_000, 144_000,
];
const SERIES: TrajectorySeries[] = [
  {
    id: "checking",
    label: "Checking",
    tone: "primary",
    values: CHECKING,
    valueLabels: CHECKING.map((value) => `C${value}`),
  },
  {
    id: "savings",
    label: "Savings",
    tone: "secondary",
    values: KEYS.map((_, index) => 300_000 + index * 5_000),
    valueLabels: KEYS.map((_, index) => `S${300_000 + index * 5_000}`),
  },
];
const TODAY = 4;
const COMMON = {
  label: "Month-end balances",
  hint: "Use the arrow keys.",
  currency: "EUR",
  locale: "en",
  text: TEXT,
};

describe("the real chart output is unchanged", () => {
  it("renders the trajectory chart without a planned part as before", () => {
    const markup = renderToString(
      createElement(TrajectoryChart, {
        ...COMMON,
        months: MONTHS.slice(0, TODAY + 1),
        todayIndex: TODAY,
        series: SERIES.map((entry) => ({
          ...entry,
          values: entry.values.slice(0, TODAY + 1),
          valueLabels: entry.valueLabels.slice(0, TODAY + 1),
        })),
      }),
    );
    expect(markup).toMatchSnapshot();
  });

  it("renders the trajectory chart with planned months and the lowest label as before", () => {
    const markup = renderToString(
      createElement(TrajectoryChart, {
        ...COMMON,
        months: MONTHS,
        todayIndex: TODAY,
        series: SERIES,
        lowest: { seriesId: "checking", index: 13, label: "Lowest C59000" },
      }),
    );
    expect(markup).toMatchSnapshot();
  });

  it.each([3, 12] as const)("renders the real chart view with a horizon of %i as before", (h) => {
    const markup = renderToString(
      createElement(RealChartView, {
        ...COMMON,
        months: MONTHS,
        todayIndex: TODAY,
        series: SERIES,
        defaultHorizon: h,
      }),
    );
    expect(markup).toMatchSnapshot();
  });

  it("renders the trajectory table as before", () => {
    const markup = renderToString(
      createElement(TrajectoryTable, {
        months: MONTHS,
        todayIndex: TODAY,
        series: SERIES,
        text: TEXT,
      }),
    );
    expect(markup).toMatchSnapshot();
  });

  it.each([311, 640, 1280])("builds the same geometry at %i px", (width) => {
    const geometry = buildTrajectoryGeometry({
      width,
      height: 280,
      margin: { top: 28, right: 8, bottom: 36, left: 52 },
      categoryCount: MONTHS.length,
      todayIndex: TODAY,
      series: SERIES,
      minLabelGap: 52,
      todayLabelHalfWidth: 26,
    });
    expect(geometry).toMatchSnapshot();
  });
});
