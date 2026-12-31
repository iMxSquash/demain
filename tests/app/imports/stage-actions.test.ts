import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { commitStagedFileAction, stageFileAction } from "../../../src/app/imports/stage-actions";
import { stageStatement } from "../../../src/app/imports/stage-statement";
import { formatCsv } from "../../../src/domain/import-csv";
import { digestAccountNumber } from "../../../src/domain/import-digest";
import { DEFAULT_TYPE_VOCABULARY } from "../../../src/domain/import-guess";
import type { CommitStagedRequest } from "../../../src/app/imports/commit-request";
import {
  createAccount,
  getAccount,
  getAccountBalance,
  listAccounts,
  updateAccount,
} from "../../../src/ledger/accounts";
import { createCategory } from "../../../src/ledger/categories";
import { createRule, listRules } from "../../../src/ledger/categorization-rules";
import { listKnownStatementAccounts } from "../../../src/ledger/import-history";
import { commitImport, listImportBatches } from "../../../src/ledger/imports";
import { createPlannedItem } from "../../../src/ledger/planned-items";
import { markOccurrencePaid } from "../../../src/ledger/planned-matching";
import { listTransactions } from "../../../src/ledger/transactions";
import { removeVocabularyWord, setVocabularyWord } from "../../../src/ledger/type-vocabulary";
import { type AppDatabase, migrateDatabase, openDatabase } from "../../../src/storage/database";
import { statementPdf } from "../../statement-pdf";
import { translateKey } from "../translate-key";

const holder = vi.hoisted(() => ({ db: null as unknown }));

vi.mock("next-intl/server", () => ({
  getLocale: async () => "en",
  getTimeZone: async () => "UTC",
  getTranslations: async () => (key: string, values?: Record<string, unknown>) =>
    values === undefined ? key : `${key} ${JSON.stringify(values)}`,
}));
vi.mock("../../../src/app/auth/session", () => ({ requireSession: async () => undefined }));
vi.mock("../../../src/app/translator", () => ({ getTranslator: async () => translateKey }));
vi.mock("../../../src/app/data-cache", () => ({ refreshData: () => undefined }));
vi.mock("../../../src/app/feedback/flash", () => ({
  flashSuccess: async () => undefined,
  flashError: async () => undefined,
}));
vi.mock("../../../src/storage/with-database", () => ({
  withDatabase: <T>(work: (db: AppDatabase) => T): T => work(holder.db as AppDatabase),
}));

const CHECKING_ID = 1;
const A_ID = 2;
const B_ID = 3;
const ACCOUNT = { currency: "EUR", openingDate: "2026-01-01" };

const EXPENSE_DETAILS = {
  type: "expense",
  categoryId: null,
  paymentMode: null,
  description: null,
  savingsAccountId: null,
} as const;

function draft(overrides: Record<string, unknown> = {}) {
  return {
    date: "2026-03-02",
    label: "CARD SHOP",
    amount: "-12,50",
    externalId: null,
    ...overrides,
  };
}

function savingsDraft(savingsAccountId: number | null, overrides: Record<string, unknown> = {}) {
  return draft({
    date: "2026-03-10",
    label: "VIR LIVRET",
    amount: "-300,00",
    details: { ...EXPENSE_DETAILS, type: "savings", savingsAccountId },
    ...overrides,
  });
}

