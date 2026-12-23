import { balanceAboveTable, type BankBalance } from "../../domain/bank-balance";
import type { ColumnChoices } from "../../domain/import-columns";
import { DEFAULT_DELIMITER, parseCsvFile, type CsvMapping } from "../../domain/import-csv";
import { draftOfRow } from "../../domain/import-draft";
import type { TypeVocabulary } from "../../domain/import-guess";
import {
  stageCsvRows,
  stageMovementFile,
  typeRowsBySign,
  type StagedCategory,
  type TypedStagedRow,
} from "../../domain/import-staging";
import type { ImportFormat } from "../../ledger/imports";
import type { StagedColumns } from "./import-form-data";
import { readCsv, readOfx } from "./read-statement";

export type StagedStatement =
  | {
      status: "ready";
      format: ImportFormat;
      /** The CSV mapping that read the file; null for OFX. */
      mapping: CsvMapping | null;
      /** Null unless the layout of the CSV file was analyzed. */
      columns: StagedColumns | null;
      rows: TypedStagedRow[];
      /** The balance the bank writes above the table; null when there is none. */
      balance: BankBalance | null;
    }
  /** A CSV file whose columns neither the analysis nor the last import found. */
  | { status: "mappingNeeded" }
  /** The dates have no year, and neither the user nor the file name gives one. */
  | { status: "yearMissing" };

export interface StatementContext {
  fileName: string;
  accountId: number;
  currency: string;
  categories: readonly StagedCategory[];
  /** The words of a category that give the type. */
  vocabulary: TypeVocabulary;
  /** The columns the user assigned to the roles, over the detected ones. */
  columns?: ColumnChoices;
  /** The mapping the user set by hand, for a file whose columns the analysis cannot find. */
  mapping?: CsvMapping | null;
}

function stageOfx(text: string, currency: string): StagedStatement {
  const { rows } = readOfx(text, currency);
  return {
    status: "ready",
    format: "ofx",
    mapping: null,
    columns: null,
    balance: null,
    rows: typeRowsBySign(
      rows.map((row, index) => ({
        line: index + 1,
        rawDate: null,
        draft: draftOfRow(row, currency),
      })),
      currency,
    ),
  };
}

// For a file the analysis cannot read: the mapping set by hand, otherwise the
// one of the last import or the guess on the header row, so that a mapping
// fixed by hand is not lost. A mapping that reads no row is not the file's:
// the review would have nothing to fix it with, so the mapping is asked for.
function stageWithMapping(
  text: string,
  format: ImportFormat,
  { accountId, currency, mapping = null }: StatementContext,
): StagedStatement {
  const reading = readCsv(text, mapping, accountId, currency);
  if (reading.used === null || reading.rows.length === 0) {
    return { status: "mappingNeeded" };
  }
  return {
    status: "ready",
    format,
    mapping: reading.used,
    columns: null,
    balance: null,
    rows: typeRowsBySign(stageCsvRows(reading.table, reading.used, currency), currency),
  };
}

/**
 * A statement as typed rows to review. A CSV file is read by its own layout
 * (types, categories, payment modes); only when the analysis finds no columns
 * does the mapping set by hand, or else that of the last import, read it, and
 * then the sign decides the type.
 */
export function stageStatement(
  text: string,
  format: ImportFormat,
  context: StatementContext,
): StagedStatement {
  if (format === "ofx") return stageOfx(text, context.currency);

  // The table of a workbook or a PDF is written by us: a title full of commas must not hide it.
  const delimiter = format === "csv" ? undefined : DEFAULT_DELIMITER;
  const staged = stageMovementFile(
    text,
    {
      delimiter,
      currency: context.currency,
      source: context.fileName,
      columns: context.columns,
      vocabulary: context.vocabulary,
    },
    context.categories,
  );
  const { analysis } = staged.reading;
  if (analysis.mapping === null) return stageWithMapping(text, format, context);
  // Without a year every date is unreadable: say so rather than show no row.
  if (analysis.issues.some((issue) => issue.kind === "dateYearMissing")) {
    return { status: "yearMissing" };
  }
  const file = parseCsvFile(text, delimiter);
  return {
    status: "ready",
    format,
    balance:
      "table" in file
        ? balanceAboveTable(file.table.slice(0, analysis.headerIndex), context.currency)
        : null,
    // The columns of a PDF are ours, not the bank's: nothing to offer for the next file.
    mapping: format === "pdf" ? null : analysis.mapping,
    columns: {
      roles: {
        typeColumn: analysis.typeColumn,
        paymentModeColumn: analysis.paymentModeColumn,
        categoryColumn: analysis.categoryColumn,
        descriptionColumn: analysis.descriptionColumn,
      },
      available: analysis.roleColumns,
    },
    rows: staged.rows,
  };
}
