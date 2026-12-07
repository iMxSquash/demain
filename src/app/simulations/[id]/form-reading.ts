import { isCalendarDate } from "../../../domain/account";
import { addMonths } from "../../../domain/calendar-date";
import { parseUnsignedAmount, parseWholeNumber } from "../../../domain/amount-syntax";
import { MAX_LOAN_MONTHS, MAX_LOAN_PRINCIPAL } from "../../../domain/loan";
import { messageRef, type MessageRef } from "../../../domain/message";
import { MoneyParseError } from "../../../domain/money";
import { isTolerancePercentDraft, percentToBasisPoints } from "../../../domain/planned-item";
import type { AccountLookup, FieldRefusal, FormValues } from "./modification-registry";

// How the modification forms read their fields, shared by the server (the registry) and the
// browser (the regular payment of a loan, computed while typing), so that both apply one rule.
// Kept apart from the registry, which imports the field components.

/** The fields of a posted form, or of the values typed so far. */
export type FormFields = Pick<FormData, "get">;

/** The checkbox "The principal arrives on an account", as a native checkbox posts it. */
export const PRINCIPAL_ARRIVES = "on";
export const GOAL_MODES = ["monthly", "target"] as const;
export const INTEREST_FREQUENCIES = ["monthly", "yearly"] as const;
export const BUDGET_CHANGES = ["percent", "amount"] as const;
export const BUDGET_DIRECTIONS = ["lower", "raise"] as const;
/** D7, type 7: from -10000 to 100000 basis points, typed without a sign. */
export const MAX_LOWER_BP = 10_000;
export const MAX_RAISE_BP = 100_000;
const MAX_RAISE_PERCENT = 1_000;
const START_MONTHS_AHEAD = 24;

/** The browser rule of a raised budget, kept here so that its identity does not change. */
export function isRaisePercentDraft(text: string): boolean {
  return isTolerancePercentDraft(text, MAX_RAISE_PERCENT);
}

/** The months a budget change may start: the month of today, then the next 24 (DESIGN section 19). */
export function startMonths(today: string): string[] {
  const first = `${today.slice(0, 7)}-01`;
  return Array.from({ length: START_MONTHS_AHEAD + 1 }, (_, index) =>
    addMonths(first, index).slice(0, 7),
  );
}

/** The text fields of a form, by name. */
export function formValuesOf(formData: FormData): FormValues {
  return Object.fromEntries(
    [...formData].filter((entry): entry is [string, string] => typeof entry[1] === "string"),
  );
}

export function text(formData: FormFields, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

/** A positive integer id typed in a field, or null. */
export function idOf(value: string): number | null {
  return /^[1-9]\d{0,15}$/.test(value) && Number.isSafeInteger(Number(value))
    ? Number(value)
    : null;
}

export function activeAccount(
  formData: FormFields,
  name: string,
  accounts: readonly AccountLookup[],
): AccountLookup | undefined {
  const id = idOf(text(formData, name));
  return accounts.find((account) => account.id === id && !account.archived);
}

/** The date typed in a field, refused unless after today (D7). */
export function dateAfterToday(
  formData: FormFields,
  name: string,
  today: string,
): string | FieldRefusal {
  const date = text(formData, name);
  return isCalendarDate(date) && date > today
    ? date
    : { ok: false, field: name, ref: messageRef("modificationDateNotAfterToday") };
}

/**
 * An amount field, without a sign, in minor units of the currency, refused unless above zero, or
 * unless zero or more with `allowZero`.
 */
export function amountField(
  formData: FormFields,
  name: string,
  currency: string,
  { allowZero = false } = {},
): number | FieldRefusal {
  const refused = (ref: MessageRef): FieldRefusal => ({ ok: false, field: name, ref });
  try {
    const amount = parseUnsignedAmount(text(formData, name), currency);
    return amount > 0 || allowZero ? amount : refused(messageRef("modificationAmountPositive"));
  } catch (error) {
    if (error instanceof MoneyParseError) return refused(error.ref);
    throw error;
  }
}

/** The first active savings account other than `sourceId`, or "" when there is none. */
export function firstSavingsAccount(accounts: readonly AccountLookup[], sourceId: string): string {
  const found = accounts.find(
    (account) => account.kind === "savings" && !account.archived && String(account.id) !== sourceId,
  );
  return found === undefined ? "" : String(found.id);
}

export interface LoanTerms {
  ok: true;
  paymentAccount: AccountLookup;
  principal: number;
  months: number;
  annualRateBp: number;
  receivedOn: string;
}

/** What the regular payment needs, in the order of the form (D7, type 3). */
export function readLoanTerms(
  formData: FormFields,
  accounts: readonly AccountLookup[],
  today: string,
): LoanTerms | FieldRefusal {
  const paymentAccount = activeAccount(formData, "accountId", accounts);
  if (paymentAccount === undefined)
    return { ok: false, field: "accountId", ref: messageRef("modificationAccountRequired") };
  const principal = amountField(formData, "principal", paymentAccount.currency);
  if (typeof principal !== "number") return principal;
  // Above it, the schedule would leave the safe integer range.
  if (principal > MAX_LOAN_PRINCIPAL)
    return {
      ok: false,
      field: "principal",
      ref: messageRef("amountTooLarge", { text: text(formData, "principal") }),
    };
  const months = parseWholeNumber(text(formData, "months"));
  if (months === null || months < 1 || months > MAX_LOAN_MONTHS)
    return { ok: false, field: "months", ref: messageRef("modificationLoanMonthsInvalid") };
  const annualRateBp = percentToBasisPoints(text(formData, "annualRate"));
  if (annualRateBp === null)
    return { ok: false, field: "annualRate", ref: messageRef("modificationRateInvalid") };
  const receivedOn = dateAfterToday(formData, "receivedOn", today);
  if (typeof receivedOn !== "string") return receivedOn;
  return { ok: true, paymentAccount, principal, months, annualRateBp, receivedOn };
}
