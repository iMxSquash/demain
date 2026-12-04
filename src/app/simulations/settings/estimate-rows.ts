import { parseUnsignedAmount } from "../../../domain/amount-syntax";
import type { Translate } from "../../../domain/message";
import { formatAmount, formatEditableAmount, MoneyParseError } from "../../../domain/money";
import type { EstimateOverride, EstimationWindow } from "../../../domain/variable-estimate";
import { formatCalendarDate } from "../../../i18n/dates";
import type { EstimateRow } from "../data";

type LineIdentity = Pick<EstimateRow, "accountId" | "categoryId">;

/** "3-12" for account 3, category 12; "3-none" for its uncategorized spending. */
export function lineKey({ accountId, categoryId }: LineIdentity): string {
  return `${accountId}-${categoryId ?? "none"}`;
}

const LINE_KEY = /^(\d+)-(\d+|none)$/;

/** The line a posted key names, or null when the text is not a key. */
export function parseLineKey(text: string): LineIdentity | null {
  const match = LINE_KEY.exec(text);
  if (match === null) return null;
  const accountId = Number(match[1]);
  const categoryId = match[2] === "none" ? null : Number(match[2]);
  if (
    !Number.isSafeInteger(accountId) ||
    (categoryId !== null && !Number.isSafeInteger(categoryId))
  )
    return null;
  return { accountId, categoryId };
}

/** The name of the override field of a line, one per line in the single form of the page. */
export function overrideFieldName(line: LineIdentity): string {
  return `override-${lineKey(line)}`;
}

/** The keys of `simulations.settings` that a row reads. */
type RowTranslate = (
  key:
    | "monthsUsed"
    | "monthsUsedSince"
    | "noMonth"
    | "notEnoughHistory"
    | "noEstimate"
    | "uncategorized",
  values?: Record<string, string | number>,
) => string;

export interface EstimateRowText {
  key: string;
  fieldName: string;
  account: string;
  category: string;
  /** "3 months", "2 months, since the opening on 12 Aug 2026" or "None". */
  monthsUsed: string;
  /** The signed average, or "Not enough history". */
  average: string;
  /** The signed figure the simulations use, or "No estimate". */
  estimate: string;
  /** True when no complete month exists: the average cell is muted. */
  notEnoughHistory: boolean;
  overridden: boolean;
  /** The override as typed back into its field, empty when there is none. */
  overrideValue: string;
  currency: string;
}

/** Spending is shown as what leaves the account, without a "-0". */
export function formatSpending(spending: number, currency: string, locale: string): string {
  return formatAmount(spending === 0 ? 0 : -spending, currency, locale);
}

/** What a row of the settings table says, in the language of `t` (DESIGN section 19). */
export function describeEstimateRow(
  row: EstimateRow,
  window: EstimationWindow,
  t: RowTranslate,
  locale: string,
): EstimateRowText {
  const { monthsUsed, currency } = row;
  const notEnoughHistory = monthsUsed === 0;
  let months = t("noMonth");
  if (monthsUsed === window) months = t("monthsUsed", { count: monthsUsed });
  else if (!notEnoughHistory) {
    const date = formatCalendarDate(row.openingDate, locale);
    months = t("monthsUsedSince", { count: monthsUsed, date });
  }
  const hasEstimate = row.overridden || !notEnoughHistory;
  return {
    key: lineKey(row),
    fieldName: overrideFieldName(row),
    account: row.accountName,
    category: row.categoryName ?? t("uncategorized"),
    monthsUsed: months,
    average: notEnoughHistory
      ? t("notEnoughHistory")
      : formatSpending(row.averageSpending, currency, locale),
    estimate: hasEstimate ? formatSpending(row.monthlySpending, currency, locale) : t("noEstimate"),
    notEnoughHistory,
    overridden: row.overridden,
    overrideValue: row.overridden ? formatEditableAmount(row.monthlySpending, currency) : "",
    currency,
  };
}

/** A refused save: the message of each refused field and every typed value, keyed by field name. */
export interface OverrideFormState {
  fields: Record<string, string>;
  values: Record<string, string>;
}

type ParsedOverrides =
  { ok: true; overrides: EstimateOverride[] } | { ok: false; state: OverrideFormState };

/**
 * Reads the override field of every line, typed without a sign (DESIGN section 9). An empty field
 * sets nothing; zero is an override. Every field is checked before anything is written.
 */
export function parseOverrides(
  formData: FormData,
  rows: readonly Pick<EstimateRow, "accountId" | "categoryId" | "currency">[],
  translate: Translate,
): ParsedOverrides {
  const overrides: EstimateOverride[] = [];
  const fields: Record<string, string> = {};
  const values: Record<string, string> = {};
  for (const row of rows) {
    const name = overrideFieldName(row);
    const typed = formData.get(name);
    if (typeof typed !== "string") continue;
    values[name] = typed;
    if (typed.trim() === "") continue;
    try {
      const monthlyAmount = parseUnsignedAmount(typed, row.currency);
      overrides.push({ accountId: row.accountId, categoryId: row.categoryId, monthlyAmount });
    } catch (error) {
      if (!(error instanceof MoneyParseError)) throw error;
      fields[name] = translate(error.ref);
    }
  }
  if (Object.keys(fields).length > 0) return { ok: false, state: { fields, values } };
  return { ok: true, overrides };
}
