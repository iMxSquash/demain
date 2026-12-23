import { formatCsv } from "../../domain/import-csv";
import { looksLikeOfx } from "../../domain/import-ofx";
import { readStatementPages, type StatementBalance } from "../../domain/import-pdf";
import { importParseError } from "../../domain/import-row";
import { looksLikeXls, readXls } from "../../domain/import-xls";
import type { ImportFormat } from "../../ledger/imports";
import { decodeImportFile } from "./import-form-data";
import { readPdfTexts } from "./read-pdf";

export interface ImportFileText {
  format: ImportFormat;
  /** The file as text: an OFX statement, or a CSV whatever the table came from. */
  text: string;
  /** What a PDF statement says it starts from and ends on. */
  balances: { opening: StatementBalance | null; closing: StatementBalance | null } | null;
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
    const { rows, opening, closing } = readStatementPages(await readPdfTexts(bytes));
    const table = rows.map(({ date, label, debit, credit }) => [date, label, debit, credit]);
    return {
      format: "pdf",
      text: formatCsv([PDF_HEADER, ...table]),
      balances: { opening, closing },
    };
  }
  if (looksLikeXls(bytes)) {
    return { format: "xls", text: formatCsv(readXls(bytes)), balances: null };
  }
  // A zip archive: an .xlsx workbook, or something no bank exports.
  if (startsWith(bytes, "PK")) {
    throw importParseError("The file is a zip archive", "importXlsxUnsupported");
  }
  const text = decodeImportFile(buffer);
  return { format: looksLikeOfx(text) ? "ofx" : "csv", text, balances: null };
}
