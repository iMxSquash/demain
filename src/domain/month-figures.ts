// The blocks of the current month on Home and Overview (DOMAIN, Month figures). Pure: "today" and
// the data are arguments. Real transactions and dated planned items only, nothing estimated
// (ADR-011). No interface text: rows are discriminated and the views name them.

import type { AccountKind } from "./account";
import { convertAmount, type ExchangeRate } from "./exchange-rate";
import { percentShares } from "./money";
import type { ResolvedOccurrence } from "./occurrence-resolution";
import type { PlannedItemKind } from "./planned-item";
import { projectDailyBalances, type ProjectionAccount } from "./projection";
import { lastDayOfMonth } from "./summary-assertions";
import {
  computeMonthlySynthesis,
  monthOf,
  type Month,
  type SynthesisAccount,
  type SynthesisTransaction,
} from "./synthesis";

export interface MonthAccount extends SynthesisAccount, ProjectionAccount {
  kind: AccountKind;
}

export interface MonthTransaction extends SynthesisTransaction {
  label: string;
  categoryId: number | null;
}

export interface MonthCategory {
  id: number;
  name: string;
}

// shortcut: every category has the neutral colour key until categories carry their own (B09, #310).
export type CategoryColorKey = "neutral";

export interface CategoryRef {
  id: number;
  name: string;
  colorKey: CategoryColorKey;
}

/** A planned item still running, resolved from before today to the month end. */
export interface UpcomingItem {
  plannedItemId: number;
  name: string;
  kind: PlannedItemKind;
  accountId: number;
  categoryId: number | null;
  /** The item accepts several transactions (DOMAIN, provision). */
  isProvision: boolean;
  occurrences: readonly ResolvedOccurrence[];
}

export interface MonthFigures {
  /** Minor units of the reference currency. */
  in: number;
  out: number;
  net: number;
  saved: number;
  /** Currencies of the flows of the month left out because no rate applies on their date. */
  unconvertedCurrencies: string[];
}

/** Amounts are negative minor units of the reference currency; `share` is a whole percentage. */
export type OutflowRow =
  | {
      kind: "category";
      categoryId: number;
      name: string;
      colorKey: CategoryColorKey;
      amount: number;
      share: number;
    }
  | { kind: "uncategorized"; amount: number; share: number }
  | { kind: "other"; amount: number; share: number };

export interface LargestOutflow {
  categoryId: number;
  name: string;
  colorKey: CategoryColorKey;
  amount: number;
  share: number;
}

export interface RecentTransaction {
  id: number;
  date: string;
  label: string;
  accountId: number;
  /** In `currency`, the account's own, not converted. */
  amount: number;
  currency: string;
  /** The outgoing leg of a transfer; its category is null without being to categorize. */
  isTransfer: boolean;
  category: CategoryRef | null;
}

export interface UpcomingRow {
  plannedItemId: number;
  nominalDate: string;
  date: string;
  label: string;
  accountId: number;
  category: CategoryRef | null;
  /** What is still expected, in `currency`, the account's own. */
  amount: number;
  currency: string;
  isTransfer: boolean;
  /** `percentLeft` is the remaining part of the planned amount, rounded down. */
  provision: { remaining: number; planned: number; percentLeft: number } | null;
}

export interface SavingsFill {
  percent: number;
  isFull: boolean;
}

export interface MonthOverview {
  month: Month;
  referenceCurrency: string;
  figures: MonthFigures;
  outflowsByCategory: OutflowRow[];
  largestOutflow: LargestOutflow | null;
  recentTransactions: RecentTransaction[];
  upcomingToMonthEnd: UpcomingRow[];
  /** The open accounts, in the order given; `fill` is null without a ceiling. */
  savingsFill: { accountId: number; fill: SavingsFill | null }[];
  unconvertedCurrencies: string[];
}

export interface MonthFlowsInput {
  /** Archived accounts included: their moves of the month still count (DOMAIN, archiving). */
  accounts: readonly MonthAccount[];
  transactions: readonly MonthTransaction[];
  rates: readonly ExchangeRate[];
  referenceCurrency: string;
  today: string;
}

export interface MonthOverviewInput extends MonthFlowsInput {
  /** Archived categories included, so that history keeps its names. */
  categories: readonly MonthCategory[];
  items: readonly UpcomingItem[];
}

const NAMED_OUTFLOW_ROWS = 4;
const RECENT_LIMIT = 6;
const COLOR_KEY: CategoryColorKey = "neutral";

