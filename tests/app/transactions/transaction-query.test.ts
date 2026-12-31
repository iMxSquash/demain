import { describe, expect, it } from "vitest";

import {
  ledgerFiltersOf,
  parseTransactionQuery,
  transactionsHref,
} from "../../../src/app/transactions/transaction-query";

const EMPTY = { q: "", type: "", account: "", category: "", from: "", to: "" };

describe("parseTransactionQuery", () => {
  it("is empty without parameters, and drops what it does not expect", () => {
    expect(parseTransactionQuery({})).toEqual(EMPTY);
    expect(
      parseTransactionQuery({
        q: ["a", "b"],
        type: "gift",
        account: "x",
        category: "0",
        from: "2026-02-30",
        to: "tomorrow",
      }),
    ).toEqual(EMPTY);
  });

  it("reads back the address it wrote", () => {
    const query = {
      q: "loyer",
      type: "expense",
      account: "3",
      category: "none",
      from: "2026-01-01",
      to: "2026-01-31",
    } as const;
    const { searchParams } = new URL(transactionsHref(query), "http://localhost");

    expect(parseTransactionQuery(Object.fromEntries(searchParams))).toEqual(query);
  });
});

describe("ledgerFiltersOf", () => {
  it("holds only the filters that are set", () => {
    expect(ledgerFiltersOf({ ...parseTransactionQuery({}), q: "loyer" })).toEqual({});
  });

  it("turns the texts into what the ledger reads, no category included", () => {
    const query = parseTransactionQuery({
      type: "income",
      account: "3",
      category: "7",
      from: "2026-01-01",
      to: "2026-01-31",
    });

    expect(ledgerFiltersOf(query)).toEqual({
      kind: "income",
      accountId: 3,
      categoryId: 7,
      from: "2026-01-01",
      to: "2026-01-31",
    });
    expect(ledgerFiltersOf(parseTransactionQuery({ category: "none" }))).toEqual({
      categoryId: null,
    });
  });
});
