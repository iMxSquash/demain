import { describe, expect, it } from "vitest";

import type { ExchangeRate } from "../../src/domain/exchange-rate";
import { percentShares } from "../../src/domain/money";
import {
  computeMonthOverview,
  largestOutflow,
  monthFigures,
  outflowsByCategory,
  recentTransactions,
  savingsFill,
  upcomingToMonthEnd,
  type MonthAccount,
  type MonthCategory,
  type MonthTransaction,
  type UpcomingItem,
} from "../../src/domain/month-figures";
import type { ResolvedOccurrence } from "../../src/domain/occurrence-resolution";
import { computeMonthlySynthesis } from "../../src/domain/synthesis";

const TODAY = "2026-03-10";
const CHECKING = 1;
const SAVINGS = 2;
const USD = 3;
const CLOSED = 4;
// 1 USD = 0.5 EUR from March 1st, scaled by 10^8.
const USD_RATE: ExchangeRate = { date: "2026-03-01", base: "USD", quote: "EUR", rate: 50_000_000 };

const HOUSING = 10;
const FOOD = 11;
const LEISURE = 12;
const TRANSPORT = 13;
const HEALTH = 14;
const CATEGORIES: MonthCategory[] = [
  { id: HOUSING, name: "Housing", color: "peach" },
  { id: FOOD, name: "Food", color: "sky" },
  // A key a later release wrote: it reads as neutral.
  { id: LEISURE, name: "Leisure", color: "ultraviolet" },
  { id: TRANSPORT, name: "Transport", color: "neutral" },
  { id: HEALTH, name: "Health", color: "neutral" },
];

function account(overrides: Partial<MonthAccount> & Pick<MonthAccount, "id">): MonthAccount {
  return {
    kind: "checking",
    currency: "EUR",
    openingDate: "2026-01-01",
    openingBalance: 100_000,
    ceiling: null,
    overflowAccountId: null,
    archived: false,
    ...overrides,
  };
}

const ACCOUNTS = [
  account({ id: CHECKING }),
  account({ id: SAVINGS, kind: "savings", openingBalance: 37_000, ceiling: 100_000 }),
  account({ id: USD, currency: "USD", openingBalance: 0 }),
];

let nextId = 100;
function tx(overrides: Partial<MonthTransaction>): MonthTransaction {
  const amount = overrides.amount ?? -1_000;
  return {
    id: nextId++,
    accountId: CHECKING,
    date: "2026-03-05",
    amount,
    kind: amount < 0 ? "expense" : "income",
    transferCounterpartId: null,
    label: "LINE",
    categoryId: null,
    ...overrides,
  };
}

function transfer(from: number, to: number, amount: number, date: string): MonthTransaction[] {
  const outId = nextId++;
  const inId = nextId++;
  return [
    tx({
      id: outId,
      accountId: from,
      amount: -amount,
      date,
      kind: "transfer",
      transferCounterpartId: inId,
      label: "MOVE",
    }),
    tx({
      id: inId,
      accountId: to,
      amount,
      date,
      kind: "transfer",
      transferCounterpartId: outId,
      label: "MOVE",
    }),
  ];
}

const base = { referenceCurrency: "EUR", rates: [USD_RATE], today: TODAY };

