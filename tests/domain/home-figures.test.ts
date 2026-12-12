import { describe, expect, it } from "vitest";

import type { ExchangeRate } from "../../src/domain/exchange-rate";
import { computeHomeFigures, type HomeAccount } from "../../src/domain/home-figures";
import type { ResolvedOccurrence } from "../../src/domain/occurrence-resolution";
import type { PlannedItemOccurrences, ProjectionFlow } from "../../src/domain/projection";

const TODAY = "2026-03-10";
const CHECKING = 1;
const SAVINGS = 2;
const USD_CHECKING = 3;
const ARCHIVED = 4;
const RENT_ITEM = 10;
// 1 USD = 0.5 EUR, scaled by 10^8.
const USD_RATE: ExchangeRate = { date: "2026-01-01", base: "USD", quote: "EUR", rate: 50_000_000 };

function account(overrides: Partial<HomeAccount> & Pick<HomeAccount, "id">): HomeAccount {
  return {
    name: `Account ${overrides.id}`,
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

let nextTransactionId = 1;
function flow(accountId: number, date: string, amount: number): ProjectionFlow {
  return {
    accountId,
    date,
    amount,
    source: { kind: "transaction", transactionId: nextTransactionId++ },
  };
}

function occurrence(overrides: Partial<ResolvedOccurrence> = {}): ResolvedOccurrence {
  return {
    nominalDate: "2026-03-20",
    date: "2026-03-20",
    versionIndex: 0,
    amount: -30_000,
    isAmountOverridden: false,
    isCancelled: false,
    expectedAmount: -30_000,
    links: [],
    linkedSum: 0,
    remaining: -30_000,
    status: "planned",
    period: null,
    ...overrides,
  };
}

function rent(occurrences: readonly ResolvedOccurrence[]): PlannedItemOccurrences {
  return {
    plannedItemId: RENT_ITEM,
    kind: "expense",
    accountId: CHECKING,
    destinationAccountId: null,
    occurrences,
  };
}

function figures({
  accounts = [account({ id: CHECKING })],
  realFlows = [],
  items = [],
  rates = [USD_RATE],
  today = TODAY,
}: {
  accounts?: HomeAccount[];
  realFlows?: ProjectionFlow[];
  items?: PlannedItemOccurrences[];
  rates?: ExchangeRate[];
  today?: string;
} = {}) {
  return computeHomeFigures({ accounts, realFlows, items, rates, referenceCurrency: "EUR", today });
}

describe("home figures", () => {
  it("available today counts transactions up to today, planned month end the later ones too", () => {
    const result = figures({
      realFlows: [flow(CHECKING, "2026-03-10", -1_000), flow(CHECKING, "2026-03-25", -2_000)],
    });

    expect(result.availableToday).toBe(99_000);
    expect(result.plannedMonthEnd).toBe(97_000);
    expect(result.referenceCurrency).toBe("EUR");
  });

  it("a transaction of the next month counts in neither figure", () => {
    const result = figures({ realFlows: [flow(CHECKING, "2026-04-01", -5_000)] });

    expect(result.availableToday).toBe(100_000);
    expect(result.plannedMonthEnd).toBe(100_000);
  });

  it("planned month end adds the unsettled occurrences dated up to the end of the month", () => {
    const result = figures({
      items: [rent([occurrence(), occurrence({ nominalDate: "2026-04-20", date: "2026-04-20" })])],
    });

    expect(result.availableToday).toBe(100_000);
    expect(result.plannedMonthEnd).toBe(70_000);
  });

  it("a settled occurrence is not counted a second time", () => {
    const settled = occurrence({
      nominalDate: "2026-03-05",
      date: "2026-03-05",
      status: "confirmed",
      remaining: 0,
      linkedSum: -30_000,
    });

    const result = figures({
      realFlows: [flow(CHECKING, "2026-03-05", -30_000)],
      items: [rent([settled])],
    });

    expect(result.availableToday).toBe(70_000);
    expect(result.plannedMonthEnd).toBe(70_000);
  });

  it("a cancelled occurrence counts nothing", () => {
    const result = figures({
      items: [rent([occurrence({ status: "cancelled", isCancelled: true })])],
    });

    expect(result.plannedMonthEnd).toBe(100_000);
  });

  it("leaves archived accounts out of the totals and the list", () => {
    const result = figures({
      accounts: [account({ id: CHECKING }), account({ id: ARCHIVED, archived: true })],
    });

    expect(result.availableToday).toBe(100_000);
    expect(result.accounts.map(({ id }) => id)).toEqual([CHECKING]);
  });

  it("converts an account in another currency at the rate of today", () => {
    const result = figures({
      accounts: [account({ id: CHECKING }), account({ id: USD_CHECKING, currency: "USD" })],
    });

    expect(result.availableToday).toBe(150_000);
    expect(result.plannedMonthEnd).toBe(150_000);
    expect(result.unconvertedCurrencies).toEqual([]);
  });

  it("leaves out and names a currency without a rate, but still lists its account", () => {
    const result = figures({
      accounts: [account({ id: CHECKING }), account({ id: USD_CHECKING, currency: "USD" })],
      realFlows: [flow(USD_CHECKING, "2026-03-01", -10_000)],
      rates: [],
    });

    expect(result.availableToday).toBe(100_000);
    expect(result.plannedMonthEnd).toBe(100_000);
    expect(result.unconvertedCurrencies).toEqual(["USD"]);
    expect(result.lowestCheckingPoint).toEqual({ amount: 100_000, date: TODAY });
    expect(result.accounts[1]).toMatchObject({
      id: USD_CHECKING,
      currency: "USD",
      balanceToday: 90_000,
      plannedMonthEnd: 90_000,
    });
  });

  it("a transfer between two counted accounts leaves the totals unchanged", () => {
    const result = figures({
      accounts: [account({ id: CHECKING }), account({ id: SAVINGS, kind: "savings" })],
      realFlows: [flow(CHECKING, "2026-03-08", -40_000), flow(SAVINGS, "2026-03-08", 40_000)],
    });

    expect(result.availableToday).toBe(200_000);
    expect(result.plannedMonthEnd).toBe(200_000);
  });

  it("a planned transfer into a chain that runs to an archived account moves nothing", () => {
    const transfer: PlannedItemOccurrences = {
      plannedItemId: RENT_ITEM,
      kind: "transfer",
      accountId: CHECKING,
      destinationAccountId: SAVINGS,
      occurrences: [occurrence()],
    };

    const result = figures({
      accounts: [
        account({ id: CHECKING }),
        account({ id: SAVINGS, kind: "savings", ceiling: 0, overflowAccountId: ARCHIVED }),
        account({ id: ARCHIVED, kind: "savings", archived: true }),
      ],
      items: [transfer],
    });

    expect(result.plannedMonthEnd).toBe(200_000);
    expect(result.accounts.map(({ plannedMonthEnd }) => plannedMonthEnd)).toEqual([
      100_000, 100_000,
    ]);
  });

  it("gives each open account its own figures in its currency, in the order given", () => {
    const result = figures({
      accounts: [
        account({ id: CHECKING, name: "Main", overflowAccountId: SAVINGS }),
        account({ id: SAVINGS, name: "Livret", kind: "savings", ceiling: 500_000 }),
        account({ id: USD_CHECKING, name: "Dollars", currency: "USD", openingBalance: 20_001 }),
      ],
      realFlows: [flow(SAVINGS, "2026-03-28", 7_000)],
      items: [rent([occurrence()])],
    });

    expect(result.accounts).toEqual([
      {
        id: CHECKING,
        name: "Main",
        kind: "checking",
        currency: "EUR",
        balanceToday: 100_000,
        plannedMonthEnd: 70_000,
        ceiling: null,
        overflowTargetName: "Livret",
      },
      {
        id: SAVINGS,
        name: "Livret",
        kind: "savings",
        currency: "EUR",
        balanceToday: 100_000,
        plannedMonthEnd: 107_000,
        ceiling: 500_000,
        overflowTargetName: null,
      },
      {
        id: USD_CHECKING,
        name: "Dollars",
        kind: "checking",
        currency: "USD",
        balanceToday: 20_001,
        plannedMonthEnd: 20_001,
        ceiling: null,
        overflowTargetName: null,
      },
    ]);
    // Each account is converted on its own, so the list sums to the totals.
    expect(result.availableToday).toBe(100_000 + 100_000 + 10_001);
    expect(result.plannedMonthEnd).toBe(70_000 + 107_000 + 10_001);
  });

  describe("lowest point of the checking accounts", () => {
    it("is the lowest daily total from today to the end of the month", () => {
      const result = figures({
        accounts: [account({ id: CHECKING }), account({ id: SAVINGS, kind: "savings" })],
        realFlows: [flow(CHECKING, "2026-03-15", -60_000), flow(CHECKING, "2026-03-27", 80_000)],
        items: [rent([occurrence()])],
      });

      expect(result.lowestCheckingPoint).toEqual({ amount: 10_000, date: "2026-03-20" });
    });

    it("counts the converted checking accounts in another currency", () => {
      const result = figures({
        accounts: [account({ id: CHECKING }), account({ id: USD_CHECKING, currency: "USD" })],
        realFlows: [flow(USD_CHECKING, "2026-03-15", -100_000)],
      });

      expect(result.lowestCheckingPoint).toEqual({ amount: 100_000, date: "2026-03-15" });
    });

    it("returns the first day when two days share the minimum", () => {
      const result = figures({
        realFlows: [
          flow(CHECKING, "2026-03-12", -20_000),
          flow(CHECKING, "2026-03-13", 20_000),
          flow(CHECKING, "2026-03-18", -20_000),
        ],
      });

      expect(result.lowestCheckingPoint).toEqual({ amount: 80_000, date: "2026-03-12" });
    });

    it("is the balance of today when today is the last day of the month", () => {
      const result = figures({
        today: "2026-03-31",
        realFlows: [flow(CHECKING, "2026-03-31", -1_000), flow(CHECKING, "2026-04-01", -50_000)],
      });

      expect(result.lowestCheckingPoint).toEqual({ amount: 99_000, date: "2026-03-31" });
      expect(result.plannedMonthEnd).toBe(99_000);
    });

    it("counts at today a past occurrence still open, which available today leaves out", () => {
      const result = figures({
        items: [rent([occurrence({ nominalDate: "2026-03-05", date: "2026-03-05" })])],
      });

      expect(result.availableToday).toBe(100_000);
      expect(result.lowestCheckingPoint).toEqual({ amount: 70_000, date: TODAY });
    });

    it("counts an account opened later in the month from its opening day", () => {
      const result = figures({
        accounts: [
          account({ id: CHECKING }),
          account({ id: USD_CHECKING, currency: "EUR", openingDate: "2026-03-20" }),
        ],
        realFlows: [flow(CHECKING, "2026-03-15", -50_000)],
      });

      expect(result.availableToday).toBe(100_000);
      expect(result.plannedMonthEnd).toBe(150_000);
      expect(result.accounts[1]).toMatchObject({ balanceToday: 0, plannedMonthEnd: 100_000 });
      expect(result.lowestCheckingPoint).toEqual({ amount: 50_000, date: "2026-03-15" });
    });

    it("is null without a checking account", () => {
      const result = figures({ accounts: [account({ id: SAVINGS, kind: "savings" })] });

      expect(result.lowestCheckingPoint).toBeNull();
    });
  });
});
