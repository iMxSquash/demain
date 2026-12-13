import { computeMonthOverview, type MonthOverview } from "../domain/month-figures";
import { lastDayOfMonth } from "../domain/summary-assertions";
import { monthOf } from "../domain/synthesis";
import type { AppDatabase } from "../storage/database";
import { listAccounts } from "./accounts";
import { listCategories } from "./categories";
import { getReferenceCurrency, listExchangeRates } from "./exchange-rates";
import { listPlannedItems } from "./planned-items";
import { linksByItem, resolveItem, toProjectionAccount } from "./projection";
import { listTransactions } from "./transactions";

/**
 * The blocks of the current month at `today` (DOMAIN, Month figures). Archived accounts and
 * categories are read too: their history stays in the month. The cached reader is
 * `readMonthOverview` of `src/app/month-figures-data.ts`.
 */
export function getMonthOverview(db: AppDatabase, today: string): MonthOverview {
  const plannedItems = listPlannedItems(db, { includeCancelled: false });
  const links = linksByItem(
    db,
    plannedItems.map((item) => item.id),
  );
  const monthEnd = lastDayOfMonth(monthOf(today));
  return computeMonthOverview({
    accounts: listAccounts(db, { includeArchived: true }).map((account) => ({
      ...toProjectionAccount(account),
      kind: account.kind,
    })),
    transactions: listTransactions(db),
    categories: listCategories(db, { includeArchived: true }),
    items: plannedItems.map((item) => ({
      plannedItemId: item.id,
      name: item.name,
      kind: item.kind,
      accountId: item.accountId,
      categoryId: item.categoryId,
      isProvision: item.acceptsMultipleTransactions,
      occurrences: resolveItem(item, links.get(item.id) ?? [], today, monthEnd).occurrences,
    })),
    rates: listExchangeRates(db),
    referenceCurrency: getReferenceCurrency(db),
    today,
  });
}
