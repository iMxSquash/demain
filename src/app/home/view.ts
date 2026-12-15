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

/** French writes a date and a month in lower case; at the start of a line they take a capital. */
export function capitalizeFirst(text: string, locale: string): string {
  return text.charAt(0).toLocaleUpperCase(locale) + text.slice(1);
}
