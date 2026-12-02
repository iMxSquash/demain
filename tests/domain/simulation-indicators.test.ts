import { describe, expect, it } from "vitest";

import { addDays } from "../../src/domain/calendar-date";
import type { ExchangeRate } from "../../src/domain/exchange-rate";
import type { DailyBalance, FlowSource } from "../../src/domain/projection";
import type { SimulatedFlow, SimulationResult } from "../../src/domain/simulation";
import {
  computeIndicators,
  expensesByCategory,
  monthlyIncomeAndExpenses,
  totalCost,
  type IndicatorAccount,
  type IndicatorOptions,
} from "../../src/domain/simulation-indicators";

const TODAY = "2026-12-10";
const RANGE_FROM = "2026-12-01";
const RANGE_TO = "2027-03-31";
const CHECKING = 1;
const SAVINGS = 2;
const OTHER = 3;
const US_CHECKING = 4;
const CHF_SAVINGS = 5;
const ARCHIVED = 6;
/** 1 USD is worth 0.92 EUR, scaled by 10^8. */
const USD_TO_EUR = 92_000_000;

const checking: IndicatorAccount = {
  id: CHECKING,
  currency: "EUR",
  kind: "checking",
  archived: false,
};
const savings: IndicatorAccount = {
  id: SAVINGS,
  currency: "EUR",
  kind: "savings",
  archived: false,
};
const other: IndicatorAccount = { id: OTHER, currency: "EUR", kind: "other", archived: false };
const usChecking: IndicatorAccount = { ...checking, id: US_CHECKING, currency: "USD" };
const chfSavings: IndicatorAccount = { ...savings, id: CHF_SAVINGS, currency: "CHF" };
const archived: IndicatorAccount = { ...checking, id: ARCHIVED, archived: true };

const rates: ExchangeRate[] = [
  { date: "2026-01-01", base: "USD", quote: "EUR", rate: 50_000_000 },
  { date: "2026-12-05", base: "USD", quote: "EUR", rate: USD_TO_EUR },
  { date: "2027-01-01", base: "USD", quote: "EUR", rate: 150_000_000 },
];

function options(overrides: Partial<IndicatorOptions> = {}): IndicatorOptions {
  return {
    referenceCurrency: "EUR",
    rates,
    today: TODAY,
    range: { from: RANGE_FROM, to: RANGE_TO },
    savingsDate: "2027-01-31",
    ...overrides,
  };
}

/**
 * One day per date of the range; each account gets the balance its function gives for the date,
 * or no entry when it returns undefined (an account not open yet).
 */
function days(
  balances: Record<number, (date: string) => number | undefined>,
  range = { from: RANGE_FROM, to: RANGE_TO },
): DailyBalance[] {
  const result: DailyBalance[] = [];
  for (let date = range.from; date <= range.to; date = addDays(date, 1)) {
    const day = new Map<number, number>();
    for (const [id, balanceOn] of Object.entries(balances)) {
      const balance = balanceOn(date);
      if (balance !== undefined) day.set(Number(id), balance);
    }
    result.push({ date, balances: day });
  }
  return result;
}

const constant = (balance: number) => (): number => balance;

function simulation(dailyBalances: DailyBalance[], flows: SimulatedFlow[] = []): SimulationResult {
  return { days: dailyBalances, transfers: [], simulatedTransfers: [], flows };
}

const TRANSACTION: FlowSource = { kind: "transaction", transactionId: 1 };

function flow(overrides: Partial<SimulatedFlow> = {}): SimulatedFlow {
  return {
    accountId: CHECKING,
    date: "2026-12-15",
    amount: -1000,
    source: TRANSACTION,
    categoryId: null,
    external: true,
    ...overrides,
  };
}

