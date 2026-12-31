import { describe, expect, it } from "vitest";

import { NO_BALANCES } from "../../../src/domain/bank-balance";
import type { StagedFile, StagedRowView } from "../../../src/app/imports/import-form-data";
import {
  accountMismatches,
  importBlockers,
  importOrder,
  initReview,
  NOTHING_RECORDED,
  reviewReducer,
  reviewTotals,
  uncoveredSpans,
  type ReviewState,
} from "../../../src/app/imports/review-state";
import type { RowDetails } from "../../../src/domain/import-draft";

const EXPENSE: RowDetails = {
  type: "expense",
  categoryId: 4,
  paymentMode: "card",
  description: null,
  savingsAccountId: null,
};

function stagedRow(overrides: Partial<StagedRowView> = {}): StagedRowView {
  return {
    line: 2,
    rawDate: null,
    draft: { date: "2026-03-02", label: "CARD SHOP", amount: "-12,50", externalId: null },
    details: EXPENSE,
    guess: null,
    isDuplicate: false,
    ...overrides,
  };
}

function stagedFile(
  fileName: string,
  rows: StagedRowView[],
  overrides: Partial<StagedFile> = {},
): StagedFile {
  return {
    fileName,
    status: "ready",
    message: "",
    format: "csv",
    mapping: null,
    currency: "EUR",
    firstDate: "2026-03-02",
    needsMapping: false,
    balances: NO_BALANCES,
    statementGap: null,
    account: null,
    columns: null,
    rows,
    ...overrides,
  };
}

const SAVINGS_ROW = stagedRow({
  line: 3,
  draft: { date: "2026-03-05", label: "VIR LIVRET", amount: "-100,00", externalId: null },
  details: { ...EXPENSE, type: "savings", categoryId: null, savingsAccountId: null },
});

function start(
  files: StagedFile[] = [stagedFile("march.csv", [stagedRow(), SAVINGS_ROW])],
  defaultSavingsAccountId: number | null = null,
): ReviewState {
  return initReview(files, defaultSavingsAccountId);
}

describe("initReview", () => {
  it("orders the files by their first date, a file with no date last", () => {
    const state = start([
      stagedFile("none.csv", [], { firstDate: null }),
      stagedFile("april.csv", [stagedRow()], { firstDate: "2026-04-01" }),
      stagedFile("march.csv", [stagedRow()], { firstDate: "2026-03-01" }),
    ]);

    expect(state.files.map((file) => file.fileName)).toEqual([
      "march.csv",
      "april.csv",
      "none.csv",
    ]);
  });

  it("starts a file that could not be read as failed and the others as reviewing", () => {
    const state = start([
      stagedFile("ok.csv", [stagedRow()]),
      stagedFile("bad.csv", [], { status: "failed", firstDate: null }),
    ]);

    expect(state.files.map((file) => file.phase)).toEqual(["reviewing", "failed"]);
  });

  it("reads every row against the savings account of the file", () => {
    const withoutAccount = start();
    const withAccount = start(undefined, 7);

    expect(withoutAccount.files[0]?.rows.map((row) => row.problem)).toEqual([
      null,
      "savingsAccountRequired",
    ]);
    expect(withAccount.files[0]?.rows.map((row) => row.problem)).toEqual([null, null]);
  });

  it("marks a row whose type was guessed with little evidence as to confirm", () => {
    const state = start([
      stagedFile("march.csv", [
        stagedRow({
          guess: {
            type: "expense",
            confidence: "low",
            evidence: { kind: "none" },
            conflict: null,
            ignoredTypeCell: null,
          },
        }),
        stagedRow({ line: 3 }),
      ]),
    ]);

    expect(state.files[0]?.rows.map((row) => row.needsConfirmation)).toEqual([true, false]);
  });
});

