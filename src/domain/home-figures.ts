// The three figures Home and Overview open on (DOMAIN, Home figures). Pure: "today" and the data
// are arguments. Real transactions and dated planned items only, nothing estimated (ADR-011).

import type { AccountKind } from "./account";
import { convertAmount, type ExchangeRate } from "./exchange-rate";
import {
  projectDailyBalances,
  projectWithRouting,
  type PlannedItemOccurrences,
  type ProjectionAccount,
  type ProjectionFlow,
} from "./projection";
import { lastDayOfMonth } from "./summary-assertions";
import { monthOf } from "./synthesis";

export interface HomeAccount extends ProjectionAccount {
  name: string;
  kind: AccountKind;
}

export interface HomeAccountFigures {
  id: number;
  name: string;
  kind: AccountKind;
  /** The amounts below are in this currency, not converted. */
  currency: string;
  balanceToday: number;
  plannedMonthEnd: number;
  ceiling: number | null;
  overflowTargetName: string | null;
}

export interface HomeFigures {
  /** Minor units of the reference currency. */
  availableToday: number;
  plannedMonthEnd: number;
  /** Null when no checking account is counted. */
  lowestCheckingPoint: { amount: number; date: string } | null;
  referenceCurrency: string;
  /** Currencies left out of the totals because no rate applies at today. */
  unconvertedCurrencies: string[];
  /** The open accounts, in the order given. */
  accounts: HomeAccountFigures[];
}

export interface HomeFiguresInput {
  /** Archived accounts included: an overflow chain may run through them. */
  accounts: readonly HomeAccount[];
  realFlows: readonly ProjectionFlow[];
  items: readonly PlannedItemOccurrences[];
  rates: readonly ExchangeRate[];
  referenceCurrency: string;
  today: string;
}

export function computeHomeFigures({
  accounts,
  realFlows,
  items,
  rates,
  referenceCurrency,
  today,
}: HomeFiguresInput): HomeFigures {
  const open = accounts.filter((account) => !account.archived);
  const namesById = new Map(accounts.map((account) => [account.id, account.name]));
  // Available today is the balance at a date (invariant 8): no planned occurrence, even one counted at today.
  const balancesToday = projectDailyBalances(open, realFlows, { from: today, to: today })[0]!
    .balances;
  const { days } = projectWithRouting(accounts, realFlows, items, today, {
    from: today,
    to: lastDayOfMonth(monthOf(today)),
  });
  const monthEnd = days.at(-1)!.balances;

  // Every figure uses the rate of today, so a currency is either counted everywhere or nowhere.
  const unconverted = new Set<string>();
  const counted = open.filter((account) => {
    // Converting zero tells whether a rate applies, whatever the balance.
    const isConvertible = convertAmount(0, account.currency, referenceCurrency, today, rates);
    if (isConvertible === null) unconverted.add(account.currency);
    return isConvertible !== null;
  });
  const convert = (account: HomeAccount, amount: number) =>
    convertAmount(amount, account.currency, referenceCurrency, today, rates)!;
  // An account opened after a day has no balance on it yet (projectDailyBalances).
  const total = (list: readonly HomeAccount[], balances: ReadonlyMap<number, number>) =>
    list.reduce((sum, account) => sum + convert(account, balances.get(account.id) ?? 0), 0);

  const checking = counted.filter((account) => account.kind === "checking");
  let lowestCheckingPoint: HomeFigures["lowestCheckingPoint"] = null;
  if (checking.length > 0) {
    for (const day of days) {
      const amount = total(checking, day.balances);
      // Strictly lower: on a tie the first day is kept.
      if (lowestCheckingPoint === null || amount < lowestCheckingPoint.amount) {
        lowestCheckingPoint = { amount, date: day.date };
      }
    }
  }

  return {
    availableToday: total(counted, balancesToday),
    plannedMonthEnd: total(counted, monthEnd),
    lowestCheckingPoint,
    referenceCurrency,
    unconvertedCurrencies: [...unconverted].sort(),
    accounts: open.map((account) => ({
      id: account.id,
      name: account.name,
      kind: account.kind,
      currency: account.currency,
      balanceToday: balancesToday.get(account.id) ?? 0,
      plannedMonthEnd: monthEnd.get(account.id) ?? 0,
      ceiling: account.ceiling,
      overflowTargetName:
        account.overflowAccountId === null
          ? null
          : (namesById.get(account.overflowAccountId) ?? null),
    })),
  };
}