describe("computeIndicators", () => {
  it("the final balance is the total of active accounts on the last day", () => {
    const result = simulation(
      days({
        [CHECKING]: (date) => (date === RANGE_TO ? 120000 : 100000),
        [SAVINGS]: constant(300000),
        [ARCHIVED]: constant(999999),
      }),
    );

    const indicators = computeIndicators(result, [checking, savings, archived], options());

    expect(indicators.finalBalance).toBe(420000);
  });

  it("the minimum balance is searched from today and keeps the first day it is reached", () => {
    const lows: Record<string, number> = {
      "2026-12-05": -50000,
      "2027-01-12": 10000,
      "2027-02-20": 10000,
    };
    const result = simulation(days({ [CHECKING]: (date) => lows[date] ?? 80000 }));

    const indicators = computeIndicators(result, [checking], options());

    expect(indicators.minimum).toEqual({ amount: 10000, date: "2027-01-12" });
  });

  it("savings at a date add only savings accounts", () => {
    const secondSavings: IndicatorAccount = { ...savings, id: 7 };
    const result = simulation(
      days({
        [CHECKING]: constant(100000),
        [SAVINGS]: (date) => (date === "2027-01-31" ? 250000 : 200000),
        7: constant(40000),
        [OTHER]: constant(70000),
      }),
    );

    const indicators = computeIndicators(
      result,
      [checking, savings, secondSavings, other],
      options(),
    );

    expect(indicators.savingsAt).toEqual({ date: "2027-01-31", amount: 290000 });
  });

  it("month-end curves split checking and savings and leave other accounts out", () => {
    const monthEnd: Record<string, number> = {
      "2026-12-31": 1000,
      "2027-01-31": 2000,
      "2027-02-28": 3000,
      "2027-03-31": 4000,
    };
    const result = simulation(
      days({
        [CHECKING]: (date) => monthEnd[date] ?? 0,
        [SAVINGS]: (date) => (monthEnd[date] ?? 0) * 10,
        [OTHER]: constant(500000),
      }),
    );

    const indicators = computeIndicators(result, [checking, savings, other], options());

    expect(indicators.monthEnds).toEqual([
      { month: "2026-12", checking: 1000, savings: 10000 },
      { month: "2027-01", checking: 2000, savings: 20000 },
      { month: "2027-02", checking: 3000, savings: 30000 },
      { month: "2027-03", checking: 4000, savings: 40000 },
    ]);
    expect(indicators.finalBalance).toBe(4000 + 40000 + 500000);
  });

  it("a partial last month ends on the range end", () => {
    const range = { from: RANGE_FROM, to: "2027-03-15" };
    const result = simulation(
      days({ [CHECKING]: (date) => (date === "2027-03-15" ? 7000 : 1000) }, range),
    );

    const indicators = computeIndicators(result, [checking], options({ range }));

    expect(indicators.monthEnds.at(-1)).toEqual({ month: "2027-03", checking: 7000, savings: 0 });
    expect(indicators.monthEnds).toHaveLength(4);
  });

  it("converts each account with the latest known rate", () => {
    const result = simulation(days({ [US_CHECKING]: constant(10000) }));

    const indicators = computeIndicators(result, [usChecking], options());

    expect(indicators.finalBalance).toBe(9200);
    expect(indicators.monthEnds[0]).toEqual({ month: "2026-12", checking: 9200, savings: 0 });
    expect(indicators.missingRates).toEqual([]);
  });

  it("leaves out an account without rate and names its currency", () => {
    const chfOther: IndicatorAccount = { ...other, id: 8, currency: "CHF" };
    const result = simulation(
      days({
        [CHECKING]: constant(100000),
        [CHF_SAVINGS]: constant(500000),
        8: constant(-900000),
      }),
    );

    const indicators = computeIndicators(result, [checking, chfSavings, chfOther], options());

    expect(indicators.finalBalance).toBe(100000);
    expect(indicators.minimum).toEqual({ amount: 100000, date: TODAY });
    expect(indicators.savingsAt.amount).toBe(0);
    expect(indicators.missingRates).toEqual(["CHF"]);
  });

  it("external outflows count expenses and loan payments, not transfers, incomes or interest", () => {
    const loanPayment: FlowSource = { kind: "modification", modificationId: 3 };
    const result = simulation(days({ [CHECKING]: constant(0), [SAVINGS]: constant(0) }), [
      flow({ amount: -1500 }),
      flow({ amount: -20000, source: loanPayment }),
      flow({ amount: 300000, source: loanPayment }),
      flow({ amount: 250000 }),
      flow({ accountId: SAVINGS, amount: 1200, source: { kind: "estimate", categoryId: null } }),
      flow({ amount: -40000, external: false }),
      flow({ accountId: SAVINGS, amount: 40000, external: false }),
    ]);

    const indicators = computeIndicators(result, [checking, savings], options());

    expect(indicators.externalOutflows).toBe(21500);
  });

  it("external outflows leave out flows outside today to the range end, of archived or unknown accounts, or without rate", () => {
    const result = simulation(days({ [CHECKING]: constant(0) }), [
      flow({ date: "2026-12-09", amount: -100 }),
      flow({ date: TODAY, amount: -1000 }),
      flow({ date: RANGE_TO, amount: -2000 }),
      flow({ date: "2027-04-01", amount: -400 }),
      flow({ accountId: US_CHECKING, amount: -10000 }),
      flow({ accountId: US_CHECKING, date: "2027-02-01", amount: -5 }),
      flow({ accountId: US_CHECKING, date: "2027-02-02", amount: -5 }),
      flow({ accountId: CHF_SAVINGS, amount: -5000 }),
      flow({ accountId: ARCHIVED, amount: -7000 }),
      flow({ accountId: 99, amount: -8000 }),
    ]);

    const indicators = computeIndicators(
      result,
      [checking, usChecking, chfSavings, archived],
      options(),
    );

    // Each flow converts on its own at the rate of today: 5 USD cents give 5 EUR cents twice.
    expect(indicators.externalOutflows).toBe(1000 + 2000 + 9200 + 10);
    expect(indicators.missingRates).toEqual(["CHF"]);
  });

  it("an account with no balance on a day counts as zero that day", () => {
    const result = simulation(
      days({
        [CHECKING]: constant(50000),
        [SAVINGS]: (date) => (date >= "2027-02-01" ? 30000 : undefined),
      }),
    );

    const indicators = computeIndicators(result, [checking, savings], options());

    expect(indicators.monthEnds[0]).toEqual({ month: "2026-12", checking: 50000, savings: 0 });
    expect(indicators.minimum).toEqual({ amount: 50000, date: TODAY });
    expect(indicators.finalBalance).toBe(80000);
  });

  it("refuses a savings date outside the range", () => {
    const result = simulation(days({ [CHECKING]: constant(0) }));

    expect(() =>
      computeIndicators(result, [checking], options({ savingsDate: "2027-04-01" })),
    ).toThrow(
      new RangeError("Savings date 2027-04-01 is outside the range 2026-12-01 to 2027-03-31"),
    );
  });

  it("refuses a today outside the range", () => {
    const result = simulation(days({ [CHECKING]: constant(0) }));

    expect(() => computeIndicators(result, [checking], options({ today: "2026-11-30" }))).toThrow(
      new RangeError("Today 2026-11-30 is outside the range 2026-12-01 to 2027-03-31"),
    );
  });
});