describe("reviewReducer", () => {
  it("edits a text, reads the row again and leaves the other rows as they were", () => {
    const state = start(undefined, 7);

    const next = reviewReducer(state, {
      type: "edit",
      file: 0,
      row: 0,
      field: "amount",
      value: "abc",
    });

    expect(next.files[0]?.rows[0]?.draft.amount).toBe("abc");
    expect(next.files[0]?.rows[0]?.problem).toBe("amountInvalid");
    expect(next.files[0]?.rows[1]).toBe(state.files[0]?.rows[1]);
  });

  it("ignores an edit once the file is no longer being reviewed", () => {
    const state = reviewReducer(start(), { type: "setPhase", file: 0, phase: "cancelled" });

    const next = reviewReducer(state, {
      type: "edit",
      file: 0,
      row: 0,
      field: "label",
      value: "changed",
    });

    expect(next).toBe(state);
  });

  it("clears the savings account of a row that becomes an income", () => {
    const state = start([
      stagedFile("march.csv", [
        stagedRow({
          details: { ...EXPENSE, type: "savings", categoryId: null, savingsAccountId: 7 },
        }),
      ]),
    ]);

    const next = reviewReducer(state, {
      type: "setDetails",
      file: 0,
      row: 0,
      details: { type: "income", categoryId: 4 },
    });

    expect(next.files[0]?.rows[0]?.details).toMatchObject({
      type: "income",
      categoryId: 4,
      savingsAccountId: null,
    });
  });

  it("clears the category of a row that becomes savings and asks for an account", () => {
    const next = reviewReducer(start(), {
      type: "setDetails",
      file: 0,
      row: 0,
      details: { type: "savings" },
    });

    expect(next.files[0]?.rows[0]?.details.categoryId).toBeNull();
    expect(next.files[0]?.rows[0]?.problem).toBe("savingsAccountRequired");
  });

  it("marks a type that contradicts the sign as to confirm, in text, without a problem", () => {
    const next = reviewReducer(start(), {
      type: "setDetails",
      file: 0,
      row: 0,
      details: { type: "income" },
    });

    const row = next.files[0]?.rows[0];
    expect(row?.problem).toBeNull();
    expect(row?.needsConfirmation).toBe(true);
    expect(row?.confirmReasons).toEqual([{ kind: "typeAgainstSign", type: "income" }]);
    expect(row?.draft.amount).toBe("12.50");
  });

  it("shows the amount that will be recorded for a staged expense on an incoming amount", () => {
    const state = start([
      stagedFile("march.csv", [stagedRow({ draft: { ...stagedRow().draft, amount: "+50,00" } })]),
    ]);

    const row = state.files[0]?.rows[0];
    expect(row?.draft.amount).toBe("-50.00");
    expect(row?.needsConfirmation).toBe(true);
    expect(row?.confirmReasons).toEqual([{ kind: "typeAgainstSign", type: "expense" }]);
  });

  it("gives back the amount of the file when the type is changed back", () => {
    const state = start([
      stagedFile("march.csv", [stagedRow({ draft: { ...stagedRow().draft, amount: "+50,00" } })]),
    ]);
    const toIncome = reviewReducer(state, {
      type: "setDetails",
      file: 0,
      row: 0,
      details: { type: "income" },
    });

    const row = toIncome.files[0]?.rows[0];
    expect(row?.draft.amount).toBe("+50,00");
    expect(row?.needsConfirmation).toBe(false);
  });

  it("signs a typed amount once the cell is left, and keeps the row to confirm", () => {
    const typed = reviewReducer(start(), {
      type: "edit",
      file: 0,
      row: 0,
      field: "amount",
      value: "+30,00",
    });
    expect(typed.files[0]?.rows[0]?.draft.amount).toBe("+30,00");

    const settled = reviewReducer(typed, { type: "settleAmount", file: 0, row: 0 });

    const row = settled.files[0]?.rows[0];
    expect(row?.draft.amount).toBe("-30.00");
    expect(row?.needsConfirmation).toBe(true);
  });

  it("stops marking the row once the amount agrees with the chosen type", () => {
    const contradicting = reviewReducer(start(), {
      type: "setDetails",
      file: 0,
      row: 0,
      details: { type: "income" },
    });

    const next = reviewReducer(contradicting, {
      type: "edit",
      file: 0,
      row: 0,
      field: "amount",
      value: "12,50",
    });

    expect(next.files[0]?.rows[0]?.needsConfirmation).toBe(false);
  });

  it("stops asking to confirm a row once its type is chosen, not when its category is", () => {
    const state = start([
      stagedFile("march.csv", [
        stagedRow({
          guess: {
            type: "expense",
            confidence: "low",
            evidence: { kind: "none" },
            conflict: null,
            ignoredTypeCell: null,
          },
        }),
      ]),
    ]);

    const category = reviewReducer(state, {
      type: "setDetails",
      file: 0,
      row: 0,
      details: { categoryId: 5 },
    });
    const type = reviewReducer(state, {
      type: "setDetails",
      file: 0,
      row: 0,
      details: { type: "expense" },
    });

    expect(category.files[0]?.rows[0]?.needsConfirmation).toBe(true);
    expect(type.files[0]?.rows[0]?.needsConfirmation).toBe(false);
  });

  it("reads the savings rows again when the savings account of the file changes", () => {
    const state = start();

    const next = reviewReducer(state, { type: "setDefaultSavings", savingsAccountId: 7 });

    expect(next.defaultSavingsAccountId).toBe(7);
    expect(next.files[0]?.rows[1]?.problem).toBeNull();
    expect(next.files[0]?.rows[0]).toBe(state.files[0]?.rows[0]);
  });

  it("keeps the outcome of an import until the file is edited", () => {
    const outcome = {
      message: "Blocked",
      warnings: [],
      issues: [{ index: 1, message: "x" }],
      batchId: null,
      endDate: null,
      importedCount: 0,
      replacedCount: 0,
      transfers: [],
    };
    const blocked = reviewReducer(start(), {
      type: "setPhase",
      file: 0,
      phase: "reviewing",
      outcome,
    });

    expect(blocked.files[0]?.outcome).toEqual(outcome);

    const edited = reviewReducer(blocked, {
      type: "edit",
      file: 0,
      row: 0,
      field: "label",
      value: "other",
    });

    expect(edited.files[0]?.outcome).toBeNull();
  });
});

