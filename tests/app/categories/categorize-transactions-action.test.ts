import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { categorizeTransactionsAction } from "../../../src/app/categories/actions";
import { refreshData } from "../../../src/app/data-cache";
import { flashError, flashSuccess } from "../../../src/app/feedback/flash";
import { createAccount } from "../../../src/ledger/accounts";
import { listRules } from "../../../src/ledger/categorization-rules";
import { archiveCategory, createCategory } from "../../../src/ledger/categories";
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

function formOf(ids: readonly (number | string)[], fields: Record<string, string>): FormData {
  const formData = new FormData();
  for (const id of ids) formData.append("transactionId", String(id));
  for (const [key, value] of Object.entries(fields)) formData.set(key, value);
  return formData;
}

describe("categorizeTransactionsAction", () => {
  let dataDir: string;
  let db: AppDatabase;
  let ids: number[];

  const savedCategories = () => listTransactions(db).map(({ categoryId }) => categoryId);

  beforeEach(() => {
    vi.clearAllMocks();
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
    ids = ["Bakery", "Market"].map(
      (label) =>
        createTransaction(db, {
          accountId: account.id,
          date: "2026-02-01",
          label,
          kind: "expense",
          amount: -480,
        }).id,
    );
  });

  afterEach(() => {
    db.$client.close();
    rmSync(dataDir, { recursive: true, force: true });
  });

  it("saves the category and tells how many, with the rules only when asked", async () => {
    const { id } = createCategory(db, { name: "Food" });

    expect(
      await categorizeTransactionsAction(null, formOf([ids[0]!], { categoryId: String(id) })),
    ).toBeNull();
    expect(savedCategories()).toEqual([id, null]);
    expect(listRules(db)).toEqual([]);

    // The first row has left the queue: only the second one counts.
    expect(
      await categorizeTransactionsAction(
        null,
        formOf(ids, { categoryId: String(id), createRules: "on" }),
      ),
    ).toBeNull();
    expect(savedCategories()).toEqual([id, id]);
    expect(listRules(db)).toMatchObject([{ operator: "equals", value: "market" }]);
    expect(vi.mocked(flashSuccess).mock.calls).toEqual([
      ["transactionsCategorized", { count: 1 }],
      ["transactionsCategorized", { count: 1 }],
    ]);
    expect(refreshData).toHaveBeenCalledTimes(2);
  });

  it("asks for a category and sends the choice back", async () => {
    const state = await categorizeTransactionsAction(
      null,
      formOf(ids, { categoryId: "", createRules: "on" }),
    );

    expect(state).toEqual({
      message: "categoryChoose",
      values: { categoryId: "", createRules: true },
    });
  });

  it("refuses a category that is gone or archived, and saves nothing", async () => {
    const { id } = createCategory(db, { name: "Old" });
    archiveCategory(db, id);

    for (const [categoryId, message] of [
      ["999", "categoryGone"],
      [String(id), "categoryArchived"],
    ] as const) {
      expect(await categorizeTransactionsAction(null, formOf(ids, { categoryId }))).toEqual({
        message,
        values: { categoryId, createRules: false },
      });
    }
    expect(savedCategories()).toEqual([null, null]);
    expect(refreshData).not.toHaveBeenCalled();
  });

  it("saves nothing and logs nothing when the ids cannot be read", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const categoryId = String(createCategory(db, { name: "Food" }).id);

    expect(
      await categorizeTransactionsAction(null, formOf([...ids, "x"], { categoryId })),
    ).toMatchObject({ message: "nothingSaved" });
    expect(log).not.toHaveBeenCalled();
    log.mockRestore();
    expect(refreshData).not.toHaveBeenCalled();
    expect(savedCategories()).toEqual([null, null]);
  });

  it("logs an unexpected failure and says that nothing was saved", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const categoryId = String(createCategory(db, { name: "Food" }).id);
    db.$client.exec(
      `CREATE TRIGGER fail_update BEFORE UPDATE ON transactions
       BEGIN SELECT RAISE(ABORT, 'update refused'); END`,
    );

    expect(await categorizeTransactionsAction(null, formOf(ids, { categoryId }))).toMatchObject({
      message: "nothingSaved",
    });
    expect(log).toHaveBeenCalledOnce();
    log.mockRestore();
  });

  it("tells in a toast that every row had already left the queue", async () => {
    const { id } = createCategory(db, { name: "Food" });
    const form = () => formOf(ids, { categoryId: String(id) });
    await categorizeTransactionsAction(null, form());
    vi.clearAllMocks();

    expect(await categorizeTransactionsAction(null, form())).toBeNull();

    expect(flashError).toHaveBeenCalledExactlyOnceWith({ key: "selectionAlreadyCategorized" });
    expect(flashSuccess).not.toHaveBeenCalled();
    expect(refreshData).toHaveBeenCalledOnce();
  });
});