describe("computeIndicators input checks", () => {
  it("refuses a simulation that misses a day of the range", () => {
    const result = simulation(
      days({ [CHECKING]: constant(0) }, { from: RANGE_FROM, to: "2026-12-31" }),
    );

    expect(() => computeIndicators(result, [checking], options())).toThrow(
      new RangeError("The simulation has no balance on 2027-01-01"),
    );
  });

  it("refuses a savings date that is not a calendar date", () => {
    const result = simulation(days({ [CHECKING]: constant(0) }));

    expect(() =>
      computeIndicators(result, [checking], options({ savingsDate: "2027-02-29" })),
    ).toThrow(new RangeError("Savings date expects a calendar date, got 2027-02-29"));
  });
});

describe("totalCost", () => {
  it("total cost is the scenario minus the reference", () => {
    const balances = days({ [CHECKING]: constant(100000) });
    const referenceFlows = [flow({ amount: -3000 })];
    const reference = computeIndicators(
      simulation(balances, referenceFlows),
      [checking],
      options(),
    );
    const scenario = computeIndicators(
      simulation(balances, [...referenceFlows, flow({ date: "2027-01-05", amount: -50000 })]),
      [checking],
      options(),
    );

    expect(totalCost(scenario, reference)).toBe(50000);
    expect(totalCost(reference, reference)).toBe(0);
  });
});

