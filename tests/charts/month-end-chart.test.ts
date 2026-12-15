import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import {
  MonthEndChart,
  type MonthEndChartProps,
  type MonthEndChartText,
} from "../../src/charts/month-end-chart";
import styles from "../../src/charts/month-end-chart.module.css";

const TEXT: MonthEndChartText = {
  title: "Month-end balances",
  hint: "Real values up to November, then dated planned items. Nothing else is estimated.",
  horizon: "Months ahead",
  horizonOptions: { 3: "3 months", 6: "6 months", 12: "12 months" },
  today: "Today",
  real: "Real",
  planned: "Planned, dated",
  label: "Month-end balances of the checking accounts and the savings",
  tableToggle: "See the values",
  month: "Month",
  kind: "Kind",
  empty: "No complete month to show yet.",
  unconverted: "Accounts in USD have no exchange rate.",
};

// 8 real months (2026-04 to 2026-11), then 12 planned months (2026-12 to 2027-11).
const DATA: MonthEndChartProps["data"] = {
  todayIndex: 7,
  months: [
    { key: "2026-04", label: "April 2026", tickLabel: "Apr" },
    { key: "2026-05", label: "May 2026", tickLabel: "May" },
    { key: "2026-06", label: "June 2026", tickLabel: "Jun" },
    { key: "2026-07", label: "July 2026", tickLabel: "Jul" },
    { key: "2026-08", label: "August 2026", tickLabel: "Aug" },
    { key: "2026-09", label: "September 2026", tickLabel: "Sep" },
    { key: "2026-10", label: "October 2026", tickLabel: "Oct" },
    { key: "2026-11", label: "November 2026", tickLabel: "Nov" },
    { key: "2026-12", label: "December 2026", tickLabel: "Dec" },
    { key: "2027-01", label: "January 2027", tickLabel: "Jan" },
    { key: "2027-02", label: "February 2027", tickLabel: "Feb" },
    { key: "2027-03", label: "March 2027", tickLabel: "Mar" },
    { key: "2027-04", label: "April 2027", tickLabel: "Apr" },
    { key: "2027-05", label: "May 2027", tickLabel: "May" },
    { key: "2027-06", label: "June 2027", tickLabel: "Jun" },
    { key: "2027-07", label: "July 2027", tickLabel: "Jul" },
    { key: "2027-08", label: "August 2027", tickLabel: "Aug" },
    { key: "2027-09", label: "September 2027", tickLabel: "Sep" },
    { key: "2027-10", label: "October 2027", tickLabel: "Oct" },
    { key: "2027-11", label: "November 2027", tickLabel: "Nov" },
  ],
  series: [
    {
      id: "checking",
      label: "Checking accounts",
      tone: "primary",
      values: [
        100_000, 110_000, 120_000, 130_000, 140_000, 150_000, 160_000, 170_000, 180_000, 190_000,
        200_000, 210_000, 220_000, 230_000, 240_000, 250_000, 260_000, 270_000, 280_000, 290_000,
      ],
      valueLabels: [
        "€1,000.00",
        "€1,100.00",
        "€1,200.00",
        "€1,300.00",
        "€1,400.00",
        "€1,500.00",
        "€1,600.00",
        "€1,700.00",
        "€1,800.00",
        "€1,900.00",
        "€2,000.00",
        "€2,100.00",
        "€2,200.00",
        "€2,300.00",
        "€2,400.00",
        "€2,500.00",
        "€2,600.00",
        "€2,700.00",
        "€2,800.00",
        "€2,900.00",
      ],
    },
    {
      id: "savings",
      label: "Savings",
      tone: "secondary",
      values: [
        800_000, 810_000, 820_000, 830_000, 840_000, 850_000, 860_000, 870_000, 880_000, 890_000,
        900_000, 910_000, 920_000, 930_000, 940_000, 950_000, 960_000, 970_000, 980_000, 990_000,
      ],
      valueLabels: [
        "€8,000.00",
        "€8,100.00",
        "€8,200.00",
        "€8,300.00",
        "€8,400.00",
        "€8,500.00",
        "€8,600.00",
        "€8,700.00",
        "€8,800.00",
        "€8,900.00",
        "€9,000.00",
        "€9,100.00",
        "€9,200.00",
        "€9,300.00",
        "€9,400.00",
        "€9,500.00",
        "€9,600.00",
        "€9,700.00",
        "€9,800.00",
        "€9,900.00",
      ],
    },
  ],
  unconverted: [],
};

const REAL_ONLY_DATA: MonthEndChartProps["data"] = {
  todayIndex: 7,
  months: DATA.months.slice(0, 8),
  series: DATA.series.map((entry) => ({
    ...entry,
    values: entry.values.slice(0, 8),
    valueLabels: entry.valueLabels.slice(0, 8),
  })),
  unconverted: [],
};

const EMPTY_DATA: MonthEndChartProps["data"] = {
  todayIndex: -1,
  months: [],
  series: [
    { id: "checking", label: "Checking accounts", tone: "primary", values: [], valueLabels: [] },
    { id: "savings", label: "Savings", tone: "secondary", values: [], valueLabels: [] },
  ],
  unconverted: [],
};

