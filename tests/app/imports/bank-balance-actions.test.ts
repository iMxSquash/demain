import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  checkBankBalanceAction,
  keepBankBalanceAction,
} from "../../../src/app/imports/checks-actions";
import { createAccount, getAccount } from "../../../src/ledger/accounts";
import { saveBalanceAssertion } from "../../../src/ledger/balance-assertions";
import { commitImport } from "../../../src/ledger/imports";
import { type AppDatabase, migrateDatabase, openDatabase } from "../../../src/storage/database";
import { balanceAssertions } from "../../../src/storage/schema";
import { translateKey } from "../translate-key";

const holder = vi.hoisted(() => ({ db: null as unknown }));

vi.mock("../../../src/app/data-cache", () => ({ refreshData: () => undefined }));
vi.mock("next-intl/server", () => ({
  getLocale: async () => "en",
  getTranslations: async () => (key: string, values?: Record<string, unknown>) =>
    values === undefined ? key : `${key} ${JSON.stringify(values)}`,
}));
vi.mock("../../../src/app/auth/session", () => ({ requireSession: async () => undefined }));
vi.mock("../../../src/app/translator", () => ({ getTranslator: async () => translateKey }));
vi.mock("../../../src/storage/with-database", () => ({
  withDatabase: <T>(work: (db: AppDatabase) => T): T => work(holder.db as AppDatabase),
}));

describe("bank balance actions", () => {
  let dataDir: string;
  let db: AppDatabase;
  let batchId: number;
  let accountId: number;

  beforeEach(() => {
    dataDir = mkdtempSync(path.join(tmpdir(), "demain-test-"));
    db = openDatabase(dataDir);
    migrateDatabase(db);
    holder.db = db;
    accountId = createAccount(db, {
      name: "Checking",
      kind: "checking",
      currency: "EUR",
      openingDate: "2026-01-01",
      openingBalance: 0,
    }).id;
    const result = commitImport(db, {
      accountId,
      rows: [{ date: "2026-03-02", amount: -1_250, label: "Cinema", externalId: null }],
      format: "csv",
      fileName: "march.csv",
      mapping: null,
      now: new Date("2026-04-15T10:00:00Z"),
      today: "2026-04-15",
    });
    if (result.batchId === null) throw new Error("nothing was imported");
    batchId = result.batchId;
  });

  afterEach(() => {
    db.$client.close();
    rmSync(dataDir, { recursive: true, force: true });
  });

  it("says that the account matches the balance of the statement", async () => {
    const state = await checkBankBalanceAction(batchId, {
      opening: null,
      closing: { date: "2026-03-31", amount: -1_250 },
    });

    expect(state).toMatchObject({ status: "match", canAlign: false });
  });

  it("tells the gap and offers to align the opening balance, without writing", async () => {
    const state = await checkBankBalanceAction(batchId, {
      opening: null,
      closing: { date: "2026-03-31", amount: 98_750 },
    });

    expect(state).toMatchObject({ status: "gap", canAlign: true });
    expect(state.message).toContain("gapLess");
    expect(getAccount(db, accountId)?.openingBalance).toBe(0);
    expect(db.select().from(balanceAssertions).all()).toHaveLength(0);
  });

  it("moves the opening balance so that the account ends on the statement", async () => {
    const bank = { opening: null, closing: { date: "2026-03-31", amount: 98_750 } };

    expect(await keepBankBalanceAction(batchId, bank, "align")).toMatchObject({
      status: "recorded",
    });
    expect(getAccount(db, accountId)?.openingBalance).toBe(100_000);
    expect(await checkBankBalanceAction(batchId, bank)).toMatchObject({ status: "match" });
  });

  it("records the balance as an assertion and leaves the opening balance alone", async () => {
    const bank = { opening: null, closing: { date: "2026-03-31", amount: 98_750 } };

    expect(await keepBankBalanceAction(batchId, bank, "record")).toMatchObject({
      status: "recorded",
    });
    expect(getAccount(db, accountId)?.openingBalance).toBe(0);
    expect(db.select().from(balanceAssertions).all()).toHaveLength(1);
  });

  it("says that the opening balance can no longer follow the bank", async () => {
    const bank = { opening: null, closing: { date: "2026-03-31", amount: 98_750 } };
    saveBalanceAssertion(db, { accountId, date: "2026-02-01", amount: 0, note: null });

    expect(await keepBankBalanceAction(batchId, bank, "align")).toEqual({
      status: "error",
      message: "openingBalanceLocked",
    });
  });

  it("refuses an unknown batch and a balance that is not one", async () => {
    const bank = { opening: null, closing: { date: "2026-03-31", amount: 98_750 } };

    expect(await checkBankBalanceAction(999, bank)).toEqual({
      status: "error",
      message: "importBatchGone",
    });
    expect(await keepBankBalanceAction(999, bank, "align")).toEqual({
      status: "error",
      message: "importBatchGone",
    });
    expect(
      await checkBankBalanceAction(batchId, {
        opening: null,
        closing: { date: "31/03/2026", amount: 1 },
      }),
    ).toEqual({
      status: "error",
      message: "balanceCheckFailed",
    });
  });
});
