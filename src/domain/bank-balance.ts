/**
 * The balances a bank writes in a statement, beside its movements: they tell whether the file was
 * read whole and whether the account agrees with the bank. Pure functions: no database, no clock.
 */

import { CSV_DATE_FORMATS, parseDate } from "./import-csv";
import { MoneyParseError, parseAmount } from "./money";

export interface BankBalance {
  /** YYYY-MM-DD, end of that day. */
  date: string;
  /** Signed, in minor units. */
  amount: number;
}

/** What a statement says it starts from and ends on; null when it does not say. */
export interface StatementBalances {
  opening: BankBalance | null;
  closing: BankBalance | null;
}

export const NO_BALANCES: StatementBalances = { opening: null, closing: null };

// Day first: the only order among the banks whose statements carry a balance here.
function readDate(text: string): string | null {
  for (const format of CSV_DATE_FORMATS) {
    const date = parseDate(text.trim(), format);
    if (date !== null) return date;
  }
  return null;
}

/** A balance as the bank writes it; null when its date or its amount cannot be read. */
export function readBankBalance(
  balance: { date: string; amount: string } | null,
  currency: string,
): BankBalance | null {
  if (balance === null) return null;
  const date = readDate(balance.date);
  if (date === null) return null;
  try {
    return { date, amount: parseAmount(balance.amount, currency) };
  } catch (error) {
    if (error instanceof MoneyParseError) return null;
    throw error;
  }
}

const WRITTEN_AMOUNT = /^([+-]?\d[\d\s.,]*?)(?: ([A-Z]{3}))?$/;
const HAS_DECIMALS = /[.,]\d{1,2}$/;

/**
 * The balance some banks write above the table of a CSV or Excel export: a date and, right after
 * it, an amount. The last such pair wins. Null for a balance in another currency.
 */
export function balanceAboveTable(
  rowsAbove: readonly (readonly string[])[],
  currency: string,
): BankBalance | null {
  let found: BankBalance | null = null;
  for (const cells of rowsAbove) {
    cells.forEach((cell, index) => {
      const [, amount, code] = WRITTEN_AMOUNT.exec((cells[index + 1] ?? "").trim()) ?? [];
      if (amount === undefined || (code !== undefined && code !== currency)) return;
      // A bare integer beside a date is as likely the number of rows.
      if (code === undefined && !HAS_DECIMALS.test(amount)) return;
      found = readBankBalance({ date: cell, amount }, currency) ?? found;
    });
  }
  return found;
}

/**
 * What the movements read leave unexplained between the two balances of a statement: zero when
 * every movement was read. Null when a balance is missing.
 */
export function statementGap(
  { opening, closing }: StatementBalances,
  movements: readonly number[],
): number | null {
  if (opening === null || closing === null) return null;
  return movements.reduce((gap, amount) => gap - amount, closing.amount - opening.amount);
}
