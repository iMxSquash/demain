import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { and, eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { archiveAccount, createAccount, getAccount } from "../../src/ledger/accounts";
import {
  BalanceAssertionOnArchivedAccountError,
  listBalanceAssertions,
  saveBalanceAssertion,
} from "../../src/ledger/balance-assertions";
import { ImportBatchNotFoundError } from "../../src/ledger/import-batch-lookup";
import { commitImport } from "../../src/ledger/imports";
import {
  alignOpeningBalance,
  canAlignOpeningBalance,
  batchBalanceGap,
  getBatchBalanceCheck,
  ImportBatchWithoutMovementError,
  OpeningBalanceLockedError,
  recordBatchBalanceAssertion,
  rememberLabels,
} from "../../src/ledger/import-checks";
import { createCategory } from "../../src/ledger/categories";
import { createRule, listRules } from "../../src/ledger/categorization-rules";
import { createTransaction } from "../../src/ledger/transactions";
import { type AppDatabase, migrateDatabase, openDatabase } from "../../src/storage/database";
import { balanceAssertions, transactions } from "../../src/storage/schema";

const NOW = new Date("2026-04-15T10:00:00Z");
const TODAY = "2026-04-15";
const OPENING_BALANCE = 10_000;

const ACCOUNT = {
  kind: "checking",
  currency: "EUR",
  openingDate: "2026-01-01",
  openingBalance: OPENING_BALANCE,
} as const;

function row(date: string, amount: number, label: string) {
  return { date, amount, label, externalId: null };
}

describe("import checks", () => {
  let dataDir: string;
  let db: AppDatabase;
  let accountId: number;

  beforeEach(() => {
    dataDir = mkdtempSync(path.join(tmpdir(), "demain-test-"));
    db = openDatabase(dataDir);
    migrateDatabase(db);
    accountId = createAccount(db, { ...ACCOUNT, name: "Checking" }).id;
  });

  afterEach(() => {
    db.$client.close();
    rmSync(dataDir, { recursive: true, force: true });
  });

  function importFile(rows: ReturnType<typeof row>[], onAccountId = accountId): number {
    const result = commitImport(db, {
      accountId: onAccountId,
      rows,
      format: "csv",
      fileName: "march.csv",
      mapping: null,
      now: NOW,
      today: TODAY,
    });
    if (result.batchId === null) throw new Error("nothing was imported");
    return result.batchId;
  }

  it("ends the file on the latest date of its movements, not today", () => {
    const batchId = importFile([
      row("2026-03-10", -1_000, "A"),
      row("2026-03-31", -500, "B"),
      row("2026-03-02", -250, "C"),
    ]);

    expect(getBatchBalanceCheck(db, batchId).endDate).toBe("2026-03-31");
  });

  it("computes the balance on the end date from the opening balance and the account movements", () => {
    const batchId = importFile([row("2026-03-10", -1_000, "A"), row("2026-03-31", -500, "B")]);

    expect(getBatchBalanceCheck(db, batchId)).toMatchObject({
      batchId,
      accountId,
      currency: "EUR",
      computedBalance: OPENING_BALANCE - 1_500,
    });
  });

  it("computes the balance on the day the bank gives its own for", () => {
    const batchId = importFile([row("2026-03-10", -1_000, "A"), row("2026-03-31", -500, "B")]);

    expect(getBatchBalanceCheck(db, batchId, "2026-03-15")).toMatchObject({
      endDate: "2026-03-15",
      computedBalance: OPENING_BALANCE - 1_000,
    });
  });

  it("counts a manual movement dated before the end date and ignores a later one", () => {
    const batchId = importFile([row("2026-03-31", -500, "B")]);
    createTransaction(db, {
      accountId,
      date: "2026-03-15",
      amount: 2_000,
      kind: "income",
      label: "Salary",
    });
    createTransaction(db, {
      accountId,
      date: "2026-04-02",
      amount: -9_999,
      kind: "expense",
      label: "Later",
    });

    expect(getBatchBalanceCheck(db, batchId).computedBalance).toBe(OPENING_BALANCE + 2_000 - 500);
  });

  it("ignores the movements of other accounts", () => {
    const other = createAccount(db, { ...ACCOUNT, name: "Other", openingBalance: 777 }).id;
    createTransaction(db, {
      accountId: other,
      date: "2026-06-01",
      amount: 5_000,
      kind: "income",
      label: "Elsewhere",
    });
    const batchId = importFile([row("2026-03-31", -500, "B")]);

    const check = getBatchBalanceCheck(db, batchId);

    expect(check.endDate).toBe("2026-03-31");
    expect(check.computedBalance).toBe(OPENING_BALANCE - 500);
  });

  it("refuses an unknown batch", () => {
    expect(() => getBatchBalanceCheck(db, 999)).toThrow(ImportBatchNotFoundError);
  });

  it("refuses a batch whose movements are all gone", () => {
    const batchId = importFile([row("2026-03-31", -500, "B")]);
    db.delete(transactions).run();

    expect(() => getBatchBalanceCheck(db, batchId)).toThrow(ImportBatchWithoutMovementError);
  });

  describe("batchBalanceGap", () => {
    const check = {
      batchId: 1,
      accountId: 1,
      currency: "EUR",
      endDate: "2026-03-31",
      computedBalance: 50_000,
    };

    it("is zero when the real balance equals the computed balance", () => {
      expect(batchBalanceGap(check, 50_000)).toBe(0);
    });

    it("is positive when Demain holds more than the bank", () => {
      expect(batchBalanceGap(check, 46_544)).toBe(3_456);
    });

    it("is negative when Demain holds less than the bank", () => {
      expect(batchBalanceGap(check, 53_456)).toBe(-3_456);
    });
  });

  describe("recordBatchBalanceAssertion", () => {
    const TYPED_BALANCE = 114_388;

    function assertionRows() {
      return db.select().from(balanceAssertions).all();
    }

    it("dates the assertion on the end date of the file, not today", () => {
      const batchId = importFile([row("2026-03-10", -1_000, "A"), row("2026-03-31", -500, "B")]);

      const saved = recordBatchBalanceAssertion(db, batchId, TYPED_BALANCE);

      expect(saved.date).toBe("2026-03-31");
      expect(saved.accountId).toBe(accountId);
    });

    it("stores the typed amount in minor units, without a note", () => {
      const batchId = importFile([row("2026-03-31", -500, "B")]);

      recordBatchBalanceAssertion(db, batchId, TYPED_BALANCE);

      expect(assertionRows()).toMatchObject([{ amount: 114_388, note: null }]);
    });

    it("replaces an assertion of the same day instead of adding one", () => {
      const batchId = importFile([row("2026-03-31", -500, "B")]);
      saveBalanceAssertion(db, { accountId, date: "2026-03-31", amount: 1, note: "old" });

      recordBatchBalanceAssertion(db, batchId, TYPED_BALANCE);

      expect(assertionRows()).toMatchObject([{ amount: 114_388, note: null }]);
    });

    it("refuses an archived account and writes nothing", () => {
      const batchId = importFile([row("2026-03-31", -500, "B")]);
      createTransaction(db, {
        accountId,
        date: "2026-04-01",
        amount: -9_500,
        kind: "expense",
        label: "Empty",
      });
      archiveAccount(db, accountId, "2026-06-15");

      expect(() => recordBatchBalanceAssertion(db, batchId, TYPED_BALANCE)).toThrow(
        BalanceAssertionOnArchivedAccountError,
      );
      expect(assertionRows()).toHaveLength(0);
    });

    it("leaves no gap when the recorded balance is the computed one", () => {
      const batchId = importFile([row("2026-03-31", -500, "B")]);
      const { computedBalance } = getBatchBalanceCheck(db, batchId);

      recordBatchBalanceAssertion(db, batchId, computedBalance);

      expect(batchBalanceGap(getBatchBalanceCheck(db, batchId), computedBalance)).toBe(0);
      expect(listBalanceAssertions(db, accountId)[0]?.gap).toBe(0);
    });

    it("refuses an unknown batch and writes nothing", () => {
      expect(() => recordBatchBalanceAssertion(db, 999, TYPED_BALANCE)).toThrow(
        ImportBatchNotFoundError,
      );
      expect(assertionRows()).toHaveLength(0);
    });
  });

  describe("rememberLabels", () => {
    let groceries: number;
    let leisure: number;

    beforeEach(() => {
      groceries = createCategory(db, { name: "Groceries" }).id;
      leisure = createCategory(db, { name: "Leisure" }).id;
    });

    function categorize(batchId: number, label: string, categoryId: number, kind?: "transfer") {
      db.update(transactions)
        .set({ categoryId, ...(kind === undefined ? {} : { kind }) })
        .where(and(eq(transactions.importBatchId, batchId), eq(transactions.label, label)))
        .run();
    }

    function categorizedBatch(): number {
      const batchId = importFile([
        row("2026-03-02", -100, "Card Shop"),
        row("2026-03-09", -200, "CARD SHOP"),
        row("2026-03-10", -300, "Cinema"),
        row("2026-03-11", -400, "Moving"),
        row("2026-03-12", -500, "Unknown"),
      ]);
      categorize(batchId, "Card Shop", groceries);
      categorize(batchId, "CARD SHOP", groceries);
      categorize(batchId, "Cinema", leisure);
      categorize(batchId, "Moving", groceries, "transfer");
      return batchId;
    }

    it("writes one rule per label, for the account of the file only", () => {
      expect(rememberLabels(db, categorizedBatch(), ["Card Shop"])).toBe(1);

      expect(listRules(db)).toMatchObject([
        { operator: "equals", value: "card shop", categoryId: groceries, accountId },
      ]);
    });

    it("writes nothing for a transfer, a row without a category or a label of another file", () => {
      expect(rememberLabels(db, categorizedBatch(), ["Moving", "Unknown", "Elsewhere"])).toBe(0);
      expect(listRules(db)).toHaveLength(0);
    });

    it("gives the rule of an earlier import the new category", () => {
      const rule = createRule(db, {
        operator: "equals",
        value: "cinema",
        accountId,
        categoryId: groceries,
      });

      expect(rememberLabels(db, categorizedBatch(), ["Cinema"])).toBe(1);

      expect(listRules(db)).toEqual([{ ...rule, categoryId: leisure }]);
    });

    it("leaves a label to the broader rule that already answers it", () => {
      createRule(db, { operator: "contains", value: "cine", categoryId: groceries });

      expect(rememberLabels(db, categorizedBatch(), ["Cinema"])).toBe(0);
      expect(listRules(db)).toHaveLength(1);
    });

    it("writes no rule at all when one of them cannot be written", () => {
      const batchId = categorizedBatch();
      // Fails on the second label, after the first rule was inserted.
      db.$client.exec(
        `CREATE TRIGGER fail_cinema_rule BEFORE INSERT ON categorization_rules
         WHEN NEW.value = 'cinema' BEGIN SELECT RAISE(ABORT, 'insert refused'); END`,
      );

      expect(() => rememberLabels(db, batchId, ["Card Shop", "Cinema"])).toThrow("insert refused");
      expect(listRules(db)).toHaveLength(0);
    });

    it("refuses an unknown batch", () => {
      expect(() => rememberLabels(db, 999, [])).toThrow(ImportBatchNotFoundError);
    });
  });

  describe("alignOpeningBalance", () => {
    it("moves the opening balance so that the account ends on the balance of the bank", () => {
      const batchId = importFile([row("2026-03-10", -1_000, "A"), row("2026-03-31", -500, "B")]);

      const account = alignOpeningBalance(db, batchId, {
        opening: null,
        closing: { date: "2026-04-05", amount: 50_000 },
      });

      expect(account).toMatchObject({ openingBalance: 51_500, openingDate: "2026-01-01" });
      expect(listBalanceAssertions(db, accountId)).toMatchObject([
        { date: "2026-04-05", amount: 50_000, gap: 0 },
      ]);
    });

    it("opens the account on its first movement when the file goes further back", () => {
      const batchId = importFile([row("2025-06-10", -1_000, "A"), row("2026-03-31", -500, "B")]);

      const account = alignOpeningBalance(db, batchId, {
        opening: null,
        closing: { date: "2025-12-31", amount: 0 },
      });

      expect(account).toMatchObject({ openingBalance: 1_000, openingDate: "2025-06-10" });
    });

    it("follows the bank again when a forgotten statement shifts every checked balance alike", () => {
      const recent = importFile([row("2026-03-10", -1_000, "A")]);
      alignOpeningBalance(db, recent, {
        opening: null,
        closing: { date: "2026-03-10", amount: 50_000 },
      });
      const forgotten = importFile([row("2026-01-15", -300, "B"), row("2026-01-20", -200, "C")]);

      // The bank held 51 000 before the movement of March: the forgotten file ends there.
      const account = alignOpeningBalance(db, forgotten, {
        opening: null,
        closing: { date: "2026-01-20", amount: 51_000 },
      });

      expect(account.openingBalance).toBe(51_500);
      expect(listBalanceAssertions(db, accountId).map(({ gap }) => gap)).toEqual([0, 0]);
    });

    it("refuses a gap that appeared inside the statement: a movement was not read", () => {
      const batchId = importFile([row("2026-03-10", -1_000, "A")]);
      const statement = {
        opening: { date: "2026-03-01", amount: OPENING_BALANCE },
        closing: { date: "2026-03-31", amount: OPENING_BALANCE - 3_000 },
      };

      expect(canAlignOpeningBalance(db, batchId, statement)).toBe(false);
      expect(() => alignOpeningBalance(db, batchId, statement)).toThrow(OpeningBalanceLockedError);
      expect(
        canAlignOpeningBalance(db, batchId, {
          opening: { date: "2026-03-01", amount: OPENING_BALANCE - 2_000 },
          closing: statement.closing,
        }),
      ).toBe(true);
    });

    it("refuses an account whose balance was already checked, and changes nothing", () => {
      const batchId = importFile([row("2026-03-10", -1_000, "A")]);
      saveBalanceAssertion(db, { accountId, date: "2026-02-01", amount: OPENING_BALANCE });

      expect(() =>
        alignOpeningBalance(db, batchId, {
          opening: null,
          closing: { date: "2026-03-10", amount: 50_000 },
        }),
      ).toThrow(OpeningBalanceLockedError);
      expect(getAccount(db, accountId).openingBalance).toBe(OPENING_BALANCE);
      expect(listBalanceAssertions(db, accountId)).toHaveLength(1);
    });
  });
});