describe("monthFigures", () => {
  it("sums In and Out from the 1st to today, without transfer legs or later lines", () => {
    const transactions = [
      tx({ amount: 250_000, date: "2026-03-01" }),
      tx({ amount: -40_000, date: "2026-03-10" }),
      tx({ amount: -2_000, date: "2026-03-11" }),
      tx({ amount: -9_999, date: "2026-02-28" }),
      ...transfer(CHECKING, SAVINGS, 30_000, "2026-03-03"),
    ];

    const figures = monthFigures({ ...base, accounts: ACCOUNTS, transactions });

    expect(figures).toEqual({
      in: 250_000,
      out: -40_000,
      net: 210_000,
      saved: 30_000,
      unconvertedCurrencies: [],
    });
  });

  it("matches the monthly synthesis: Saved is its savings, Net its net, a later transfer left out", () => {
    const transactions = [
      tx({ amount: 250_000 }),
      tx({ amount: -40_000 }),
      tx({ accountId: USD, amount: -3_001 }),
      tx({ accountId: USD, amount: 1_001 }),
      ...transfer(CHECKING, SAVINGS, 30_000, "2026-03-03"),
      ...transfer(SAVINGS, CHECKING, 5_000, "2026-03-04"),
      ...transfer(CHECKING, SAVINGS, 70_000, "2026-03-20"),
    ];

    const figures = monthFigures({ ...base, accounts: ACCOUNTS, transactions });
    const synthesis = computeMonthlySynthesis({
      accounts: ACCOUNTS,
      transactions: transactions.filter((line) => line.date <= TODAY),
      referenceCurrency: "EUR",
      exchangeRates: [USD_RATE],
      throughMonth: "2026-03",
    }).at(-1)!;

    expect(figures.saved).toBe(25_000);
    expect(figures.saved).toBe(synthesis.savings);
    expect(figures.net).toBe(synthesis.net);
    // 1 001 USD is 501 EUR (half away from zero), 3 001 USD is 1 501 EUR.
    expect(figures).toMatchObject({ in: 250_501, out: -41_501 });
  });

  it("counts the moves of an account emptied and archived in the month", () => {
    const closed = account({ id: CLOSED, openingBalance: 20_000, archived: true });
    const transactions = [
      tx({ accountId: CLOSED, amount: -5_000, date: "2026-03-02" }),
      ...transfer(CLOSED, SAVINGS, 15_000, "2026-03-03"),
    ];

    const figures = monthFigures({ ...base, accounts: [...ACCOUNTS, closed], transactions });

    expect(figures).toMatchObject({ out: -5_000, net: -5_000, saved: 15_000 });
  });

  it("leaves out a flow without a rate on its date and names its currency", () => {
    const transactions = [
      tx({ amount: -1_000 }),
      tx({ accountId: USD, amount: -2_000, date: "2026-03-01" }),
    ];

    const figures = monthFigures({ ...base, rates: [], accounts: ACCOUNTS, transactions });

    expect(figures).toMatchObject({ out: -1_000, unconvertedCurrencies: ["USD"] });
    // A transfer between two non savings accounts feeds no figure: no currency is named for it.
    const moved = monthFigures({
      ...base,
      rates: [],
      accounts: ACCOUNTS,
      transactions: transfer(USD, CHECKING, 1_000, "2026-03-02"),
    });
    expect(moved.unconvertedCurrencies).toEqual([]);
  });

  it("gives zeros for a month without any flow", () => {
    const figures = monthFigures({ ...base, accounts: ACCOUNTS, transactions: [] });

    expect(Object.is(figures.out, 0)).toBe(true);
    expect(figures).toEqual({ in: 0, out: 0, net: 0, saved: 0, unconvertedCurrencies: [] });
  });
});

describe("outflowsByCategory", () => {
  const input = (transactions: MonthTransaction[]) => ({
    ...base,
    accounts: ACCOUNTS,
    categories: CATEGORIES,
    transactions,
  });

  it("lists Out by category, largest first, the uncategorized as a line, the rest as other", () => {
    const rows = outflowsByCategory(
      input([
        tx({ amount: -45_000, categoryId: HOUSING }),
        tx({ amount: -10_000, categoryId: FOOD }),
        tx({ amount: -10_000, categoryId: FOOD }),
        tx({ amount: 3_000, categoryId: FOOD }),
        tx({ amount: -15_000 }),
        tx({ amount: -6_000, categoryId: LEISURE }),
        tx({ amount: -3_000, categoryId: TRANSPORT }),
        tx({ amount: -1_000, categoryId: HEALTH }),
        tx({ amount: -7_000, categoryId: HOUSING, date: "2026-03-11" }),
        ...transfer(CHECKING, SAVINGS, 30_000, "2026-03-03"),
      ]),
    );

    expect(rows).toEqual([
      {
        kind: "category",
        categoryId: HOUSING,
        name: "Housing",
        colorKey: "peach",
        amount: -45_000,
        share: 50,
      },
      {
        kind: "category",
        categoryId: FOOD,
        name: "Food",
        colorKey: "sky",
        amount: -20_000,
        share: 22,
      },
      { kind: "uncategorized", amount: -15_000, share: 17 },
      {
        kind: "category",
        categoryId: LEISURE,
        name: "Leisure",
        colorKey: "neutral",
        amount: -6_000,
        share: 7,
      },
      { kind: "other", amount: -4_000, share: 4 },
    ]);
  });

  it("adds up to Out", () => {
    const transactions = [
      tx({ amount: -45_000, categoryId: HOUSING }),
      tx({ accountId: USD, amount: -3_001, categoryId: FOOD }),
      tx({ amount: -1_000 }),
    ];

    const rows = outflowsByCategory(input(transactions));
    const { out } = monthFigures(input(transactions));

    expect(rows.reduce((sum, row) => sum + row.amount, 0)).toBe(out);
  });

  it("breaks a tie by category id, the uncategorized after them", () => {
    const rows = outflowsByCategory(
      input([
        tx({ amount: -1_000 }),
        tx({ amount: -1_000, categoryId: FOOD }),
        tx({ amount: -1_000, categoryId: HOUSING }),
      ]),
    );

    expect(rows.map((row) => (row.kind === "category" ? row.categoryId : row.kind))).toEqual([
      HOUSING,
      FOOD,
      "uncategorized",
    ]);
    expect(rows.map((row) => row.share)).toEqual([34, 33, 33]);
  });

  it("gives an empty list without any outflow", () => {
    expect(outflowsByCategory(input([tx({ amount: 5_000 })]))).toEqual([]);
  });
});

