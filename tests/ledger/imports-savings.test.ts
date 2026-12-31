import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { detailsFromSign, type RowDetails } from "../../src/domain/import-draft";
import type { ImportedRow } from "../../src/domain/import-row";
import { createAccount, getAccountBalance, updateAccount } from "../../src/ledger/accounts";
import { undoImportBatch } from "../../src/ledger/import-undo";
import { createCategory } from "../../src/ledger/categories";
import {
  commitImport,
  ImportBlockedError,
  listImportBatches,
  previewImport,
  type ImportRow,
} from "../../src/ledger/imports";
import { listTransactions } from "../../src/ledger/transactions";
import { type AppDatabase, migrateDatabase, openDatabase } from "../../src/storage/database";

const NOW = new Date("2026-04-01T10:00:00Z");
const TODAY = "2026-04-01";

// The ids are the ones the brief of the change uses: checking 1, A 2, B 3.
const CHECKING_ID = 1;
const A_ID = 2;
const B_ID = 3;

const AMOUNT = { currency: "EUR", openingDate: "2026-01-01" };

function savingsDetails(overrides: Partial<RowDetails> = {}): RowDetails {
  return {
    ...detailsFromSign(-1),
    type: "savings",
    savingsAccountId: A_ID,
    ...overrides,
  };
}

function savingsRow(
  overrides: Partial<ImportedRow> = {},
  details: Partial<RowDetails> = {},
): ImportRow {
  return {
    date: "2026-03-10",
    amount: -30_000,
    label: "VIR LIVRET",
    externalId: null,
    details: savingsDetails(details),
    ...overrides,
  };
}

function expenseRow(overrides: Partial<ImportRow> = {}): ImportRow {
  return {
    date: "2026-03-02",
    amount: -1_250,
    label: "CARD SHOP",
    externalId: null,
    details: detailsFromSign(-1_250),
    ...overrides,
  };
}

function catchError(action: () => unknown): unknown {
  try {
    action();
  } catch (error) {
    return error;
  }
  return null;
}

