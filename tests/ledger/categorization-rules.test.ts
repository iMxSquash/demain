import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { at } from "../auth/at";
import { CategorizationRuleValidationError } from "../../src/domain/categorization-rule";
import { AccountNotFoundError, createAccount } from "../../src/ledger/accounts";
import { CategoryNotFoundError, createCategory } from "../../src/ledger/categories";
import {
  createRule,
  deleteRule,
  getRule,
  listRules,
  moveRule,
  RuleNotFoundError,
  updateRule,
} from "../../src/ledger/categorization-rules";
import {
  createTransaction,
  getTransaction,
  listUncategorizedTransactions,
  setTransactionCategory,
} from "../../src/ledger/transactions";
import { type AppDatabase, migrateDatabase, openDatabase } from "../../src/storage/database";

describe("categorization rules", () => {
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

  it("creates rules and lists them in priority order, the newest last", () => {
    const groceries = createCategory(db, { name: "Groceries" });
    const leisure = createCategory(db, { name: "Leisure" });

    const first = createRule(db, {
      operator: "contains",
      value: " carrefour ",
      categoryId: groceries.id,
    });
    const second = createRule(db, {
      operator: "equals",
      value: "Netflix",
      categoryId: leisure.id,
    });

    expect(first).toEqual({
      id: expect.any(Number),
      operator: "contains",
      value: "carrefour",
      accountId: null,
      categoryId: groceries.id,
      priority: 1,
    });
    expect(second.priority).toBe(2);
    expect(listRules(db).map((rule) => rule.id)).toEqual([first.id, second.id]);
  });

  it("moves a rule up or down by swapping it with its neighbour", () => {
    const category = createCategory(db, { name: "Groceries" });
    const rules = ["a", "b", "c"].map((value) =>
      createRule(db, { operator: "contains", value, categoryId: category.id }),
    );
    const [a, b, c] = [at(rules, 0), at(rules, 1), at(rules, 2)];

    moveRule(db, c.id, "up");
    expect(listRules(db).map((rule) => rule.id)).toEqual([a.id, c.id, b.id]);

    moveRule(db, a.id, "down");
    expect(listRules(db).map((rule) => rule.id)).toEqual([c.id, a.id, b.id]);
  });

  it("leaves the order unchanged when the first rule moves up", () => {
    const category = createCategory(db, { name: "Groceries" });
    const rules = ["a", "b"].map((value) =>
      createRule(db, { operator: "contains", value, categoryId: category.id }),
    );
    const [a, b] = [at(rules, 0), at(rules, 1)];

    moveRule(db, a.id, "up");

    expect(listRules(db).map((rule) => rule.id)).toEqual([a.id, b.id]);
  });

  it("deletes a rule and keeps the others in order", () => {
    const category = createCategory(db, { name: "Groceries" });
    const rules = ["a", "b", "c"].map((value) =>
      createRule(db, { operator: "contains", value, categoryId: category.id }),
    );

    deleteRule(db, at(rules, 1).id);

    expect(listRules(db).map((rule) => rule.id)).toEqual([at(rules, 0).id, at(rules, 2).id]);
  });

  it("reads one rule, and refuses an unknown one", () => {
    const category = createCategory(db, { name: "Groceries" });
    const rule = createRule(db, { operator: "contains", value: "a", categoryId: category.id });

    expect(getRule(db, rule.id)).toEqual(rule);
    expect(() => getRule(db, rule.id + 1)).toThrow(RuleNotFoundError);
  });

  describe("editing a rule", () => {
    function setup() {
      const account = createAccount(db, {
        name: "Checking",
        kind: "checking",
        currency: "EUR",
        openingDate: "2026-01-01",
        openingBalance: 0,
      });
      const groceries = createCategory(db, { name: "Groceries" });
      const leisure = createCategory(db, { name: "Leisure" });
      const rules = ["a", "b", "c"].map((value) =>
        createRule(db, { operator: "contains", value, categoryId: groceries.id }),
      );
      return { account, groceries, leisure, rules, edited: at(rules, 1) };
    }

    it("changes the four fields, trims the text and keeps the id and the place", () => {
      const { account, leisure, rules, edited } = setup();

      const updated = updateRule(db, edited.id, {
        operator: "equals",
        value: "  Cinema ",
        accountId: account.id,
        categoryId: leisure.id,
      });

      const expected = {
        id: edited.id,
        operator: "equals",
        value: "Cinema",
        accountId: account.id,
        categoryId: leisure.id,
        priority: 2,
      };
      expect(updated).toEqual(expected);
      expect(listRules(db)).toEqual([at(rules, 0), expected, at(rules, 2)]);
    });

    it("refuses a blank text, an unknown category, account or rule, and changes nothing", () => {
      const { groceries, rules, edited } = setup();
      const valid = { operator: "equals" as const, value: "Cinema", categoryId: groceries.id };

      expect(() => updateRule(db, edited.id, { ...valid, value: "  " })).toThrow(
        CategorizationRuleValidationError,
      );
      expect(() => updateRule(db, edited.id, { ...valid, categoryId: 999 })).toThrow(
        CategoryNotFoundError,
      );
      expect(() => updateRule(db, edited.id, { ...valid, accountId: 999 })).toThrow(
        AccountNotFoundError,
      );
      expect(() => updateRule(db, 999, valid)).toThrow(RuleNotFoundError);
      expect(listRules(db)).toEqual(rules);
    });

    it("leaves the category of the transactions already recorded", () => {
      const { account, groceries, leisure, edited } = setup();
      const transaction = createTransaction(db, {
        accountId: account.id,
        date: "2026-02-10",
        amount: -1_250,
        kind: "expense",
        label: "b",
        categoryId: groceries.id,
      });

      updateRule(db, edited.id, { operator: "contains", value: "b", categoryId: leisure.id });

      expect(getTransaction(db, transaction.id).categoryId).toBe(groceries.id);
    });
  });

  describe("categorizing with a rule", () => {
    function setup() {
      const account = createAccount(db, {
        name: "Checking",
        kind: "checking",
        currency: "EUR",
        openingDate: "2026-01-01",
        openingBalance: 0,
      });
      const category = createCategory(db, { name: "Groceries" });
      const transaction = createTransaction(db, {
        accountId: account.id,
        date: "2026-02-10",
        amount: -1_250,
        kind: "expense",
        label: "CARD SHOP PARIS",
      });
      return { category, transaction };
    }

    it("categorizes the transaction and records the rule together", () => {
      const { category, transaction } = setup();

      const updated = setTransactionCategory(db, transaction.id, category.id, {
        rule: { operator: "contains", value: " shop " },
      });

      expect(updated.categoryId).toBe(category.id);
      expect(listRules(db)).toEqual([
        {
          id: expect.any(Number),
          operator: "contains",
          value: "shop",
          accountId: null,
          categoryId: category.id,
          priority: 1,
        },
      ]);
    });

    it("leaves the transaction in the queue when the rule cannot be stored", () => {
      const { category, transaction } = setup();
      db.$client.exec("DROP TABLE categorization_rules");

      expect(() =>
        setTransactionCategory(db, transaction.id, category.id, {
          rule: { operator: "contains", value: "shop" },
        }),
      ).toThrow();

      expect(listUncategorizedTransactions(db).map((t) => t.id)).toEqual([transaction.id]);
    });
  });
});