function render(overrides: Partial<MonthEndChartProps> = {}): string {
  return renderToStaticMarkup(
    createElement(MonthEndChart, {
      variant: "home",
      titleId: "month-end-title",
      data: DATA,
      text: TEXT,
      ...overrides,
    }),
  );
}

describe("MonthEndChart", () => {
  it('draws an svg with role="img", its accessible label, and no style attribute anywhere', () => {
    const markup = render();
    const chartSvg = markup.match(/<svg[^>]*role="img"[^>]*>/)?.[0] ?? "";

    expect(chartSvg).toContain(
      'aria-label="Month-end balances of the checking accounts and the savings"',
    );
    expect(chartSvg).toContain('tabindex="0"');
    expect(chartSvg).not.toContain("viewBox");
    expect(markup).not.toMatch(/\sstyle=/);
  });

  it("renders three horizon radios with only 6 checked by default", () => {
    const markup = render();
    const radios = markup.match(/<input[^>]*type="radio"[^>]*>/g) ?? [];

    expect(radios).toHaveLength(3);
    expect(radios.map((input) => input.match(/value="(\d+)"/)?.[1])).toEqual(["3", "6", "12"]);
    expect(
      radios
        .filter((input) => /\bchecked\b/.test(input))
        .map((input) => input.match(/value="(\d+)"/)?.[1]),
    ).toEqual(["6"]);
  });

  it("puts the data table in a closed details with 12 rows starting on the third real month", () => {
    const markup = render();
    const detailsOpenTag = markup.match(/<details[^>]*>/)?.[0] ?? "";
    const tbody = markup.match(/<tbody>([\s\S]*?)<\/tbody>/)?.[1] ?? "";
    const rows = tbody.match(/<tr\b/g) ?? [];
    const firstRow = tbody.match(/<tr[^>]*>([\s\S]*?)<\/tr>/)?.[1] ?? "";

    expect(detailsOpenTag).not.toBe("");
    expect(detailsOpenTag).not.toMatch(/\bopen\b/);
    expect(markup).toContain("See the values");
    expect(markup).toMatch(
      /<th[^>]*>Month<\/th><th[^>]*>Kind<\/th><th[^>]*>Checking accounts<\/th><th[^>]*>Savings<\/th>/,
    );
    expect(rows).toHaveLength(12);
    expect(firstRow).toContain('<time dateTime="2026-06">June 2026</time>');
    expect(firstRow).toContain(">Real</td>");
    expect(tbody).not.toContain('dateTime="2026-05"');
    expect(tbody).toContain('<time dateTime="2027-05">May 2027</time>');
    expect(tbody).not.toContain('dateTime="2027-06"');
  });

  it("wraps every value of the data table in a data-amount span", () => {
    const markup = render();
    const tbody = markup.match(/<tbody>([\s\S]*?)<\/tbody>/)?.[1] ?? "";
    const amountSpans = tbody.match(/<span data-amount="">[^<]+<\/span>/g) ?? [];

    expect(amountSpans).toHaveLength(24);
    expect(tbody).toContain('<span data-amount="">€1,200.00</span>');
    expect(tbody).toContain('<span data-amount="">€8,200.00</span>');
    expect(tbody).toContain('<span data-amount="">€2,300.00</span>');
    expect(tbody).toContain('<span data-amount="">€9,300.00</span>');
  });

  it("renders the tooltip status region empty at rest", () => {
    const markup = render();

    expect(markup).toContain('<div role="status" aria-live="polite"></div>');
  });

  it("applies no fade class on the first render", () => {
    const markup = render();

    expect(markup).not.toContain("plannedFade");
    if (styles.plannedFade !== undefined) expect(markup).not.toContain(styles.plannedFade);
  });

  it("hides the horizon control and Today text when nothing is planned", () => {
    const markup = render({ data: REAL_ONLY_DATA });

    expect(markup).not.toContain("<fieldset");
    expect(markup).not.toContain('type="radio"');
    expect(markup).not.toContain(">Today<");
    expect(markup).not.toContain("Planned, dated");
    expect(markup).toContain('<time dateTime="2026-06">June 2026</time>');
    expect(markup).toContain('<time dateTime="2026-11">November 2026</time>');
  });

  it("shows the empty message with no svg and no radio when there is no month", () => {
    const markup = render({ data: EMPTY_DATA });

    expect(markup).toContain("No complete month to show yet.");
    expect(markup).not.toContain("<svg");
    expect(markup).not.toContain('type="radio"');
    expect(markup).not.toContain("<details");
    expect(markup).not.toContain(TEXT.hint);
  });

  it('renders the unconverted notice with role="status"', () => {
    const markup = render({ data: { ...DATA, unconverted: ["USD"] } });

    expect(markup).toMatch(
      /<p[^>]*role="status"[^>]*>Accounts in USD have no exchange rate\.<\/p>/,
    );
  });
});
