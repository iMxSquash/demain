import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import type { HorizonChoice } from "../../src/domain/horizon";
import type { SimulatedFlow } from "../../src/domain/simulation";
import { createAccount } from "../../src/ledger/accounts";
import { createCategory } from "../../src/ledger/categories";
import { saveExchangeRate } from "../../src/ledger/exchange-rates";
import { createPlannedItem } from "../../src/ledger/planned-items";
import { linkTransactionToOccurrence } from "../../src/ledger/planned-matching";
import { getPlannedTrajectory } from "../../src/ledger/projection";
import {
  addModification,
  createScenario,
  ScenarioValidationError,
} from "../../src/ledger/scenarios";
import { getComparison, getEstimateLines, loadSimulationData } from "../../src/ledger/simulation";
import { setEstimateOverride } from "../../src/ledger/simulation-settings";
import { createTransaction, createTransfer } from "../../src/ledger/transactions";
import { type AppDatabase, migrateDatabase, openDatabase } from "../../src/storage/database";
import { modifications } from "../../src/storage/schema";

const TODAY = "2026-12-10";
const SIX_MONTHS: HorizonChoice = { kind: "months", months: 6 };
const ACCOUNT_DETAILS = { currency: "EUR", openingDate: "2026-01-01" } as const;
// The complete months of the default window of 3 months before December 2026.
const WINDOW_MONTHS = ["2026-09", "2026-10", "2026-11"];
const GROCERIES_PER_MONTH = 30_000;

function sumOf(flows: readonly Pick<SimulatedFlow, "amount">[]): number {
  return flows.reduce((total, flow) => total + flow.amount, 0);
}

