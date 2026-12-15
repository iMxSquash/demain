import type { MonthEndData, MonthEndLane } from "../charts/month-end-geometry";
import { formatAmount } from "../domain/money";
import type { MonthlySynthesis } from "../domain/synthesis";
import { formatMonth } from "../i18n/dates";
import type { PlannedMonthEnd } from "../ledger/projection";

// The kinds of account drawn, with the tone that tells them apart (each line
// also carries its name).
const CHART_SERIES = [
  { kind: "checking", tone: "primary" },
  { kind: "savings", tone: "secondary" },
] as const;

/** What `readChartMonths` returns. */
interface ChartMonths {
  months: readonly MonthlySynthesis[];
  plannedMonths: readonly PlannedMonthEnd[];
  referenceCurrency: string;
}

interface SeriesWords {
  locale: string;
  labels: Record<MonthEndLane, string>;
  /** Writes a "YYYY-MM" month under the axis. */
  formatTick: (month: string, locale: string) => string;
}

/**
 * The months and the two series of the month-end charts, with the currencies left out of them.
 * Real totals, then dated planned items only (ADR-011).
 */
export function monthEndSeries(
  { months: realMonths, plannedMonths, referenceCurrency }: ChartMonths,
  { locale, labels, formatTick }: SeriesWords,
): MonthEndData & { unconverted: string[] } {
  // Without real months the chart has no today to anchor on, so no planned month is drawn either.
  const planned = realMonths.length === 0 ? [] : plannedMonths;
  const shown = [...realMonths, ...planned];
  return {
    months: shown.map(({ month }) => ({
      key: month,
      label: formatMonth(month, locale),
      tickLabel: formatTick(month, locale),
    })),
    // The last complete month is today: the planned months start with the current one.
    todayIndex: realMonths.length - 1,
    series: CHART_SERIES.map(({ kind, tone }) => {
      const values = [
        ...realMonths.map((month) => month.totalByKind[kind]),
        ...planned.map((month) => month[kind]),
      ];
      return {
        id: kind,
        label: labels[kind],
        tone,
        values,
        valueLabels: values.map((value) => formatAmount(value, referenceCurrency, locale)),
      };
    }),
    unconverted: [...new Set(shown.flatMap((month) => month.unconvertedCurrencies))].sort(),
  };
}
