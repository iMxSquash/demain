import { describe, expect, it } from "vitest";

import { monthEndSeries } from "../../src/app/month-end-series";
import type { MonthlySynthesis } from "../../src/domain/synthesis";
import { formatShortMonth, formatShortMonthName } from "../../src/i18n/dates";
import type { PlannedMonthEnd } from "../../src/ledger/projection";

const real = (month: string, checking: number, unconverted: string[] = []): MonthlySynthesis => ({
  month,
  net: 0,
  savings: 0,
  cumulativeSavings: 0,
  cumulativeAccount: 0,
  balances: [],
  total: 0,
  totalByKind: { checking, savings: 500_000, other: 7 },
  unconvertedCurrencies: unconverted,
});
const planned = (month: string, checking: number, unconverted: string[] = []): PlannedMonthEnd => ({
  month,
  checking,
  savings: 600_000,
  unconvertedCurrencies: unconverted,
});
const WORDS = {
  locale: "en",
  labels: { checking: "Checking accounts", savings: "Savings" },
  formatTick: formatShortMonthName,
};

describe("monthEndSeries", () => {
  it("joins the real months and the dated planned ones", () => {
    const result = monthEndSeries(
      {
        months: [real("2026-10", 100_000), real("2026-11", 120_050)],
        plannedMonths: [planned("2026-12", -1_000)],
        referenceCurrency: "EUR",
      },
      WORDS,
    );

    expect(result.months).toEqual([
      { key: "2026-10", label: "October 2026", tickLabel: "Oct" },
      { key: "2026-11", label: "November 2026", tickLabel: "Nov" },
      { key: "2026-12", label: "December 2026", tickLabel: "Dec" },
    ]);
    expect(result.todayIndex).toBe(1);
    expect(result.series.map(({ id, label, values }) => ({ id, label, values }))).toEqual([
      { id: "checking", label: "Checking accounts", values: [100_000, 120_050, -1_000] },
      { id: "savings", label: "Savings", values: [500_000, 500_000, 600_000] },
    ]);
    expect(result.series[0]?.valueLabels).toEqual(["€1,000.00", "€1,200.50", "−€10.00"]);
  });

  it("writes the axis months the way the chart asks", () => {
    const { months } = monthEndSeries(
      { months: [real("2026-10", 1)], plannedMonths: [], referenceCurrency: "EUR" },
      { ...WORDS, formatTick: formatShortMonth },
    );

    expect(months[0]?.tickLabel).toBe("Oct 26");
  });

  it("draws nothing without a real month", () => {
    const result = monthEndSeries(
      { months: [], plannedMonths: [planned("2026-12", 1, ["USD"])], referenceCurrency: "EUR" },
      WORDS,
    );

    expect(result.months).toEqual([]);
    expect(result.unconverted).toEqual([]);
  });

  it("names each currency left out once, sorted", () => {
    const { unconverted } = monthEndSeries(
      {
        months: [real("2026-11", 1, ["USD", "CHF"])],
        plannedMonths: [planned("2026-12", 1, ["USD"])],
        referenceCurrency: "EUR",
      },
      WORDS,
    );

    expect(unconverted).toEqual(["CHF", "USD"]);
  });
});