const LOW_GUESS = {
  type: "expense",
  confidence: "low",
  evidence: { kind: "none" },
  conflict: null,
  ignoredTypeCell: null,
} as const;

describe("reviewReducer on several rows", () => {
  const INCOME_ROW = stagedRow({
    line: 4,
    draft: { date: "2026-03-06", label: "SALARY", amount: "1500,00", externalId: null },
    details: { ...EXPENSE, type: "income", categoryId: null },
  });
  const UNREADABLE_ROW = stagedRow({
    line: 5,
    draft: { date: "2026-03-07", label: "BROKEN", amount: "abc", externalId: null },
  });

  function startMany(): ReviewState {
    return start([stagedFile("march.csv", [stagedRow(), SAVINGS_ROW, INCOME_ROW, UNREADABLE_ROW])]);
  }

  it("changes the category of the selected rows only", () => {
    const state = startMany();

    const next = reviewReducer(state, {
      type: "setDetailsMany",
      rows: [
        { file: 0, row: 0 },
        { file: 0, row: 2 },
      ],
      details: { categoryId: 9 },
    });

    expect(next.files[0]?.rows.map((row) => row.details.categoryId)).toEqual([9, null, 9, 4]);
    expect(next.files[0]?.rows[1]).toBe(state.files[0]?.rows[1]);
  });

  it("gives a savings row no category even when it is selected", () => {
    const next = reviewReducer(startMany(), {
      type: "setDetailsMany",
      rows: [
        { file: 0, row: 0 },
        { file: 0, row: 1 },
      ],
      details: { categoryId: 9 },
    });

    expect(next.files[0]?.rows[1]?.details.categoryId).toBeNull();
  });

  it("applies the rules of a single row when the type of several rows changes", () => {
    const next = reviewReducer(startMany(), {
      type: "setDetailsMany",
      rows: [
        { file: 0, row: 0 },
        { file: 0, row: 2 },
      ],
      details: { type: "income" },
    });

    const [expenseNowIncome, , incomeStaysIncome] = [0, 1, 2].map((i) => next.files[0]?.rows[i]);
    expect(expenseNowIncome?.draft.amount).toBe("12.50");
    expect(expenseNowIncome?.confirmReasons).toEqual([{ kind: "typeAgainstSign", type: "income" }]);
    expect(incomeStaysIncome?.needsConfirmation).toBe(false);
  });

  it("clears the category of the rows that become savings and asks for the account", () => {
    const next = reviewReducer(startMany(), {
      type: "setDetailsMany",
      rows: [{ file: 0, row: 0 }],
      details: { type: "savings" },
    });

    expect(next.files[0]?.rows[0]?.details.categoryId).toBeNull();
    expect(next.files[0]?.rows[0]?.problem).toBe("savingsAccountRequired");
  });

  it("gives the same savings account to the selected savings rows and clears it elsewhere", () => {
    const next = reviewReducer(startMany(), {
      type: "setDetailsMany",
      rows: [
        { file: 0, row: 0 },
        { file: 0, row: 1 },
      ],
      details: { savingsAccountId: 7 },
    });

    expect(next.files[0]?.rows.map((row) => row.details.savingsAccountId)).toEqual([
      null,
      7,
      null,
      null,
    ]);
    expect(next.files[0]?.rows[1]?.problem).toBeNull();
  });

  it("keeps the problem of a row that cannot be read when its type changes", () => {
    const next = reviewReducer(startMany(), {
      type: "setDetailsMany",
      rows: [{ file: 0, row: 3 }],
      details: { type: "income" },
    });

    expect(next.files[0]?.rows[3]?.problem).toBe("amountInvalid");
    expect(next.files[0]?.rows[3]?.needsConfirmation).toBe(false);
  });

  it("stops asking to confirm every selected row whose type is chosen", () => {
    const state = start([
      stagedFile("march.csv", [
        stagedRow({ guess: LOW_GUESS }),
        stagedRow({ line: 3, guess: LOW_GUESS }),
        stagedRow({ line: 4, guess: LOW_GUESS }),
      ]),
    ]);

    const next = reviewReducer(state, {
      type: "setDetailsMany",
      rows: [
        { file: 0, row: 0 },
        { file: 0, row: 1 },
      ],
      details: { type: "expense" },
    });

    expect(next.files[0]?.rows.map((row) => row.needsConfirmation)).toEqual([false, false, true]);
  });

  it("changes nothing for an empty selection", () => {
    const state = startMany();

    expect(
      reviewReducer(state, {
        type: "setDetailsMany",
        rows: [],
        details: { categoryId: 9 },
      }),
    ).toBe(state);
  });

  it("ignores a row that does not exist and a file that is no longer reviewed", () => {
    const state = startMany();
    const out = reviewReducer(state, {
      type: "setDetailsMany",
      rows: [{ file: 0, row: 99 }],
      details: { categoryId: 9 },
    });
    const cancelled = reviewReducer(state, { type: "setPhase", file: 0, phase: "cancelled" });

    expect(out.files[0]?.rows).toEqual(state.files[0]?.rows);
    expect(
      reviewReducer(cancelled, {
        type: "setDetailsMany",
        rows: [{ file: 0, row: 0 }],
        details: { categoryId: 9 },
      }),
    ).toBe(cancelled);
  });
});

