import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { SimulationChart, type SimulationChartProps } from "../../src/charts/simulation-chart";
import { SimulationTable } from "../../src/charts/trajectory-table";
import {
  fillTemplateParts,
  readSimulationMonth,
  type SimulatedSeries,
  type SimulationData,
} from "../../src/charts/trajectory-types";

const KIND_TEXT = {
  realShared: "Real, shared",
  todayShared: "Today, shared",
  today: "Today",
  simulated: "Simulated",
  everySimulation: "Every simulation",
  sharedValue: "{value}, every simulation",
};
const CHART_TEXT = {
  ...KIND_TEXT,
  zoomIn: "Zoom in",
  zoomOut: "Zoom out",
  showAll: "Show all",
  zoomGroup: "Zoom, {chart}",
  range: "{from} to {to}",
  showing: "Showing {from} to {to}",
  legend: "Real months solid, up to the Today rule.",
};
const TABLE_TEXT = {
  ...KIND_TEXT,
  caption: "Checking at the end of each month",
  month: "Month",
  kind: "Kind",
};

// Two real months, today (November 2026), then three simulated months.
const KEYS = ["2026-09", "2026-10", "2026-11", "2026-12", "2027-01", "2027-02"];
const MONTHS = KEYS.map((key) => ({ key, label: `label-${key}`, tickLabel: `tick-${key}` }));
const REAL = { values: [312_045, 328_410], valueLabels: ["€3,120.45", "€3,284.10"] };
const NAMES = ["Constant pace", "Music yearly", "Buy a car", "Save more", "Fifth"];

function simulation(position: number): SimulatedSeries {
  const values = [340_000, 350_000 + position * 1_000, 360_000 - position * 2_000, 370_000];
  return {
    id: `s${position}`,
    label: NAMES[position] ?? "",
    values,
    valueLabels: values.map((value) => `V${position}-${value}`),
  };
}

const simulations = (count: number) =>
  Array.from({ length: count }, (_, index) => simulation(index));

function data(count: number): SimulationData {
  return { months: MONTHS, todayIndex: 2, real: REAL, simulations: simulations(count) };
}

function props(count: number): SimulationChartProps {
  return {
    ...data(count),
    label: "Checking",
    hint: "Arrow keys move one month.",
    currency: "EUR",
    locale: "en",
    text: CHART_TEXT,
  };
}

const renderChart = (count: number) => renderToString(createElement(SimulationChart, props(count)));
const renderTable = (count: number) =>
  renderToString(createElement(SimulationTable, { ...data(count), text: TABLE_TEXT }));
const occurrences = (markup: string, needle: string) => markup.split(needle).length - 1;

describe("SimulationChart on the server", () => {
  it("draws one path per simulated series with its dash pattern and label", () => {
    const markup = renderChart(4);
    const paths = markup.match(/<path[^>]*data-simulation="[^"]*"[^>]*>/g) ?? [];

    expect(paths).toHaveLength(4);
    expect(paths[0]).not.toContain("stroke-dasharray");
    expect(paths[1]).toContain('stroke-dasharray="6 5"');
    expect(paths[2]).toContain('stroke-dasharray="0 5"');
    expect(paths[3]).toContain('stroke-dasharray="8 4 0 4"');
    for (const name of NAMES.slice(0, 4)) expect(markup).toContain(`>${name}<`);
  });

  it("the real months are drawn once whatever the number of series", () => {
    for (const count of [1, 4]) {
      const markup = renderChart(count);
      expect(occurrences(markup, "data-real=")).toBe(1);
    }
  });

  it("refuses 0 or 5 series", () => {
    expect(() => renderChart(0)).toThrow(/1 to 4 simulated series, got 0/);
    expect(() => renderChart(5)).toThrow(/1 to 4 simulated series, got 5/);
    expect(() => renderTable(5)).toThrow(/1 to 4 simulated series, got 5/);
  });

  it("refuses values that do not cover the months", () => {
    const short = { ...props(2), real: { values: [1], valueLabels: ["€0.01"] } };

    expect(() => renderToString(createElement(SimulationChart, short))).toThrow(/real history/);
  });

  it("is one named tab stop after its zoom controls, with polite live regions", () => {
    const markup = renderChart(2);

    expect(markup).toContain('aria-label="Zoom out"');
    expect(markup).toContain('aria-label="Zoom in"');
    expect(markup).toContain(">Show all<");
    expect(markup).toContain('aria-label="Zoom, Checking"');
    expect(markup).toContain('aria-label="Checking, label-2026-09 to label-2027-02"');
    expect(markup.indexOf("Zoom in")).toBeLessThan(markup.indexOf('tabindex="0"'));
    expect(occurrences(markup, 'aria-live="polite"')).toBe(2);
    expect(markup).toContain(">label-2026-09 to label-2027-02<");
  });

  it("shows every month at first, so zooming out and showing all can do nothing", () => {
    const markup = renderChart(2);
    const zoomOut = markup.match(/<button[^>]*aria-label="Zoom out"[^>]*>/)?.[0] ?? "";
    const zoomIn = markup.match(/<button[^>]*aria-label="Zoom in"[^>]*>/)?.[0] ?? "";

    // Still focusable, so a keyboard user never loses the focus when a button stops working.
    expect(zoomOut).toContain('aria-disabled="true"');
    expect(zoomOut).not.toMatch(/\sdisabled=/);
    // Six months: the fewest a view shows.
    expect(zoomIn).toContain('aria-disabled="true"');
  });

  it("puts the simulated part on the estimate band, without a visible tag or the blur", () => {
    const markup = renderChart(2);

    expect(occurrences(markup, "data-estimate-band=")).toBe(1);
    expect(markup).not.toContain("holo");
    expect(markup).not.toContain(">Estimate<");
    expect(markup).not.toContain(">Up to today<");
    expect(markup).toMatch(/<svg[^>]*aria-hidden="true"/);
  });

  it("marks today with one rule and its word, and labels the month as the others", () => {
    const markup = renderChart(2);

    expect(occurrences(markup, "data-today=")).toBe(1);
    expect(occurrences(markup, ">Today<")).toBe(1);
    expect(markup).toContain(">tick-2026-11<");
  });

  it("says the months after today are estimates at the end of the name of the plot", () => {
    const note = "The months after today are estimates.";
    const markup = renderToString(
      createElement(SimulationChart, {
        ...props(2),
        text: { ...CHART_TEXT, estimateNote: note },
      }),
    );

    expect(markup).toContain(`aria-label="Checking, label-2026-09 to label-2027-02. ${note}"`);
  });

  it("gives each simulation the colour of its position and the real months that of the account", () => {
    const className = (tag: string) => /class="([^"]*)"/.exec(tag)?.[1] ?? "";
    const drawn = (account: "checking" | "savings") => {
      const markup = renderToString(createElement(SimulationChart, { ...props(4), account }));
      return {
        real: className(/<path[^>]*data-real=[^>]*>/.exec(markup)?.[0] ?? ""),
        lines: (markup.match(/<path[^>]*data-simulation=[^>]*>/g) ?? []).map(className),
      };
    };

    drawn("checking").lines.forEach((name, position) =>
      expect(name).toContain(`series${position + 1}`),
    );
    expect(drawn("checking").real).toContain("checking");
    expect(drawn("savings").real).toContain("savings");
  });

  it("writes no style attribute, which the content security policy would block", () => {
    expect(renderChart(4)).not.toContain("style=");
  });
});

