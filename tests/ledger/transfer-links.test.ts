import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { detailsFromSign, type RowDetails } from "../../src/domain/import-draft";
import {
  archiveAccount,
  createAccount,
  getAccountBalance,
  updateAccount,
} from "../../src/ledger/accounts";
import { createCategory } from "../../src/ledger/categories";
import { listSavingsLabels } from "../../src/ledger/import-history";
import { ImportBatchChangedError, undoImportBatch } from "../../src/ledger/import-undo";
import {
  commitImport,
  ImportBlockedError,
  listImportBatches,
  previewImport,
  type ImportRequest,
  type ImportRow,
} from "../../src/ledger/imports";
import { createPlannedItem } from "../../src/ledger/planned-items";
import {
  listBatchMatches,
  listDueOccurrences,
  markOccurrencePaid,
  undoMatch,
} from "../../src/ledger/planned-matching";
import { getMonthlySynthesis } from "../../src/ledger/synthesis";
import {
  createTransaction,
  deleteTransaction,
  listTransactions,
  setTransactionCategory,
  type Transaction,
} from "../../src/ledger/transactions";
import { listTransferCandidates, type TransferLink } from "../../src/ledger/transfer-links";
import { type AppDatabase, migrateDatabase, openDatabase } from "../../src/storage/database";
import { importBatches } from "../../src/storage/schema";

const NOW = new Date("2026-03-15T10:00:00Z");
const TODAY = "2026-03-15";
const DATE = "2026-03-10";
const REFERENCE = "1234567890123";
const SENT = `000001 VIR EUROPEEN EMIS POUR: M. JEAN EXEMPLE REF: ${REFERENCE}`;
const RECEIVED = `VIR RECU ${REFERENCE} DE: M. JEAN EXEMPLE`;
const ACCOUNT = { currency: "EUR", openingDate: "2026-01-01" };

type RowOverrides = Partial<Omit<ImportRow, "details">> & { details?: Partial<RowDetails> };

function row(amount: number, { details, ...overrides }: RowOverrides = {}): ImportRow {
  return {
    date: DATE,
    label: amount < 0 ? "TO JEAN" : "FROM JEAN",
    amount,
    externalId: null,
    ...overrides,
    details: {
      ...detailsFromSign(amount),
      paymentMode: "transfer",
      description: amount < 0 ? SENT : RECEIVED,
      ...details,
    },
  };
}

const OUT = row(-20_000);
const IN = row(20_000);

