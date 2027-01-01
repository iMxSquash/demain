import { decodeImportFile } from "../../domain/decode-import-file";
import { findHeaderIndex } from "../../domain/import-blocks";
import {
  DEFAULT_DELIMITER,
  formatCsv,
  parseCsvFile,
  type CsvDelimiter,
} from "../../domain/import-csv";
import { looksLikeOfx } from "../../domain/import-ofx";
import { readStatementPages, type PdfStatement } from "../../domain/import-pdf";
import { importParseError } from "../../domain/import-row";
import { looksLikeXls, readXls } from "../../domain/import-xls";
import type { FileFormat } from "../../ledger/imports";
import { readPdfTexts } from "./read-pdf";

export interface ImportFileText {
  format: FileFormat;
  /** The file as text: an OFX statement, or a CSV whatever the table came from. */
  text: string;
  /** What a PDF statement says it starts from and ends on. */
  balances: Pick<PdfStatement, "opening" | "closing"> | null;
  /** The lines a PDF prints above its table; empty for the other formats, whose text holds them. */
  heading: string[];
}

const PDF_HEADER = ["Date", "Libellé", "Débit", "Crédit"];

const startsWith = (bytes: Uint8Array, text: string): boolean =>
  new TextDecoder("latin1").decode(bytes.subarray(0, text.length)) === text;

/**
 * Reads a file by its content, never by its name. A PDF and a workbook become the CSV text of their
 * table, so that one reader finds the columns, the types and the duplicates of every format.
 */
export async function readImportFile(buffer: ArrayBuffer): Promise<ImportFileText> {
  const bytes = new Uint8Array(buffer);
  if (startsWith(bytes, "%PDF-")) {
    const { heading, rows, opening, closing } = readStatementPages(await readPdfTexts(bytes));
    const table = rows.map(({ date, label, debit, credit }) => [date, label, debit, credit]);
    return {
      format: "pdf",
      text: formatCsv([PDF_HEADER, ...table]),
      balances: { opening, closing },
      heading,
    };
  }
  if (looksLikeXls(bytes)) {
    return { format: "xls", text: formatCsv(readXls(bytes)), balances: null, heading: [] };
  }
  // A zip archive: an .xlsx workbook, or something no bank exports.
  if (startsWith(bytes, "PK")) {
    throw importParseError("The file is a zip archive", "importXlsxUnsupported");
  }
  const text = decodeImportFile(buffer);
  return { format: looksLikeOfx(text) ? "ofx" : "csv", text, balances: null, heading: [] };
}

/**
 * The delimiter of the text of a file; undefined when it is the bank's, to detect. The table of a
 * workbook or a PDF is written by us: a title full of commas must not hide it.
 */
export function knownDelimiter(format: FileFormat): CsvDelimiter | undefined {
  return format === "csv" ? undefined : DEFAULT_DELIMITER;
}

/** The rows a CSV or a workbook holds above its table; none for a file without a header row. */
export function rowsAboveTable(text: string, format: FileFormat): string[][] {
  const file = parseCsvFile(text, knownDelimiter(format));
  return "table" in file ? file.table.slice(0, findHeaderIndex(file.table)) : [];
}
