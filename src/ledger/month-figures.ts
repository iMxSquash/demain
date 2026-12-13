import { computeMonthOverview, type MonthOverview } from "../domain/month-figures";
import { lastDayOfMonth } from "../domain/summary-assertions";
import { monthOf } from "../domain/synthesis";
import type { AppDatabase } from "../storage/database";
import { listAccounts } from "./accounts";
import { listCategories } from "./categories";
import { getReferenceCurrency, listExchangeRates } from "./exchange-rates";
import { resolvePlannedItemsWithDetails, toProjectionAccount } from "./projection";
import { listTransactions } from "./transactions";

/**
 * The blocks of the current month at `today` (DOMAIN, Month figures). Archived accounts and
 * categories are read too: their history stays in the month. The cached reader is
 * `readMonthOverview` of `src/app/month-figures-data.ts`.
 */
export function getMonthOverview(db: AppDatabase, today: string): MonthOverview {
  return computeMonthOverview({
    accounts: listAccounts(db, { includeArchived: true }).map((account) => ({
      ...toProjectionAccount(account),
      kind: account.kind,
    })),
    transactions: listTransactions(db),
    categories: listCategories(db, { includeArchived: true }),
    items: resolvePlannedItemsWithDetails(db, today, lastDayOfMonth(monthOf(today))).map(
      ({ item, resolved }) => ({
        plannedItemId: item.id,
        name: item.name,
        kind: item.kind,
        accountId: item.accountId,
        categoryId: item.categoryId,
        isProvision: item.acceptsMultipleTransactions,
        occurrences: resolved.occurrences,
      }),
    ),
    rates: listExchangeRates(db),
    referenceCurrency: getReferenceCurrency(db),
    today,
  });
}
