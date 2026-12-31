import { describe, expect, it } from "vitest";

import { searchCalendarMonth } from "../../../src/app/calendar/calendar-search";
import type { CalendarEntry, CalendarMonth } from "../../../src/ledger/calendar";

const entry = (over: Partial<CalendarEntry>) =>
  ({
    id: "t1",
    date: "2026-11-02",
    kind: "real",
    label: "Loyer",
    accountId: 1,
    destinationAccountId: null,
    categoryId: null,
    categoryName: null,
    ...over,
  }) as CalendarEntry;

const MONTH: CalendarMonth = {
  month: "2026-11",
  currency: "EUR",
  days: [
    {
      date: "2026-11-01",
      entries: [
        entry({ id: "t1", categoryId: 7, categoryName: "Logement" }),
        entry({ id: "p1", kind: "planned", label: "Épargne", destinationAccountId: 2 }),
      ],
      balance: 100,
      isBelowZero: false,
    },
    {
      date: "2026-11-02",
      entries: [entry({ id: "t2", label: "Cinéma" })],
      balance: -5,
      isBelowZero: true,
    },
  ],
  firstDayBelowZero: "2026-11-02",
  unconvertedCurrencies: [],
};
const NAMES = new Map([
  [1, "Courant"],
  [2, "Livret"],
]);
const NOTHING = { q: "", kind: "", category: "" } as const;

const search = (query: Partial<Parameters<typeof searchCalendarMonth>[1]>) => {
  const { calendar, found } = searchCalendarMonth(MONTH, { ...NOTHING, ...query }, (id) =>
    NAMES.get(id)!,
  );
  return { ids: calendar.days.map((day) => day.entries.map(({ id }) => id)), found, calendar };
};

describe("searchCalendarMonth", () => {
  it("gives the month itself when nothing is searched", () => {
    expect(search({}).calendar).toBe(MONTH);
    expect(search({}).found).toBeNull();
  });

  it.each([
    ["a label with a typo", { q: "cienma" }, [[], ["t2"]], false],
    ["a category", { q: "logement" }, [["t1"], []], true],
    ["the account a transfer goes to", { q: "livret" }, [["p1"], []], true],
    ["a kind", { kind: "real" }, [["t1"], ["t2"]], true],
    ["a category filter", { category: "7" }, [["t1"], []], true],
    ["a text and a kind together", { q: "loyer", kind: "planned" }, [[], []], false],
  ] as const)("finds %s", (_name, query, ids, isExact) => {
    expect(search(query)).toMatchObject({ ids, found: { count: ids.flat().length, isExact } });
  });

  it("keeps every day with the balance of all its entries", () => {
    const { calendar } = search({ q: "nothing like it" });

    expect(
      calendar.days.map(({ date, balance, isBelowZero }) => [date, balance, isBelowZero]),
    ).toEqual([
      ["2026-11-01", 100, false],
      ["2026-11-02", -5, true],
    ]);
    expect(calendar.firstDayBelowZero).toBe("2026-11-02");
  });
});