describe("reviewReducer when a file is read again", () => {
  it("replaces the rows of the file with the new reading and drops the outcome", () => {
    const imported = reviewReducer(
      start([
        stagedFile("march.csv", [stagedRow()]),
        stagedFile("april.csv", [stagedRow()], { firstDate: "2026-04-01" }),
      ]),
      {
        type: "setPhase",
        file: 0,
        phase: "reviewing",
        outcome: {
          message: "blocked",
          warnings: [],
          issues: [],
          batchId: null,
          endDate: null,
          importedCount: 0,
          replacedCount: 0,
          transfers: [],
        },
      },
    );

    const next = reviewReducer(imported, {
      type: "replaceFile",
      file: 0,
      staged: stagedFile("march.csv", [stagedRow({ line: 8 })]),
    });

    expect(next.files[0]?.rows.map((row) => row.line)).toEqual([8]);
    expect(next.files[0]?.outcome).toBeNull();
    expect(next.files[0]?.phase).toBe("reviewing");
    expect(next.files[1]).toBe(imported.files[1]);
  });

  it("reads the new rows against the savings account of the review", () => {
    const state = start([stagedFile("march.csv", [stagedRow()])], 7);

    const next = reviewReducer(state, {
      type: "replaceFile",
      file: 0,
      staged: stagedFile("march.csv", [SAVINGS_ROW]),
    });

    expect(next.files[0]?.rows[0]?.problem).toBeNull();
  });

  it("keeps the place of the file among the files as chosen", () => {
    const state = start([
      stagedFile("april.csv", [stagedRow()], { firstDate: "2026-04-01" }),
      stagedFile("march.csv", [stagedRow()], { firstDate: "2026-03-01" }),
    ]);

    expect(state.files.map((file) => [file.fileName, file.sourceIndex])).toEqual([
      ["march.csv", 1],
      ["april.csv", 0],
    ]);
    const next = reviewReducer(state, {
      type: "replaceFile",
      file: 0,
      staged: stagedFile("march.csv", [stagedRow()], { firstDate: "2026-03-01" }),
    });
    expect(next.files[0]?.sourceIndex).toBe(1);
  });

  it("does nothing for a file that does not exist or is already imported", () => {
    const state = start();
    const done = reviewReducer(state, { type: "setPhase", file: 0, phase: "done" });

    expect(
      reviewReducer(state, { type: "replaceFile", file: 5, staged: stagedFile("x.csv", []) }),
    ).toBe(state);
    expect(
      reviewReducer(done, { type: "replaceFile", file: 0, staged: stagedFile("x.csv", []) }),
    ).toBe(done);
  });
});