describe("readSimulationMonth", () => {
  it("the cursor announces every series of the month", () => {
    const reading = readSimulationMonth(data(3), 4, KIND_TEXT);

    // Each amount stays a part of its own, so the live region wraps it in Amount.
    expect(reading.announcement).toEqual([
      "label-2027-01, Simulated. ",
      "Constant pace ",
      { amount: "V0-360000" },
      ", Music yearly ",
      { amount: "V1-358000" },
      ", Buy a car ",
      { amount: "V2-356000" },
      ".",
    ]);
  });

  it("reads a real month once for every simulation", () => {
    const reading = readSimulationMonth(data(3), 1, KIND_TEXT);

    expect(reading.rows).toEqual([{ label: "Every simulation", value: "€3,284.10" }]);
    expect(reading.announcement).toEqual([
      "label-2026-10, Real, shared. ",
      "Every simulation ",
      { amount: "€3,284.10" },
      ".",
    ]);
  });

  it("shares today's month only when every simulation ends it on the same value", () => {
    expect(readSimulationMonth(data(3), 2, KIND_TEXT).kind).toBe("Today, shared");

    const apart = data(2);
    apart.simulations[1] = { ...simulation(1), values: [339_000, 1, 2, 3] };
    const reading = readSimulationMonth(apart, 2, KIND_TEXT);
    expect(reading.kind).toBe("Today");
    expect(reading.rows).toHaveLength(2);
  });
});

describe("SimulationTable on the server", () => {
  it("the table has one column per series and the same rows as the chart", () => {
    const markup = renderTable(3);

    expect(markup.match(/<time dateTime="/g)).toHaveLength(MONTHS.length);
    for (const name of NAMES.slice(0, 3)) expect(markup).toContain(`>${name}</th>`);
    expect(markup).toContain(">V2-370000<");
    expect(markup).toContain(">Simulated</td>");
  });

  it("gives a shared month one centred cell across the simulation columns", () => {
    const markup = renderTable(3);

    expect(markup).toMatch(
      /<td colSpan="3"[^>]*><span data-amount="">€3,120.45<\/span>, every simulation<\/td>/,
    );
    expect(markup).toContain(">Real, shared</td>");
    expect(markup).toContain(">Today, shared</td>");
  });
});

describe("fillTemplateParts", () => {
  it("keeps each value a part of its own, an amount included", () => {
    expect(
      fillTemplateParts("{name}: income {income}, expenses {expenses}", {
        name: "Buy a car",
        income: { amount: "+1" },
        expenses: { amount: "-2" },
      }),
    ).toEqual(["Buy a car", ": income ", { amount: "+1" }, ", expenses ", { amount: "-2" }]);
  });

  it("leaves an unknown placeholder as written", () => {
    expect(fillTemplateParts("{value} and {other}", { value: { amount: "€1" } })).toEqual([
      { amount: "€1" },
      " and ",
      "{other}",
    ]);
  });
});