describe("commitStagedFileAction", () => {
  let dataDir: string;
  let db: AppDatabase;

  beforeEach(() => {
    dataDir = mkdtempSync(path.join(tmpdir(), "demain-test-"));
    db = openDatabase(dataDir);
    migrateDatabase(db);
    holder.db = db;
    createAccount(db, { ...ACCOUNT, name: "Checking", kind: "checking", openingBalance: 100_000 });
    const a = createAccount(db, {
      ...ACCOUNT,
      name: "A",
      kind: "savings",
      openingBalance: 90_000,
      depositCeiling: 100_000,
    });
    const b = createAccount(db, { ...ACCOUNT, name: "B", kind: "savings", openingBalance: 0 });
    updateAccount(db, a.id, {
      ...ACCOUNT,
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

  function commit(drafts: unknown[], extra: Record<string, unknown> = {}) {
    return commitStagedFileAction({
      accountId: CHECKING_ID,
      fileName: "2026-03.csv",
      format: "csv",
      mapping: null,
      drafts,
      ...extra,
    } as CommitStagedRequest);
  }

  it("opens an empty account with the balance given, and refuses it once it has a movement", async () => {
    const opening = { amount: 50_000, date: "2026-02-10" };

    expect((await commit([draft()], { opening })).status).toBe("done");
    expect(getAccount(db, CHECKING_ID)).toMatchObject({
      openingBalance: 50_000,
      openingDate: "2026-02-10",
    });

    const second = await commit([draft({ label: "OTHER" })], { opening });
    expect(second.status).toBe("blocked");
    expect(second.issues).toHaveLength(1);
  });

  it("records the type, category, payment mode and description the user chose", async () => {
    const groceries = createCategory(db, { name: "Groceries" });

    const state = await commit([
      draft({
        details: {
          type: "expense",
          categoryId: groceries.id,
          paymentMode: "card",
          description: "weekly shop",
          savingsAccountId: null,
        },
      }),
    ]);

    expect(state.status).toBe("done");
    expect(listTransactions(db)[0]).toMatchObject({
      kind: "expense",
      categoryId: groceries.id,
      paymentMode: "card",
      description: "weekly shop",
    });
  });

  it("remembers the labels the user asked for, and only them", async () => {
    const groceries = createCategory(db, { name: "Groceries" });
    const details = { ...EXPENSE_DETAILS, categoryId: groceries.id };

    const state = await commit(
      [draft({ details }), draft({ label: "ONE OFF", amount: "-3,00", details })],
      { rememberedLabels: ["CARD SHOP"] },
    );

    expect(state).toMatchObject({ status: "done", importedCount: 2, warnings: [] });
    expect(listRules(db)).toMatchObject([
      { operator: "equals", categoryId: groceries.id, accountId: CHECKING_ID },
    ]);
  });

  it("creates no rule when nothing is to remember", async () => {
    await commit([draft()]);

    expect(listRules(db)).toEqual([]);
  });

  it("carries the id of the batch the file was recorded in", async () => {
    const state = await commit([draft()]);

    const batches = listImportBatches(db, CHECKING_ID);
    expect(state.status).toBe("done");
    expect(batches).toHaveLength(1);
    expect(state.batchId).toBe(batches[0]?.id);
  });

  it("carries the end date of the file with the batch id", async () => {
    const state = await commit([draft()]);

    expect(state.batchId).not.toBeNull();
    expect(state.endDate).toBe(listTransactions(db)[0]?.date);
  });

  it("carries no end date when no batch was recorded", async () => {
    await commit([draft()]);

    const again = await commit([draft()]);
    const refused = await commit([draft({ amount: "abc" })]);

    expect(again.endDate).toBeNull();
    expect(refused.endDate).toBeNull();
  });

  it("carries no batch id when every row was already in the account", async () => {
    await commit([draft()]);

    const state = await commit([draft()]);

    expect(state.status).toBe("done");
    expect(state.batchId).toBeNull();
  });

  it("carries no batch id when the file is refused", async () => {
    const state = await commit([draft({ amount: "abc" })]);

    expect(state.status).toBe("invalid");
    expect(state.batchId).toBeNull();
  });

  it("records a savings row on the savings account the row names", async () => {
    const state = await commit([savingsDraft(A_ID)]);

    expect(state.status).toBe("done");
    expect(getAccountBalance(db, A_ID)).toBe(100_000);
    expect(getAccountBalance(db, B_ID)).toBe(20_000);
  });

  it("takes the savings account of the request for a row that names none", async () => {
    const state = await commit([savingsDraft(null)], { savingsAccountId: A_ID });

    expect(state.status).toBe("done");
    expect(getAccountBalance(db, A_ID)).toBe(100_000);
  });

  it("refuses a request that carries a field it does not know, and records nothing", async () => {
    const state = await commit([draft({ details: { ...EXPENSE_DETAILS, kind: "transfer" } })]);

    expect(state.status).toBe("error");
    expect(listTransactions(db)).toEqual([]);
  });

  it("names the rows still invalid, and records nothing", async () => {
    const state = await commit([
      draft({ details: EXPENSE_DETAILS }),
      draft({ date: "", details: EXPENSE_DETAILS }),
    ]);

    expect(state).toMatchObject({
      status: "invalid",
      problems: [{ index: 1, problem: "dateInvalid" }],
    });
    expect(listTransactions(db)).toEqual([]);
  });

  describe("an entry marked as paid", () => {
    function markRentPaid(): number {
      const item = createPlannedItem(db, {
        name: "Rent",
        kind: "expense",
        accountId: CHECKING_ID,
        startDate: "2026-03-02",
        repetition: null,
        amount: -1_250,
      });
      markOccurrencePaid(
        db,
        { plannedItemId: item.id, nominalDate: "2026-03-02", date: "2026-03-02", amount: 1_250 },
        "2026-03-02",
      );
      return listTransactions(db)[0]!.id;
    }

    it("is replaced by the row the review chose, and the state counts it", async () => {
      const entryId = markRentPaid();

      const state = await commit([draft({ details: EXPENSE_DETAILS })], {
        replacements: [{ index: 0, entryId }],
      });

      expect(state).toMatchObject({ status: "done", replacedCount: 1 });
      expect(listTransactions(db)).toEqual([
        expect.objectContaining({ label: "CARD SHOP", occurrenceDate: "2026-03-02" }),
      ]);
    });

    it("blocks the file when the entry is not one the row can replace", async () => {
      const entryId = markRentPaid();

      const state = await commit([draft({ amount: "-99,00", details: EXPENSE_DETAILS })], {
        replacements: [{ index: 0, entryId }],
      });

      expect(state.status).toBe("blocked");
      expect(state.issues[0]?.message).toContain("replacementRefused");
      expect(listTransactions(db)).toEqual([expect.objectContaining({ id: entryId })]);
    });
  });

  describe("a row linked to the other side of its transfer", () => {
    /** The other side, recorded by the import of the account B. */
    function recordOtherSide(): number {
      commitImport(db, {
        accountId: B_ID,
        rows: [{ date: "2026-03-02", label: "FROM CHECKING", amount: 1_250, externalId: null }],
        format: "csv",
        fileName: "b.csv",
        mapping: null,
        now: new Date("2026-03-03T10:00:00Z"),
        today: "2026-03-03",
      });
      return listTransactions(db)[0]!.id;
    }

    it("becomes one transfer with it, and the state counts it", async () => {
      const counterpartId = recordOtherSide();

      const state = await commit([draft({ details: EXPENSE_DETAILS })], {
        transferLinks: [{ index: 0, counterpartId }],
      });

      expect(state).toMatchObject({ status: "done", importedCount: 1, linkedCount: 1 });
      expect(listTransactions(db).map(({ kind }) => kind)).toEqual(["transfer", "transfer"]);
    });

    it("blocks the file when the link no longer holds", async () => {
      const counterpartId = recordOtherSide();

      const state = await commit([draft({ amount: "-99,00", details: EXPENSE_DETAILS })], {
        transferLinks: [{ index: 0, counterpartId }],
      });

      expect(state).toMatchObject({ status: "blocked", linkedCount: 0 });
      expect(state.issues[0]?.message).toContain("transferLinkRefused");
      expect(listTransactions(db)).toEqual([
        expect.objectContaining({ id: counterpartId, kind: "income" }),
      ]);
    });
  });

  describe("when the ledger blocks the file", () => {
    it("says why, in words and with the row, and records nothing", async () => {
      updateAccount(db, A_ID, {
        ...ACCOUNT,
        name: "A",
        kind: "savings",
        openingBalance: 90_000,
        depositCeiling: 100_000,
        overflowAccountId: null,
      });

      const state = await commit([draft({ details: EXPENSE_DETAILS }), savingsDraft(A_ID)]);

      expect(state.status).toBe("blocked");
      expect(state.issues).toHaveLength(1);
      expect(state.issues[0]?.message).toContain("savingsUnplaced");
      expect(state.issues[0]?.message).toContain("VIR LIVRET");
      expect(listTransactions(db)).toEqual([]);
    });

    it("reports a savings account archived since the review", async () => {
      db.$client.exec("update accounts set archived = 1 where id = 2");

      const state = await commit([savingsDraft(A_ID)]);

      expect(state.status).toBe("blocked");
      expect(state.issues[0]?.message).toContain("importSavingsAccountArchived");
      expect(listTransactions(db)).toEqual([]);
    });

    it("reports a category deleted since the review", async () => {
      const state = await commit([draft({ details: { ...EXPENSE_DETAILS, categoryId: 999 } })]);

      expect(state.status).toBe("blocked");
      expect(state.issues[0]?.message).toContain("importCategoryUnknown");
    });

    it("points at no row for a loop in the chain", async () => {
      db.$client.exec("update accounts set overflow_account_id = 2 where id = 3");

      const state = await commit([savingsDraft(A_ID)]);

      expect(state.status).toBe("blocked");
      expect(state.issues).toEqual([{ message: "overflowChainCycle" }]);
    });
  });
});

describe("commitStagedFileAction with an overflow account chosen in the review", () => {
  let dataDir: string;
  let db: AppDatabase;

  beforeEach(() => {
    dataDir = mkdtempSync(path.join(tmpdir(), "demain-test-"));
    db = openDatabase(dataDir);
    migrateDatabase(db);
    holder.db = db;
    createAccount(db, { ...ACCOUNT, name: "Checking", kind: "checking", openingBalance: 100_000 });
    createAccount(db, {
      ...ACCOUNT,
      name: "A",
      kind: "savings",
      openingBalance: 90_000,
      depositCeiling: 100_000,
    });
    createAccount(db, { ...ACCOUNT, name: "B", kind: "savings", openingBalance: 0 });
  });

  afterEach(() => {
    db.$client.close();
    rmSync(dataDir, { recursive: true, force: true });
  });

  function commit(overflowChoices: unknown[]) {
    return commitStagedFileAction({
      accountId: CHECKING_ID,
      fileName: "2026-03.csv",
      format: "csv",
      mapping: null,
      drafts: [savingsDraft(A_ID)],
      overflowChoices,
    } as CommitStagedRequest);
  }

  const accountNames = () => listAccounts(db, { includeArchived: true }).map(({ name }) => name);

  it("saves the link with the import", async () => {
    const state = await commit([{ accountId: A_ID, target: { kind: "existing", id: B_ID } }]);

    expect(state.status).toBe("done");
    expect(getAccount(db, A_ID).overflowAccountId).toBe(B_ID);
    expect(listTransactions(db)).toHaveLength(4);
  });

  it("creates the new account only when the file is imported", async () => {
    expect(accountNames()).not.toContain("Spare");

    const state = await commit([{ accountId: A_ID, target: { kind: "new", name: "Spare" } }]);

    expect(state.status).toBe("done");
    expect(accountNames()).toContain("Spare");
  });

  it("refuses the whole import with a message when the account chosen would loop", async () => {
    db.$client.exec("update accounts set overflow_account_id = 2 where id = 3");

    const state = await commit([{ accountId: A_ID, target: { kind: "existing", id: B_ID } }]);

    expect(state).toMatchObject({ status: "error", message: "overflowChainLoop" });
    expect(getAccount(db, A_ID).overflowAccountId).toBeNull();
    expect(listTransactions(db)).toEqual([]);
  });

  it("refuses the whole import with a message when the account chosen is archived", async () => {
    db.$client.exec("update accounts set archived = 1 where id = 3");

    const state = await commit([{ accountId: A_ID, target: { kind: "existing", id: B_ID } }]);

    expect(state).toMatchObject({ status: "error", message: "overflowAccountArchived" });
    expect(getAccount(db, A_ID).overflowAccountId).toBeNull();
  });

  it("refuses a choice shaped otherwise, and records nothing", async () => {
    const state = await commit([
      { accountId: A_ID, target: { kind: "existing", id: B_ID }, extra: 1 },
    ]);

    expect(state.status).toBe("error");
    expect(listTransactions(db)).toEqual([]);
  });
});

describe("stageFileAction", () => {
  let dataDir: string;
  let db: AppDatabase;

  const TYPED_CSV = [
    "Date;Label;Amount;Type;Category",
    "10/03/2026;Livret;-300,00;Savings;",
    "02/03/2026;Carrefour;-12,50;Expense;GROCERIES",
    "05/03/2026;Salary ACME;1 500,00;Income;Salary",
  ].join("\n");

  const OFX = `OFXHEADER:100
DATA:OFXSGML
VERSION:102

<OFX>
<BANKMSGSRSV1>
<STMTTRNRS>
<STMTRS>
<CURDEF>EUR
<BANKTRANLIST>
<STMTTRN>
<DTPOSTED>20260201
<TRNAMT>-12.50
<FITID>A1
<NAME>CARD SHOP
</STMTTRN>
<STMTTRN>
<DTPOSTED>20260205
<TRNAMT>1143.88
<FITID>A2
<NAME>SALARY
</STMTTRN>
</BANKTRANLIST>
</STMTRS>
</STMTTRNRS>
</BANKMSGSRSV1>
</OFX>`;

  beforeEach(() => {
    dataDir = mkdtempSync(path.join(tmpdir(), "demain-test-"));
    db = openDatabase(dataDir);
    migrateDatabase(db);
    holder.db = db;
    createAccount(db, { ...ACCOUNT, name: "Checking", kind: "checking", openingBalance: 0 });
  });

  afterEach(() => {
    db.$client.close();
    rmSync(dataDir, { recursive: true, force: true });
  });

  function stage(
    content: BlobPart,
    fileName = "2026-03.csv",
    accountId = CHECKING_ID,
    columns: Record<string, string> = {},
  ) {
    const form = new FormData();
    form.set("accountId", String(accountId));
    form.set("file", new File([content], fileName));
    for (const [name, value] of Object.entries(columns)) form.set(name, value);
    return stageFileAction(form);
  }

  it("reads the type, the category and the payment mode of every row, whatever the number of files", async () => {
    const groceries = createCategory(db, { name: "Groceries" });
    const salary = createCategory(db, { name: "Salary" });

    const file = await stage(TYPED_CSV);

    expect(file.status).toBe("ready");
    expect(
      file.rows.map((row) => [
        row.draft.label,
        row.draft.amount,
        row.details.type,
        row.details.categoryId,
        row.guess?.type,
      ]),
    ).toEqual([
      ["Livret", "-300.00", "savings", null, "savings"],
      ["Carrefour", "-12.50", "expense", groceries.id, "expense"],
      ["Salary ACME", "1500.00", "income", salary.id, "income"],
    ]);
  });

  describe("vocabulary of the category", () => {
    const BONUS_CSV = [
      "Date;Label;Amount;Category",
      "05/03/2026;Transfer;1 500,00;Bonus",
      "06/03/2026;Transfer;90,00;Salaire",
      "07/03/2026;Shop;-5,00;Courses",
    ].join("\n");

    it("reads the words the user taught and says where they come from", async () => {
      setVocabularyWord(db, { word: "bonus", type: "savings" });

      const file = await stage(BONUS_CSV);

      expect(file.rows[0]?.guess).toMatchObject({
        type: "savings",
        evidence: { kind: "categoryWord", word: "bonus", origin: "user" },
      });
    });

    it("no longer recognizes a fixed word the user removed", async () => {
      removeVocabularyWord(db, "salaire");

      const file = await stage(BONUS_CSV);

      expect(file.rows[1]?.guess?.evidence).toEqual({ kind: "sign", direction: "in" });
    });

    it("learns a word from an earlier import", async () => {
      const bonus = createCategory(db, { name: "Bonus" });
      commitImport(db, {
        accountId: CHECKING_ID,
        rows: [
          {
            date: "2026-02-05",
            amount: 100_000,
            label: "Earlier",
            externalId: null,
            details: { ...EXPENSE_DETAILS, type: "income", categoryId: bonus.id },
          },
        ],
        format: "csv",
        fileName: "2026-02.csv",
        mapping: null,
        now: new Date("2026-03-01T00:00:00Z"),
        today: "2026-03-01",
      });

      const file = await stage(BONUS_CSV);

      expect(file.rows[0]?.guess).toMatchObject({
        type: "income",
        evidence: { kind: "categoryWord", word: "bonus", origin: "history" },
      });
    });
  });

  describe("columns", () => {
    const NOTES_CSV = [
      "Date;Label;Amount;Notes;Rubrique",
      "02/03/2026;Carrefour;-12,50;weekly shop;GROCERIES",
      "05/03/2026;Salary ACME;1 500,00;payroll;Salary",
    ].join("\n");

    it("tells which column holds each role and which columns can take one", async () => {
      const file = await stage(NOTES_CSV);

      expect(file.columns).toEqual({
        roles: {
          typeColumn: null,
          paymentModeColumn: null,
          categoryColumn: 4,
          descriptionColumn: 3,
        },
        available: [
          { column: 3, header: "Notes" },
          { column: 4, header: "Rubrique" },
        ],
      });
    });

    it("reads the file again with the column the user assigned to a role", async () => {
      const groceries = createCategory(db, { name: "weekly shop" });

      const file = await stage(NOTES_CSV, "2026-03.csv", CHECKING_ID, {
        categoryColumn: "3",
        descriptionColumn: "4",
      });

      expect(file.columns?.roles).toMatchObject({ categoryColumn: 3, descriptionColumn: 4 });
      expect(file.rows.map((row) => row.details.categoryId)).toEqual([groceries.id, null]);
      expect(file.rows.map((row) => row.details.description)).toEqual(["GROCERIES", "Salary"]);
    });

    it("leaves a role empty when the user says the file has none", async () => {
      const file = await stage(NOTES_CSV, "2026-03.csv", CHECKING_ID, {
        categoryColumn: "none",
      });

      expect(file.columns?.roles.categoryColumn).toBeNull();
      expect(file.rows.map((row) => row.details.categoryId)).toEqual([null, null]);
    });

    it("has no columns to offer for an OFX statement", async () => {
      const file = await stage(OFX, "statement.ofx");

      expect(file.columns).toBeNull();
    });
  });

  it("gives the first date of the file, whatever the order of its rows", async () => {
    const file = await stage(TYPED_CSV);

    expect(file.firstDate).toBe("2026-03-02");
  });

  it("flags the rows the account already holds", async () => {
    commitImport(db, {
      accountId: CHECKING_ID,
      format: "csv",
      fileName: "earlier.csv",
      mapping: null,
      rows: [{ date: "2026-03-02", label: "Carrefour", amount: -1_250, externalId: null }],
      now: new Date("2026-03-20T10:00:00Z"),
      today: "2026-03-20",
    });

    const file = await stage(TYPED_CSV);

    expect(file.rows.map((row) => row.isDuplicate)).toEqual([false, true, false]);
  });

  it("keeps the mapping that read the file, for the batch", async () => {
    const file = await stage(TYPED_CSV);

    expect(file.mapping).toMatchObject({ delimiter: ";", dateColumn: 0, labelColumn: 1 });
  });

  it("types the rows of an OFX statement by the sign of their amount", async () => {
    const file = await stage(OFX, "statement.ofx");

    expect(file).toMatchObject({
      status: "ready",
      format: "ofx",
      mapping: null,
      firstDate: "2026-02-01",
    });
    expect(file.rows.map((row) => [row.details.type, row.guess])).toEqual([
      ["expense", null],
      ["income", null],
    ]);
  });

  describe("when the columns cannot be found in the file", () => {
    const HEADERLESS = "02/03/2026;SHOP;-12,50\n05/03/2026;SALARY;1500,00";

    it("asks for the mapping to be set", async () => {
      const file = await stage(HEADERLESS);

      expect(file).toMatchObject({
        status: "failed",
        message: "staged.mappingNeeded",
        needsMapping: true,
      });
    });

    it("reads it with the mapping of the last import, typing the rows by their sign", async () => {
      commitImport(db, {
        accountId: CHECKING_ID,
        format: "csv",
        fileName: "earlier.csv",
        mapping: {
          delimiter: ";",
          hasHeader: false,
          dateColumn: 0,
          dateFormat: "dmy",
          labelColumn: 1,
          amount: { kind: "single", column: 2 },
        },
        rows: [{ date: "2026-01-02", label: "OLD", amount: -100, externalId: null }],
        now: new Date("2026-03-20T10:00:00Z"),
        today: "2026-03-20",
      });

      const file = await stage(HEADERLESS);

      expect(file.status).toBe("ready");
      expect(file.firstDate).toBe("2026-03-02");
      expect(file.rows.map((row) => [row.draft.label, row.details.type, row.guess])).toEqual([
        ["SHOP", "expense", null],
        ["SALARY", "income", null],
      ]);
    });

    describe("once the user has mapped the columns by hand", () => {
      const HAND_MAPPING = {
        delimiter: ";",
        hasHeader: false,
        dateColumn: 0,
        dateFormat: "dmy",
        labelColumn: 1,
        amount: { kind: "single", column: 2 },
      } as const;
      const MAPPING_FIELDS = {
        mappingPresent: "1",
        delimiter: ";",
        dateColumn: "1",
        dateFormat: "dmy",
        labelColumn: "2",
        amountKind: "single",
        amountColumn: "3",
      };

      it("reads the file with that mapping, typing the rows by their sign", async () => {
        const file = await stage(HEADERLESS, "2026-03.csv", CHECKING_ID, MAPPING_FIELDS);

        expect(file).toMatchObject({ status: "ready", mapping: HAND_MAPPING, columns: null });
        expect(
          file.rows.map((row) => [row.draft.label, row.draft.amount, row.details.type]),
        ).toEqual([
          ["SHOP", "-12.50", "expense"],
          ["SALARY", "1500.00", "income"],
        ]);
      });

      it("prefers that mapping to the one of the last import", async () => {
        commitImport(db, {
          accountId: CHECKING_ID,
          format: "csv",
          fileName: "earlier.csv",
          mapping: { ...HAND_MAPPING, labelColumn: 2, amount: { kind: "single", column: 1 } },
          rows: [{ date: "2026-01-02", label: "OLD", amount: -100, externalId: null }],
          now: new Date("2026-03-20T10:00:00Z"),
          today: "2026-03-20",
        });

        const file = await stage(HEADERLESS, "2026-03.csv", CHECKING_ID, MAPPING_FIELDS);

        expect(file.mapping).toEqual(HAND_MAPPING);
        expect(file.rows.map((row) => row.draft.label)).toEqual(["SHOP", "SALARY"]);
      });

      it("keeps the mapping when the file is read again with column choices", async () => {
        const file = await stage(HEADERLESS, "2026-03.csv", CHECKING_ID, {
          ...MAPPING_FIELDS,
          typeColumn: "none",
          paymentModeColumn: "none",
          categoryColumn: "none",
          descriptionColumn: "none",
        });

        expect(file).toMatchObject({ status: "ready", mapping: HAND_MAPPING, needsMapping: false });
      });

      it("asks for the mapping again when it reads no row of the file", async () => {
        const file = await stage(HEADERLESS, "2026-03.csv", CHECKING_ID, {
          ...MAPPING_FIELDS,
          dateFormat: "ymd",
        });

        expect(file).toMatchObject({ status: "failed", needsMapping: true });
      });

      it("still asks for the mapping when the fields are incoherent", async () => {
        const file = await stage(HEADERLESS, "2026-03.csv", CHECKING_ID, {
          ...MAPPING_FIELDS,
          dateColumn: "",
        });

        expect(file).toMatchObject({ status: "failed", needsMapping: true });
      });

      it("records nothing until the file is imported from the review, then remembers the mapping", async () => {
        const file = await stage(HEADERLESS, "2026-03.csv", CHECKING_ID, MAPPING_FIELDS);

        expect(listImportBatches(db, CHECKING_ID)).toEqual([]);
        expect(listTransactions(db)).toEqual([]);

        const state = await commitStagedFileAction({
          accountId: CHECKING_ID,
          fileName: file.fileName,
          format: "csv",
          mapping: file.mapping,
          drafts: file.rows.map(({ draft, details }) => ({ ...draft, details })),
        });
        const next = await stage(HEADERLESS, "2026-04.csv");

        expect(state.status).toBe("done");
        expect(next).toMatchObject({ status: "ready", mapping: HAND_MAPPING });
      });
    });
  });

  it("says when the dates have no year, instead of showing an empty file", async () => {
    const file = await stage("Date;Label;Amount\n02/03;SHOP;-12,50", "statement.csv");

    expect(file).toMatchObject({
      status: "failed",
      message: "staged.yearMissing",
      needsMapping: false,
    });
  });

  it("takes the year of the dates from the name of the file", async () => {
    const file = await stage("Date;Label;Amount\n02/03;SHOP;-12,50", "2026-03.csv");

    expect(file.status).toBe("ready");
    expect(file.rows[0]?.draft.date).toBe("2026-03-02");
  });

  // Synthetic files: every name, figure and number in them is invented.
  const fixture = (name: string) =>
    new Uint8Array(readFileSync(path.join(__dirname, "../../fixtures", name)));

  it("reads a PDF statement and finds that its two balances agree with its movements", async () => {
    const file = await stage(fixture("statement.pdf"), "statement.pdf");

    expect(file).toMatchObject({ status: "ready", format: "pdf", statementGap: 0 });
    expect(file.balances.closing).toEqual({ date: "2026-07-10", amount: 157_285 });
    expect(file.rows).toHaveLength(6);
  });

  describe("the account of a statement", () => {
    // Invented, with a right key.
    const NUMBER = "00011122233";
    const RIB = `12345 67890 ${NUMBER} 10`;
    const PDF = new Uint8Array(
      statementPdf({
        title: "LIVRET A - en euros",
        number: RIB,
        opening: { date: "31/05/2026", amount: "100,00" },
        closing: { date: "30/06/2026", amount: "1.387,50" },
        rows: [
          { date: "13/06/2026", label: "GREEN GROCER", debit: "12,50" },
          { date: "14/06/2026", label: "ACME CORP", credit: "1.300,00" },
        ],
      }),
    );

    it("is given by its fingerprint and its title, never by its number", async () => {
      const file = await stage(PDF, "june.pdf");

      expect(file).toMatchObject({ status: "ready", statementGap: 0 });
      expect(file.rows).toHaveLength(2);
      expect(file.account).toEqual({ fingerprint: digestAccountNumber(NUMBER), title: "LIVRET A" });
      const sent = JSON.stringify(file);
      expect(sent).not.toContain(NUMBER);
      expect(sent).not.toContain(RIB);
    });

    it("is the same in a CSV, an Excel and an OFX file, which give no title", async () => {
      const account = { fingerprint: digestAccountNumber(NUMBER), title: null };
      const csv = `Compte;${NUMBER}\nDate;Label;Amount\n02/03/2026;SHOP;-12,50`;
      const ofx = OFX.replace("<BANKTRANLIST>", `<ACCTID>${NUMBER}\n<BANKTRANLIST>`);

      expect((await stage(csv)).account).toEqual(account);
      expect((await stage(ofx, "a.ofx")).account).toEqual(account);
      // The synthetic workbook holds a number made of zeros in its first cell.
      expect((await stage(fixture("statement.xls"), "statement.xls")).account).toEqual({
        fingerprint: digestAccountNumber("00000000000"),
        title: null,
      });
    });

    it("is null when the file gives no number, or cannot be read", async () => {
      expect((await stage(TYPED_CSV)).account).toBeNull();
      expect((await stage(OFX, "a.ofx")).account).toBeNull();
      expect((await stage(fixture("statement.pdf"), "statement.pdf")).account).toBeNull();
      expect((await stage("")).account).toBeNull();
    });

    it("is not read in the rows of a file without a header", async () => {
      const file = await stage(`${NUMBER};SHOP;-12,50\n${NUMBER};SHOP;-3,00`);

      expect(file.account).toBeNull();
    });

    it("is learned when the file is recorded, by its fingerprint only", async () => {
      const file = await stage(PDF, "june.pdf");
      const fingerprint = digestAccountNumber(NUMBER);

      const { status } = await commitStagedFileAction({
        accountId: CHECKING_ID,
        fileName: "june.pdf",
        format: "pdf",
        mapping: null,
        accountFingerprint: file.account?.fingerprint ?? null,
        drafts: file.rows.map(({ draft, details }) => ({ ...draft, details })),
      });

      expect(status).toBe("done");
      expect(listKnownStatementAccounts(db)).toEqual([{ fingerprint, accountId: CHECKING_ID }]);
      expect(JSON.stringify(listImportBatches(db, CHECKING_ID))).not.toContain(NUMBER);
    });
  });

  it("reads an Excel 97 workbook", async () => {
    const file = await stage(fixture("statement.xls"), "statement.xls");

    expect(file).toMatchObject({ status: "ready", format: "xls" });
    expect(file.rows.length).toBeGreaterThan(0);
  });

  it("finds the table of a workbook under a title full of commas", () => {
    const text = formatCsv([
      ["Statement, Centre branch, current account, June"],
      ["Date", "Label", "Amount"],
      ["02/06/2026", "SHOP", "-12,50"],
    ]);

    const statement = stageStatement(text, "xls", {
      fileName: "june.xls",
      accountId: CHECKING_ID,
      currency: "EUR",
      categories: [],
      vocabulary: DEFAULT_TYPE_VOCABULARY,
    });

    expect(statement).toMatchObject({ status: "ready", rows: [{ draft: { label: "SHOP" } }] });
  });

  it("recognizes the rows of a PDF once they are recorded", async () => {
    const first = await stage(fixture("statement.pdf"), "statement.pdf");
    await commitStagedFileAction({
      accountId: CHECKING_ID,
      fileName: "statement.pdf",
      format: "pdf",
      mapping: first.mapping,
      drafts: first.rows.map(({ draft, details }) => ({ ...draft, details })),
    });

    const again = await stage(fixture("statement.pdf"), "again.pdf");

    expect(again.rows.map((row) => row.isDuplicate)).toEqual(first.rows.map(() => true));
  });

  it("offers the category of a rule, which the review may take off", async () => {
    const groceries = createCategory(db, { name: "Groceries" });
    createRule(db, { operator: "contains", value: "carrefour", categoryId: groceries.id });

    const file = await stage("Date;Label;Amount\n02/03/2026;CARREFOUR;-12,50");
    expect(file.rows[0]?.details.categoryId).toBe(groceries.id);

    const [row] = file.rows;
    await commitStagedFileAction({
      accountId: CHECKING_ID,
      fileName: "a.csv",
      format: "csv",
      mapping: null,
      drafts: [{ ...row!.draft, details: { ...row!.details, categoryId: null } }],
    });
    expect(listTransactions(db)[0]?.categoryId).toBeNull();
  });

  it("refuses a file for an account that does not exist", async () => {
    const file = await stage(TYPED_CSV, "2026-03.csv", 99);

    expect(file).toMatchObject({ status: "failed", message: "accountGone" });
  });
});