describe("reviewReducer when a file is read again after corrections", () => {
  const FIRST = stagedRow({ line: 2 });
  const SECOND = stagedRow({
    line: 5,
    draft: { date: "2026-03-09", label: "BAKERY", amount: "-4,00", externalId: null },
  });

  function corrected(): ReviewState {
    let state = start([stagedFile("march.csv", [FIRST, SECOND])], 7);
    state = reviewReducer(state, {
      type: "setDetails",
      file: 0,
      row: 1,
      details: { type: "savings", savingsAccountId: 9 },
    });
    state = reviewReducer(state, {
      type: "setDetails",
      file: 0,
      row: 0,
      details: { categoryId: 12 },
    });
    return reviewReducer(state, {
      type: "edit",
      file: 0,
      row: 0,
      field: "label",
      value: "edited",
    });
  }

  it("keeps the type, the category, the savings account and the text a user changed", () => {
    const next = reviewReducer(corrected(), {
      type: "replaceFile",
      file: 0,
      staged: stagedFile("march.csv", [FIRST, SECOND]),
    });

    const [first, second] = next.files[0]?.rows ?? [];
    expect(first?.draft.label).toBe("edited");
    expect(first?.details.categoryId).toBe(12);
    expect(second?.details.type).toBe("savings");
    expect(second?.details.savingsAccountId).toBe(9);
    expect(next.files[0]?.lastReread).toEqual({ kept: 2, dropped: 0 });
  });

  it("finds a corrected row by its line in the file, not by its position", () => {
    const next = reviewReducer(corrected(), {
      type: "replaceFile",
      file: 0,
      staged: stagedFile("march.csv", [stagedRow({ line: 1 }), SECOND, FIRST]),
    });

    const byLine = new Map(next.files[0]?.rows.map((row) => [row.line, row]));
    expect(byLine.get(2)?.details.categoryId).toBe(12);
    expect(byLine.get(5)?.details.type).toBe("savings");
    expect(byLine.get(1)?.details.categoryId).toBe(4);
    expect(byLine.get(1)?.draft.label).toBe("CARD SHOP");
  });

  it("lets the correction of a user win over what the new reading says", () => {
    const next = reviewReducer(corrected(), {
      type: "replaceFile",
      file: 0,
      staged: stagedFile("march.csv", [
        stagedRow({ line: 2, details: { ...EXPENSE, type: "income", categoryId: null } }),
        SECOND,
      ]),
    });

    expect(next.files[0]?.rows[0]?.details.type).toBe("income");
    expect(next.files[0]?.rows[0]?.details.categoryId).toBe(12);
  });

  it("drops the correction of a line the new reading does not have and counts it", () => {
    const next = reviewReducer(corrected(), {
      type: "replaceFile",
      file: 0,
      staged: stagedFile("march.csv", [FIRST]),
    });

    expect(next.files[0]?.rows.map((row) => row.line)).toEqual([2]);
    expect(next.files[0]?.rows[0]?.details.categoryId).toBe(12);
    expect(next.files[0]?.lastReread).toEqual({ kept: 1, dropped: 1 });
  });

  it("reports nothing dropped when no row was corrected", () => {
    const next = reviewReducer(start([stagedFile("march.csv", [FIRST, SECOND])]), {
      type: "replaceFile",
      file: 0,
      staged: stagedFile("march.csv", [stagedRow({ line: 9 })]),
    });

    expect(next.files[0]?.lastReread).toEqual({ kept: 0, dropped: 0 });
  });

  it("keeps carrying a correction through two readings", () => {
    const once = reviewReducer(corrected(), {
      type: "replaceFile",
      file: 0,
      staged: stagedFile("march.csv", [FIRST, SECOND]),
    });
    const twice = reviewReducer(once, {
      type: "replaceFile",
      file: 0,
      staged: stagedFile("march.csv", [FIRST, SECOND]),
    });

    expect(twice.files[0]?.rows[0]?.draft.label).toBe("edited");
    expect(twice.files[0]?.rows[1]?.details.savingsAccountId).toBe(9);
  });

  it("counts a correction made to several rows at once", () => {
    const many = reviewReducer(start([stagedFile("march.csv", [FIRST, SECOND])]), {
      type: "setDetailsMany",
      rows: [
        { file: 0, row: 0 },
        { file: 0, row: 1 },
      ],
      details: { categoryId: 12 },
    });

    const next = reviewReducer(many, {
      type: "replaceFile",
      file: 0,
      staged: stagedFile("march.csv", [SECOND]),
    });

    expect(next.files[0]?.rows[0]?.details.categoryId).toBe(12);
    expect(next.files[0]?.lastReread).toEqual({ kept: 1, dropped: 1 });
  });
});

describe("reviewReducer when a file cannot be read again", () => {
  it("keeps the rows and the corrections of the file and records the error", () => {
    const edited = reviewReducer(start(), {
      type: "edit",
      file: 0,
      row: 0,
      field: "label",
      value: "edited",
    });

    const next = reviewReducer(edited, {
      type: "rereadFailed",
      file: 0,
      message: "Could not read the file",
    });

    expect(next.files[0]?.rows).toBe(edited.files[0]?.rows);
    expect(next.files[0]?.rows[0]?.draft.label).toBe("edited");
    expect(next.files[0]?.rereadError).toBe("Could not read the file");
  });

  it("clears the error once the file is read again", () => {
    const failed = reviewReducer(start(), {
      type: "rereadFailed",
      file: 0,
      message: "Could not read the file",
    });

    const next = reviewReducer(failed, {
      type: "replaceFile",
      file: 0,
      staged: stagedFile("march.csv", [stagedRow()]),
    });

    expect(next.files[0]?.rereadError).toBeNull();
  });

  it("ignores a failure for a file that does not exist", () => {
    const state = start();

    expect(reviewReducer(state, { type: "rereadFailed", file: 4, message: "x" })).toBe(state);
  });
});

