import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createAccount } from "../../src/ledger/accounts";
import { getCalendarMonth } from "../../src/ledger/calendar";
import { createCategory } from "../../src/ledger/categories";
import { createPlannedItem } from "../../src/ledger/planned-items";
import { getPlannedTrajectory } from "../../src/ledger/projection";
import { addModification, createScenario, getScenario } from "../../src/ledger/scenarios";
import { getComparison } from "../../src/ledger/simulation";
import {
  getSimulationSettings,
  setEstimateOverride,
  setEstimationWindow,
} from "../../src/ledger/simulation-settings";
import { getMonthlySynthesis } from "../../src/ledger/synthesis";
import { createTransaction } from "../../src/ledger/transactions";
import { type AppDatabase, migrateDatabase, openDatabase } from "../../src/storage/database";

// ADR-011 and DOMAIN invariant 9: the real views read the same values whether or not estimates,
// their overrides, the simulation settings and scenarios are stored. Each test computes a view on
// the real data alone, then stores the simulation data and computes it again with the same today.

const TODAY = "2026-12-10";
const REFERENCE_CURRENCY = "EUR";
const ACCOUNT_DETAILS = { currency: REFERENCE_CURRENCY, openingDate: "2026-01-01" } as const;
// Three complete months of unplanned spending, the ones an estimate averages.
const GROCERIES_MONTHS = ["2026-09", "2026-10", "2026-11"];
const GROCERIES_PER_MONTH = 30_000;
const OVERRIDDEN_GROCERIES = 45_000;
const TRAJECTORY_MONTHS = 6;
const CALENDAR_MONTHS = ["2026-11", "2026-12", "2027-01", "2027-02", "2027-05"];
const SYNTHESIS_THROUGH = "2027-05";

describe("no estimation outside simulations", () => {
  let dataDir: string;
  let db: AppDatabase;
  let checkingId: number;
  let savingsId: number;
  let groceriesId: number;

  beforeEach(() => {
    dataDir = mkdtempSync(path.join(tmpdir(), "demain-test-"));
    db = openDatabase(dataDir);
    migrateDatabase(db);
    checkingId = createAccount(db, {
      ...ACCOUNT_DETAILS,
      name: "Checking",
      kind: "checking",
      openingBalance: 200_000,
    }).id;
    savingsId = createAccount(db, {
      ...ACCOUNT_DETAILS,
      name: "Savings",
      kind: "savings",
      openingBalance: 100_000,
    }).id;
    groceriesId = createCategory(db, { name: "Groceries" }).id;
    const rentId = createCategory(db, { name: "Rent" }).id;

    for (const month of GROCERIES_MONTHS) {
      createTransaction(db, {
        accountId: checkingId,
        date: `${month}-05`,
        amount: -GROCERIES_PER_MONTH,
        kind: "expense",
        label: "SHOP",
        categoryId: groceriesId,
      });
    }
    // A dated planned item, so that the real trajectory and the calendar have a future at all.
    createPlannedItem(db, {
      name: "Rent",
      kind: "expense",
      accountId: checkingId,
      categoryId: rentId,
      startDate: "2026-09-01",
      repetition: { kind: "monthly_on_day", day: 1 },
      amount: -80_000,
    });
  });

  afterEach(() => {
    db.$client.close();
    rmSync(dataDir, { recursive: true, force: true });
  });

  function storeSimulationData(): number {
    setEstimationWindow(db, 6);
    setEstimateOverride(db, {
      accountId: checkingId,
      categoryId: groceriesId,
      monthlyAmount: OVERRIDDEN_GROCERIES,
    });
    const scenario = createScenario(db, "Next year", TODAY);
    addModification(db, scenario.id, {
      type: "one_off_purchase",
      label: "Sofa",
      parameters: {
        accountId: checkingId,
        date: "2027-01-15",
        amount: 120_000,
        categoryId: groceriesId,
      },
    });
    addModification(db, scenario.id, {
      type: "category_budget_change",
      label: "Less groceries",
      parameters: {
        accountId: checkingId,
        categoryId: groceriesId,
        startMonth: "2027-01",
        change: { kind: "percent", basisPoints: -2_000 },
      },
    });
    addModification(db, scenario.id, {
      type: "interest_projection",
      label: "Savings interest",
      parameters: {
        accountId: savingsId,
        annualRateBp: 300,
        frequency: "monthly",
        startDate: "2027-01-01",
      },
    });
    return scenario.id;
  }

  const trajectory = () =>
    getPlannedTrajectory(db, {
      referenceCurrency: REFERENCE_CURRENCY,
      today: TODAY,
      months: TRAJECTORY_MONTHS,
    });

  // The grid and the line view render the same month: each selection a screen can ask for.
  const calendar = () =>
    CALENDAR_MONTHS.flatMap((month) =>
      [[checkingId], [savingsId], [checkingId, savingsId]].map((accountIds) =>
        getCalendarMonth(db, { month, today: TODAY, accountIds, currency: REFERENCE_CURRENCY }),
      ),
    );

  const synthesis = () =>
    getMonthlySynthesis(db, {
      referenceCurrency: REFERENCE_CURRENCY,
      throughMonth: SYNTHESIS_THROUGH,
    });

  it("stores simulation data that the simulations do turn into estimated and simulated flows", () => {
    const scenarioId = storeSimulationData();

    const settings = getSimulationSettings(db);
    expect(settings.window).toBe(6);
    expect(settings.overrides).toHaveLength(1);
    const scenario = getScenario(db, scenarioId);
    expect(scenario.status).toBe("draft");
    expect(scenario.modifications.map(({ valid }) => valid)).toEqual([true, true, true]);

    const comparison = getComparison(db, {
      scenarioIds: [scenarioId],
      choice: { kind: "months", months: TRAJECTORY_MONTHS },
      today: TODAY,
    });
    const sourceKinds = new Set(
      comparison.simulations.flatMap(({ result }) => result.flows.map(({ source }) => source.kind)),
    );
    expect(sourceKinds).toContain("estimate");
    expect(sourceKinds).toContain("modification");
  });

  it("the real trajectory ignores estimates, overrides and scenarios", () => {
    const realOnly = trajectory();
    expect(realOnly).not.toEqual([]);

    storeSimulationData();

    expect(trajectory()).toEqual(realOnly);
  });

  it("the calendar grid and lines ignore them", () => {
    const realOnly = calendar();

    storeSimulationData();
    const withSimulationData = calendar();

    expect(withSimulationData).toEqual(realOnly);
    // A calendar entry has no flow source: every entry is a stored transaction or a planned
    // occurrence, never an estimate or a modification.
    const entries = withSimulationData.flatMap(({ days }) => days.flatMap((day) => day.entries));
    expect(entries.some(({ kind }) => kind === "planned")).toBe(true);
    expect(entries.every(({ kind }) => kind === "real" || kind === "planned")).toBe(true);
    expect(entries.every(({ id }) => /^(t|p)\d/.test(id))).toBe(true);
  });

  it("the monthly synthesis ignores them", () => {
    const realOnly = synthesis();

    storeSimulationData();

    expect(synthesis()).toEqual(realOnly);
  });
});
