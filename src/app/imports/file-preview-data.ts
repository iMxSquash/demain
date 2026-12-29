import { isCalendarDate } from "../../domain/account";
import type { BankBalance } from "../../domain/bank-balance";
import { amountTextForType, readImportDraft } from "../../domain/import-draft";
import { firstMovementDate, lastMovementDate } from "../../domain/import-savings";
import { formatDisplayAmount } from "../../domain/money";
import { formatCalendarDate } from "../../i18n/dates";
import type { StagedFile } from "./import-form-data";

export const PREVIEW_ROW_COUNT = 200;

export interface FilePreviewData {
  count: number;
  /** Null when no row has a readable date. */
  period: { from: string; to: string } | null;
  opening: BankBalance | null;
  closing: BankBalance | null;
  /** Null when it cannot be told, zero when the statement is complete. */
  gap: number | null;
  /** The first PREVIEW_ROW_COUNT rows; the texts of the file when a row cannot be read. */
  rows: { line: number; date: string; label: string; amount: string; isRead: boolean }[];
}

/** What a chosen file holds, before its review. An amount reads as in the review: its type gives the sign. */
export function filePreviewData(file: StagedFile, locale: string): FilePreviewData {
  const { currency } = file;
  const dates = file.rows.map(({ draft }) => draft.date);
  const from = firstMovementDate(dates);
  const to = lastMovementDate(dates);

  return {
    count: file.rows.length,
    period:
      from === null || to === null
        ? null
        : { from: formatCalendarDate(from, locale), to: formatCalendarDate(to, locale) },
    ...file.balances,
    gap: file.statementGap,
    rows: file.rows.slice(0, PREVIEW_ROW_COUNT).map(({ line, rawDate, draft, details }) => {
      const amount = amountTextForType(draft.amount, details.type, currency);
      const reading = readImportDraft({ ...draft, amount }, currency);
      if (!reading.ok) {
        const date = isCalendarDate(draft.date)
          ? formatCalendarDate(draft.date, locale)
          : (rawDate ?? draft.date);
        return { line, date, label: draft.label, amount: draft.amount, isRead: false };
      }
      const { row } = reading;
      return {
        line,
        date: formatCalendarDate(row.date, locale),
        label: row.label,
        amount: formatDisplayAmount(row.amount, currency, locale, "exceptZero"),
        isRead: true,
      };
    }),
  };
}
