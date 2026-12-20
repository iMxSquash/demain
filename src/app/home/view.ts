import type { HomeAccountFigures } from "../../domain/home-figures";
import type { MonthOverview, SavingsFill } from "../../domain/month-figures";

/** What the line under an account name says (DESIGN.md section 23, "Accounts"). */
export type AccountDetail =
  | { kind: "monthEnd"; amount: number }
  | { kind: "ceiling"; ceiling: number; percent: number }
  | { kind: "full"; target: string | null }
  | { kind: "noCeiling" };

export interface AccountRow {
  account: HomeAccountFigures;
  detail: AccountDetail;
  /** The meter: only a savings account with a ceiling has one. */
  fill: SavingsFill | null;
}

export function accountRows(
  accounts: readonly HomeAccountFigures[],
  savingsFill: MonthOverview["savingsFill"],
): AccountRow[] {
  const fills = new Map(savingsFill.map(({ accountId, fill }) => [accountId, fill]));
  return accounts.map((account) => {
    const fill = account.kind === "savings" ? (fills.get(account.id) ?? null) : null;
    return { account, detail: accountDetail(account, fill), fill };
  });
}

function accountDetail(account: HomeAccountFigures, fill: SavingsFill | null): AccountDetail {
  if (account.kind !== "savings") return { kind: "monthEnd", amount: account.plannedMonthEnd };
  return savingsDetail(account, fill);
}

/** The line of a savings account, on every screen that shows its fill. */
export function savingsDetail(
  { ceiling, overflowTargetName }: Pick<HomeAccountFigures, "ceiling" | "overflowTargetName">,
  fill: SavingsFill | null,
): AccountDetail {
  if (fill === null || ceiling === null) return { kind: "noCeiling" };
  return fill.isFull
    ? { kind: "full", target: overflowTargetName }
    : { kind: "ceiling", ceiling, percent: fill.percent };
}

/**
 * Whether an amount is too wide for the display sizes: "17 743,67 €" still fits the narrowest
 * screen at full size and stays clear of the mist, "−€227,256.33" does not.
 */
export function isLongAmount(text: string): boolean {
  return text.length > 11;
}

const UPCOMING_PREVIEW = 5;

/** The first rows of Upcoming on Overview, and how many it leaves to the calendar. */
export function upcomingPreview<Row>(rows: readonly Row[]): { rows: Row[]; more: number } {
  return {
    rows: rows.slice(0, UPCOMING_PREVIEW),
    more: Math.max(0, rows.length - UPCOMING_PREVIEW),
  };
}
