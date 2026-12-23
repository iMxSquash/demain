import { readImportDraft, type RowDetails } from "../../domain/import-draft";
import { normalizeLabel } from "../../domain/import-row";
import type { ReviewFile, ReviewRow } from "./review-state";

/** A choice as an option value holds it: "" to decide later, "category:3" or "savings:2". */
export type LabelChoice = "" | `category:${number}` | `savings:${number}`;

export const LATER: LabelChoice = "";
/** The rows of the group do not agree: they were changed one by one. */
export const MIXED = "mixed";

export interface LabelGroup {
  /** Direction and normalized label: a refund is not classified with the purchases. */
  key: string;
  /** As the first row writes it. */
  label: string;
  isOutgoing: boolean;
  /** Signed sum, in minor units. */
  total: number;
  /** Where the rows are: file, then row. */
  rows: { file: number; row: number }[];
  choice: LabelChoice | typeof MIXED;
}

function choiceOf(
  { type, categoryId, savingsAccountId }: RowDetails,
  defaultSavings: number | null,
) {
  if (type !== "savings") return categoryId === null ? LATER : (`category:${categoryId}` as const);
  const accountId = savingsAccountId ?? defaultSavings;
  return accountId === null ? LATER : (`savings:${accountId}` as const);
}

// A duplicate is not imported, and a row that cannot be read is fixed by hand first.
function amountToGroup(row: ReviewRow, currency: string): number | null {
  if (row.isDuplicate) return null;
  const reading = readImportDraft(row.draft, currency);
  return reading.ok ? reading.row.amount : null;
}

/**
 * The rows still to import gathered by label over every file, the largest sums first: one choice
 * then classifies all the movements of a merchant or of a person.
 */
export function groupByLabel(
  files: readonly ReviewFile[],
  defaultSavingsAccountId: number | null,
): LabelGroup[] {
  const groups = new Map<string, LabelGroup>();
  files.forEach((file, fileIndex) => {
    if (file.phase !== "reviewing") return;
    file.rows.forEach((row, rowIndex) => {
      const amount = amountToGroup(row, file.currency);
      if (amount === null) return;
      const isOutgoing = amount < 0;
      const key = `${isOutgoing ? "out" : "in"}|${normalizeLabel(row.draft.label)}`;
      const choice = choiceOf(row.details, defaultSavingsAccountId);
      const group = groups.get(key);
      if (group === undefined) {
        groups.set(key, {
          key,
          label: row.draft.label.trim(),
          isOutgoing,
          total: amount,
          rows: [{ file: fileIndex, row: rowIndex }],
          choice,
        });
        return;
      }
      group.total += amount;
      group.rows.push({ file: fileIndex, row: rowIndex });
      if (group.choice !== choice) group.choice = MIXED;
    });
  });
  return [...groups.values()].sort((a, b) => Math.abs(b.total) - Math.abs(a.total));
}

/** Whether the group still waits for a choice. */
export function isUndecided({ choice }: LabelGroup): boolean {
  return choice === LATER || choice === MIXED;
}

/** What a choice changes on each row of a group; null for a value that is no choice. */
export function detailsOfChoice(value: string, isOutgoing: boolean): Partial<RowDetails> | null {
  const type = isOutgoing ? "expense" : "income";
  if (value === LATER) return { type, categoryId: null };
  const [, kind, id] = /^(category|savings):(\d+)$/.exec(value) ?? [];
  if (kind === undefined) return null;
  return kind === "category"
    ? { type, categoryId: Number(id) }
    : { type: "savings", savingsAccountId: Number(id) };
}