describe("importOrder", () => {
  it("follows a date corrected in the review, and leaves out what is not to import", () => {
    const dated = (date: string) => stagedRow({ draft: { ...stagedRow().draft, date } });
    const state = start([
      stagedFile("march.csv", [dated("2026-03-05")], { firstDate: "2026-03-05" }),
      stagedFile("april.csv", [dated("2026-04-05")], { firstDate: "2026-04-05" }),
      stagedFile("unread.csv", [dated("?")], { firstDate: null }),
    ]);
    expect(importOrder(state.files)).toEqual([0, 1, 2]);

    const corrected = reviewReducer(state, {
      type: "edit",
      file: 2,
      row: 0,
      field: "date",
      value: "2026-01-15",
    });

    expect(corrected.files[2]?.firstDate).toBe("2026-01-15");
    expect(importOrder(corrected.files)).toEqual([2, 0, 1]);

    const leftOut = reviewReducer(corrected, { type: "setPhase", file: 0, phase: "cancelled" });
    expect(importOrder(leftOut.files)).toEqual([2, 1]);
  });
});

describe("importBlockers", () => {
  const SETTLED = { unsettledCount: 0, isEntryChosenTwice: false };
  const fileOf = (state: ReviewState) => state.files[0]!;
  const ready = () => start([stagedFile("march.csv", [stagedRow()])]);

  it("gives no reason for a file that may be imported", () => {
    expect(importBlockers(fileOf(ready()), SETTLED)).toEqual([]);
  });

  it("gives one reason per missing choice", () => {
    const failed = reviewReducer(start(), { type: "rereadFailed", file: 0, message: "No" });

    expect(importBlockers(fileOf(failed), { unsettledCount: 2, isEntryChosenTwice: true })).toEqual(
      ["rereadFailed", "rowsToFix", "enteredToChoose"],
    );
  });

  it("says that an entry is chosen twice once every row has its choice", () => {
    expect(importBlockers(fileOf(ready()), { ...SETTLED, isEntryChosenTwice: true })).toEqual([
      "entryChosenTwice",
    ]);
  });

  it("asks nothing for a file that is left out", () => {
    const leftOut = reviewReducer(start(), { type: "setPhase", file: 0, phase: "cancelled" });

    expect(importBlockers(fileOf(leftOut), SETTLED)).toEqual([]);
  });
});

describe("reviewTotals", () => {
  it("adds up what the files would record, without the duplicates and the rows to fix", () => {
    const { files } = start(
      [
        stagedFile("march.csv", [
          stagedRow(),
          stagedRow({
            line: 3,
            draft: { date: "2026-03-28", label: "SALARY", amount: "1500,00", externalId: null },
            details: { ...EXPENSE, type: "income" },
          }),
          stagedRow({ line: 4, isDuplicate: true }),
          stagedRow({
            line: 5,
            draft: { date: "2026-03-30", label: "BROKEN", amount: "abc", externalId: null },
          }),
        ]),
        stagedFile("april.csv", [SAVINGS_ROW], { firstDate: "2026-04-01" }),
      ],
      7,
    );

    expect(reviewTotals(files)).toEqual({
      count: 3,
      incoming: 150_000,
      outgoing: -11_250,
      duplicates: 1,
      firstDate: "2026-03-02",
      lastDate: "2026-03-28",
    });
  });

  it("has no dates without a movement to import", () => {
    expect(reviewTotals([])).toMatchObject({ count: 0, firstDate: null, lastDate: null });
  });
});

describe("accountMismatches", () => {
  const ACCOUNTS = [{ id: 1, name: "Main", kind: "checking" }];
  const of = (digit: string) => ({ account: { fingerprint: digit.repeat(64), title: null } });
  const recorded = (batchId: number | null) => ({ ...NOTHING_RECORDED, batchId });

  it("knows the numbers the review recorded, until their import is undone", () => {
    const before = start([
      stagedFile("march.csv", [], of("a")),
      stagedFile("other.csv", [], of("b")),
    ]);
    const setPhase = (state: ReviewState, phase: "done" | "cancelled", batchId: number | null) =>
      reviewReducer(state, { type: "setPhase", file: 0, phase, outcome: recorded(batchId) });

    const imported = setPhase(before, "done", 7);
    expect(accountMismatches(imported.files, 1, ACCOUNTS, [])).toEqual([
      { files: [1], accountId: null },
    ]);

    const undone = setPhase(imported, "cancelled", null);
    expect(accountMismatches(undone.files, 1, ACCOUNTS, [])).toEqual([]);

    // A file that held nothing new records no batch, and teaches nothing.
    expect(accountMismatches(setPhase(before, "done", null).files, 1, ACCOUNTS, [])).toEqual([]);
  });
});

