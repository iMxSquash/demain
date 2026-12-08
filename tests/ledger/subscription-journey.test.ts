// PRODUCT journeys 4 and 5 end to end: compare paying a subscription monthly, yearly or not at
// all, then validate the yearly option and read the real trajectory again.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createAccount } from "../../src/ledger/accounts";
import { createCategory } from "../../src/ledger/categories";
import { createPlannedItem, getPlannedItem } from "../../src/ledger/planned-items";
import { getPlannedTrajectory } from "../../src/ledger/projection";
import {
  addModification,
  createScenario,
  getScenario,
  ScenarioValidationError,
} from "../../src/ledger/scenarios";
import { validateScenario } from "../../src/ledger/scenario-validation";
import { getComparison } from "../../src/ledger/simulation";
import { createTransaction } from "../../src/ledger/transactions";
import { type AppDatabase, migrateDatabase, openDatabase } from "../../src/storage/database";

const TODAY = "2026-12-15";
const MONTHLY_STREAMING = 1_299;
const YEARLY_STREAMING = 12_990;
const SWITCH_DATE = "2027-01-05";
// One yearly payment replaces one monthly payment on the day of the switch.
const SWITCH_DAY_DROP = YEARLY_STREAMING - MONTHLY_STREAMING;
const GROCERIES = [
  ["2026-09-12", 41_250],
  ["2026-10-09", 38_790],
  ["2026-11-14", 44_120],
] as const;

describe("subscription journey", () => {
  let dataDir: string;
  let db: AppDatabase;
  let checkingId: number;
  let streamingId: number;
  let monthlyId: number;
  let yearlyId: number;
  let noneId: number;

  beforeEach(() => {
    dataDir = mkdtempSync(path.join(tmpdir(), "demain-test-"));
    db = openDatabase(dataDir);
    migrateDatabase(db);
    checkingId = createAccount(db, {
      name: "Checking",
      kind: "checking",
      currency: "EUR",
      openingDate: "2026-01-01",
      openingBalance: 300_000,
    }).id;
    const groceriesId = createCategory(db, { name: "Groceries" }).id;
    for (const [date, amount] of GROCERIES)
      createTransaction(db, {
        accountId: checkingId,
        date,
        amount: -amount,
        kind: "expense",
        label: "SHOP",
        categoryId: groceriesId,
      });
    streamingId = createPlannedItem(db, {
      name: "Music streaming",
      kind: "expense",
      accountId: checkingId,
      startDate: "2026-01-05",
      repetition: { kind: "monthly_on_day", day: 5 },
      amount: -MONTHLY_STREAMING,
    }).id;

    monthlyId = createScenario(db, "Monthly", TODAY).id;
    yearlyId = subscriptionScenario("Yearly", { mode: "yearly", amount: YEARLY_STREAMING });
    noneId = subscriptionScenario("None", { mode: "none" });
  });

  afterEach(() => {
    db.$client.close();
    rmSync(dataDir, { recursive: true, force: true });
  });

  function subscriptionScenario(
    name: string,
    change: { mode: "yearly"; amount: number } | { mode: "none" },
  ) {
    const { id } = createScenario(db, name, TODAY);
    addModification(db, id, {
      type: "subscription_change",
      label: `Music streaming ${name.toLowerCase()}`,
      parameters: {
        target: { kind: "existing", plannedItemId: streamingId },
        ...change,
        startDate: SWITCH_DATE,
      },
    });
    return id;
  }

  /** The reference and the three scenarios over 24 months, to 2028-12-31. */
  function compare() {
    const comparison = getComparison(db, {
      scenarioIds: [monthlyId, yearlyId, noneId],
      choice: { kind: "months", months: 24 },
      today: TODAY,
    });
    expect(comparison.range).toEqual({ from: TODAY, to: "2028-12-31" });
    const [reference, monthly, yearly, none] = comparison.simulations;
    for (const simulation of [reference, monthly, yearly, none])
      expect(simulation?.problems).toEqual([]);
    return { reference: reference!, monthly: monthly!, yearly: yearly!, none: none! };
  }

  function balanceOn(simulation: ReturnType<typeof compare>["reference"], date: string) {
    return simulation.result.days.find((day) => day.date === date)?.balances.get(checkingId);
  }

  it("Monthly matches the reference", () => {
    const { reference, monthly } = compare();

    expect(monthly.indicators).toEqual(reference.indicators);
    expect(monthly.totalCost).toBe(0);
  });

  it("Yearly costs 5196 less over 24 months and lowers the balance of 5 January 2027 by 11691", () => {
    const { reference, yearly } = compare();

    expect(yearly.totalCost).toBe(2 * YEARLY_STREAMING - 24 * MONTHLY_STREAMING);
    expect(yearly.totalCost).toBe(-5_196);
    const referenceBalance = balanceOn(reference, SWITCH_DATE);
    expect(referenceBalance).toBeDefined();
    expect(balanceOn(yearly, SWITCH_DATE)).toBe(referenceBalance! - 11_691);
  });

  it("None costs 31176 less", () => {
    const { none } = compare();

    expect(none.totalCost).toBe(-24 * MONTHLY_STREAMING);
    expect(none.totalCost).toBe(-31_176);
  });

  it("validating Yearly changes the planned items and the real trajectory", () => {
    const options = { referenceCurrency: "EUR", today: TODAY, months: 2 };
    const januaryOf = (trajectory: ReturnType<typeof getPlannedTrajectory>) =>
      trajectory.find(({ month }) => month === "2027-01")?.checking;
    const before = januaryOf(getPlannedTrajectory(db, options));

    const { createdItemIds } = validateScenario(db, yearlyId, TODAY);

    expect(getPlannedItem(db, streamingId).endDate).toBe("2027-01-04");
    expect(createdItemIds).toHaveLength(1);
    expect(getPlannedItem(db, createdItemIds[0]!)).toMatchObject({
      startDate: SWITCH_DATE,
      endDate: null,
      sourceScenarioId: yearlyId,
      versions: [{ repetitionKind: "yearly", amount: -YEARLY_STREAMING }],
    });
    expect(before).toBeDefined();
    expect(januaryOf(getPlannedTrajectory(db, options))).toBe(before! - SWITCH_DAY_DROP);
    expect(SWITCH_DAY_DROP).toBe(11_691);
    expect(getScenario(db, yearlyId).status).toBe("validated");
    const edit = () =>
      addModification(db, yearlyId, {
        type: "one_off_purchase",
        label: "Bike",
        parameters: { accountId: checkingId, date: "2027-02-01", amount: 50_000 },
      });
    expect(edit).toThrow(ScenarioValidationError);
    expect(edit).toThrow(/read-only/);
  });
});