describe("monthlyIncomeAndExpenses", () => {
  const noBalances = simulation(days({ [CHECKING]: constant(0) }));
  const withFlows = (flows: SimulatedFlow[]) => ({ ...noBalances, flows });

  it("income and expenses per month count external flows only", () => {
    const result = withFlows([
      flow({ date: "2026-12-12", amount: 250000 }),
      flow({ date: "2026-12-20", amount: -4000 }),
      flow({ date: "2027-01-05", amount: -1500 }),
      flow({ date: "2027-01-28", amount: 250000 }),
      flow({ date: "2027-01-30", amount: -30000, external: false }),
      flow({ date: "2027-03-31", amount: -999 }),
    ]);

    const months = monthlyIncomeAndExpenses(result, [checking], options());

    expect(months).toEqual([
      { month: "2026-12", income: 250000, expenses: 4000 },
      { month: "2027-01", income: 250000, expenses: 1500 },
      { month: "2027-02", income: 0, expenses: 0 },
      { month: "2027-03", income: 0, expenses: 999 },
    ]);
  });

  it("a transfer to savings is neither income nor expense", () => {
    const result = withFlows([
      flow({ date: "2027-01-15", amount: -20000, external: false }),
      flow({ accountId: SAVINGS, date: "2027-01-15", amount: 20000, external: false }),
    ]);

    const months = monthlyIncomeAndExpenses(result, [checking, savings], options());

    expect(months[1]).toEqual({ month: "2027-01", income: 0, expenses: 0 });
  });

  it("converts each flow at the rate of today and leaves out accounts without rate or archived", () => {
    const result = withFlows([
      flow({ accountId: US_CHECKING, date: "2027-02-01", amount: 10000 }),
      flow({ accountId: US_CHECKING, date: "2027-02-02", amount: -5 }),
      flow({ accountId: US_CHECKING, date: "2027-02-03", amount: -5 }),
      flow({ accountId: CHF_SAVINGS, date: "2027-02-04", amount: -5000 }),
      flow({ accountId: ARCHIVED, date: "2027-02-05", amount: -7000 }),
    ]);

    const months = monthlyIncomeAndExpenses(result, [usChecking, chfSavings, archived], options());

    // 5 USD cents give 5 EUR cents on their own, twice: not 9 cents from a sum of 10.
    expect(months[2]).toEqual({ month: "2027-02", income: 9200, expenses: 10 });
  });

  it("today's month counts from today and nothing after the range end", () => {
    const result = withFlows([
      flow({ date: "2026-12-09", amount: -100 }),
      flow({ date: TODAY, amount: -1000 }),
      flow({ date: "2027-04-01", amount: -400 }),
    ]);

    const months = monthlyIncomeAndExpenses(result, [checking], options());

    expect(months.map((row) => row.month)).toEqual(["2026-12", "2027-01", "2027-02", "2027-03"]);
    expect(months[0]).toEqual({ month: "2026-12", income: 0, expenses: 1000 });
  });

  it("stops on the last month of the calendar", () => {
    const range = { from: "9999-11-01", to: "9999-12-31" };
    // No days: the months come from the range, and the day fixture cannot step past 9999.
    const result = simulation([]);

    const months = monthlyIncomeAndExpenses(
      result,
      [checking],
      options({ today: "9999-11-15", range, savingsDate: "9999-12-31" }),
    );

    expect(months.map((row) => row.month)).toEqual(["9999-11", "9999-12"]);
  });

  it("refuses a range start that is not a calendar date", () => {
    expect(() =>
      monthlyIncomeAndExpenses(
        noBalances,
        [checking],
        options({ range: { from: "2026-02-31", to: RANGE_TO } }),
      ),
    ).toThrow(new RangeError("Range start expects a calendar date, got 2026-02-31"));
  });
});

