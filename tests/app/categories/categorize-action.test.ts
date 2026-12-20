import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { categorizeTransactionAction } from "../../../src/app/categories/actions";
import { createAccount } from "../../../src/ledger/accounts";
import { createCategory } from "../../../src/ledger/categories";
import { createTransaction, listTransactions } from "../../../src/ledger/transactions";
import { type AppDatabase, migrateDatabase, openDatabase } from "../../../src/storage/database";
import { translateKey } from "../translate-key";

const holder = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("../../../src/app/data-cache", () => ({ refreshData: vi.fn() }));
vi.mock("../../../src/app/feedback/flash", () => ({
  flashSuccess: vi.fn(),
  flashError: vi.fn(),
}));
vi.mock("../../../src/app/auth/session", () => ({ requireSession: async () => undefined }));
vi.mock("../../../src/app/translator", () => ({ getTranslator: async () => translateKey }));
vi.mock("../../../src/storage/with-database", () => ({
  withDatabase: <T>(work: (db: AppDatabase) => T): T => work(holder.db as AppDatabase),
}));

const RULE = { createRule: "on", ruleOperator: "contains", ruleValue: "Baker" };
const RULE_VALUES = { createRule: true, ruleOperator: "contains", ruleValue: "Baker" };

function formOf(fields: Record<string, string>): FormData {
  const formData = new FormData();
  for (const [key, value] of Object.entries(fields)) formData.set(key, value);
  return formData;
}

describe("categorizeTransactionAction", () => {
  let dataDir: string;
  let db: AppDatabase;
  let transactionId: number;

  beforeEach(() => {
    dataDir = mkdtempSync(path.join(tmpdir(), "demain-test-"));
    db = openDatabase(dataDir);
    migrateDatabase(db);
    holder.db = db;
    const account = createAccount(db, {
      name: "Checking",
      kind: "checking",
      currency: "EUR",
      openingDate: "2026-01-01",
      openingBalance: 0,
    });
    transactionId = createTransaction(db, {
      accountId: account.id,
      date: "2026-02-01",
      label: "Bakery",
      kind: "expense",
      amount: -480,
    }).id;
  });

  afterEach(() => {
    db.$client.close();
    rmSync(dataDir, { recursive: true, force: true });
  });

  it("saves the category", async () => {
    const { id } = createCategory(db, { name: "Food" });

    const state = await categorizeTransactionAction(
      transactionId,
      null,
      formOf({ categoryId: String(id) }),
    );

    expect(state).toBeNull();
    expect(listTransactions(db)[0]?.categoryId).toBe(id);
  });

  it.each([
    ["no category is chosen", ""],
    ["the category is gone", "999"],
  ])("sends the rule back when %s, and saves nothing", async (_case, categoryId) => {
    const state = await categorizeTransactionAction(
      transactionId,
      null,
      formOf({ categoryId, ...RULE }),
    );

    expect(state).toMatchObject({ field: "category", values: { categoryId, ...RULE_VALUES } });
    expect(listTransactions(db)[0]?.categoryId).toBeNull();
  });
});