describe("importing savings rows", () => {
  let dataDir: string;
  let db: AppDatabase;

  beforeEach(() => {
    dataDir = mkdtempSync(path.join(tmpdir(), "demain-test-"));
    db = openDatabase(dataDir);
    migrateDatabase(db);
    createAccount(db, {
      ...AMOUNT,
      name: "Checking",
      kind: "checking",
      openingBalance: 100_000,
    });
    const a = createAccount(db, {
      ...AMOUNT,
      name: "A",
      kind: "savings",
      openingBalance: 90_000,
      depositCeiling: 100_000,
    });
    const b = createAccount(db, {
      ...AMOUNT,
      name: "B",
      kind: "savings",
      openingBalance: 0,
    });
    updateAccount(db, a.id, {
      ...AMOUNT,
      name: "A",
      kind: "savings",
      openingBalance: 90_000,
      depositCeiling: 100_000,
      overflowAccountId: b.id,
    });
  });

  afterEach(() => {
    db.$client.close();
    rmSync(dataDir, { recursive: true, force: true });
  });

  function importRows(rows: ImportRow[], fileName = "2026-03.csv") {
    return commitImport(db, {
      accountId: CHECKING_ID,
      format: "csv",
      fileName,
      mapping: null,
      rows,
      now: NOW,
      today: TODAY,
    });
  }

  const legs = () => listTransactions(db).map((t) => [t.accountId, t.amount, t.kind]);

  it("records a deposit as one linked pair per account of the chain, from the current balances", () => {
    const result = importRows([savingsRow()]);

    expect(legs()).toEqual([
      [CHECKING_ID, -10_000, "transfer"],
      [A_ID, 10_000, "transfer"],
      [CHECKING_ID, -20_000, "transfer"],
      [B_ID, 20_000, "transfer"],
    ]);
    const [first, second, third, fourth] = listTransactions(db);
    expect(first?.transferCounterpartId).toBe(second?.id);
    expect(second?.transferCounterpartId).toBe(first?.id);
    expect(third?.transferCounterpartId).toBe(fourth?.id);
    expect(fourth?.transferCounterpartId).toBe(third?.id);
    expect([
      getAccountBalance(db, CHECKING_ID),
      getAccountBalance(db, A_ID),
      getAccountBalance(db, B_ID),
    ]).toEqual([70_000, 100_000, 20_000]);
    expect(result).toMatchObject({
      newCount: 1,
      duplicateCount: 0,
      transferCount: 2,
      issues: [],
    });
  });

  it("puts the fingerprint on the first leg only and the batch on every leg", () => {
    const result = importRows([savingsRow()]);

    const all = listTransactions(db);
    expect(all.map((t) => t.importFingerprint !== null)).toEqual([true, false, false, false]);
    expect(all[0]?.accountId).toBe(CHECKING_ID);
    expect(all.every((t) => t.importBatchId === result.batchId)).toBe(true);
    expect(listImportBatches(db, CHECKING_ID)).toHaveLength(1);
  });

  it("records money coming back from savings as a withdrawal from the savings account", () => {
    importRows([savingsRow({ amount: 5_000 })]);

    expect(legs()).toEqual([
      [A_ID, -5_000, "transfer"],
      [CHECKING_ID, 5_000, "transfer"],
    ]);
    const [out, back] = listTransactions(db);
    expect(out?.transferCounterpartId).toBe(back?.id);
    // The fingerprint stays on the account that receives the file.
    expect([out?.importFingerprint === null, back?.importFingerprint !== null]).toEqual([
      true,
      true,
    ]);
    expect([getAccountBalance(db, A_ID), getAccountBalance(db, CHECKING_ID)]).toEqual([
      85_000, 105_000,
    ]);
  });

  it("records a withdrawal as one pair per account, from the end of the chain, and undoes them", () => {
    db.$client.exec("update accounts set opening_balance = 100000 where id = 2");
    db.$client.exec("update accounts set opening_balance = 30000 where id = 3");

    const { batchId } = importRows([savingsRow({ amount: 50_000 })]);

    expect(legs()).toEqual([
      [B_ID, -30_000, "transfer"],
      [CHECKING_ID, 30_000, "transfer"],
      [A_ID, -20_000, "transfer"],
      [CHECKING_ID, 20_000, "transfer"],
    ]);
    expect(listTransactions(db).map((t) => t.importFingerprint !== null)).toEqual([
      false,
      true,
      false,
      false,
    ]);
    const balances = () => [CHECKING_ID, A_ID, B_ID].map((id) => getAccountBalance(db, id));
    expect(balances()).toEqual([150_000, 80_000, 0]);
    expect(importRows([savingsRow({ amount: 50_000 })], "again.csv")).toMatchObject({
      newCount: 0,
      duplicateCount: 1,
    });

    undoImportBatch(db, batchId!);

    expect(listTransactions(db)).toEqual([]);
    expect(balances()).toEqual([100_000, 100_000, 30_000]);
  });

  it("records a withdrawal on the statement of the overflow account itself", () => {
    db.$client.exec("update accounts set opening_balance = 30000 where id = 3");

    commitImport(db, {
      accountId: B_ID,
      format: "csv",
      fileName: "overflow.csv",
      mapping: null,
      rows: [savingsRow({ amount: 5_000 })],
      now: NOW,
      today: TODAY,
    });

    expect(legs()).toEqual([
      [A_ID, -5_000, "transfer"],
      [B_ID, 5_000, "transfer"],
    ]);
  });

  it("takes the savings account of the request when the row names none", () => {
    commitImport(db, {
      accountId: CHECKING_ID,
      format: "csv",
      fileName: "2026-03.csv",
      mapping: null,
      savingsAccountId: A_ID,
      rows: [savingsRow({}, { savingsAccountId: null })],
      now: NOW,
      today: TODAY,
    });

    expect(getAccountBalance(db, A_ID)).toBe(100_000);
  });

  it("ignores a file already imported, whatever it holds", () => {
    importRows([savingsRow(), expenseRow()]);

    const again = importRows([savingsRow(), expenseRow()], "again.csv");

    expect(again).toMatchObject({
      newCount: 0,
      duplicateCount: 2,
      batchId: null,
      transferCount: 0,
    });
    expect(listTransactions(db)).toHaveLength(5);
  });

  it("keeps two identical savings rows of one file, as two pairs", () => {
    importRows([savingsRow({ amount: -1_000 }), savingsRow({ amount: -1_000 })]);

    expect(legs()).toEqual([
      [CHECKING_ID, -1_000, "transfer"],
      [A_ID, 1_000, "transfer"],
      [CHECKING_ID, -1_000, "transfer"],
      [A_ID, 1_000, "transfer"],
    ]);
  });

  it("records nothing when a leg fails: the whole file is rolled back", () => {
    db.$client.exec(
      "create trigger refuse_b before insert on transactions when new.account_id = 3 begin select raise(abort, 'boom'); end",
    );

    expect(() => importRows([expenseRow(), savingsRow()])).toThrow(/boom/);

    expect(listTransactions(db)).toEqual([]);
    expect(listImportBatches(db, CHECKING_ID)).toEqual([]);
  });

  it("blocks the file when part of a deposit fits nowhere, and writes nothing", () => {
    updateAccount(db, A_ID, {
      ...AMOUNT,
      name: "A",
      kind: "savings",
      openingBalance: 90_000,
      depositCeiling: 100_000,
      overflowAccountId: null,
    });

    const error = catchError(() => importRows([expenseRow(), savingsRow()]));

    expect(error).toBeInstanceOf(ImportBlockedError);
    expect((error as ImportBlockedError).issues).toEqual([
      { kind: "savingsUnplaced", index: 1, amount: 20_000 },
    ]);
    expect(listTransactions(db)).toEqual([]);
    expect(listImportBatches(db, CHECKING_ID)).toEqual([]);
  });

  it("blocks the file when the chain loops, whatever the stored balances", () => {
    db.$client.exec("update accounts set overflow_account_id = 2 where id = 3");

    expect(() => importRows([savingsRow()])).toThrow(ImportBlockedError);
    expect(previewImport(db, request([savingsRow()])).issues).toEqual([
      { kind: "overflowChainCycle" },
    ]);
    expect(listTransactions(db)).toEqual([]);
  });

  it("reports the row, not a crash, when the chain reaches an archived account", () => {
    db.$client.exec("update accounts set archived = 1 where id = 3");

    const { issues } = previewImport(db, request([savingsRow()]));

    expect(issues).toEqual([
      { kind: "rowInvalid", index: 0, ref: { key: "transactionOnArchivedAccount" } },
    ]);
  });

  it.each([
    ["does not exist", "select 1", 999, "importSavingsAccountUnknown"],
    [
      "is archived",
      "update accounts set archived = 1 where id = 2",
      A_ID,
      "importSavingsAccountArchived",
    ],
    [
      "is not a savings account",
      "update accounts set kind = 'other' where id = 2",
      A_ID,
      "importSavingsAccountNotSavings",
    ],
    [
      "is the account of the file",
      "update accounts set kind = 'savings' where id = 1",
      CHECKING_ID,
      "importSavingsAccountSameAsAccount",
    ],
  ])(
    "reports the row, not a crash, when the savings account %s",
    (_name, statement, savingsAccountId, key) => {
      db.$client.exec(statement);

      const { issues } = previewImport(db, request([savingsRow({}, { savingsAccountId })]));

      expect(issues).toEqual([{ kind: "rowInvalid", index: 0, ref: { key } }]);
    },
  );

  it("checks the savings account of the request for a row that names none", () => {
    const { issues } = previewImport(db, {
      accountId: CHECKING_ID,
      savingsAccountId: 999,
      rows: [savingsRow({}, { savingsAccountId: null })],
    });

    expect(issues).toEqual([
      { kind: "rowInvalid", index: 0, ref: { key: "importSavingsAccountUnknown" } },
    ]);
  });

  it("reports a withdrawal from an archived savings account too", () => {
    db.$client.exec("update accounts set archived = 1 where id = 2");

    const { issues } = previewImport(db, request([savingsRow({ amount: 5_000 })]));

    expect(issues).toEqual([
      { kind: "rowInvalid", index: 0, ref: { key: "importSavingsAccountArchived" } },
    ]);
  });

  it("reports the row when the savings account has another currency", () => {
    db.$client.exec("update accounts set currency = 'USD' where id = 2");

    const { issues } = previewImport(db, request([savingsRow()]));

    expect(issues).toEqual([
      { kind: "rowInvalid", index: 0, ref: { key: "transferCrossCurrency" } },
    ]);
  });

  it("reports a zero amount as an invalid savings amount", () => {
    const { issues } = previewImport(db, request([savingsRow({ amount: 0 })]));

    expect(issues).toEqual([{ kind: "savingsAmountInvalid", index: 0 }]);
  });

  it("shows the planned transfers in a preview, and writes nothing", () => {
    const preview = previewImport(db, request([savingsRow()]));

    expect(preview.transfers).toEqual([
      {
        kind: "deposit",
        index: 0,
        date: "2026-03-10",
        placements: [
          { accountId: A_ID, amount: 10_000 },
          { accountId: B_ID, amount: 20_000 },
        ],
        stoppedAt: B_ID,
        unplaced: 0,
      },
    ]);
    expect(preview).toMatchObject({ newCount: 1, transferCount: 2, issues: [] });
    expect(listTransactions(db)).toEqual([]);
  });

  it("lets the second file see the balances the first one left", () => {
    importRows([savingsRow({ date: "2026-01-02", amount: -10_000 })], "january.csv");

    importRows([savingsRow({ date: "2026-02-01", amount: -10_000 })], "february.csv");

    expect(legs()).toEqual([
      [CHECKING_ID, -10_000, "transfer"],
      [A_ID, 10_000, "transfer"],
      [CHECKING_ID, -10_000, "transfer"],
      [B_ID, 10_000, "transfer"],
    ]);
  });

  it("imports onto an account that already holds transactions", () => {
    importRows([expenseRow()]);

    const result = importRows([savingsRow()], "next.csv");

    expect(result.batchId).not.toBeNull();
    expect(listTransactions(db)).toHaveLength(5);
  });

  describe("deposit ceiling of the account that receives the file", () => {
    beforeEach(() => {
      updateAccount(db, CHECKING_ID, {
        ...AMOUNT,
        name: "Checking",
        kind: "checking",
        openingBalance: 100_000,
        depositCeiling: 102_000,
      });
    });

    it("warns about a withdrawal from savings that goes above the ceiling", () => {
      const preview = previewImport(db, request([savingsRow({ amount: 5_000 })]));

      expect(preview.ceilingWarnings).toEqual([
        { label: "VIR LIVRET", date: "2026-03-10", excess: 3_000 },
      ]);
    });

    it("does not warn when a withdrawal fits under the ceiling", () => {
      const preview = previewImport(db, request([savingsRow({ amount: 2_000 })]));

      expect(preview.ceilingWarnings).toEqual([]);
    });

    it("frees room with an earlier deposit to savings", () => {
      const preview = previewImport(
        db,
        request([
          savingsRow({ date: "2026-03-01", amount: -30_000, label: "VIR OUT" }),
          savingsRow({ date: "2026-03-10", amount: 5_000, label: "VIR BACK" }),
        ]),
      );

      expect(preview.ceilingWarnings).toEqual([]);
    });
  });

  describe("a transfer the import of the other account already recorded", () => {
    const SENT = "000001 VIR EUROPEEN EMIS POUR: M. JEAN EXEMPLE REF: 1234567890123";
    const RECEIVED = "VIR RECU 1234567890123 DE: M. JEAN EXEMPLE";

    const sentRow = (description: string | null) =>
      savingsRow({ amount: -20_000 }, { savingsAccountId: B_ID, description });
    const receivedRow = (overrides: Partial<ImportRow> = {}, description: string | null = null) =>
      expenseRow({
        date: "2026-03-10",
        amount: 20_000,
        label: "M. JEAN EXEMPLE",
        details: { ...detailsFromSign(1), description },
        ...overrides,
      });
    const importOn = (accountId: number, rows: ImportRow[]) =>
      commitImport(db, {
        accountId,
        format: "csv",
        fileName: "other.csv",
        mapping: null,
        rows,
        now: NOW,
        today: TODAY,
      });

    it("keeps the operation text on both legs", () => {
      importRows([sentRow(SENT)]);

      expect(listTransactions(db).map((t) => t.description)).toEqual([SENT, SENT]);
    });

    it("is a duplicate with the same reference, some days later", () => {
      importRows([sentRow(SENT)]);

      const result = importOn(B_ID, [receivedRow({ date: "2026-03-12" }, RECEIVED)]);

      expect(result).toMatchObject({ newCount: 0, duplicateCount: 1 });
      expect(getAccountBalance(db, B_ID)).toBe(20_000);
    });

    it("reads the reference in the label of a row without a description", () => {
      importRows([sentRow(SENT)]);

      importOn(B_ID, [{ date: "2026-03-12", amount: 20_000, label: RECEIVED, externalId: null }]);

      expect(getAccountBalance(db, B_ID)).toBe(20_000);
    });

    it("is a duplicate without a reference, on the same day", () => {
      importRows([sentRow(null)]);

      const result = importOn(B_ID, [receivedRow()]);

      expect(result).toMatchObject({ newCount: 0, duplicateCount: 1 });
      expect(getAccountBalance(db, B_ID)).toBe(20_000);
    });

    it("is recognized for a withdrawal too", () => {
      importRows([savingsRow({ amount: 5_000 })]);

      importOn(A_ID, [receivedRow({ amount: -5_000, details: detailsFromSign(-1) })]);

      expect(getAccountBalance(db, A_ID)).toBe(85_000);
    });

    it("is recorded when the amount differs", () => {
      importRows([sentRow(SENT)]);

      const result = importOn(B_ID, [receivedRow({ amount: 20_100 }, RECEIVED)]);

      expect(result).toMatchObject({ newCount: 1, duplicateCount: 0 });
      expect(getAccountBalance(db, B_ID)).toBe(40_100);
    });

    it("does not hide a movement of the account whose own savings row was split", () => {
      db.$client.exec("update accounts set deposit_ceiling = 96000 where id = 2");
      importRows([savingsRow({ amount: -10_000 })]);
      expect(legs().map(([, amount]) => amount)).toEqual([-6_000, 6_000, -4_000, 4_000]);

      const result = importRows(
        [expenseRow({ date: "2026-03-10", amount: -4_000, details: detailsFromSign(-1) })],
        "next.csv",
      );

      expect(result).toMatchObject({ newCount: 1, duplicateCount: 0 });
    });
  });

  function request(rows: ImportRow[]) {
    return { accountId: CHECKING_ID, rows };
  }
});

