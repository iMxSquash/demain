import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import type { EstimationWindow } from "../../src/domain/variable-estimate";
import { archiveAccount, createAccount } from "../../src/ledger/accounts";
import { createCategory } from "../../src/ledger/categories";
import { readSetting } from "../../src/ledger/settings";
import {
  getSimulationSettings,
  removeEstimateOverride,
  setEstimateOverride,
  setEstimationWindow,
  SimulationSettingsError,
} from "../../src/ledger/simulation-settings";
import { type AppDatabase, migrateDatabase, openDatabase } from "../../src/storage/database";
import { categories, estimateOverrides } from "../../src/storage/schema";

const TODAY = "2026-11-29";

const ACCOUNT_INPUT = {
  name: "Checking",
  kind: "checking" as const,
  currency: "EUR",
  openingDate: "2026-01-01",
  openingBalance: 0,
};

function errorKey(action: () => unknown): string {
  try {
    action();
  } catch (error) {
    if (error instanceof SimulationSettingsError) return error.messageRef.key;
    throw error;
  }
  throw new Error("Expected a SimulationSettingsError");
}

describe("simulation settings", () => {
  let dataDir: string;
  let db: AppDatabase;

  beforeEach(() => {
    dataDir = mkdtempSync(path.join(tmpdir(), "demain-test-"));
    db = openDatabase(dataDir);
    migrateDatabase(db);
  });

  afterEach(() => {
    db.$client.close();
    rmSync(dataDir, { recursive: true, force: true });
  });

  it("the window is 3 when nothing is stored", () => {
    expect(getSimulationSettings(db)).toEqual({ window: 3, overrides: [] });
  });

  it("stores a window of 6 and refuses 4", () => {
    setEstimationWindow(db, 6);

    expect(getSimulationSettings(db).window).toBe(6);
    expect(readSetting(db, "simulation.estimationWindow")).toBe("6");
    expect(errorKey(() => setEstimationWindow(db, 4 as EstimationWindow))).toBe(
      "estimationWindowInvalid",
    );
    expect(getSimulationSettings(db).window).toBe(6);
  });

  it("stores, replaces and removes the override of a line", () => {
    const checking = createAccount(db, ACCOUNT_INPUT);
    const groceries = createCategory(db, { name: "Groceries" });
    const line = { accountId: checking.id, categoryId: groceries.id };

    setEstimateOverride(db, { ...line, monthlyAmount: 40_000 });
    expect(getSimulationSettings(db).overrides).toEqual([{ ...line, monthlyAmount: 40_000 }]);

    setEstimateOverride(db, { ...line, monthlyAmount: 0 });
    expect(getSimulationSettings(db).overrides).toEqual([{ ...line, monthlyAmount: 0 }]);

    removeEstimateOverride(db, checking.id, groceries.id);
    expect(getSimulationSettings(db).overrides).toEqual([]);
  });

  it("the uncategorized line of an account has one override at most", () => {
    const checking = createAccount(db, ACCOUNT_INPUT);
    const groceries = createCategory(db, { name: "Groceries" });

    setEstimateOverride(db, { accountId: checking.id, categoryId: null, monthlyAmount: 10_000 });
    setEstimateOverride(db, { accountId: checking.id, categoryId: groceries.id, monthlyAmount: 1 });
    setEstimateOverride(db, { accountId: checking.id, categoryId: null, monthlyAmount: 25_000 });

    expect(getSimulationSettings(db).overrides).toEqual([
      { accountId: checking.id, categoryId: groceries.id, monthlyAmount: 1 },
      { accountId: checking.id, categoryId: null, monthlyAmount: 25_000 },
    ]);
    expect(() =>
      db
        .insert(estimateOverrides)
        .values({ accountId: checking.id, categoryId: null, monthlyAmount: 5 })
        .run(),
    ).toThrow();
  });

  it("refuses a negative amount and an archived account", () => {
    const checking = createAccount(db, ACCOUNT_INPUT);
    const closed = createAccount(db, { ...ACCOUNT_INPUT, name: "Closed" });
    archiveAccount(db, closed.id, TODAY);

    expect(
      errorKey(() =>
        setEstimateOverride(db, { accountId: checking.id, categoryId: null, monthlyAmount: -1 }),
      ),
    ).toBe("estimateOverrideAmountInvalid");
    expect(
      errorKey(() =>
        setEstimateOverride(db, { accountId: checking.id, categoryId: null, monthlyAmount: 1.5 }),
      ),
    ).toBe("estimateOverrideAmountInvalid");
    expect(
      errorKey(() =>
        setEstimateOverride(db, { accountId: closed.id, categoryId: null, monthlyAmount: 100 }),
      ),
    ).toBe("estimateOverrideAccountArchived");
    expect(getSimulationSettings(db).overrides).toEqual([]);
  });

  it("refuses an unknown account", () => {
    expect(
      errorKey(() =>
        setEstimateOverride(db, { accountId: 99, categoryId: null, monthlyAmount: 1 }),
      ),
    ).toBe("estimateOverrideAccountUnknown");
  });

  it("refuses an unknown category", () => {
    const checking = createAccount(db, ACCOUNT_INPUT);

    expect(
      errorKey(() =>
        setEstimateOverride(db, { accountId: checking.id, categoryId: 99, monthlyAmount: 1 }),
      ),
    ).toBe("categoryUnknown");
  });

  it("removing a line without override does nothing", () => {
    const checking = createAccount(db, ACCOUNT_INPUT);
    setEstimateOverride(db, { accountId: checking.id, categoryId: null, monthlyAmount: 300 });

    removeEstimateOverride(db, checking.id, 42);
    removeEstimateOverride(db, 99, null);

    expect(getSimulationSettings(db).overrides).toEqual([
      { accountId: checking.id, categoryId: null, monthlyAmount: 300 },
    ]);
  });

  it("deleting a category deletes its overrides", () => {
    const checking = createAccount(db, ACCOUNT_INPUT);
    const groceries = createCategory(db, { name: "Groceries" });
    setEstimateOverride(db, { accountId: checking.id, categoryId: groceries.id, monthlyAmount: 1 });
    setEstimateOverride(db, { accountId: checking.id, categoryId: null, monthlyAmount: 2 });

    db.delete(categories).where(eq(categories.id, groceries.id)).run();

    expect(getSimulationSettings(db).overrides).toEqual([
      { accountId: checking.id, categoryId: null, monthlyAmount: 2 },
    ]);
  });
});
