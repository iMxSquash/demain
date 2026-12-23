// The selected cell fills with `primary` (DESIGN.md section 26), where `text`, `text-muted`, `negative`
// and the category marks do not show. The link switches to `on-primary` so that every child follows,
// and each child with a colour of its own switches as well. The pairs are measured from tokens.css.
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { contrast } from "../../../e2e/colors";
import { MonthGrid, type MonthGridText } from "../../../src/app/calendar/month-grid";
import type { CalendarDay, CalendarEntry, CalendarMonth } from "../../../src/ledger/calendar";
import { tokenRgb } from "../../design/token-rgb";

const TEXT: MonthGridText = {
  label: "November 2026",
  today: "Today",
  belowZero: "Below zero",
  unplacedSurplus: "Unplaced surplus",
  real: (count) => `${count} real`,
  planned: (count) => `${count} planned`,
  name: {
    today: "today",
    balance: "end-of-day balance",
    noEntries: "no entries",
    belowZero: "below zero",
    unplacedSurplus: "unplaced surplus",
  },
  legend: "Dot: real, ring: planned",
};

const SELECTED_TEXT = "group-data-[selected=true]:text-on-primary";

const REAL: CalendarEntry = {
  id: "t1",
  date: "2026-11-03",
  kind: "real",
  label: "GROCERIES",
  accountId: 1,
  destinationAccountId: null,
  currency: "EUR",
  amount: -4_000,
  status: null,
  categoryId: 7,
  categoryName: "Food",
  settlesOccurrence: false,
  plannedItemId: null,
  nominalDate: null,
  unplacedSurplus: { amount: 100, accountId: 1 },
  routingInvalid: false,
  override: null,
  isEditable: false,
  plannedKind: null,
  canSettle: false,
};
const PLANNED: CalendarEntry = { ...REAL, id: "p1", kind: "planned", status: "planned" };

const month: CalendarMonth = {
  month: "2026-11",
  currency: "EUR",
  days: Array.from({ length: 30 }, (_, index): CalendarDay => ({
    date: `2026-11-${String(index + 1).padStart(2, "0")}`,
    entries: index === 2 ? [REAL, PLANNED] : [],
    balance: index === 2 ? -500 : 100_000,
    isBelowZero: index === 2,
  })),
  firstDayBelowZero: null,
  unconvertedCurrencies: [],
};

const html = renderToString(
  createElement(MonthGrid, {
    month,
    locale: "en",
    today: "2026-11-21",
    linesHref: (date) => `/l#${date}`,
    categoryColors: { 7: "peach" },
    text: TEXT,
  }),
);

const classesOf = (tag: string) => (/\sclass="([^"]*)"/.exec(tag)?.[1] ?? "").split(" ");
const linkTags = [...html.matchAll(/<a\s[^>]*>/g)].map((match) => match[0]);

describe("month grid selected-state text classes", () => {
  it("gives every day link the selected-state text class", () => {
    expect(linkTags).toHaveLength(30);
    for (const tag of linkTags) {
      expect(classesOf(tag)).toContain(SELECTED_TEXT);
    }
  });

  it("switches every element of a cell that has a colour of its own", () => {
    const own = [...html.matchAll(/<span\s[^>]*class="([^"]*)"/g)]
      .map((match) => (match[1] ?? "").split(" "))
      .filter((classes) =>
        classes.some((name) =>
          /^(text|bg|border)-(text-muted|negative|warning|cat-\w+)$/.test(name),
        ),
      );

    // Below zero, the surplus, the planned count, two dots, the ring and the diamond of day 3.
    expect(own).toHaveLength(7);
    for (const classes of own) {
      expect(classes.join(" ")).toMatch(/group-data-\[selected=true\]:(text|bg|border)-on-primary/);
    }
  });
});

describe.each(["light", "dark"] as const)("month grid contrast, %s theme", (theme) => {
  const ratio = (a: string, b: string) =>
    contrast(tokenRgb(`color-${a}`, theme), tokenRgb(`color-${b}`, theme));

  it("keeps the text of the selected cell at 4.5:1 or more", () => {
    expect(ratio("on-primary", "primary")).toBeGreaterThanOrEqual(4.5);
  });

  it("tells the selected cell from the card at 3:1 or more", () => {
    expect(ratio("primary", "surface")).toBeGreaterThanOrEqual(3);
  });

  it("keeps the text of a cell at 4.5:1 or more, at rest and hovered", () => {
    for (const ground of ["surface", "control"]) {
      for (const text of ["text", "text-muted", "negative", "warning"]) {
        expect(ratio(text, ground), `${text} on ${ground}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});