describe("expensesByCategory", () => {
  const FOOD = 11;
  const HOUSING = 12;
  const LEISURE = 13;
  const noBalances = simulation(days({ [CHECKING]: constant(0) }));
  const withFlows = (flows: SimulatedFlow[]) => ({ ...noBalances, flows });

  it("sums external outflows by category, uncategorized apart", () => {
    const result = withFlows([
      flow({ date: TODAY, amount: -4000, categoryId: FOOD }),
      flow({ date: "2027-01-12", amount: -2500, categoryId: FOOD }),
      flow({ date: "2027-01-15", amount: -700, categoryId: null }),
      flow({ date: "2027-01-28", amount: 250000, categoryId: null }),
      flow({ date: "2027-01-30", amount: -30000, categoryId: HOUSING, external: false }),
      flow({ date: "2026-12-09", amount: -100, categoryId: FOOD }),
      flow({ date: "2027-04-01", amount: -400, categoryId: FOOD }),
      flow({ date: RANGE_TO, amount: -50, categoryId: null }),
    ]);

    const expenses = expensesByCategory(result, [checking], options());

    expect(expenses).toEqual([
      { categoryId: FOOD, amount: 6500 },
      { categoryId: null, amount: 750 },
    ]);
  });

  it("estimated, planned and simulated flows all count", () => {
    const result = withFlows([
      flow({ amount: -1000, categoryId: LEISURE, source: TRANSACTION }),
      flow({
        amount: -2000,
        categoryId: LEISURE,
        source: { kind: "occurrence", plannedItemId: 3, nominalDate: "2026-12-15" },
      }),
      flow({
        amount: -3000,
        categoryId: LEISURE,
        source: { kind: "estimate", categoryId: LEISURE },
      }),
      flow({
        amount: -4000,
        categoryId: LEISURE,
        source: { kind: "modification", modificationId: 9 },
      }),
    ]);

    expect(expensesByCategory(result, [checking], options())).toEqual([
      { categoryId: LEISURE, amount: 10000 },
    ]);
  });

  it("sorted by amount", () => {
    const result = withFlows([
      flow({ amount: -500, categoryId: LEISURE }),
      flow({ amount: -900, categoryId: null }),
      flow({ amount: -900, categoryId: HOUSING }),
      flow({ amount: -900, categoryId: FOOD }),
      flow({ amount: -2000, categoryId: LEISURE }),
    ]);

    // Largest first; a tie goes by category id, uncategorized last.
    expect(expensesByCategory(result, [checking], options())).toEqual([
      { categoryId: LEISURE, amount: 2500 },
      { categoryId: FOOD, amount: 900 },
      { categoryId: HOUSING, amount: 900 },
      { categoryId: null, amount: 900 },
    ]);
  });

  it("converts each flow at the rate of today and leaves out accounts without rate or archived", () => {
    const result = withFlows([
      flow({ accountId: US_CHECKING, date: "2027-02-02", amount: -5, categoryId: FOOD }),
      flow({ accountId: US_CHECKING, date: "2027-02-03", amount: -5, categoryId: FOOD }),
      flow({ accountId: CHF_SAVINGS, amount: -5000, categoryId: FOOD }),
      flow({ accountId: ARCHIVED, amount: -7000, categoryId: FOOD }),
    ]);

    const expenses = expensesByCategory(result, [usChecking, chfSavings, archived], options());

    // 5 USD cents give 5 EUR cents on their own, twice: not 9 cents from a sum of 10.
    expect(expenses).toEqual([{ categoryId: FOOD, amount: 10 }]);
  });

  it("leaves out a category whose outflows convert to nothing", () => {
    // At 0.40 EUR to the dollar, 1 USD cent is worth 0.4 EUR cent, which rounds to 0.
    const cheapDollar: ExchangeRate[] = [
      { date: "2026-12-05", base: "USD", quote: "EUR", rate: 40_000_000 },
    ];
    const result = withFlows([
      flow({ amount: -900, categoryId: FOOD }),
      flow({ accountId: US_CHECKING, amount: -1, categoryId: LEISURE }),
    ]);

    expect(
      expensesByCategory(result, [checking, usChecking], options({ rates: cheapDollar })),
    ).toEqual([{ categoryId: FOOD, amount: 900 }]);
  });

  it("counts the range end when today is the range end", () => {
    const result = withFlows([flow({ date: RANGE_TO, amount: -300, categoryId: FOOD })]);

    expect(expensesByCategory(result, [checking], options({ today: RANGE_TO }))).toEqual([
      { categoryId: FOOD, amount: 300 },
    ]);
  });

  it("refuses a today outside the range", () => {
    expect(() =>
      expensesByCategory(noBalances, [checking], options({ today: "2027-04-02" })),
    ).toThrow(new RangeError("Today 2027-04-02 is outside the range 2026-12-01 to 2027-03-31"));
  });
});
