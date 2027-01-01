import { describe, expect, it } from "vitest";

import {
  MAX_CELL_LENGTH,
  MAX_ROWS,
  commitRequestSchema,
} from "../../../src/app/imports/commit-request";

const DETAILS = {
  type: "expense",
  categoryId: 4,
  paymentMode: "card",
  description: "weekly shop",
  savingsAccountId: null,
};

const DRAFT = {
  date: "2026-03-02",
  label: "CARD SHOP",
  amount: "-12,50",
  externalId: null,
};

function request(overrides: Record<string, unknown> = {}) {
  return {
    accountId: 1,
    fileName: "2026-03.csv",
    format: "csv",
    mapping: null,
    drafts: [{ ...DRAFT, details: DETAILS }],
    ...overrides,
  };
}

const parse = (value: unknown) => commitRequestSchema.safeParse(value);

describe("commitRequestSchema", () => {
  it("keeps the details of a draft and the savings account of the request", () => {
    const result = parse(request({ savingsAccountId: 2 }));

    expect(result.success).toBe(true);
    expect(result.data?.savingsAccountId).toBe(2);
    expect(result.data?.drafts[0]?.details).toEqual(DETAILS);
  });

  it.each(["csv", "ofx", "xls", "pdf"])("accepts the file format %s", (format) => {
    expect(parse(request({ format })).success).toBe(true);
  });

  it("refuses the format bank, which only a sync of the server records", () => {
    expect(parse(request({ format: "bank" })).success).toBe(false);
  });

  it("defaults the overflow choices to an empty list when the request has none", () => {
    const result = parse(request());

    expect(result.success).toBe(true);
    expect(result.data?.overflowChoices).toEqual([]);
  });

  it("defaults the replacements to an empty list and keeps those given", () => {
    expect(parse(request()).data?.replacements).toEqual([]);
    expect(parse(request({ replacements: [{ index: 0, entryId: 9 }] })).data?.replacements).toEqual(
      [{ index: 0, entryId: 9 }],
    );
  });

  it.each([
    ["a negative row index", { index: -1, entryId: 9 }],
    ["a fractional row index", { index: 0.5, entryId: 9 }],
    ["a row index beyond the rows a file may have", { index: MAX_ROWS, entryId: 9 }],
    ["an entry id of zero", { index: 0, entryId: 0 }],
    ["an entry id given as text", { index: 0, entryId: "9" }],
    ["a field a replacement does not have", { index: 0, entryId: 9, keepBoth: true }],
  ])("refuses a replacement with %s", (_name, replacement) => {
    expect(parse(request({ replacements: [replacement] })).success).toBe(false);
  });

  it("takes the fingerprint of an account number, null or none at all", () => {
    const accountFingerprint = "0123456789abcdef".repeat(4);

    expect(parse(request({ accountFingerprint })).data?.accountFingerprint).toBe(
      accountFingerprint,
    );
    expect(parse(request({ accountFingerprint: null })).data?.accountFingerprint).toBeNull();
    expect(parse(request()).data?.accountFingerprint).toBeNull();
  });

  it.each([
    ["an account number", "00011122233"],
    ["capital letters", "0123456789ABCDEF".repeat(4)],
    ["one character too many", `${"0123456789abcdef".repeat(4)}0`],
    ["a line break at its end", `${"0123456789abcdef".repeat(4)}\n`],
  ])("refuses a fingerprint with %s", (_name, accountFingerprint) => {
    expect(parse(request({ accountFingerprint })).success).toBe(false);
  });

  it("takes an opening balance, null or none at all", () => {
    const opening = { amount: -50_000, date: "2025-02-10" };

    expect(parse(request({ opening })).data?.opening).toEqual(opening);
    expect(parse(request({ opening: null })).data?.opening).toBeNull();
    expect(parse(request()).data?.opening).toBeNull();
  });

  it.each([
    ["a decimal amount", { amount: 500.5, date: "2025-02-10" }],
    ["an impossible date", { amount: 50_000, date: "2025-02-30" }],
    ["a field it does not have", { amount: 50_000, date: "2025-02-10", note: "x" }],
  ])("refuses an opening balance with %s", (_name, opening) => {
    expect(parse(request({ opening })).success).toBe(false);
  });

  it("refuses more replacements than a file may have rows", () => {
    const replacements = Array.from({ length: MAX_ROWS + 1 }, (_, index) => ({
      index: 0,
      entryId: index + 1,
    }));

    expect(parse(request({ replacements })).success).toBe(false);
  });

  it("defaults the transfer links to an empty list and keeps those given", () => {
    expect(parse(request()).data?.transferLinks).toEqual([]);
    expect(
      parse(request({ transferLinks: [{ index: 0, counterpartId: 9 }] })).data?.transferLinks,
    ).toEqual([{ index: 0, counterpartId: 9 }]);
  });

  it.each([
    ["a row index beyond the rows a file may have", { index: MAX_ROWS, counterpartId: 9 }],
    ["a counterpart id of zero", { index: 0, counterpartId: 0 }],
    ["a field a link does not have", { index: 0, counterpartId: 9, amount: 1 }],
  ])("refuses a transfer link with %s", (_name, link) => {
    expect(parse(request({ transferLinks: [link] })).success).toBe(false);
  });

  it("accepts drafts with no details, and no savings account", () => {
    expect(parse(request({ drafts: [DRAFT] })).success).toBe(true);
    expect(parse(request({ savingsAccountId: null })).success).toBe(true);
  });

  it("accepts every type, payment mode and null that the details allow", () => {
    for (const type of ["expense", "income", "savings"]) {
      expect(
        parse(request({ drafts: [{ ...DRAFT, details: { ...DETAILS, type } }] })).success,
      ).toBe(true);
    }
    for (const paymentMode of ["card", "transfer", "direct_debit", null]) {
      expect(
        parse(request({ drafts: [{ ...DRAFT, details: { ...DETAILS, paymentMode } }] })).success,
      ).toBe(true);
    }
    expect(
      parse(
        request({
          drafts: [{ ...DRAFT, details: { ...DETAILS, categoryId: null, description: null } }],
        }),
      ).success,
    ).toBe(true);
  });

  it.each([
    ["an unknown type", { type: "refund" }],
    ["a category id of zero", { categoryId: 0 }],
    ["a negative category id", { categoryId: -3 }],
    ["a fractional category id", { categoryId: 1.5 }],
    ["a category id given as text", { categoryId: "4" }],
    ["an unknown payment mode", { paymentMode: "cash" }],
    ["a description above the limit", { description: "x".repeat(MAX_CELL_LENGTH + 1) }],
    ["a savings account id of zero", { savingsAccountId: 0 }],
    ["a fractional savings account id", { savingsAccountId: 2.5 }],
    ["a field the details do not have", { isAdmin: true }],
  ])("refuses details with %s", (_name, change) => {
    const drafts = [{ ...DRAFT, details: { ...DETAILS, ...change } }];

    expect(parse(request({ drafts })).success).toBe(false);
  });

  it("refuses a description at the limit plus one, but accepts the limit itself", () => {
    const at = (length: number) => ({
      drafts: [{ ...DRAFT, details: { ...DETAILS, description: "x".repeat(length) } }],
    });

    expect(parse(request(at(MAX_CELL_LENGTH))).success).toBe(true);
    expect(parse(request(at(MAX_CELL_LENGTH + 1))).success).toBe(false);
  });

  it.each([
    ["an account id of zero", { accountId: 0 }],
    ["a savings account id of zero on the request", { savingsAccountId: 0 }],
    ["a field the request does not have", { extra: 1 }],
    ["a field a draft does not have", { drafts: [{ ...DRAFT, extra: 1 }] }],
    ["details with a missing field", { drafts: [{ ...DRAFT, details: { type: "expense" } }] }],
  ])("refuses %s", (_name, change) => {
    expect(parse(request(change)).success).toBe(false);
  });
});