describe("linking the two sides of a transfer at import", () => {
  let dataDir: string;
  let db: AppDatabase;
  let mainId: number;
  let savingsId: number;

  beforeEach(() => {
    dataDir = mkdtempSync(path.join(tmpdir(), "demain-test-"));
    db = openDatabase(dataDir);
    migrateDatabase(db);
    mainId = addAccount("Main", "checking", 100_000);
    savingsId = addAccount("Savings", "savings", 0);
  });

  afterEach(() => {
    db.$client.close();
    rmSync(dataDir, { recursive: true, force: true });
  });

  function addAccount(name: string, kind: "checking" | "savings", openingBalance: number): number {
    return createAccount(db, { ...ACCOUNT, name, kind, openingBalance }).id;
  }

  function importFile(
    accountId: number,
    rows: ImportRow[],
    choices: Pick<ImportRequest, "transferLinks" | "replacements"> = {},
  ) {
    return commitImport(db, {
      accountId,
      rows,
      ...choices,
      format: "csv",
      fileName: "march.csv",
      mapping: null,
      now: NOW,
      today: TODAY,
    });
  }

  /** The only movement of an account. */
  function only(accountId: number): Transaction {
    const [first, ...others] = listTransactions(db).filter((t) => t.accountId === accountId);
    if (first === undefined || others.length > 0) throw new Error("Expected one movement");
    return first;
  }

  /** Imports the first file, then the second with its only row linked to the first. */
  function importLinked(
    first: { accountId: number; row: ImportRow },
    second: { accountId: number; row: ImportRow },
  ) {
    const firstBatch = importFile(first.accountId, [first.row]).batchId!;
    const recorded = only(first.accountId);
    const result = importFile(second.accountId, [second.row], {
      transferLinks: [{ index: 0, counterpartId: recorded.id }],
    });
    return { firstBatch, secondBatch: result.batchId!, recorded, result };
  }

  const mainFile = () => ({ accountId: mainId, row: OUT });
  const savingsFile = () => ({ accountId: savingsId, row: IN });
  const ORDERS = [
    ["Main", () => importLinked(mainFile(), savingsFile())],
    ["Savings", () => importLinked(savingsFile(), mainFile())],
  ] as const;

  const balances = () => [mainId, savingsId].map((id) => getAccountBalance(db, id));

  describe.each(ORDERS)("with the file of %s first", (_name, importBoth) => {
    it("records two transfer legs that point to each other and keep what the bank wrote", () => {
      const { firstBatch, secondBatch, recorded, result } = importBoth();

      const [main, savings] = [only(mainId), only(savingsId)];
      const batchOf = (accountId: number) =>
        recorded.accountId === accountId ? firstBatch : secondBatch;
      const leg = { kind: "transfer", categoryId: null, paymentMode: "transfer", date: DATE };
      expect(main).toMatchObject({
        ...leg,
        amount: -20_000,
        label: "TO JEAN",
        description: SENT,
        importBatchId: batchOf(mainId),
        transferCounterpartId: savings.id,
      });
      expect(savings).toMatchObject({
        ...leg,
        amount: 20_000,
        label: "FROM JEAN",
        description: RECEIVED,
        importBatchId: batchOf(savingsId),
        transferCounterpartId: main.id,
      });
      const linked = recorded.accountId === mainId ? main : savings;
      expect(linked.importFingerprint).toBe(recorded.importFingerprint);
      expect(linked.importContentKey).toBe(recorded.importContentKey);
      expect([main, savings].every(({ importFingerprint }) => importFingerprint !== null)).toBe(
        true,
      );
      expect(result).toMatchObject({ newCount: 1, linkedCount: 1, transferCount: 1 });
      expect(balances()).toEqual([80_000, 20_000]);
    });

    it("gives only duplicates when each file is read again", () => {
      importBoth();

      expect(importFile(mainId, [OUT])).toMatchObject({ newCount: 0, duplicateCount: 1 });
      expect(importFile(savingsId, [IN])).toMatchObject({ newCount: 0, duplicateCount: 1 });
      expect(listTransactions(db)).toHaveLength(2);
    });

    it("leaves the first row as after its own import once the second file is undone", () => {
      const { firstBatch, secondBatch, recorded } = importBoth();

      expect(undoImportBatch(db, secondBatch)).toBe(1);

      expect(listTransactions(db)).toEqual([recorded]);
      expect(undoImportBatch(db, firstBatch)).toBe(1);
      expect(listTransactions(db)).toEqual([]);
    });

    it("leaves the row of the second file alone once the first one is undone", () => {
      const { firstBatch, secondBatch, recorded } = importBoth();

      undoImportBatch(db, firstBatch);

      const left = only(recorded.accountId === mainId ? savingsId : mainId);
      expect(left).toMatchObject({
        kind: left.amount < 0 ? "expense" : "income",
        transferCounterpartId: null,
        categoryId: null,
        paymentMode: "transfer",
      });
      expect(undoImportBatch(db, secondBatch)).toBe(1);
      expect(listTransactions(db)).toEqual([]);
    });

    it("settles a planned transfer, open again after the undo of either file", () => {
      const item = createPlannedItem(db, {
        name: "Savings plan",
        kind: "transfer",
        accountId: mainId,
        destinationAccountId: savingsId,
        startDate: DATE,
        repetition: null,
        amount: -20_000,
      });
      const isOpen = () =>
        listDueOccurrences(db, TODAY).due.some(({ plannedItemId }) => plannedItemId === item.id);
      const first = importBoth();

      expect(first.result).toMatchObject({ matchedCount: 1, proposedCount: 0 });
      expect(only(mainId)).toMatchObject({ plannedItemId: item.id, occurrenceDate: DATE });
      expect(only(savingsId).plannedItemId).toBeNull();
      expect(isOpen()).toBe(false);

      undoImportBatch(db, first.secondBatch);
      expect(isOpen()).toBe(true);
      undoImportBatch(db, first.firstBatch);

      const again = importBoth();
      undoImportBatch(db, again.firstBatch);
      expect(isOpen()).toBe(true);
      expect(listTransactions(db)).toEqual([
        expect.objectContaining({ plannedItemId: null, occurrenceDate: null }),
      ]);
    });

    it("lists the planned match under both files, and undoes it from either", () => {
      createPlannedItem(db, {
        name: "Savings plan",
        kind: "transfer",
        accountId: mainId,
        destinationAccountId: savingsId,
        startDate: DATE,
        repetition: null,
        amount: -20_000,
      });
      const { firstBatch, secondBatch } = importBoth();
      const matchedOf = (batchId: number) =>
        listBatchMatches(db, batchId, TODAY).matched.map(({ transactionId }) => transactionId);
      const outgoing = only(mainId).id;

      expect(matchedOf(firstBatch)).toEqual([outgoing]);
      expect(matchedOf(secondBatch)).toEqual([outgoing]);

      undoMatch(db, secondBatch, outgoing);

      expect(only(mainId).plannedItemId).toBeNull();
      expect(listBatchMatches(db, secondBatch, TODAY).groups).toHaveLength(1);
    });
  });

  it("makes one pair on Savings whatever its ceiling and its overflow account", () => {
    const overflowId = addAccount("Overflow", "savings", 0);
    updateAccount(db, savingsId, {
      ...ACCOUNT,
      name: "Savings",
      kind: "savings",
      openingBalance: 0,
      depositCeiling: 5_000,
      overflowAccountId: overflowId,
    });

    const { result } = importLinked(mainFile(), savingsFile());

    expect(listTransactions(db)).toHaveLength(2);
    expect(balances()).toEqual([80_000, 20_000]);
    expect(getAccountBalance(db, overflowId)).toBe(0);
    expect(result.ceilingWarnings).toEqual([{ label: "FROM JEAN", date: DATE, excess: 15_000 }]);
  });

  it("removes the category of the recorded row", () => {
    const { id: categoryId } = createCategory(db, { name: "Misc" });
    importLinked(
      { accountId: mainId, row: row(-20_000, { details: { categoryId } }) },
      savingsFile(),
    );

    expect(only(mainId)).toMatchObject({ categoryId: null, categoryFromPlannedItem: false });
  });

  it("links a row of an archived account", () => {
    const oldId = addAccount("Old", "checking", 20_000);
    const oldBatch = importFile(oldId, [OUT]).batchId!;
    archiveAccount(db, oldId, TODAY);

    const { batchId } = importFile(savingsId, [IN], {
      transferLinks: [{ index: 0, counterpartId: only(oldId).id }],
    });

    expect(only(oldId)).toMatchObject({ kind: "transfer", amount: -20_000 });
    expect(getAccountBalance(db, oldId)).toBe(0);
    undoImportBatch(db, batchId!);
    expect(only(oldId)).toMatchObject({ kind: "expense", importBatchId: oldBatch });
  });

  it("links a possible match, without a reference on the same day", () => {
    const plain = (amount: number) => row(amount, { details: { description: null } });

    const { result } = importLinked(
      { accountId: mainId, row: plain(-20_000) },
      { accountId: savingsId, row: plain(20_000) },
    );

    expect(result.linkedCount).toBe(1);
  });

  it("records the other rows of the file as usual", () => {
    importFile(mainId, [OUT]);

    const result = importFile(savingsId, [row(150, { label: "INTEREST" }), IN], {
      transferLinks: [{ index: 1, counterpartId: only(mainId).id }],
    });

    expect(result).toMatchObject({ newCount: 2, linkedCount: 1, transferCount: 1 });
    expect(balances()).toEqual([80_000, 20_150]);
  });

  describe("a link that does not hold", () => {
    /** The file is blocked by that link alone, and the ledger is left as it was. */
    function expectRefused(
      accountId: number,
      rows: ImportRow[],
      transferLinks: TransferLink[],
      refusedIndex = 0,
      replacements: ImportRequest["replacements"] = [],
    ) {
      const before = listTransactions(db);
      const batches = db.select().from(importBatches).all();
      const issue = { kind: "transferLinkRefused", index: refusedIndex };

      let thrown: unknown;
      try {
        importFile(accountId, rows, { transferLinks, replacements });
      } catch (error) {
        thrown = error;
      }

      expect(thrown).toBeInstanceOf(ImportBlockedError);
      expect((thrown as ImportBlockedError).issues).toEqual([issue]);
      expect(previewImport(db, { accountId, rows, transferLinks, replacements }).issues).toEqual([
        issue,
      ]);
      expect(listTransactions(db)).toEqual(before);
      expect(db.select().from(importBatches).all()).toEqual(batches);
    }

    it("is refused for an unknown id", () => {
      expectRefused(savingsId, [IN], [{ index: 0, counterpartId: 999 }]);
    });

    it("is refused for a row the file does not have", () => {
      importFile(mainId, [OUT]);

      expectRefused(savingsId, [IN], [{ index: 4, counterpartId: only(mainId).id }], 4);
    });

    it("is refused for a row of the same account", () => {
      importFile(mainId, [OUT]);

      expectRefused(mainId, [IN], [{ index: 0, counterpartId: only(mainId).id }]);
    });

    it("is refused for another amount", () => {
      importFile(mainId, [OUT]);

      expectRefused(savingsId, [row(19_999)], [{ index: 0, counterpartId: only(mainId).id }]);
    });

    it("is refused for a movement entered by hand", () => {
      const entry = createTransaction(db, {
        accountId: mainId,
        date: DATE,
        amount: -20_000,
        kind: "expense",
        label: "By hand",
      });

      expectRefused(savingsId, [IN], [{ index: 0, counterpartId: entry.id }]);
    });

    it("is refused for a counterpart used twice, and keeps nothing of the first use", () => {
      importFile(mainId, [OUT]);
      const counterpartId = only(mainId).id;

      expectRefused(
        savingsId,
        [IN, row(20_000, { label: "TWIN" })],
        [
          { index: 0, counterpartId },
          { index: 1, counterpartId },
        ],
        1,
      );
    });

    it("is refused for a row linked twice", () => {
      importFile(mainId, [OUT, row(-20_000, { label: "TWIN" })]);
      const links = listTransactions(db).map(({ id }) => ({ index: 0, counterpartId: id }));

      expectRefused(savingsId, [IN], links);
    });

    it("is refused for a counterpart already in a transfer", () => {
      const { recorded } = importLinked(mainFile(), savingsFile());
      const otherId = addAccount("Other", "savings", 0);

      expectRefused(otherId, [IN], [{ index: 0, counterpartId: recorded.id }]);
    });

    it("is refused for a counterpart that settles a planned item", () => {
      createPlannedItem(db, {
        name: "Allowance",
        kind: "expense",
        accountId: mainId,
        startDate: DATE,
        repetition: null,
        amount: -20_000,
      });
      importFile(mainId, [OUT]);
      expect(only(mainId).plannedItemId).not.toBeNull();

      expectRefused(savingsId, [IN], [{ index: 0, counterpartId: only(mainId).id }]);
    });

    it("is refused for a duplicate row", () => {
      importFile(savingsId, [IN]);
      importFile(mainId, [OUT]);

      expectRefused(savingsId, [IN], [{ index: 0, counterpartId: only(mainId).id }]);
    });

    it("is refused for a row that also replaces an entry", () => {
      const item = createPlannedItem(db, {
        name: "Gift",
        kind: "income",
        accountId: savingsId,
        startDate: DATE,
        repetition: null,
        amount: 20_000,
      });
      markOccurrencePaid(
        db,
        { plannedItemId: item.id, nominalDate: DATE, date: DATE, amount: 20_000 },
        TODAY,
      );
      const entryId = only(savingsId).id;
      importFile(mainId, [OUT]);

      expectRefused(savingsId, [IN], [{ index: 0, counterpartId: only(mainId).id }], 0, [
        { index: 0, entryId },
      ]);
    });
  });

  it("does not make a batch edited before the link undoable", () => {
    const { id: categoryId } = createCategory(db, { name: "Misc" });
    const firstBatch = importFile(mainId, [OUT, row(-500, { label: "SHOP" })]).batchId!;
    const [out, shop] = listTransactions(db);
    setTransactionCategory(db, shop!.id, categoryId);

    importFile(savingsId, [IN], { transferLinks: [{ index: 0, counterpartId: out!.id }] });

    expect(() => undoImportBatch(db, firstBatch)).toThrow(ImportBatchChangedError);
  });

  it("leaves a batch recorded without a digest without one", () => {
    const firstBatch = importFile(mainId, [OUT]).batchId!;
    db.update(importBatches)
      .set({ contentDigest: null })
      .where(eq(importBatches.id, firstBatch))
      .run();

    importFile(savingsId, [IN], { transferLinks: [{ index: 0, counterpartId: only(mainId).id }] });

    expect(listImportBatches(db, mainId)[0]?.contentDigest).toBeNull();
  });

  it("never adds to a linked transfer the rest of a savings row whose first pair was deleted", () => {
    const overflowId = addAccount("Overflow", "savings", 0);
    const cappedId = createAccount(db, {
      ...ACCOUNT,
      name: "Capped",
      kind: "savings",
      openingBalance: 0,
      depositCeiling: 5_000,
      overflowAccountId: overflowId,
    }).id;
    createPlannedItem(db, {
      name: "Savings plan",
      kind: "transfer",
      accountId: mainId,
      destinationAccountId: savingsId,
      startDate: DATE,
      repetition: null,
      amount: -20_000,
    });
    const mainBatch = importFile(mainId, [
      OUT,
      row(-8_000, { details: { type: "savings", savingsAccountId: cappedId } }),
    ]).batchId!;
    const idOf = (amount: number) => listTransactions(db).find((t) => t.amount === amount)!.id;
    deleteTransaction(db, idOf(-5_000));

    importFile(savingsId, [IN], { transferLinks: [{ index: 0, counterpartId: idOf(-20_000) }] });

    expect(listBatchMatches(db, mainBatch, TODAY).matched).toMatchObject([{ amount: -20_000 }]);
  });

  it("teaches nothing about a label, unlike a savings row", () => {
    importFile(mainId, [
      row(-3_000, {
        label: "TO JEAN",
        date: "2026-02-10",
        details: { type: "savings", savingsAccountId: savingsId, description: null },
      }),
    ]);
    expect(listSavingsLabels(db, mainId)).toEqual(new Map([["to jean", savingsId]]));
    const otherId = addAccount("Other", "savings", 0);
    importFile(otherId, [IN]);

    importFile(mainId, [OUT], {
      transferLinks: [{ index: 0, counterpartId: only(otherId).id }],
    });

    expect(listSavingsLabels(db, mainId)).toEqual(new Map());
    expect(listSavingsLabels(db, otherId)).toEqual(new Map());
  });

  it("counts the savings once, in the month of the savings leg", () => {
    importLinked(
      { accountId: mainId, row: row(-20_000, { date: "2026-01-31" }) },
      { accountId: savingsId, row: row(20_000, { date: "2026-02-02" }) },
    );

    const months = getMonthlySynthesis(db, { referenceCurrency: "EUR", throughMonth: "2026-02" });

    expect(months.map(({ month, net, savings }) => [month, net, savings])).toEqual([
      ["2026-01", 0, 0],
      ["2026-02", 0, 20_000],
    ]);
  });

  it("offers only the imported expenses and incomes a transfer may still take", () => {
    importFile(mainId, [
      OUT,
      row(-900, { label: "SHOP", details: { paymentMode: "card" } }),
      row(-700, { label: "FEE", details: { paymentMode: null, description: null } }),
      row(-3_000, { label: "SAVE", details: { type: "savings", savingsAccountId: savingsId } }),
    ]);
    createTransaction(db, {
      accountId: mainId,
      date: DATE,
      amount: -100,
      kind: "expense",
      label: "By hand",
    });

    expect(listTransferCandidates(db)).toMatchObject([
      { label: "TO JEAN", amount: -20_000, currency: "EUR", reference: REFERENCE },
      { label: "FEE", amount: -700, reference: null, paymentMode: null },
    ]);
  });
});
