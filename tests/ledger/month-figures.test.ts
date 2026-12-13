import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { archiveAccount, createAccount } from "../../src/ledger/accounts";
import { archiveCategory, createCategory } from "../../src/ledger/categories";
import { getMonthOverview } from "../../src/ledger/month-figures";
import { createPlannedItem } from "../../src/ledger/planned-items";
import { linkTransactionToOccurrence } from "../../src/ledger/planned-matching";
import { createTransaction, createTransfer } from "../../src/ledger/transactions";
import { type AppDatabase, migrateDatabase, openDatabase } from "../../src/storage/database";

const TODAY = "2026-03-12";
const OPENED = "2026-01-01";

describe("month overview read from the database", () => {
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

  it("reads accounts, categories, transactions and planned items into one object", () => {
    const savings = createAccount(db, {
      name: "Savings",
      kind: "savings",
      currency: "EUR",
      openingDate: OPENED,
      openingBalance: 30_000,
      depositCeiling: 100_000,
    });
    const checking = createAccount(db, {
      name: "Checking",
      kind: "checking",
      currency: "EUR",
      openingDate: OPENED,
      openingBalance: 200_000,
    });
    const closed = createAccount(db, {
      name: "Closed",
      kind: "checking",
      currency: "EUR",
      openingDate: OPENED,
      openingBalance: 20_000,
    });
    const housing = createCategory(db, { name: "Housing" });
    const food = createCategory(db, { name: "Food", color: "aqua" });
    const old = createCategory(db, { name: "Old" });

    // The closed account spends, then is emptied into savings and archived within the month.
    createTransaction(db, {
      accountId: closed.id,
      date: "2026-03-02",
      amount: -5_000,
      kind: "expense",
      label: "LAST CARD",
      categoryId: old.id,
    });
    createTransfer(db, {
      sourceId: closed.id,
      destinationId: savings.id,
      amount: 15_000,
      date: "2026-03-03",
      label: "EMPTY",
    });
    archiveAccount(db, closed.id, TODAY);
    archiveCategory(db, old.id);

    createTransaction(db, {
      accountId: checking.id,
      date: "2026-03-01",
      amount: 250_000,
      kind: "income",
      label: "SALARY",
    });
    createTransaction(db, {
      accountId: checking.id,
      date: "2026-03-05",
      amount: -60_000,
      kind: "expense",
      label: "RENT",
      categoryId: housing.id,
    });
    createTransaction(db, {
      accountId: checking.id,
      date: "2026-03-20",
      amount: -9_000,
      kind: "expense",
      label: "BOOKED AHEAD",
      categoryId: housing.id,
    });
    const groceries = createPlannedItem(db, {
      name: "Groceries",
      kind: "expense",
      accountId: checking.id,
      categoryId: food.id,
      startDate: "2026-03-01",
      repetition: { kind: "monthly_on_day", day: 28 },
      amount: -40_000,
      acceptsMultipleTransactions: true,
    });
    const shopping = createTransaction(db, {
      accountId: checking.id,
      date: "2026-03-08",
      amount: -21_200,
      kind: "expense",
      label: "SUPERMARKET",
    });
    db.transaction((tx) =>
      linkTransactionToOccurrence(tx, {
        transactionId: shopping.id,
        plannedItemId: groceries.id,
        nominalDate: "2026-03-28",
      }),
    );
    createPlannedItem(db, {
      name: "Phone",
      kind: "expense",
      accountId: checking.id,
      startDate: "2026-03-01",
      repetition: { kind: "monthly_on_day", day: 12 },
      amount: -2_000,
    });

    const overview = getMonthOverview(db, TODAY);

    // Out: 5 000 + 60 000 + 21 200; Saved: the 15 000 emptied from the archived account.
    expect(overview.figures).toEqual({
      in: 250_000,
      out: -86_200,
      net: 163_800,
      saved: 15_000,
      unconvertedCurrencies: [],
    });
    expect(overview.outflowsByCategory).toEqual([
      expect.objectContaining({ kind: "category", categoryId: housing.id, amount: -60_000 }),
      expect.objectContaining({ kind: "category", categoryId: food.id, amount: -21_200 }),
      expect.objectContaining({ kind: "category", name: "Old", amount: -5_000 }),
    ]);
    expect(overview.largestOutflow).toMatchObject({ name: "Housing", share: 70 });
    expect(overview.recentTransactions.map((line) => line.label)).toEqual([
      "SUPERMARKET",
      "RENT",
      "EMPTY",
      "LAST CARD",
      "SALARY",
    ]);
    // The phone of today is not upcoming; the provision shows what its link leaves.
    expect(overview.upcomingToMonthEnd).toEqual([
      expect.objectContaining({
        label: "Groceries",
        date: "2026-03-28",
        amount: -18_800,
        category: { id: food.id, name: "Food", colorKey: "aqua" },
        provision: { remaining: -18_800, planned: -40_000, percentLeft: 47 },
      }),
    ]);
    expect(overview.savingsFill).toEqual([
      { accountId: savings.id, fill: { percent: 45, isFull: false } },
      { accountId: checking.id, fill: null },
    ]);
  });
});
