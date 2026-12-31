/**
 * Finds the movements in the texts of a PDF bank statement. A PDF has no table, only texts placed
 * on a page: the header row (date, debit, credit) gives the columns, and each amount belongs to the
 * column it is printed under. Pure functions: no database, no clock, no PDF library.
 */

import { foldAccents } from "./fold-accents";
import { parseDateOfAnyFormat, suggestMappingColumns } from "./import-csv";
import { importParseError } from "./import-row";

/** A horizontal text of a page, in points from the bottom left corner. */
export interface PdfText {
  text: string;
  x: number;
  right: number;
  y: number;
  size: number;
}

export interface StatementRow {
  date: string;
  label: string;
  debit: string;
  credit: string;
}

export interface StatementBalance {
  /** As the statement writes it. */
  date: string;
  /** Negative for a balance in the debit column. */
  amount: string;
}

export interface PdfStatement {
  /** The lines printed above the table, on its page and the ones before. */
  heading: string[];
  rows: StatementRow[];
  /** What the statement starts from and ends on; null when it does not say. */
  opening: StatementBalance | null;
  closing: StatementBalance | null;
}

/** Texts whose baselines are closer than this are on the same line. */
const SAME_LINE_POINTS = 2;
/** How far the lines of one label may start from each other. */
const SAME_COLUMN_POINTS = 4;
/** Lines of one label are closer than this many times the text size; further apart, it is something else. */
const LINE_SPACING = 1.5;

const AMOUNT = /^[+-]?\s*\d[\d.,\s]*[.,]\d{2}$/;
/** The name of a balance on a line that starts with its date, as a movement does. */
const BALANCE_NAME =
  /^(?:(?:ancien|nouveau|opening|closing|previous) )?(?:solde|balance)(?: (?:precedent|anterieur|initial|final|crediteur|debiteur|reporte|au|brought|carried|forward)\b.*)?$/;
const DATE_IN_TEXT = /\d{2}[/.-]\d{2}[/.-]\d{4}/;

type Line = PdfText[];

interface Columns {
  /** Where the amounts start; an amount ends under its own header, which is the last one it reaches. */
  debit: number;
  credit: number;
  /** Where the next column starts, as a running balance: its amounts are not movements. */
  end: number;
}

function toLines(page: readonly PdfText[]): Line[] {
  const lines: Line[] = [];
  const texts = page.filter(({ text }) => text.trim() !== "").sort((a, b) => b.y - a.y);
  for (const text of texts) {
    const line = lines.at(-1);
    if (line?.[0] !== undefined && line[0].y - text.y < SAME_LINE_POINTS) line.push(text);
    else lines.push([text]);
  }
  return lines.map((line) => line.sort((a, b) => a.x - b.x));
}

function findColumns(line: Line): Columns | null {
  const { dateColumn, amount } = suggestMappingColumns(line.map(({ text }) => text));
  if (dateColumn === null || amount?.kind !== "split") return null;
  const debit = line[amount.debitColumn]?.x;
  const credit = line[amount.creditColumn]?.x;
  if (debit === undefined || credit === undefined || debit >= credit) return null;
  return { debit, credit, end: line.find(({ x }) => x > credit)?.x ?? Infinity };
}

const isDate = (text: string): boolean => parseDateOfAnyFormat(text) !== null;

const joinTexts = (texts: readonly PdfText[]): string =>
  texts.map(({ text }) => text.trim()).join(" ");

/** The amount of a line and its column; null for a line without one. */
function findAmount(line: Line, columns: Columns): { text: PdfText; isDebit: boolean } | null {
  const text = line.findLast(
    ({ text: written, right }) =>
      right > columns.debit && right <= columns.end && AMOUNT.test(written.trim()),
  );
  return text === undefined ? null : { text, isDebit: text.right < columns.credit };
}

function readBalance(line: Line, columns: Columns): StatementBalance | null {
  const label = joinTexts(line);
  const date = DATE_IN_TEXT.exec(label)?.[0];
  const amount = findAmount(line, columns);
  if (date === undefined || amount === null || !/\b(solde|balance)\b/.test(foldAccents(label))) {
    return null;
  }
  const unsigned = amount.text.text.trim().replace(/^\+\s*/, "");
  return { date, amount: amount.isDebit && !unsigned.startsWith("-") ? `-${unsigned}` : unsigned };
}

/** The movement a line starts: a date first, an amount under a column. Null for a dated balance. */
function readRow(line: Line, columns: Columns): { row: StatementRow; labelX: number } | null {
  if (!isDate(line[0]?.text.trim() ?? "")) return null;
  const amount = findAmount(line, columns);
  // Dates come first (booking, value), then the label.
  const label = line.slice(line.findIndex(({ text }) => !isDate(text.trim())));
  // The amounts of the columns that are not read are no part of the label either.
  const labelTexts = label.filter(
    ({ text, right }) => !(right > columns.debit && AMOUNT.test(text.trim())),
  );
  if (BALANCE_NAME.test(foldAccents(joinTexts(labelTexts)))) return null;
  return {
    row: {
      date: line[0]?.text.trim() ?? "",
      label: joinTexts(labelTexts),
      debit: amount?.isDebit === true ? amount.text.text.trim() : "",
      credit: amount?.isDebit === false ? amount.text.text.trim() : "",
    },
    labelX: labelTexts[0]?.x ?? 0,
  };
}

/** Reads every page of a statement. A movement without a readable amount is kept, for the user to fix. */
export function readStatementPages(pages: readonly (readonly PdfText[])[]): PdfStatement {
  const statement: PdfStatement = { heading: [], rows: [], opening: null, closing: null };
  let columns: Columns | null = null;
  let labelX: number | null = null;
  for (const page of pages) {
    // The label a next line may continue; a page, a balance or a gap ends it.
    let open: { row: StatementRow; labelX: number; y: number } | null = null;
    for (const line of toLines(page)) {
      const [first] = line;
      const header = findColumns(line);
      if (header !== null) columns = header;
      else if (columns === null) statement.heading.push(joinTexts(line));
      if (header !== null || columns === null || first === undefined) continue;

      const started = readRow(line, columns);
      if (started !== null) {
        const isAmountRead = started.row.debit !== "" || started.row.credit !== "";
        if (isAmountRead) labelX ??= started.labelX;
        // The date of a page footer, not a movement whose amount cannot be read.
        else if (labelX !== null && Math.abs(started.labelX - labelX) >= SAME_COLUMN_POINTS) {
          open = null;
          continue;
        }
        statement.rows.push(started.row);
        open = { ...started, y: first.y };
        continue;
      }
      const isContinuation: boolean =
        open !== null &&
        findAmount(line, columns) === null &&
        Math.abs(first.x - open.labelX) < SAME_COLUMN_POINTS &&
        open.y - first.y < first.size * LINE_SPACING;
      if (open !== null && isContinuation) {
        open.row.label += ` ${joinTexts(line)}`;
        open.y = first.y;
        continue;
      }
      open = null;
      const balance = readBalance(line, columns);
      if (balance === null) continue;
      if (statement.rows.length === 0) statement.opening ??= balance;
      else statement.closing = balance;
    }
  }
  if (columns === null || statement.rows.length === 0) {
    throw importParseError("The PDF holds no table of movements", "importPdfNoTable");
  }
  return statement;
}