const isCurrent = (date: string, today: string) => date >= `${monthOf(today)}-01` && date <= today;

function categoryRef(
  categoryId: number | null,
  names: ReadonlyMap<number, string>,
): CategoryRef | null {
  const name = categoryId === null ? undefined : names.get(categoryId);
  return name === undefined ? null : { id: categoryId!, name, colorKey: COLOR_KEY };
}

// Each flow is valued with the rate of its own date (DOMAIN, Monthly synthesis, Currencies), like
// the synthesis, so that Net equals its net to the minor unit.
function convertedMonthFlows({
  accounts,
  transactions,
  rates,
  referenceCurrency,
  today,
}: MonthFlowsInput) {
  const currencies = new Map(accounts.map((account) => [account.id, account.currency]));
  const unconverted = new Set<string>();
  const flows: { transaction: MonthTransaction; amount: number }[] = [];
  for (const transaction of transactions) {
    const currency = currencies.get(transaction.accountId);
    if (currency === undefined || !isCurrent(transaction.date, today)) continue;
    const amount = convertAmount(
      transaction.amount,
      currency,
      referenceCurrency,
      transaction.date,
      rates,
    );
    if (amount === null) unconverted.add(currency);
    else flows.push({ transaction, amount });
  }
  return { flows, unconvertedCurrencies: [...unconverted].sort() };
}

const outflowsOf = (flows: ReturnType<typeof convertedMonthFlows>["flows"]) =>
  flows.filter(({ transaction, amount }) => transaction.kind !== "transfer" && amount < 0);

export function monthFigures(input: MonthFlowsInput): MonthFigures {
  const { flows, unconvertedCurrencies } = convertedMonthFlows(input);
  let inflow = 0;
  let outflow = 0;
  for (const { transaction, amount } of flows) {
    if (transaction.kind === "transfer") continue;
    if (amount > 0) inflow += amount;
    else outflow += amount;
  }
  const month = monthOf(input.today);
  const synthesis = computeMonthlySynthesis({
    accounts: input.accounts,
    transactions: input.transactions.filter((transaction) => transaction.date <= input.today),
    referenceCurrency: input.referenceCurrency,
    exchangeRates: input.rates,
    throughMonth: month,
  }).find((row) => row.month === month);
  return {
    in: inflow,
    out: outflow,
    net: inflow + outflow,
    saved: synthesis?.savings ?? 0,
    unconvertedCurrencies,
  };
}

export function outflowsByCategory(
  input: MonthFlowsInput & { categories: readonly MonthCategory[] },
): OutflowRow[] {
  const totals = new Map<number | null, number>();
  for (const { transaction, amount } of outflowsOf(convertedMonthFlows(input).flows)) {
    totals.set(transaction.categoryId, (totals.get(transaction.categoryId) ?? 0) + amount);
  }
  // Largest first; a tie goes to the lower category id, the uncategorized after them.
  const ranked = [...totals].sort(
    ([idA, a], [idB, b]) => a - b || (idA ?? Infinity) - (idB ?? Infinity),
  );
  const names = new Map(input.categories.map((category) => [category.id, category.name]));
  // Shares are set once the rows are final, so that a tie of remainders goes to the higher row.
  const rows: OutflowRow[] = ranked.slice(0, NAMED_OUTFLOW_ROWS).map(([categoryId, amount]) => {
    const category = categoryRef(categoryId, names);
    return category === null
      ? { kind: "uncategorized" as const, amount, share: 0 }
      : {
          kind: "category" as const,
          categoryId: category.id,
          name: category.name,
          colorKey: category.colorKey,
          amount,
          share: 0,
        };
  });
  const rest = ranked.slice(NAMED_OUTFLOW_ROWS);
  if (rest.length > 0) {
    rows.push({
      kind: "other",
      amount: rest.reduce((sum, [, amount]) => sum + amount, 0),
      share: 0,
    });
  }
  const shares = percentShares(rows.map((row) => -row.amount));
  return rows.map((row, index) => ({ ...row, share: shares[index]! }));
}

/** The first category row: the largest categorized line, always among the named rows. */
export function largestOutflow(rows: readonly OutflowRow[]): LargestOutflow | null {
  const row = rows.find((candidate) => candidate.kind === "category");
  if (row === undefined) return null;
  const { kind: _kind, ...largest } = row;
  return largest;
}

