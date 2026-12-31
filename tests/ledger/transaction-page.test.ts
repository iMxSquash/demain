import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createAccount } from "../../src/ledger/accounts";
import { createCategory } from "../../src/ledger/categories";
import {
  createTransaction,
  createTransfer,
  deleteTransaction,
  listFilteredTransactions,
  listTransactionPage,
  type TransactionCursor,
  type TransactionFilters,
} from "../../src/ledger/transactions";
import { type AppDatabase, migrateDatabase, openDatabase } from "../../src/storage/database";

describe("listTransactionPage", () => {
  let dataDir: string;
  let db: AppDatabase;
  let checkingId: number;
  let savingsId: number;

  const add = (date: string, label: string) =>
    createTransaction(db, { accountId: checkingId, date, amount: -100, kind: "expense", label });
  const labels = (after: TransactionCursor | null, limit: number) => {
    const page = listTransactionPage(db, { after, limit });
    return { labels: page.transactions.map(({ label }) => label), hasMore: page.hasMore };
  };

  beforeEach(() => {
    dataDir = mkdtempSync(path.join(tmpdir(), "demain-test-"));
    db = openDatabase(dataDir);
    migrateDatabase(db);
    [checkingId, savingsId] = ["Checking", "Savings"].map(
      (name) =>
        createAccount(db, {
          name,
          kind: "checking",
          currency: "EUR",
          openingDate: "2026-01-01",
          openingBalance: 10_000,
        }).id,
    ) as [number, number];
  });

  afterEach(() => {
    db.$client.close();
    rmSync(dataDir, { recursive: true, force: true });
  });

  it("lists the latest day first, and the latest entry first within a day", () => {
    add("2026-02-02", "b1");
    add("2026-02-03", "c");
    add("2026-02-02", "b2");
    add("2026-02-01", "a");

    expect(labels(null, 10)).toEqual({ labels: ["c", "b2", "b1", "a"], hasMore: false });
  });

  it("continues after a row in the middle of a day, with no repeat and no gap", () => {
    for (const label of ["1", "2", "3"]) add("2026-02-02", label);
    add("2026-02-01", "0");

    const first = listTransactionPage(db, { after: null, limit: 2 });
    expect(first.transactions.map(({ label }) => label)).toEqual(["3", "2"]);
    expect(first.hasMore).toBe(true);
    expect(labels(first.transactions[1]!, 2)).toEqual({ labels: ["1", "0"], hasMore: false });
  });

  it("does not skip a row when one above is deleted between two pages", () => {
    const [, , third] = ["1", "2", "3"].map((label) => add("2026-02-02", label));
    const first = listTransactionPage(db, { after: null, limit: 2 });
    deleteTransaction(db, third!.id);

    expect(labels(first.transactions[1]!, 2).labels).toEqual(["1"]);
  });

  it("shows a transfer once, from its source, with the account it goes to", () => {
    createTransfer(db, {
      sourceId: checkingId,
      destinationId: savingsId,
      amount: 2_000,
      date: "2026-02-02",
      label: "Set aside",
    });

    const { transactions, hasMore } = listTransactionPage(db, { after: null, limit: 1 });
    expect(hasMore).toBe(false);
    expect(transactions).toMatchObject([
      { accountId: checkingId, counterpartAccountId: savingsId, amount: -2_000, kind: "transfer" },
    ]);
  });

  describe("listFilteredTransactions", () => {
    let foodId: number;
    const found = (filters: TransactionFilters) =>
      listFilteredTransactions(db, filters).map(({ label }) => label);

    beforeEach(() => {
      foodId = createCategory(db, { name: "Food" }).id;
      createTransaction(db, {
        accountId: checkingId,
        categoryId: foodId,
        date: "2026-02-01",
        amount: -100,
        kind: "expense",
        label: "Bakery",
      });
      createTransaction(db, {
        accountId: savingsId,
        date: "2026-02-02",
        amount: 100,
        kind: "interest",
        label: "Interest",
      });
      createTransfer(db, {
        sourceId: checkingId,
        destinationId: savingsId,
        amount: 2_000,
        date: "2026-02-03",
        label: "Set aside",
      });
    });

    it("gives the whole list, in its order, without a filter", () => {
      expect(found({})).toEqual(["Set aside", "Interest", "Bakery"]);
    });

    it("filters on the type", () => {
      expect(found({ kind: "interest" })).toEqual(["Interest"]);
      expect(found({ kind: "transfer" })).toEqual(["Set aside"]);
    });

    it("finds a transfer from either of its accounts, once", () => {
      expect(found({ accountId: checkingId })).toEqual(["Set aside", "Bakery"]);
      expect(found({ accountId: savingsId })).toEqual(["Set aside", "Interest"]);
    });

    it("filters on a category, or on what still needs one, which a transfer never does", () => {
      expect(found({ categoryId: foodId })).toEqual(["Bakery"]);
      expect(found({ categoryId: null })).toEqual(["Interest"]);
    });

    it("includes both ends of the dates, and combines the filters", () => {
      expect(found({ from: "2026-02-02", to: "2026-02-02" })).toEqual(["Interest"]);
      expect(found({ from: "2026-02-02" })).toEqual(["Set aside", "Interest"]);
      expect(found({ to: "2026-02-02", accountId: checkingId })).toEqual(["Bakery"]);
    });
  });
});
