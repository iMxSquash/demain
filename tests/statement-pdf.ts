/**
 * The bytes of a one-page PDF statement: the title and the account number above the table, as a
 * bank prints them. For unit tests and Playwright (`setInputFiles` with a `buffer`). Every value
 * given to it must be invented.
 */

interface PrintedStatement {
  title: string;
  /** As the bank prints it, with its spaces. */
  number: string;
  opening: PrintedBalance;
  closing: PrintedBalance;
  /** An amount has a decimal comma and no sign: its column gives it. */
  rows: readonly { date: string; label: string; debit?: string; credit?: string }[];
}

interface PrintedBalance {
  /** DD/MM/YYYY, like the date of a row. */
  date: string;
  amount: string;
}

const SIZE = 8;
/** Every character of Courier is 0.6 em wide, so an amount can be aligned on the right. */
const CHARACTER_WIDTH = SIZE * 0.6;
const DEBIT_RIGHT = 476;
const CREDIT_RIGHT = 559;

const at = (x: number, y: number, text: string): string =>
  `BT /F1 ${SIZE} Tf ${x} ${y} Td (${text.replace(/[\\()]/g, "\\$&")}) Tj ET`;

const endingAt = (right: number, y: number, text: string): string =>
  at(right - text.length * CHARACTER_WIDTH, y, text);

export function statementPdf({ title, number, opening, closing, rows }: PrintedStatement): Buffer {
  const lastY = 416 - 14 * rows.length;
  const content = [
    at(380, 780, title),
    at(380, 765, `n° ${number}`),
    at(40, 440, "Date"),
    at(124, 440, "Libellé"),
    at(431, 440, "Débit"),
    at(511, 440, "Crédit"),
    at(124, 428, `SOLDE PRÉCÉDENT AU ${opening.date}`),
    endingAt(CREDIT_RIGHT, 428, opening.amount),
    ...rows.flatMap(({ date, label, debit = "", credit = "" }, index) => {
      const y = 416 - 14 * index;
      return [
        at(31, y, date),
        at(124, y, label),
        endingAt(DEBIT_RIGHT, y, debit),
        endingAt(CREDIT_RIGHT, y, credit),
      ];
    }),
    at(124, lastY - 14, `NOUVEAU SOLDE AU ${closing.date}`),
    endingAt(CREDIT_RIGHT, lastY - 14, closing.amount),
  ].join("\n");

  // The cross-reference table is left out: the reader rebuilds it.
  return Buffer.from(
    [
      "%PDF-1.7",
      "1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj",
      "2 0 obj << /Type /Pages /Count 1 /Kids [3 0 R] >> endobj",
      "3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj",
      `4 0 obj << /Length ${content.length} >> stream\n${content}\nendstream endobj`,
      "5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >> endobj",
      "trailer << /Root 1 0 R >>",
      "%%EOF",
    ].join("\n"),
    "latin1",
  );
}