export function recentTransactions({
  accounts,
  categories,
  transactions,
  today,
}: Pick<
  MonthOverviewInput,
  "accounts" | "categories" | "transactions" | "today"
>): RecentTransaction[] {
  const currencies = new Map(accounts.map((account) => [account.id, account.currency]));
  const names = new Map(categories.map((category) => [category.id, category.name]));
  return (
    transactions
      // A transfer is listed once, by its outgoing leg.
      .filter(
        (transaction) =>
          transaction.date <= today &&
          !(
            transaction.kind === "transfer" &&
            transaction.amount > 0 &&
            transaction.transferCounterpartId !== null
          ),
      )
      .sort((a, b) => (a.date === b.date ? b.id - a.id : a.date < b.date ? 1 : -1))
      .slice(0, RECENT_LIMIT)
      .map((transaction) => ({
        id: transaction.id,
        date: transaction.date,
        label: transaction.label,
        accountId: transaction.accountId,
        amount: transaction.amount,
        currency: currencies.get(transaction.accountId) ?? "",
        isTransfer: transaction.kind === "transfer",
        category: categoryRef(transaction.categoryId, names),
      }))
  );
}

export function upcomingToMonthEnd({
  accounts,
  categories,
  items,
  today,
}: Pick<MonthOverviewInput, "accounts" | "categories" | "items" | "today">): UpcomingRow[] {
  const currencies = new Map(accounts.map((account) => [account.id, account.currency]));
  const names = new Map(categories.map((category) => [category.id, category.name]));
  const monthEnd = lastDayOfMonth(monthOf(today));
  return items
    .flatMap((item) =>
      item.occurrences
        .filter(
          (occurrence) =>
            occurrence.date > today &&
            occurrence.date <= monthEnd &&
            (occurrence.status === "planned" || occurrence.status === "partial"),
        )
        .map((occurrence): UpcomingRow => ({
          plannedItemId: item.plannedItemId,
          nominalDate: occurrence.nominalDate,
          date: occurrence.date,
          label: item.name,
          accountId: item.accountId,
          category: categoryRef(item.categoryId, names),
          amount: occurrence.remaining,
          currency: currencies.get(item.accountId) ?? "",
          isTransfer: item.kind === "transfer",
          provision: item.isProvision
            ? {
                remaining: occurrence.remaining,
                planned: occurrence.expectedAmount,
                percentLeft:
                  occurrence.expectedAmount === 0
                    ? 0
                    : Math.floor(
                        (Math.abs(occurrence.remaining) * 100) /
                          Math.abs(occurrence.expectedAmount),
                      ),
              }
            : null,
        })),
    )
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        a.label.localeCompare(b.label, "en") ||
        a.plannedItemId - b.plannedItemId,
    );
}

/** Today's balance over the deposit ceiling, from 0 to 100 rounded down; null without a ceiling. */
export function savingsFill(balance: number, ceiling: number | null): SavingsFill | null {
  if (ceiling === null) return null;
  const isFull = balance >= ceiling;
  // A ceiling of zero is full whatever the balance, without dividing by it.
  if (isFull) return { percent: 100, isFull };
  return { percent: Math.max(0, Math.floor((balance * 100) / ceiling)), isFull };
}

export function computeMonthOverview(input: MonthOverviewInput): MonthOverview {
  const figures = monthFigures(input);
  const outflows = outflowsByCategory(input);
  const open = input.accounts.filter((account) => !account.archived);
  const flows = input.transactions.map((transaction) => ({
    accountId: transaction.accountId,
    date: transaction.date,
    amount: transaction.amount,
    source: { kind: "transaction" as const, transactionId: transaction.id },
  }));
  // The balance at today (invariant 8), as `balanceToday` of the Home figures.
  const balancesToday = projectDailyBalances(open, flows, {
    from: input.today,
    to: input.today,
  })[0]!.balances;
  return {
    month: monthOf(input.today),
    referenceCurrency: input.referenceCurrency,
    figures,
    outflowsByCategory: outflows,
    largestOutflow: largestOutflow(outflows),
    recentTransactions: recentTransactions(input),
    upcomingToMonthEnd: upcomingToMonthEnd(input),
    savingsFill: open.map((account) => ({
      accountId: account.id,
      fill: savingsFill(balancesToday.get(account.id) ?? 0, account.ceiling),
    })),
    unconvertedCurrencies: figures.unconvertedCurrencies,
  };
}