describe("uncoveredSpans", () => {
  const fileOn = (name: string, dates: string[], balances = NO_BALANCES) =>
    stagedFile(
      name,
      dates.map((date, index) =>
        stagedRow({ line: index + 2, draft: { ...stagedRow().draft, date } }),
      ),
      { firstDate: dates[0] ?? null, balances },
    );

  it("tells the period that no file covers", () => {
    const { files } = start([
      fileOn("january.pdf", ["2026-01-05", "2026-01-31"]),
      fileOn("summer.csv", ["2026-06-02", "2026-07-30"]),
    ]);

    expect(uncoveredSpans(files)).toEqual([{ after: "2026-01-31", before: "2026-06-02" }]);
  });

  it("says nothing between monthly statements, nor when a longer file covers the silence", () => {
    const { files } = start([
      fileOn("january.pdf", ["2026-01-05"]),
      fileOn("february.pdf", ["2026-02-10"]),
      fileOn("year.csv", ["2026-01-02", "2026-12-20"]),
      fileOn("december.pdf", ["2026-12-05"]),
    ]);

    expect(uncoveredSpans(files)).toEqual([]);
  });

  it("goes by the balances of a statement whose movements stop early", () => {
    const balances = {
      opening: { date: "2026-01-01", amount: 0 },
      closing: { date: "2026-03-31", amount: 0 },
    };
    const { files } = start([
      fileOn("quarter.pdf", ["2026-01-05"], balances),
      fileOn("april.pdf", ["2026-04-20"]),
    ]);

    expect(uncoveredSpans(files)).toEqual([]);
  });
});

describe("a movement that two files hold", () => {
  const twoExports = () =>
    start([
      stagedFile("march.csv", [stagedRow(), stagedRow({ line: 3 })]),
      stagedFile("march.xls", [stagedRow()]),
    ]);
  const duplicatesOf = (state: ReviewState) =>
    state.files.map((file) => file.rows.map((row) => row.isDuplicate));

  it("is a duplicate in the second file, and twins of one file are not", () => {
    expect(duplicatesOf(twoExports())).toEqual([[false, false], [true]]);
  });

  it("is imported from the second file once the first is left out", () => {
    const leftOut = reviewReducer(twoExports(), { type: "setPhase", file: 0, phase: "cancelled" });

    expect(duplicatesOf(leftOut)).toEqual([[false, false], [false]]);
    expect(
      duplicatesOf(reviewReducer(leftOut, { type: "setPhase", file: 0, phase: "reviewing" })),
    ).toEqual([[false, false], [true]]);
  });

  it("is a duplicate when one file gives a bank identifier and the other none", () => {
    const identified = stagedRow({
      draft: { ...stagedRow().draft, externalId: "BANK-1" },
    });

    const { files } = start([
      stagedFile("march.ofx", [identified], { format: "ofx" }),
      stagedFile("march.csv", [stagedRow()]),
    ]);

    expect(reviewTotals(files)).toMatchObject({ count: 1, duplicates: 1 });
  });

  it("is no longer one once the row of the first file is corrected", () => {
    const edited = reviewReducer(
      start([stagedFile("a.csv", [stagedRow()]), stagedFile("b.csv", [stagedRow()])]),
      {
        type: "edit",
        file: 0,
        row: 0,
        field: "date",
        value: "2026-03-04",
      },
    );

    expect(duplicatesOf(edited)).toEqual([[false], [false]]);
  });

  it("stays a duplicate when the account already holds it", () => {
    const state = start([stagedFile("march.csv", [stagedRow({ isDuplicate: true })])]);
    const back = reviewReducer(state, { type: "setPhase", file: 0, phase: "reviewing" });

    expect(duplicatesOf(back)).toEqual([[true]]);
  });
});

