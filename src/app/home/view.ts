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
  if (fill === null || account.ceiling === null) return { kind: "noCeiling" };
  return fill.isFull
    ? { kind: "full", target: account.overflowTargetName }
    : { kind: "ceiling", ceiling: account.ceiling, percent: fill.percent };
}

/**
 * Whether an amount is too wide for the display sizes: "17 743,67 €" still fits the narrowest
 * screen at full size and stays clear of the mist, "−€227,256.33" does not.
 */
export function isLongAmount(text: string): boolean {
  return text.length > 11;
}
