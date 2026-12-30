import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { TransactionValidationError } from "../../src/domain/transaction";
import {
  AccountNotFoundError,
  archiveAccount,
  createAccount,
  getAccountBalance,
  updateAccount,
} from "../../src/ledger/accounts";
import {
  createTransaction,
  createTransfer,
  deleteTransaction,
  listTransactions,
  previewCeilingWarning,
  previewManualTransfer,
  recordManualTransfer,
  setTransactionsCategory,
  updateTransaction,
} from "../../src/ledger/transactions";
import {
  archiveCategory,
  CategoryNotFoundError,
  createCategory,
} from "../../src/ledger/categories";
import { createRule, listRules } from "../../src/ledger/categorization-rules";
import { type AppDatabase, migrateDatabase, openDatabase } from "../../src/storage/database";

const CHECKING_INPUT = {
  name: "Checking",
  kind: "checking",
  currency: "EUR",
  openingDate: "2026-01-01",
  openingBalance: 5_627,
};

describe("transactions", () => {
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

  it("adds an expense to the opening balance in the computed balance", () => {
    const checking = createAccount(db, CHECKING_INPUT);

    createTransaction(db, {
      accountId: checking.id,
      date: "2026-02-10",
      amount: -1_250,
      kind: "expense",
      label: "Groceries",
    });

    expect(getAccountBalance(db, checking.id)).toBe(5_627 - 1_250);
  });

  it("stores the description and the payment mode", () => {
    const checking = createAccount(db, CHECKING_INPUT);

    const created = createTransaction(db, {
      accountId: checking.id,
      date: "2026-02-10",
      amount: -1_250,
      kind: "expense",
      label: "CB GROCERIES 10/02",
      description: " weekly shop ",
      paymentMode: "card",
    });

    expect(created).toMatchObject({
      description: "weekly shop",
      paymentMode: "card",
    });
  });

  it("refuses a transaction on an archived account", () => {
    const empty = createAccount(db, { ...CHECKING_INPUT, openingBalance: 0 });
    archiveAccount(db, empty.id, "2026-06-15");

    expect(() =>
      createTransaction(db, {
        accountId: empty.id,
        date: "2026-02-10",
        amount: -100,
        kind: "expense",
        label: "Too late",
      }),
    ).toThrow(TransactionValidationError);
  });

  it("refuses a transaction on an account that does not exist", () => {
    expect(() =>
      createTransaction(db, {
        accountId: 999,
        date: "2026-02-10",
        amount: -100,
        kind: "expense",
        label: "Nowhere",
      }),
    ).toThrow(AccountNotFoundError);
  });

  describe("transfers", () => {
    it("records two linked legs that move money between the accounts", () => {
      const checking = createAccount(db, CHECKING_INPUT);
      const livretA = createAccount(db, {
        ...CHECKING_INPUT,
        name: "Livret A",
        kind: "savings",
        openingBalance: 100_000,
      });

      const [outgoing, incoming] = createTransfer(db, {
        sourceId: checking.id,
        destinationId: livretA.id,
        amount: 2_000,
        date: "2026-02-15",
        label: "Savings",
      });

      expect(outgoing).toMatchObject({
        accountId: checking.id,
        amount: -2_000,
        kind: "transfer",
        paymentMode: "transfer",
        transferCounterpartId: incoming.id,
      });
      expect(incoming).toMatchObject({
        accountId: livretA.id,
        amount: 2_000,
        kind: "transfer",
        paymentMode: "transfer",
        transferCounterpartId: outgoing.id,
      });
      expect(getAccountBalance(db, checking.id)).toBe(5_627 - 2_000);
      expect(getAccountBalance(db, livretA.id)).toBe(102_000);
    });

    it("records nothing when the destination account is archived", () => {
      const checking = createAccount(db, CHECKING_INPUT);
      const closed = createAccount(db, { ...CHECKING_INPUT, openingBalance: 0 });
      archiveAccount(db, closed.id, "2026-06-15");

      expect(() =>
        createTransfer(db, {
          sourceId: checking.id,
          destinationId: closed.id,
          amount: 500,
          date: "2026-02-15",
          label: "Refused",
        }),
      ).toThrow(TransactionValidationError);
      expect(listTransactions(db)).toEqual([]);
    });
  });

  describe("deletion", () => {
    it("deletes a single transaction and restores the balance", () => {
      const checking = createAccount(db, CHECKING_INPUT);
      const expense = createTransaction(db, {
        accountId: checking.id,
        date: "2026-02-10",
        amount: -1_250,
        kind: "expense",
        label: "Groceries",
      });

      deleteTransaction(db, expense.id);

      expect(listTransactions(db)).toEqual([]);
      expect(getAccountBalance(db, checking.id)).toBe(5_627);
    });

    it("deletes both legs when one leg of a transfer is deleted", () => {
      const checking = createAccount(db, CHECKING_INPUT);
      const livretA = createAccount(db, { ...CHECKING_INPUT, name: "Livret A" });
      const [, incoming] = createTransfer(db, {
        sourceId: checking.id,
        destinationId: livretA.id,
        amount: 2_000,
        date: "2026-02-15",
        label: "Savings",
      });

      deleteTransaction(db, incoming.id);

      expect(listTransactions(db)).toEqual([]);
      expect(getAccountBalance(db, checking.id)).toBe(5_627);
      expect(getAccountBalance(db, livretA.id)).toBe(5_627);
    });
  });

  describe("edition", () => {
    it("replaces the fields of a transaction and updates the balance", () => {
      const checking = createAccount(db, CHECKING_INPUT);
      const expense = createTransaction(db, {
        accountId: checking.id,
        date: "2026-02-10",
        amount: -1_250,
        kind: "expense",
        label: "Groceries",
      });

      const updated = updateTransaction(db, expense.id, {
        accountId: checking.id,
        date: "2026-02-11",
        amount: -1_900,
        kind: "expense",
        label: "Groceries and bakery",
      });

      expect(updated).toMatchObject({
        id: expense.id,
        date: "2026-02-11",
        amount: -1_900,
        label: "Groceries and bakery",
      });
      expect(getAccountBalance(db, checking.id)).toBe(5_627 - 1_900);
    });

    it("refuses to edit one leg of a transfer", () => {
      const checking = createAccount(db, CHECKING_INPUT);
      const livretA = createAccount(db, { ...CHECKING_INPUT, name: "Livret A" });
      const [outgoing] = createTransfer(db, {
        sourceId: checking.id,
        destinationId: livretA.id,
        amount: 2_000,
        date: "2026-02-15",
        label: "Savings",
      });

      expect(() =>
        updateTransaction(db, outgoing.id, {
          accountId: checking.id,
          date: "2026-02-15",
          amount: -3_000,
          kind: "expense",
          label: "Savings",
        }),
      ).toThrow(TransactionValidationError);
    });
  });

  describe("archived accounts", () => {
    function archivedWithHistory() {
      const closing = createAccount(db, { ...CHECKING_INPUT, openingBalance: 0 });
      const other = createAccount(db, { ...CHECKING_INPUT, name: "Other" });
      const income = createTransaction(db, {
        accountId: closing.id,
        date: "2026-02-01",
        amount: 700,
        kind: "income",
        label: "Refund",
      });
      const [, incoming] = createTransfer(db, {
        sourceId: closing.id,
        destinationId: other.id,
        amount: 700,
        date: "2026-02-02",
        label: "Empty it",
      });
      archiveAccount(db, closing.id, "2026-06-15");
      return { closing, income, incoming };
    }

    it("refuses to delete a transaction that belongs to an archived account", () => {
      const { income } = archivedWithHistory();

      expect(() => deleteTransaction(db, income.id)).toThrow(TransactionValidationError);
    });

    it("refuses to delete the transfer from the other side when a leg is archived", () => {
      const { incoming } = archivedWithHistory();

      expect(() => deleteTransaction(db, incoming.id)).toThrow(TransactionValidationError);
    });

    it("refuses to move a transaction out of an archived account", () => {
      const { closing, income } = archivedWithHistory();
      const open = createAccount(db, { ...CHECKING_INPUT, name: "Open" });

      expect(() =>
        updateTransaction(db, income.id, {
          accountId: open.id,
          date: "2026-02-01",
          amount: 700,
          kind: "income",
          label: "Refund",
        }),
      ).toThrow(TransactionValidationError);
      expect(getAccountBalance(db, closing.id)).toBe(0);
    });

    it("refuses to edit a transaction that belongs to an archived account", () => {
      const { closing, income } = archivedWithHistory();

      expect(() =>
        updateTransaction(db, income.id, {
          accountId: closing.id,
          date: "2026-02-01",
          amount: 900,
          kind: "income",
          label: "Refund",
        }),
      ).toThrow(TransactionValidationError);
    });
  });

  describe("manual transfers above a ceiling", () => {
    function setup() {
      const checking = createAccount(db, { ...CHECKING_INPUT, openingBalance: 100_000 });
      const livretA = createAccount(db, {
        ...CHECKING_INPUT,
        name: "Livret A",
        kind: "savings",
        openingBalance: 1_000_000,
      });
      const livretJeune = createAccount(db, {
        ...CHECKING_INPUT,
        name: "Livret Jeune",
        kind: "savings",
        openingBalance: 155_000,
        depositCeiling: 160_000,
        overflowAccountId: livretA.id,
      });
      const request = {
        sourceId: checking.id,
        destinationId: livretJeune.id,
        amount: 20_000,
        date: "2026-03-01",
        label: "Savings",
      };
      return { checking, livretA, livretJeune, request };
    }

    it("previews the split and the overflow account to preselect", () => {
      const { livretA, request } = setup();

      expect(previewManualTransfer(db, request)).toEqual({
        deposited: 5_000,
        surplus: 15_000,
        suggestedOverflowAccountId: livretA.id,
      });
    });

    it("records the whole amount when it fits, without any decision", () => {
      const { checking, livretJeune, request } = setup();

      const result = recordManualTransfer(db, { ...request, amount: 4_000 }, null);

      expect(result.unplaced).toBe(0);
      expect(result.transfers).toHaveLength(1);
      expect(getAccountBalance(db, livretJeune.id)).toBe(159_000);
      expect(getAccountBalance(db, checking.id)).toBe(96_000);
    });

    it("asks for a decision instead of guessing when there is a surplus", () => {
      const { request } = setup();

      expect(() => recordManualTransfer(db, request, null)).toThrow(
        expect.objectContaining({ name: "SurplusDecisionRequiredError" }),
      );
      expect(listTransactions(db)).toEqual([]);
    });

    it("deposits only the room when the user chooses so", () => {
      const { checking, livretJeune, livretA, request } = setup();

      const result = recordManualTransfer(db, request, { kind: "room-only" });

      expect(result.transfers).toHaveLength(1);
      expect(result.unplaced).toBe(15_000);
      expect(getAccountBalance(db, livretJeune.id)).toBe(160_000);
      expect(getAccountBalance(db, livretA.id)).toBe(1_000_000);
      expect(getAccountBalance(db, checking.id)).toBe(95_000);
    });

    it("sends the surplus to the chosen account in the same recording", () => {
      const { checking, livretJeune, livretA, request } = setup();

      const result = recordManualTransfer(db, request, {
        kind: "send-surplus",
        accountId: livretA.id,
      });

      expect(result.transfers).toHaveLength(2);
      expect(result.unplaced).toBe(0);
      expect(getAccountBalance(db, livretJeune.id)).toBe(160_000);
      expect(getAccountBalance(db, livretA.id)).toBe(1_015_000);
      expect(getAccountBalance(db, checking.id)).toBe(80_000);
    });

    it("keeps in the source what the chosen account cannot take either", () => {
      const { checking, livretA, livretJeune, request } = setup();
      updateAccount(db, livretA.id, {
        ...CHECKING_INPUT,
        name: "Livret A",
        kind: "savings",
        openingBalance: 1_000_000,
        depositCeiling: 1_010_000,
      });

      const result = recordManualTransfer(db, request, {
        kind: "send-surplus",
        accountId: livretA.id,
      });

      expect(result.unplaced).toBe(5_000);
      expect(getAccountBalance(db, livretJeune.id)).toBe(160_000);
      expect(getAccountBalance(db, livretA.id)).toBe(1_010_000);
      expect(getAccountBalance(db, checking.id)).toBe(85_000);
    });

    it("splits 50.00, 50.00 and 100.00 kept in checking when Livret A is nearly full (DOMAIN worked example)", () => {
      const { checking, livretA, livretJeune, request } = setup();
      updateAccount(db, livretA.id, {
        ...CHECKING_INPUT,
        name: "Livret A",
        kind: "savings",
        openingBalance: 2_290_000,
        depositCeiling: 2_295_000,
      });

      expect(previewManualTransfer(db, request)).toEqual({
        deposited: 5_000,
        surplus: 15_000,
        suggestedOverflowAccountId: livretA.id,
      });
      const result = recordManualTransfer(db, request, {
        kind: "send-surplus",
        accountId: livretA.id,
      });

      expect(result.unplaced).toBe(10_000);
      expect(getAccountBalance(db, livretJeune.id)).toBe(160_000);
      expect(getAccountBalance(db, livretA.id)).toBe(2_295_000);
      expect(getAccountBalance(db, checking.id)).toBe(90_000);
    });

    it("records nothing when no room is left anywhere", () => {
      const { checking, livretJeune, request } = setup();
      createTransaction(db, {
        accountId: livretJeune.id,
        date: "2026-02-01",
        amount: 5_000,
        kind: "interest",
        label: "Interest",
      });

      expect(() => recordManualTransfer(db, request, { kind: "room-only" })).toThrow(
        TransactionValidationError,
      );
      expect(listTransactions(db)).toHaveLength(1);
      expect(getAccountBalance(db, checking.id)).toBe(100_000);
    });
  });

  describe("ceiling warning preview", () => {
    it("leaves the edited transaction out of the balance it is checked against", () => {
      const livretJeune = createAccount(db, {
        ...CHECKING_INPUT,
        kind: "savings",
        openingBalance: 157_000,
        depositCeiling: 160_000,
      });
      const gift = createTransaction(db, {
        accountId: livretJeune.id,
        date: "2026-03-01",
        amount: 1_000,
        kind: "income",
        label: "Gift",
      });

      const warning = previewCeilingWarning(
        db,
        {
          accountId: livretJeune.id,
          date: "2026-03-01",
          amount: 5_000,
          kind: "income",
          label: "Gift",
        },
        { replacingTransactionId: gift.id },
      );

      // 157 000 without the gift, plus 5 000: 2 000 above the ceiling.
      expect(warning).toEqual({ excess: 2_000 });
    });

    it("warns about an income above the ceiling and never about interest", () => {
      const livretJeune = createAccount(db, {
        ...CHECKING_INPUT,
        kind: "savings",
        openingBalance: 158_000,
        depositCeiling: 160_000,
      });
      const entry = {
        accountId: livretJeune.id,
        date: "2026-03-01",
        amount: 5_000,
        label: "Gift",
      };

      expect(previewCeilingWarning(db, { ...entry, kind: "income" })).toEqual({
        excess: 3_000,
      });
      expect(previewCeilingWarning(db, { ...entry, kind: "interest" })).toBeNull();
    });
  });

  describe("setTransactionsCategory", () => {
    let checking: number;
    let savings: number;
    let food: number;
    let leisure: number;

    beforeEach(() => {
      checking = createAccount(db, CHECKING_INPUT).id;
      savings = createAccount(db, { ...CHECKING_INPUT, name: "Savings", openingBalance: 100 }).id;
      food = createCategory(db, { name: "Food" }).id;
      leisure = createCategory(db, { name: "Leisure" }).id;
    });

    const enter = (accountId: number, label: string, amount = -100, categoryId?: number) =>
      createTransaction(db, {
        accountId,
        date: "2026-02-10",
        amount,
        kind: amount < 0 ? "expense" : "income",
        label,
        ...(categoryId === undefined ? {} : { categoryId }),
      }).id;
    const categoryOf = (id: number) =>
      listTransactions(db).find((transaction) => transaction.id === id)?.categoryId;

    it("categorizes rows of several accounts, archived ones included, and moves no balance", () => {
      const ids = [
        enter(checking, "Bakery"),
        enter(checking, "Refund", 250),
        enter(savings, "Fee"),
      ];
      const waiting = enter(checking, "Later");
      archiveAccount(db, savings, "2026-06-15");
      const balances = [checking, savings].map((id) => getAccountBalance(db, id));

      expect(setTransactionsCategory(db, ids, food)).toBe(3);

      expect(ids.map(categoryOf)).toEqual([food, food, food]);
      expect(categoryOf(waiting)).toBeNull();
      expect([checking, savings].map((id) => getAccountBalance(db, id))).toEqual(balances);
      expect(listRules(db)).toEqual([]);
    });

    it("skips a transfer, a deleted transaction and one already categorized", () => {
      const waiting = enter(checking, "Bakery");
      const done = enter(checking, "Cinema", -100, leisure);
      const deleted = enter(checking, "Gone");
      deleteTransaction(db, deleted);
      const [outgoing] = createTransfer(db, {
        sourceId: checking,
        destinationId: savings,
        amount: 100,
        date: "2026-02-10",
        label: "Move",
      });

      const ids = [waiting, done, deleted, outgoing.id];
      expect(setTransactionsCategory(db, ids, food, { remember: true })).toBe(1);

      expect([waiting, done, outgoing.id].map(categoryOf)).toEqual([food, leisure, null]);
      expect(listRules(db)).toMatchObject([{ value: "bakery" }]);
      expect(setTransactionsCategory(db, ids, food)).toBe(0);
    });

    it("refuses an archived or unknown category, even with no row left, and writes nothing", () => {
      const id = enter(checking, "Bakery");
      archiveCategory(db, leisure);

      for (const ids of [[id], []]) {
        expect(() => setTransactionsCategory(db, ids, leisure)).toThrow(TransactionValidationError);
        expect(() => setTransactionsCategory(db, ids, 999)).toThrow(CategoryNotFoundError);
      }
      expect(categoryOf(id)).toBeNull();
    });

    it("remembers one equals rule per label and account", () => {
      const ids = [
        enter(checking, "Bakery"),
        enter(checking, "BAKERY"),
        enter(checking, "Market"),
        enter(savings, "Bakery"),
      ];

      setTransactionsCategory(db, ids, food, { remember: true });

      const rule = { operator: "equals", categoryId: food };
      expect(listRules(db)).toMatchObject([
        { ...rule, value: "bakery", accountId: checking },
        { ...rule, value: "market", accountId: checking },
        { ...rule, value: "bakery", accountId: savings },
      ]);
    });

    it("updates the equals rule of the account and leaves other labels to the broader rule", () => {
      const equals = createRule(db, {
        operator: "equals",
        value: "cinema",
        accountId: checking,
        categoryId: food,
      });
      const broader = createRule(db, { operator: "contains", value: "mark", categoryId: food });
      const global = createRule(db, { operator: "equals", value: "museum", categoryId: food });
      const ids = [enter(checking, "Cinema"), enter(checking, "Market"), enter(checking, "Museum")];

      setTransactionsCategory(db, ids, leisure, { remember: true });

      expect(listRules(db)).toEqual([{ ...equals, categoryId: leisure }, broader, global]);
      expect(ids.map(categoryOf)).toEqual([leisure, leisure, leisure]);
    });

    it("writes no category when a rule cannot be written", () => {
      const ids = [enter(checking, "Bakery"), enter(checking, "Cinema")];
      // Fails on the second label, after the first rule was inserted.
      db.$client.exec(
        `CREATE TRIGGER fail_cinema_rule BEFORE INSERT ON categorization_rules
         WHEN NEW.value = 'cinema' BEGIN SELECT RAISE(ABORT, 'insert refused'); END`,
      );

      expect(() => setTransactionsCategory(db, ids, food, { remember: true })).toThrow(
        "insert refused",
      );
      expect(ids.map(categoryOf)).toEqual([null, null]);
      expect(listRules(db)).toEqual([]);
    });
  });
});