describe("reviewReducer when every file is read again for another account", () => {
  const FIRST = stagedRow({ line: 2 });
  const SECOND = stagedRow({
    line: 5,
    draft: { date: "2026-03-09", label: "BAKERY", amount: "-4,00", externalId: null },
  });

  function corrected(): ReviewState {
    let state = start([stagedFile("march.csv", [FIRST, SECOND])], 7);
    state = reviewReducer(state, {
      type: "setDetails",
      file: 0,
      row: 1,
      details: { type: "savings", savingsAccountId: 9 },
    });
    return reviewReducer(state, {
      type: "edit",
      file: 0,
      row: 0,
      field: "label",
      value: "edited",
    });
  }

  it("keeps the corrections of each row, tied to its line in the file", () => {
    const next = reviewReducer(corrected(), {
      type: "replaceAll",
      staged: [stagedFile("march.csv", [SECOND, FIRST])],
      defaultSavingsAccountId: 7,
    });

    const byLine = new Map(next.files[0]?.rows.map((row) => [row.line, row]));
    expect(byLine.get(2)?.draft.label).toBe("edited");
    expect(byLine.get(5)?.details.type).toBe("savings");
    expect(byLine.get(5)?.details.savingsAccountId).toBe(9);
    expect(next.files[0]?.lastReread).toEqual({ kept: 2, dropped: 0 });
  });

  it("drops and counts the corrections whose line is no longer read", () => {
    const next = reviewReducer(corrected(), {
      type: "replaceAll",
      staged: [stagedFile("march.csv", [FIRST])],
      defaultSavingsAccountId: 7,
    });

    expect(next.files[0]?.rows[0]?.draft.label).toBe("edited");
    expect(next.files[0]?.lastReread).toEqual({ kept: 1, dropped: 1 });
  });

  it("follows each file by its place among the files chosen, whatever the date order", () => {
    let state = start([
      stagedFile("april.csv", [FIRST], { firstDate: "2026-04-01" }),
      stagedFile("march.csv", [FIRST], { firstDate: "2026-03-01" }),
    ]);
    state = reviewReducer(state, {
      type: "edit",
      file: 0,
      row: 0,
      field: "label",
      value: "march edit",
    });

    const next = reviewReducer(state, {
      type: "replaceAll",
      staged: [
        stagedFile("april.csv", [FIRST], { firstDate: "2026-04-01" }),
        stagedFile("march.csv", [FIRST], { firstDate: "2026-03-01" }),
      ],
      defaultSavingsAccountId: null,
    });

    expect(next.files.map((file) => [file.fileName, file.rows[0]?.draft.label])).toEqual([
      ["march.csv", "march edit"],
      ["april.csv", "CARD SHOP"],
    ]);
  });

  it("takes the savings account of the new account and reads the rows against it", () => {
    const state = start([stagedFile("march.csv", [SAVINGS_ROW])], null);

    const next = reviewReducer(state, {
      type: "replaceAll",
      staged: [stagedFile("march.csv", [SAVINGS_ROW])],
      defaultSavingsAccountId: 7,
    });

    expect(next.defaultSavingsAccountId).toBe(7);
    expect(next.files[0]?.rows[0]?.problem).toBeNull();
  });

  it("puts the files back under review and clears the error of an earlier reading", () => {
    const failed = reviewReducer(corrected(), {
      type: "rereadFailed",
      file: 0,
      message: "Could not read the file",
    });

    const next = reviewReducer(failed, {
      type: "replaceAll",
      staged: [stagedFile("march.csv", [FIRST, SECOND])],
      defaultSavingsAccountId: 7,
    });

    expect(next.files[0]?.phase).toBe("reviewing");
    expect(next.files[0]?.rereadError).toBeNull();
  });
});

describe("reviewReducer once the file was read again and the user changes it", () => {
  function reread(): ReviewState {
    return reviewReducer(start([stagedFile("march.csv", [stagedRow(), SAVINGS_ROW])], 7), {
      type: "replaceFile",
      file: 0,
      staged: stagedFile("march.csv", [stagedRow(), SAVINGS_ROW]),
    });
  }

  it("announces the reading until a row is changed", () => {
    expect(reread().files[0]?.lastReread).toEqual({ kept: 0, dropped: 0 });
  });

  it("drops the announcement when a text is edited", () => {
    const next = reviewReducer(reread(), {
      type: "edit",
      file: 0,
      row: 0,
      field: "label",
      value: "edited",
    });

    expect(next.files[0]?.lastReread).toBeNull();
  });

  it("drops the announcement when the details of a row are changed", () => {
    const next = reviewReducer(reread(), {
      type: "setDetails",
      file: 0,
      row: 0,
      details: { categoryId: 12 },
    });

    expect(next.files[0]?.lastReread).toBeNull();
  });

  it("drops the announcement when several rows are changed at once", () => {
    const next = reviewReducer(reread(), {
      type: "setDetailsMany",
      rows: [
        { file: 0, row: 0 },
        { file: 0, row: 1 },
      ],
      details: { categoryId: 12 },
    });

    expect(next.files[0]?.lastReread).toBeNull();
  });

  it("keeps the announcement when a cell is left without a change", () => {
    const next = reviewReducer(reread(), { type: "settleAmount", file: 0, row: 0 });

    expect(next.files[0]?.lastReread).toEqual({ kept: 0, dropped: 0 });
  });
});
