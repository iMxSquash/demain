import { categoryColorOf, type CategoryColor } from "../../domain/category";
import type { Account } from "../../ledger/accounts";
import type { Category } from "../../ledger/categories";
import type { ListedTransaction, TransactionCursor } from "../../ledger/transactions";
import type { Found } from "../search/found";

/** What one load adds to the list (DESIGN.md section 27, "Loading more transactions"). */
export const TRANSACTION_BATCH = 50;

/** One row of the list, with nothing the browser does not draw. */
export interface TransactionRow extends Pick<
  ListedTransaction,
  "id" | "date" | "label" | "kind" | "amount" | "paymentMode"
> {
  currency: string;
  accountName: string;
  /** The account a transfer goes to. */
  targetName: string | null;
  category: { name: string; color: CategoryColor } | null;
  /** An archived account keeps its history untouched: the row has no action. */
  isArchived: boolean;
}

export interface TransactionPage {
  rows: TransactionRow[];
  hasMore: boolean;
  /** Of the whole list, not of this stretch. */
  found: Found | null;
}

/** The `?count=` of the address: whole batches, the first one for anything else. */
export function parseShownCount(raw: string | string[] | undefined): number {
  const count = typeof raw === "string" && /^\d{1,6}$/.test(raw) ? Number(raw) : 0;
  return Math.max(1, Math.ceil(count / TRANSACTION_BATCH)) * TRANSACTION_BATCH;
}

export function toTransactionRows(
  transactions: readonly ListedTransaction[],
  accounts: readonly Account[],
  categories: readonly Category[],
): TransactionRow[] {
  const accountById = new Map(accounts.map((account) => [account.id, account]));
  const categoryById = new Map(categories.map((category) => [category.id, category]));

  return transactions.map((row) => {
    const account = accountById.get(row.accountId);
    if (account === undefined) {
      throw new Error(`Transaction ${row.id} points to unknown account ${row.accountId}`);
    }
    const target =
      row.counterpartAccountId === null ? undefined : accountById.get(row.counterpartAccountId);
    const category = row.categoryId === null ? undefined : categoryById.get(row.categoryId);
    return {
      id: row.id,
      date: row.date,
      label: row.label,
      kind: row.kind,
      amount: row.amount,
      paymentMode: row.paymentMode,
      currency: account.currency,
      accountName: account.name,
      targetName: target?.name ?? null,
      category:
        category === undefined
          ? null
          : { name: category.name, color: categoryColorOf(category.color) },
      isArchived: account.archived || target?.archived === true,
    };
  });
}

/** The rows of each day, in the order of the list. */
export function groupByDay(
  rows: readonly TransactionRow[],
): { date: string; rows: TransactionRow[] }[] {
  const days: { date: string; rows: TransactionRow[] }[] = [];
  for (const row of rows) {
    const day = days.at(-1);
    if (day?.date === row.date) day.rows.push(row);
    else days.push({ date: row.date, rows: [row] });
  }
  return days;
}

/** What a search reads: the words the row shows. */
export const searchedTextOf = ({ label, category, accountName, targetName }: TransactionRow) =>
  [label, category?.name, accountName, targetName].filter(Boolean).join(" ");

/** The rows that follow a cursor, in the order of the list. */
export const rowsAfter = (
  rows: readonly TransactionRow[],
  { date, id }: TransactionCursor,
): TransactionRow[] => rows.filter((row) => row.date < date || (row.date === date && row.id < id));

/** Where the next batch starts. */
export function cursorOf(rows: readonly TransactionRow[]): TransactionCursor | null {
  const last = rows.at(-1);
  return last === undefined ? null : { date: last.date, id: last.id };
}