describe("percentShares", () => {
  it("rounds to whole percentages adding up to 100 by largest remainder", () => {
    expect(percentShares([1, 1, 1])).toEqual([34, 33, 33]);
    expect(percentShares([400, 200, 100, 100])).toEqual([50, 25, 13, 12]);
    expect(percentShares([])).toEqual([]);
  });
});

describe("largestOutflow", () => {
  const rows = (transactions: MonthTransaction[]) =>
    outflowsByCategory({ ...base, accounts: ACCOUNTS, categories: CATEGORIES, transactions });

  it("names the largest categorized line with the share of its row", () => {
    const outflows = rows([
      tx({ amount: -60_000 }),
      tx({ amount: -30_000, categoryId: HOUSING }),
      tx({ amount: -10_000, categoryId: FOOD }),
    ]);

    expect(largestOutflow(outflows)).toEqual({
      categoryId: HOUSING,
      name: "Housing",
      colorKey: "peach",
      amount: -30_000,
      share: 30,
    });
  });

  it("is null when nothing is categorized", () => {
    expect(largestOutflow(rows([tx({ amount: -60_000 })]))).toBeNull();
    expect(largestOutflow([])).toBeNull();
  });
});

describe("recentTransactions", () => {
  it("lists at most 6 lines up to today, newest first, a transfer once by its outgoing leg", () => {
    const moved = transfer(CHECKING, SAVINGS, 30_000, "2026-03-09");
    const transactions = [
      tx({ id: 1, date: "2026-03-01", categoryId: FOOD }),
      tx({ id: 2, date: "2026-03-02" }),
      tx({ id: 3, date: "2026-03-08", accountId: USD, amount: -500 }),
      tx({ id: 4, date: "2026-03-08", categoryId: HOUSING, label: "RENT" }),
      tx({ id: 5, date: "2026-03-07" }),
      tx({ id: 6, date: "2026-03-06" }),
      tx({ id: 7, date: "2026-03-11" }),
      tx({ id: 8, date: "2026-02-20", accountId: CLOSED }),
      ...moved,
    ];
    const closed = account({ id: CLOSED, archived: true });

    const recent = recentTransactions({
      accounts: [...ACCOUNTS, closed],
      categories: CATEGORIES,
      transactions,
      today: TODAY,
    });

    expect(recent.map((line) => line.id)).toEqual([moved[0]!.id, 4, 3, 5, 6, 2]);
    expect(recent[0]).toMatchObject({
      date: "2026-03-09",
      amount: -30_000,
      currency: "EUR",
      isTransfer: true,
      category: null,
    });
    expect(recent[1]).toEqual({
      id: 4,
      date: "2026-03-08",
      label: "RENT",
      accountId: CHECKING,
      amount: -1_000,
      currency: "EUR",
      isTransfer: false,
      category: { id: HOUSING, name: "Housing", colorKey: "peach" },
    });
    expect(recent[2]).toMatchObject({ currency: "USD", amount: -500, category: null });
  });
});

function occurrence(overrides: Partial<ResolvedOccurrence>): ResolvedOccurrence {
  return {
    nominalDate: "2026-03-20",
    date: "2026-03-20",
    amount: -10_000,
    versionIndex: 0,
    isAmountOverridden: false,
    isCancelled: false,
    expectedAmount: -10_000,
    links: [],
    linkedSum: 0,
    remaining: -10_000,
    status: "planned",
    period: null,
    ...overrides,
  };
}

function item(
  overrides: Partial<UpcomingItem> & Pick<UpcomingItem, "plannedItemId">,
): UpcomingItem {
  return {
    name: `Item ${overrides.plannedItemId}`,
    kind: "expense",
    accountId: CHECKING,
    categoryId: null,
    isProvision: false,
    occurrences: [],
    ...overrides,
  };
}