describe("simulation data and comparison", () => {
  let dataDir: string;
  let db: AppDatabase;
  let checkingId: number;
  let savingsId: number;
  let groceriesId: number;
  let rentId: number;

  beforeEach(() => {
    dataDir = mkdtempSync(path.join(tmpdir(), "demain-test-"));
    db = openDatabase(dataDir);
    migrateDatabase(db);
    checkingId = createAccount(db, {
      ...ACCOUNT_DETAILS,
      name: "Checking",
      kind: "checking",
      openingBalance: 100_000,
    }).id;
    savingsId = createAccount(db, {
      ...ACCOUNT_DETAILS,
      name: "Savings",
      kind: "savings",
      openingBalance: 50_000,
    }).id;
    groceriesId = createCategory(db, { name: "Groceries" }).id;
    rentId = createCategory(db, { name: "Rent" }).id;
  });

  afterEach(() => {
    db.$client.close();
    rmSync(dataDir, { recursive: true, force: true });
  });

  function spend(date: string, amount: number, categoryId: number | null = groceriesId) {
    return createTransaction(db, {
      accountId: checkingId,
      date,
      amount: -amount,
      kind: "expense",
      label: "SHOP",
      categoryId,
    });
  }

  function spendGroceriesInWindow() {
    for (const month of WINDOW_MONTHS) spend(`${month}-05`, GROCERIES_PER_MONTH);
  }

  function planRent() {
    return createPlannedItem(db, {
      name: "Rent",
      kind: "expense",
      accountId: checkingId,
      categoryId: rentId,
      startDate: "2026-09-01",
      repetition: { kind: "monthly_on_day", day: 1 },
      amount: -80_000,
    });
  }

  function scenarioWithPurchase(name: string, date = "2027-02-01") {
    const scenario = createScenario(db, name, TODAY);
    const purchase = addModification(db, scenario.id, {
      type: "one_off_purchase",
      label: name,
      parameters: { accountId: checkingId, date, amount: 500_000, categoryId: groceriesId },
    });
    return { scenarioId: scenario.id, modificationId: purchase.id };
  }

  it("loads accounts, planned occurrences, real flows and estimate lines in one call", () => {
    spendGroceriesInWindow();
    const rent = planRent();
    createTransfer(db, {
      sourceId: checkingId,
      destinationId: savingsId,
      amount: 10_000,
      date: "2026-11-15",
      label: "TO SAVINGS",
    });
    spend(TODAY, 2_000);
    // Booked ahead of today: not a real flow yet.
    spend("2026-12-20", 1_000);
    saveExchangeRate(db, { date: "2026-12-01", base: "USD", quote: "EUR", rate: "0.9" });

    const data = loadSimulationData(db, TODAY, "2027-02-28");

    expect(data.input.accounts.map(({ id }) => id)).toEqual([checkingId, savingsId]);
    expect(data.indicatorAccounts.map(({ id, kind }) => [id, kind])).toEqual([
      [checkingId, "checking"],
      [savingsId, "savings"],
    ]);
    expect(data.referenceCurrency).toBe("EUR");
    expect(data.input.today).toBe(TODAY);

    const [item] = data.input.items;
    expect(item?.plannedItemId).toBe(rent.id);
    expect(item?.occurrences.at(-1)?.nominalDate).toBe("2027-02-01");
    expect(data.input.itemCategories.get(rent.id)).toBe(rentId);

    expect(
      data.input.realFlows.map(({ accountId, date, amount, external }) => ({
        accountId,
        date,
        amount,
        external,
      })),
    ).toEqual([
      { accountId: checkingId, date: "2026-09-05", amount: -30_000, external: true },
      { accountId: checkingId, date: "2026-10-05", amount: -30_000, external: true },
      { accountId: checkingId, date: "2026-11-05", amount: -30_000, external: true },
      { accountId: checkingId, date: "2026-11-15", amount: -10_000, external: false },
      { accountId: savingsId, date: "2026-11-15", amount: 10_000, external: false },
      { accountId: checkingId, date: TODAY, amount: -2_000, external: true },
    ]);
    expect(data.rates.map(({ base, quote, date }) => [base, quote, date])).toEqual([
      ["USD", "EUR", "2026-12-01"],
    ]);

    expect(
      data.input.estimateInputs?.lines.map(({ accountId, categoryId, monthlySpending }) => [
        accountId,
        categoryId,
        monthlySpending,
      ]),
    ).toEqual([[checkingId, groceriesId, GROCERIES_PER_MONTH]]);
    const january = data.input.estimates.filter(({ date }) => date.startsWith("2027-01"));
    expect(sumOf(january)).toBe(-GROCERIES_PER_MONTH);
    expect(data.input.estimates.at(-1)?.date).toBe("2027-02-28");
    expect(data.context.categoryIds).toEqual(new Set([groceriesId, rentId]));
    expect(data.context.items).toBe(data.input.items);
  });

  it("a transaction linked to a planned occurrence is not in the estimate", () => {
    const rent = planRent();
    for (const month of WINDOW_MONTHS) {
      const paid = spend(`${month}-01`, 80_000, rentId);
      db.transaction((tx) =>
        linkTransactionToOccurrence(tx, {
          transactionId: paid.id,
          plannedItemId: rent.id,
          nominalDate: `${month}-01`,
        }),
      );
    }
    // Same category, not linked: estimated.
    spend("2026-10-15", 6_000, rentId);

    const lines = getEstimateLines(db, TODAY);

    expect(lines.map(({ categoryId, monthlySpending }) => [categoryId, monthlySpending])).toEqual([
      [rentId, 2_000],
    ]);
  });

  it("an occurrence settled by a transaction booked after today is still expected", () => {
    const insurance = createPlannedItem(db, {
      name: "Insurance",
      kind: "expense",
      accountId: checkingId,
      startDate: "2026-12-15",
      repetition: { kind: "monthly_on_day", day: 15 },
      amount: -80_000,
    });
    const ahead = spend("2026-12-15", 80_000, null);
    db.transaction((tx) =>
      linkTransactionToOccurrence(tx, {
        transactionId: ahead.id,
        plannedItemId: insurance.id,
        nominalDate: "2026-12-15",
      }),
    );
    const { scenarioId } = scenarioWithPurchase("Car");

    const comparison = getComparison(db, {
      scenarioIds: [scenarioId],
      choice: SIX_MONTHS,
      today: TODAY,
    });

    // The transaction is not real yet, so the insurance of December still leaves before the month ends.
    const [reference] = comparison.simulations;
    const monthEnd = reference?.result.days.find(({ date }) => date === "2026-12-31");
    expect(monthEnd?.balances.get(checkingId)).toBe(100_000 - 80_000);
  });

  it("the comparison of the reference alone with one scenario gives two simulations", () => {
    spendGroceriesInWindow();
    const { scenarioId } = scenarioWithPurchase("Car");

    const comparison = getComparison(db, {
      scenarioIds: [scenarioId],
      choice: SIX_MONTHS,
      today: TODAY,
    });

    expect(comparison.range).toEqual({ from: TODAY, to: "2027-06-30" });
    expect(comparison.simulations.map(({ scenarioId: id, name }) => [id, name])).toEqual([
      [null, null],
      [scenarioId, "Car"],
    ]);
    // A categorized purchase applies only when the categories reach the engine.
    expect(comparison.simulations[1]?.problems).toEqual([]);
    expect(comparison.simulations[1]?.totalCost).toBe(500_000);
  });

  it("an unknown scenario id is refused", () => {
    const { scenarioId } = scenarioWithPurchase("Car");

    const compare = () =>
      getComparison(db, {
        scenarioIds: [scenarioId, scenarioId + 1],
        choice: SIX_MONTHS,
        today: TODAY,
      });

    expect(compare).toThrow(ScenarioValidationError);
    try {
      compare();
    } catch (error) {
      expect(error instanceof ScenarioValidationError && error.messageRef.key).toBe(
        "scenarioMissing",
      );
    }
  });

  it("a stored modification with bad parameters shows as a problem of its simulation", () => {
    const { scenarioId, modificationId } = scenarioWithPurchase("Car");
    db.update(modifications)
      .set({ parameters: JSON.stringify({ amount: -5 }) })
      .where(eq(modifications.id, modificationId))
      .run();
    // A problem the engine finds is kept beside the stored one.
    const past = addModification(db, scenarioId, {
      type: "one_off_purchase",
      label: "Past",
      parameters: { accountId: checkingId, date: "2026-12-01", amount: 1_000, categoryId: null },
    });

    const comparison = getComparison(db, {
      scenarioIds: [scenarioId],
      choice: SIX_MONTHS,
      today: TODAY,
    });

    expect(comparison.simulations[0]?.problems).toEqual([]);
    expect(comparison.simulations[1]?.problems).toEqual([
      { modificationId, reason: "parametersInvalid" },
      { modificationId: past.id, reason: "dateNotAfterToday" },
    ]);
    expect(comparison.simulations[1]?.totalCost).toBe(0);
  });

  it("the real days of the comparison match getPlannedTrajectory up to today", () => {
    // Nothing is spent in the window, so nothing is estimated: December holds real flows only.
    createTransaction(db, {
      accountId: checkingId,
      date: "2026-11-20",
      amount: 150_000,
      kind: "income",
      label: "BONUS",
    });
    createTransfer(db, {
      sourceId: checkingId,
      destinationId: savingsId,
      amount: 20_000,
      date: "2026-12-05",
      label: "TO SAVINGS",
    });
    createPlannedItem(db, {
      name: "Salary",
      kind: "income",
      accountId: checkingId,
      startDate: "2027-01-25",
      repetition: { kind: "monthly_on_day", day: 25 },
      amount: 200_000,
    });
    const { scenarioId } = scenarioWithPurchase("Car", "2027-03-01");

    const [december] = getPlannedTrajectory(db, {
      referenceCurrency: "EUR",
      today: TODAY,
      months: 3,
    });
    const comparison = getComparison(db, {
      scenarioIds: [scenarioId],
      choice: SIX_MONTHS,
      today: TODAY,
    });

    expect(december).toMatchObject({ month: "2026-12", checking: 230_000, savings: 70_000 });
    for (const { result, indicators } of comparison.simulations) {
      const today = result.days.find(({ date }) => date === TODAY);
      expect(today?.balances.get(checkingId)).toBe(230_000);
      expect(today?.balances.get(savingsId)).toBe(70_000);
      expect(indicators.monthEnds[0]).toEqual({
        month: "2026-12",
        checking: december?.checking,
        savings: december?.savings,
      });
    }
  });

  it("an override in the settings changes the estimate of its line in every simulation", () => {
    spendGroceriesInWindow();
    setEstimateOverride(db, {
      accountId: checkingId,
      categoryId: groceriesId,
      monthlyAmount: 45_000,
    });
    const { scenarioId } = scenarioWithPurchase("Car");

    const [line] = getEstimateLines(db, TODAY);
    const comparison = getComparison(db, {
      scenarioIds: [scenarioId],
      choice: SIX_MONTHS,
      today: TODAY,
    });

    expect(line).toMatchObject({
      monthlySpending: 45_000,
      averageSpending: GROCERIES_PER_MONTH,
      overridden: true,
    });
    for (const { result } of comparison.simulations) {
      const januaryEstimates = result.flows.filter(
        ({ source, categoryId, date }) =>
          source.kind === "estimate" && categoryId === groceriesId && date.startsWith("2027-01"),
      );
      expect(sumOf(januaryEstimates)).toBe(-45_000);
    }
  });
});
