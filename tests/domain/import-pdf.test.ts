import { describe, expect, it } from "vitest";

import { readStatementPages, type PdfText } from "../../src/domain/import-pdf";
import { ImportParseError } from "../../src/domain/import-row";

/** A text of 8 pt whose width is about what a statement prints. */
function at(x: number, y: number, text: string): PdfText {
  return { text, x, right: x + text.length * 4, y, size: 8 };
}

function endingAt(right: number, y: number, text: string): PdfText {
  return { text, x: right - text.length * 4, right, y, size: 8 };
}

const HEADER = [
  at(40, 440, "Date"),
  at(82, 440, "Valeur"),
  at(211, 440, "Nature de l'opération"),
  at(431, 440, "Débit"),
  at(511, 440, "Crédit"),
];

describe("readStatementPages", () => {
  it("tells a debit from a credit by the column the amount is under", () => {
    const { rows } = readStatementPages([
      [
        ...HEADER,
        at(31, 416, "13/06/2026"),
        at(77, 416, "13/06/2026"),
        at(124, 416, "GREEN GROCER"),
        endingAt(476, 416, "18,40"),
        at(31, 402, "14/06/2026"),
        at(77, 402, "14/06/2026"),
        at(124, 402, "ACME CORP"),
        endingAt(559, 402, "1.300,00"),
      ],
    ]);

    expect(rows).toEqual([
      { date: "13/06/2026", label: "GREEN GROCER", debit: "18,40", credit: "" },
      { date: "14/06/2026", label: "ACME CORP", debit: "", credit: "1.300,00" },
    ]);
  });

  it("adds the lines under a movement to its label, and not what follows the table", () => {
    const { rows } = readStatementPages([
      [
        ...HEADER,
        at(31, 416, "13/06/2026"),
        at(77, 416, "13/06/2026"),
        at(124, 416, "VIR PERM"),
        endingAt(476, 416, "90,00"),
        at(124, 407, "POUR: JANE DOE"),
        at(124, 398, "MOTIF: rent"),
        at(124, 300, "Example Bank, a company"),
      ],
    ]);

    expect(rows.map((row) => row.label)).toEqual(["VIR PERM POUR: JANE DOE MOTIF: rent"]);
  });

  it("reads the balances the statement starts from and ends on, a debit one as negative", () => {
    const { opening, closing } = readStatementPages([
      [
        ...HEADER,
        at(262, 428, "SOLDE PRÉCÉDENT AU 11/06/2026"),
        endingAt(476, 428, "12,00"),
        at(31, 416, "13/06/2026"),
        at(77, 416, "13/06/2026"),
        at(124, 416, "ACME CORP"),
        endingAt(559, 416, "1.300,00"),
        at(262, 402, "*** SOLDE AU 30/06/2026 + 1.288,00 ***"),
        at(262, 380, "NOUVEAU SOLDE AU 10/07/2026"),
        endingAt(559, 380, "+ 1.288,00"),
      ],
    ]);

    expect(opening).toEqual({ date: "11/06/2026", amount: "-12,00" });
    expect(closing).toEqual({ date: "10/07/2026", amount: "1.288,00" });
  });

  it("leaves out the running balance printed after the credit column", () => {
    const { rows } = readStatementPages([
      [
        ...HEADER,
        at(600, 440, "Solde"),
        at(31, 416, "13/06/2026"),
        at(124, 416, "GREEN GROCER"),
        endingAt(476, 416, "18,40"),
        endingAt(640, 416, "1.977,47"),
      ],
    ]);

    expect(rows).toEqual([
      { date: "13/06/2026", label: "GREEN GROCER", debit: "18,40", credit: "" },
    ]);
  });

  it("reads a balance whose line starts with its date, not a payment that names one", () => {
    const { rows, opening, closing } = readStatementPages([
      [
        ...HEADER,
        at(31, 428, "01/06/2026"),
        at(124, 428, "SOLDE PRÉCÉDENT"),
        endingAt(559, 428, "2.000,00"),
        at(31, 416, "13/06/2026"),
        at(124, 416, "SOLDE DE TOUT COMPTE ACME CORP"),
        endingAt(559, 416, "1.300,00"),
        at(31, 402, "30/06/2026"),
        at(124, 402, "Nouveau solde créditeur"),
        endingAt(559, 402, "3.300,00"),
      ],
    ]);

    expect(rows.map(({ label }) => label)).toEqual(["SOLDE DE TOUT COMPTE ACME CORP"]);
    expect(opening).toEqual({ date: "01/06/2026", amount: "2.000,00" });
    expect(closing).toEqual({ date: "30/06/2026", amount: "3.300,00" });
  });

  it("gives the lines printed above the table, and nothing from it or the pages after", () => {
    const { heading, rows } = readStatementPages([
      [at(40, 800, "Example Bank"), at(40, 780, "Summary of the year")],
      [
        at(425, 800, "LIVRET A - en euros"),
        at(418, 765, "n° 12345 67890"),
        at(500, 765, "00011122233 10"),
        ...HEADER,
        at(262, 428, "SOLDE PRÉCÉDENT AU 11/06/2026"),
        endingAt(559, 428, "12,00"),
        at(31, 416, "13/06/2026"),
        at(124, 416, "ACME CORP"),
        endingAt(559, 416, "1.300,00"),
      ],
      [at(425, 800, "LIVRET B"), ...HEADER],
    ]);

    expect(heading).toEqual([
      "Example Bank",
      "Summary of the year",
      "LIVRET A - en euros",
      "n° 12345 67890 00011122233 10",
    ]);
    expect(rows).toHaveLength(1);
  });

  it("leaves out a dated footer, and keeps a movement whose amount cannot be read", () => {
    const { rows } = readStatementPages([
      [
        ...HEADER,
        at(31, 416, "13/06/2026"),
        at(124, 416, "GREEN GROCER"),
        endingAt(476, 416, "18,40"),
        at(31, 402, "14/06/2026"),
        at(124, 402, "BOOKSHOP"),
        at(31, 40, "30/06/2026"),
        at(300, 40, "Page 1/2"),
      ],
    ]);

    expect(rows.map(({ label, debit }) => [label, debit])).toEqual([
      ["GREEN GROCER", "18,40"],
      ["BOOKSHOP", ""],
    ]);
  });

  it("refuses a document that holds no table of movements", () => {
    expect(() => readStatementPages([[at(60, 700, "Relevé de frais")]])).toThrow(ImportParseError);
  });
});
