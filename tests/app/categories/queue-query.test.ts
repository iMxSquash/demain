import { describe, expect, it } from "vitest";

import { parseQueueQuery, queueHref, searchQueue } from "../../../src/app/categories/queue-query";
import type { Transaction } from "../../../src/ledger/transactions";

const ACCOUNTS = [
  { id: 1, name: "Courant" },
  { id: 2, name: "Livret" },
];
const QUEUE = [
  { id: 1, label: "Boulangerie", kind: "expense", accountId: 1 },
  { id: 2, label: "Remboursement", kind: "income", accountId: 1 },
  { id: 3, label: "Intérêts", kind: "interest", accountId: 2 },
] as Transaction[];

const search = (params: Record<string, string>) => {
  const { rows, found } = searchQueue(QUEUE, parseQueueQuery(params), ACCOUNTS);
  return { ids: rows.map(({ id }) => id), found };
};

describe("searchQueue", () => {
  it("gives the whole queue when nothing is searched", () => {
    expect(search({})).toEqual({ ids: [1, 2, 3], found: null });
  });

  it("finds a label with a typo, and the name of an account", () => {
    expect(search({ q: "boulangreie" })).toEqual({ ids: [1], found: { count: 1, isExact: false } });
    expect(search({ q: "livret" })).toEqual({ ids: [3], found: { count: 1, isExact: true } });
  });

  it("filters on the type and on the account together", () => {
    expect(search({ account: "1" }).ids).toEqual([1, 2]);
    expect(search({ account: "1", type: "income" }).ids).toEqual([2]);
    expect(search({ account: "2", type: "income" })).toEqual({
      ids: [],
      found: { count: 0, isExact: true },
    });
  });

  it("does not know the transfers, which never need a category", () => {
    expect(parseQueueQuery({ type: "transfer" }).type).toBe("");
  });
});

describe("queueHref", () => {
  it("is the address of the page with the search", () => {
    expect(queueHref({ q: "pain", type: "", account: "1" })).toBe("/categories?q=pain&account=1");
  });
});
