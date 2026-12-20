import { describe, expect, it } from "vitest";

import {
  cursorOf,
  groupByDay,
  parseShownCount,
  toTransactionRows,
  type TransactionRow,
} from "../../../src/app/transactions/transaction-list-view";
import type { Account } from "../../../src/ledger/accounts";
import type { Category } from "../../../src/ledger/categories";
import type { ListedTransaction } from "../../../src/ledger/transactions";

const account = (id: number, archived = false) =>
  ({ id, name: `Account ${id}`, currency: "EUR", archived }) as Account;
const transaction = (over: Partial<ListedTransaction> = {}) =>
  ({
    id: 1,
    accountId: 1,
    counterpartAccountId: null,
    categoryId: null,
    date: "2026-02-01",
    label: "Bakery",
    kind: "expense",
    amount: -480,
    paymentMode: null,
    ...over,
  }) as ListedTransaction;

describe("parseShownCount", () => {
  it.each([
    [undefined, 50],
    ["100", 100],
    ["51", 100],
    ["0", 50],
    ["-5", 50],
    ["1e3", 50],
    ["99999999", 50],
    [["100", "200"], 50],
  ])("reads %j as %i rows", (raw, expected) => {
    expect(parseShownCount(raw)).toBe(expected);
  });
});

describe("toTransactionRows", () => {
  it("names the account and the category, an archived one included", () => {
    const category = { id: 7, name: "Food", color: "blue", archived: true } as Category;

    expect(toTransactionRows([transaction({ categoryId: 7 })], [account(1)], [category])).toEqual([
      {
        id: 1,
        date: "2026-02-01",
        label: "Bakery",
        kind: "expense",
        amount: -480,
        paymentMode: null,
        currency: "EUR",
        accountName: "Account 1",
        targetName: null,
        category: { name: "Food", color: "blue" },
        isArchived: false,
      },
    ]);
  });

  it("marks a transfer as archived when either side is", () => {
    const transfer = transaction({ kind: "transfer", counterpartAccountId: 2 });

    expect(toTransactionRows([transfer], [account(1), account(2, true)], [])).toMatchObject([
      { targetName: "Account 2", category: null, isArchived: true },
    ]);
  });

  it("refuses a transaction of an unknown account", () => {
    expect(() => toTransactionRows([transaction()], [], [])).toThrow("unknown account 1");
  });
});

describe("groupByDay and cursorOf", () => {
  const rows = [
    { id: 3, date: "2026-02-02" },
    { id: 2, date: "2026-02-02" },
    { id: 1, date: "2026-02-01" },
  ] as TransactionRow[];

  it("joins a batch that continues a day to the group of that day", () => {
    const batches = [...rows.slice(0, 1), ...rows.slice(1)];
    expect(groupByDay(batches).map((day) => [day.date, day.rows.length])).toEqual([
      ["2026-02-02", 2],
      ["2026-02-01", 1],
    ]);
  });

  it("continues after the last row", () => {
    expect(cursorOf(rows)).toEqual({ id: 1, date: "2026-02-01" });
    expect(cursorOf([])).toBeNull();
  });
});
