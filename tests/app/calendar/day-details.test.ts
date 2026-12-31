// The day details of the calendar in Brume (DESIGN.md section 26, "Day details").
import { NextIntlClientProvider } from "next-intl";
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import messages from "../../../messages/en.json";
import { DayDetails } from "../../../src/app/calendar/day-details";
import { MonthGridClient } from "../../../src/app/calendar/month-grid-client";
import type { CalendarDay, CalendarEntry } from "../../../src/ledger/calendar";

const groceries: CalendarEntry = {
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
  unplacedSurplus: null,
  routingInvalid: false,
  override: null,
  isEditable: false,
  plannedKind: null,
  canSettle: false,
};
const rent: CalendarEntry = {
  ...groceries,
  id: "p4:2026-11-03",
  kind: "planned",
  label: "Rent",
  status: "overdue",
  categoryId: null,
  plannedItemId: 4,
  nominalDate: "2026-11-03",
  plannedKind: "expense",
  isEditable: true,
  canSettle: true,
};

function render(day: Partial<CalendarDay> = {}, todayWord: string | null = null): string {
  const props: ComponentProps<typeof DayDetails> = {
    day: {
      date: "2026-11-03",
      entries: [groceries, rent],
      balance: -123_456,
      isBelowZero: true,
      ...day,
    },
    todayWord,
    currency: "EUR",
    counts: "1 real, 1 planned",
    accounts: [{ id: 1, name: "Checking" }],
    categoryColors: { 7: "peach" },
    locale: "en",
    entryText: {
      kinds: { real: "Real", planned: "Planned, dated" },
      statuses: {
        planned: "Planned",
        partial: "Partial",
        confirmed: "Confirmed",
        overdue: "Overdue",
        cancelled: "Cancelled",
      },
      unplacedSurplus: (amount, account) => `${amount} stays in ${account}`,
      routingInvalid: "Invalid chain",
      transferTo: (from, to) => `${from} to ${to}`,
      change: "Change",
      changeTitle: (name, date) => `Change ${name}, ${date}`,
      actions: {
        expense: "Mark as paid",
        income: "Mark as received",
        transfer: "Mark as transferred",
        expensePending: "Marking as paid…",
        incomePending: "Marking as received…",
        transferPending: "Marking as transferred…",
        link: "Link a transaction",
      },
    },
    text: { balance: "End-of-day balance", noEntries: "No entries.", belowZero: "Below zero" },
  };
  return renderToStaticMarkup(
    createElement(
      NextIntlClientProvider,
      { locale: "en", messages } as ComponentProps<typeof NextIntlClientProvider>,
      createElement(DayDetails, props),
    ),
  );
}

describe("day details", () => {
  it("is one card whose entries are rows, never a table card inside it", () => {
    const html = render();

    expect(html.match(/rounded-card bg-surface/g)).toHaveLength(1);
    expect(html).not.toContain("<table");
    expect(html.match(/<li[\s>]/g)).toHaveLength(2);
    expect(html).toMatch(/<h4[^>]*>1 real, 1 planned<\/h4>/);
  });

  it("dashes the planned entry only, and says its status in words", () => {
    const [real = "", planned = ""] = render().split("<li").slice(1);

    expect(real).toContain("border-divider");
    expect(real).not.toContain("border-dashed");
    expect(planned).toContain("border-dashed border-border-control");
    expect(planned).toMatch(/<svg.*?<\/svg>Overdue/);
    expect(real).toContain("bg-cat-peach");
  });

  it("draws the balance through Amount with quiet decimals, and Below zero in words", () => {
    const html = render();

    expect(html).toMatch(/<span data-amount="">[^<]*(<span[^>]*>[^<]*<\/span>[^<]*)+<\/span>/);
    expect(html).toContain('<span class="text-text-dim">.56</span>');
    expect(html).toMatch(/text-negative[^>]*>Below zero</);
  });

  it("offers the three actions of an open occurrence as named icon buttons", () => {
    const html = render();

    for (const tip of ["Mark as paid", "Link a transaction", "Change"]) {
      expect(html).toContain(`data-tip="${tip}"`);
    }
    expect(html).toContain('aria-label="Mark as paid, Rent, Nov 3, 2026"');
    expect(html).toContain(">Change Rent, Nov 3, 2026<");
  });

  it("says Today after the date on today, and that a day has no entry", () => {
    expect(render({}, "Today")).toMatch(/<h3[^>]*>Tuesday, November 3, 2026<span[^>]*>Today</);
    const empty = render({ entries: [] });
    expect(empty).toContain("No entries.");
    expect(empty).not.toContain("<li");
  });
});

describe("month grid announcement", () => {
  it("holds the selected day in a hidden status line from the start", () => {
    const props: ComponentProps<typeof MonthGridClient> = {
      month: "2026-11",
      weekStart: 1,
      today: "2026-11-03",
      details: {},
      dayNames: { "2026-11-03": "Tuesday, November 3, 2026" },
      children: null,
    };

    expect(renderToStaticMarkup(createElement(MonthGridClient, props))).toContain(
      '<p role="status" class="sr-only">Tuesday, November 3, 2026</p>',
    );
  });
});