describe("upcomingToMonthEnd", () => {
  it("lists planned and partial occurrences after today to the month end, by date then label", () => {
    const items = [
      item({
        plannedItemId: 1,
        name: "Rent",
        categoryId: HOUSING,
        occurrences: [
          occurrence({ date: "2026-03-10", nominalDate: "2026-03-10" }),
          occurrence({ date: "2026-03-25", nominalDate: "2026-03-25" }),
          occurrence({ date: "2026-04-01", nominalDate: "2026-04-01" }),
        ],
      }),
      item({
        plannedItemId: 2,
        name: "Groceries",
        isProvision: true,
        categoryId: FOOD,
        occurrences: [
          occurrence({
            date: "2026-03-25",
            expectedAmount: -40_000,
            linkedSum: -21_200,
            remaining: -18_800,
            status: "partial",
          }),
        ],
      }),
      item({
        plannedItemId: 3,
        name: "Paid",
        occurrences: [
          occurrence({ date: "2026-03-15", status: "confirmed", remaining: 0 }),
          occurrence({ date: "2026-03-16", status: "overdue" }),
          occurrence({ date: "2026-03-17", status: "cancelled" }),
        ],
      }),
      item({
        plannedItemId: 4,
        name: "To savings",
        kind: "transfer",
        accountId: USD,
        occurrences: [occurrence({ date: "2026-03-11", remaining: -5_000 })],
      }),
    ];

    const upcoming = upcomingToMonthEnd({
      accounts: ACCOUNTS,
      categories: CATEGORIES,
      items,
      today: TODAY,
    });

    expect(upcoming.map((row) => [row.date, row.label])).toEqual([
      ["2026-03-11", "To savings"],
      ["2026-03-25", "Groceries"],
      ["2026-03-25", "Rent"],
    ]);
    expect(upcoming[0]).toEqual({
      plannedItemId: 4,
      nominalDate: "2026-03-20",
      date: "2026-03-11",
      label: "To savings",
      accountId: USD,
      category: null,
      amount: -5_000,
      currency: "USD",
      isTransfer: true,
      provision: null,
    });
    expect(upcoming[1]).toMatchObject({
      category: { id: FOOD, name: "Food", colorKey: "sky" },
      amount: -18_800,
      currency: "EUR",
      isTransfer: false,
      // 18 800 of 40 000 is 47 %.
      provision: { remaining: -18_800, planned: -40_000, percentLeft: 47 },
    });
  });

  it("rounds the share left of a provision down and keeps a zero plan finite", () => {
    const upcoming = upcomingToMonthEnd({
      accounts: ACCOUNTS,
      categories: CATEGORIES,
      today: TODAY,
      items: [
        item({
          plannedItemId: 1,
          isProvision: true,
          occurrences: [
            occurrence({ expectedAmount: -1_000, remaining: -996 }),
            occurrence({ date: "2026-03-21", expectedAmount: 0, remaining: 0 }),
          ],
        }),
      ],
    });

    expect(upcoming.map((row) => row.provision?.percentLeft)).toEqual([99, 0]);
  });
});

describe("savingsFill", () => {
  it("is the balance over the ceiling, bounded and rounded down", () => {
    expect(savingsFill(37_000, 100_000)).toEqual({ percent: 37, isFull: false });
    expect(savingsFill(99_600, 100_000)).toEqual({ percent: 99, isFull: false });
    expect(savingsFill(100_000, 100_000)).toEqual({ percent: 100, isFull: true });
    expect(savingsFill(150_000, 100_000)).toEqual({ percent: 100, isFull: true });
    expect(savingsFill(-5_000, 100_000)).toEqual({ percent: 0, isFull: false });
    expect(savingsFill(0, 0)).toEqual({ percent: 100, isFull: true });
    expect(savingsFill(-500, 0)).toEqual({ percent: 100, isFull: true });
  });

  it("is null without a ceiling", () => {
    expect(savingsFill(37_000, null)).toBeNull();
  });
});

describe("computeMonthOverview", () => {
  it("gives every block in one object", () => {
    const closed = account({ id: CLOSED, kind: "savings", ceiling: 1_000, archived: true });
    const transactions = [
      tx({ amount: -45_000, categoryId: HOUSING }),
      ...transfer(CHECKING, SAVINGS, 30_000, "2026-03-03"),
      ...transfer(CHECKING, SAVINGS, 70_000, "2026-03-20"),
    ];

    const overview = computeMonthOverview({
      ...base,
      accounts: [...ACCOUNTS, closed],
      categories: CATEGORIES,
      transactions,
      items: [item({ plannedItemId: 1, occurrences: [occurrence({})] })],
    });

    expect(overview).toMatchObject({
      month: "2026-03",
      referenceCurrency: "EUR",
      figures: { in: 0, out: -45_000, net: -45_000, saved: 30_000 },
      outflowsByCategory: [{ categoryId: HOUSING, share: 100 }],
      largestOutflow: { categoryId: HOUSING, share: 100 },
    });
    expect(overview.recentTransactions).toHaveLength(2);
    expect(overview.upcomingToMonthEnd).toHaveLength(1);
    // Today's balance: 37 000 + 30 000, the transfer of the 20th not yet.
    expect(overview.savingsFill).toEqual([
      { accountId: CHECKING, fill: null },
      { accountId: SAVINGS, fill: { percent: 67, isFull: false } },
      { accountId: USD, fill: null },
    ]);
  });
});