describe("importing rows with details", () => {
  let dataDir: string;
  let db: AppDatabase;

  beforeEach(() => {
    dataDir = mkdtempSync(path.join(tmpdir(), "demain-test-"));
    db = openDatabase(dataDir);
    migrateDatabase(db);
    createAccount(db, {
      ...AMOUNT,
      name: "Checking",
      kind: "checking",
      openingBalance: 0,
    });
  });

  afterEach(() => {
    db.$client.close();
    rmSync(dataDir, { recursive: true, force: true });
  });

  function importRows(rows: ImportRow[]) {
    return commitImport(db, {
      accountId: CHECKING_ID,
      format: "csv",
      fileName: "2026-03.csv",
      mapping: null,
      rows,
      now: NOW,
      today: TODAY,
    });
  }

  it("records the type, category, payment mode and description the user chose", () => {
    const groceries = createCategory(db, { name: "Groceries" });

    importRows([
      expenseRow({
        details: {
          ...detailsFromSign(-1_250),
          categoryId: groceries.id,
          paymentMode: "card",
          description: "weekly shop",
        },
      }),
    ]);

    expect(listTransactions(db)[0]).toMatchObject({
      kind: "expense",
      categoryId: groceries.id,
      paymentMode: "card",
      description: "weekly shop",
    });
  });

  it("leaves a row without a chosen category to the rules and the to-categorize queue", () => {
    importRows([expenseRow()]);

    expect(listTransactions(db)[0]?.categoryId).toBeNull();
  });

  it("records an expense typed on an incoming amount as an outgoing one, without blocking", () => {
    const rows = [expenseRow({ amount: 5_000 })];

    expect(previewImport(db, { accountId: CHECKING_ID, rows }).issues).toEqual([]);
    importRows(rows);

    expect(listTransactions(db).map((t) => [t.kind, t.amount])).toEqual([["expense", -5_000]]);
  });

  it("records an income typed on an outgoing amount as an incoming one", () => {
    importRows([
      expenseRow({ amount: -5_000, details: { ...detailsFromSign(1), type: "income" } }),
    ]);

    expect(listTransactions(db).map((t) => [t.kind, t.amount])).toEqual([["income", 5_000]]);
  });

  it("blocks the file on a savings row that names no savings account", () => {
    const { issues } = previewImport(db, {
      accountId: CHECKING_ID,
      rows: [savingsRow({}, { savingsAccountId: null })],
    });

    expect(issues).toEqual([{ kind: "rowProblem", index: 0, problem: "savingsAccountRequired" }]);
  });

  it("reports a category that does not exist as an invalid row, not a crash", () => {
    const { issues } = previewImport(db, {
      accountId: CHECKING_ID,
      rows: [
        expenseRow({ details: { ...detailsFromSign(-1_250), categoryId: 999 } }),
        expenseRow({ label: "OTHER", details: detailsFromSign(-1_250) }),
      ],
    });

    expect(issues).toEqual([
      { kind: "rowInvalid", index: 0, ref: { key: "importCategoryUnknown" } },
    ]);
  });

  it("reports a category that cannot be assigned as an invalid row", () => {
    const archived = createCategory(db, { name: "Old" });
    db.$client.exec("update categories set archived = 1");

    const { issues } = previewImport(db, {
      accountId: CHECKING_ID,
      rows: [expenseRow({ details: { ...detailsFromSign(-1_250), categoryId: archived.id } })],
    });

    expect(issues).toEqual([{ kind: "rowInvalid", index: 0, ref: { key: "categoryArchived" } }]);
  });
});
