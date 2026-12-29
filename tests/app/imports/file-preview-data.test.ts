import { describe, expect, it } from "vitest";

import { filePreviewData, PREVIEW_ROW_COUNT } from "../../../src/app/imports/file-preview-data";
import {
  failedStagedFile,
  type StagedFile,
  type StagedRowView,
} from "../../../src/app/imports/import-form-data";
import { detailsFromSign, type ImportDraft } from "../../../src/domain/import-draft";

function row(line: number, draft: Partial<ImportDraft>): StagedRowView {
  const amount = draft.amount ?? "50.00";
  return {
    line,
    rawDate: null,
    draft: { date: "2026-03-02", label: "SHOP", externalId: null, ...draft, amount },
    details: detailsFromSign(amount.startsWith("-") ? -1 : 1),
    guess: null,
    isDuplicate: false,
  };
}

function stagedFile(rows: StagedRowView[], overrides: Partial<StagedFile> = {}): StagedFile {
  return {
    ...failedStagedFile("march.pdf", ""),
    status: "ready",
    format: "pdf",
    currency: "EUR",
    rows,
    ...overrides,
  };
}

const OPENING = { date: "2026-02-28", amount: 10_000 };
const ROWS = [
  row(2, { date: "2026-03-20", label: "SALARY", amount: "50.00" }),
  row(3, { date: "2026-03-05", label: "BAKERY", amount: "-20.00" }),
];

describe("filePreviewData", () => {
  it("shows a complete statement: its period, its balances and no gap", () => {
    const closing = { date: "2026-03-31", amount: 13_000 };
    const data = filePreviewData(
      stagedFile(ROWS, { balances: { opening: OPENING, closing }, statementGap: 0 }),
      "en",
    );

    expect(data).toEqual({
      count: 2,
      period: { from: "Mar 5, 2026", to: "Mar 20, 2026" },
      opening: OPENING,
      closing,
      gap: 0,
      rows: [
        { line: 2, date: "Mar 20, 2026", label: "SALARY", amount: "+€50.00", isRead: true },
        { line: 3, date: "Mar 5, 2026", label: "BAKERY", amount: "−€20.00", isRead: true },
      ],
    });
  });

  it("gives the gap the movements leave between the two balances", () => {
    const closing = { date: "2026-03-31", amount: 14_000 };
    const data = filePreviewData(
      stagedFile(ROWS, { balances: { opening: OPENING, closing }, statementGap: 1_000 }),
      "en",
    );

    expect(data.gap).toBe(1_000);
  });

  it("cannot tell the gap of a file without balances", () => {
    const data = filePreviewData(stagedFile(ROWS), "en");

    expect(data).toMatchObject({ opening: null, closing: null, gap: null });
  });

  it("keeps the texts of a row that cannot be read", () => {
    const data = filePreviewData(
      stagedFile([
        { ...row(4, { date: "", label: "UNKNOWN", amount: "12.50" }), rawDate: "31/02/2026" },
        row(5, { label: "DATED", amount: "12,x" }),
      ]),
      "en",
    );

    expect(data.rows).toEqual([
      { line: 4, date: "31/02/2026", label: "UNKNOWN", amount: "12.50", isRead: false },
      { line: 5, date: "Mar 2, 2026", label: "DATED", amount: "12,x", isRead: false },
    ]);
  });

  it("has no period when no date can be read", () => {
    const data = filePreviewData(stagedFile([row(2, { date: "" })]), "en");

    expect(data.period).toBeNull();
    expect(data.rows[0]).toMatchObject({ date: "", isRead: false });
  });

  it("shows an expense written without a sign as money going out, like the review", () => {
    const expense = { ...row(2, { amount: "12.50" }), details: detailsFromSign(-1) };

    expect(filePreviewData(stagedFile([expense]), "en").rows[0]?.amount).toBe("−€12.50");
  });

  it("limits the rows but counts them all", () => {
    const rows = Array.from({ length: 201 }, (_, index) => row(index + 2, {}));
    const data = filePreviewData(stagedFile(rows), "en");

    expect(PREVIEW_ROW_COUNT).toBe(200);
    expect(data.rows).toHaveLength(200);
    expect(data.count).toBe(201);
  });
});
