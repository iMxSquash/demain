import { describe, expect, it } from "vitest";

import { detailsOfChoice, groupByLabel, isUndecided } from "../../../src/app/imports/label-groups";
import type { StagedFile } from "../../../src/app/imports/import-form-data";
import { initReview, reviewReducer } from "../../../src/app/imports/review-state";
import { NO_BALANCES } from "../../../src/domain/bank-balance";
import { detailsFromSign, type RowDetails } from "../../../src/domain/import-draft";

type Row = [label: string, amount: string, overrides?: Partial<RowDetails>, isDuplicate?: boolean];

function file(fileName: string, rows: Row[]): StagedFile {
  return {
    fileName,
    status: "ready",
    message: "",
    format: "csv",
    mapping: null,
    currency: "EUR",
    firstDate: "2026-03-02",
    needsMapping: false,
    columns: null,
    balances: NO_BALANCES,
    statementGap: null,
    account: null,
    rows: rows.map(([label, amount, overrides, isDuplicate = false], index) => ({
      line: index + 2,
      rawDate: null,
      draft: { date: "2026-03-02", label, amount, externalId: null },
      details: { ...detailsFromSign(amount.startsWith("-") ? -1 : 1), ...overrides },
      guess: null,
      isDuplicate,
    })),
  };
}

const review = (...files: StagedFile[]) => initReview(files, null);

describe("groupByLabel", () => {
  it("gathers a label over the files, the largest sum first", () => {
    const { files } = review(
      file("a.csv", [
        ["Green Grocer", "-5,00"],
        ["JANE DOE", "-90,00"],
      ]),
      file("b.csv", [["GREEN  GROCER", "-7,50"]]),
    );

    expect(groupByLabel(files, null)).toMatchObject([
      { label: "JANE DOE", total: -9_000, rows: [{ file: 0, row: 1 }] },
      {
        label: "Green Grocer",
        total: -1_250,
        rows: [
          { file: 0, row: 0 },
          { file: 1, row: 0 },
        ],
      },
    ]);
  });

  it("keeps money in apart from money out", () => {
    const { files } = review(
      file("a.csv", [
        ["SHOP", "-20,00"],
        ["SHOP", "5,00"],
      ]),
    );

    expect(groupByLabel(files, null).map(({ isOutgoing, total }) => [isOutgoing, total])).toEqual([
      [true, -2_000],
      [false, 500],
    ]);
  });

  it("leaves out what is not imported or cannot be read yet", () => {
    const { files } = review(
      file("a.csv", [
        ["KNOWN", "-1,00", {}, true],
        ["BROKEN", "n/a"],
      ]),
    );

    expect(groupByLabel(files, null)).toEqual([]);
  });

  it("leaves out a row linked as a transfer", () => {
    const { files } = review(
      file("a.csv", [
        ["VIR EPARGNE", "-200,00"],
        ["SHOP", "-1,00"],
      ]),
    );
    const linked = files.map((entry) => ({
      ...entry,
      rows: entry.rows.map((row, index) => (index === 0 ? { ...row, linkedTo: "Savings" } : row)),
    }));

    expect(groupByLabel(linked, null).map(({ label }) => label)).toEqual(["SHOP"]);
  });

  it("tells the choice of the rows, or that they do not agree", () => {
    const { files } = review(
      file("a.csv", [
        ["RENT", "-3,00", { categoryId: 4 }],
        ["LIVRET", "-2,00", { type: "savings", savingsAccountId: 9 }],
        ["SHOP", "-1,00", { categoryId: 4 }],
        ["SHOP", "-1,00", { categoryId: 5 }],
      ]),
    );
    const groups = groupByLabel(files, null);

    expect(Object.fromEntries(groups.map(({ label, choice }) => [label, choice]))).toEqual({
      RENT: "category:4",
      LIVRET: "savings:9",
      SHOP: "mixed",
    });
    expect(groups.filter(isUndecided).map(({ label }) => label)).toEqual(["SHOP"]);
  });
});

describe("detailsOfChoice", () => {
  it("sets the type with the category or the savings account", () => {
    expect(detailsOfChoice("category:3", true)).toEqual({ type: "expense", categoryId: 3 });
    expect(detailsOfChoice("category:3", false)).toEqual({ type: "income", categoryId: 3 });
    expect(detailsOfChoice("savings:2", true)).toEqual({ type: "savings", savingsAccountId: 2 });
    expect(detailsOfChoice("", false)).toEqual({ type: "income", categoryId: null });
    expect(detailsOfChoice("mixed", true)).toBeNull();
  });

  it("classifies the rows the group points at, and only them", () => {
    const state = review(
      file("a.csv", [
        ["SHOP", "-1,00"],
        ["OTHER", "-9,00"],
        ["SHOP", "-2,00"],
      ]),
    );
    const group = groupByLabel(state.files, null).find(({ label }) => label === "SHOP")!;
    const next = reviewReducer(state, {
      type: "setDetailsMany",
      rows: group.rows,
      details: detailsOfChoice("savings:2", true)!,
    });

    expect(next.files[0]?.rows.map((row) => row.details.savingsAccountId)).toEqual([2, null, 2]);
  });
});
