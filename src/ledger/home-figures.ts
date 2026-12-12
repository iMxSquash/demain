import { computeHomeFigures, type HomeFigures } from "../domain/home-figures";
import { lastDayOfMonth } from "../domain/summary-assertions";
import { monthOf } from "../domain/synthesis";
import type { AppDatabase } from "../storage/database";
import { listAccounts } from "./accounts";
import { getReferenceCurrency, listExchangeRates } from "./exchange-rates";
import { listPlannedItems } from "./planned-items";
import { linksByItem, listRealFlows, resolveItem, toProjectionAccount } from "./projection";

/**
 * The Home figures at `today` (DOMAIN, Home figures), read the way the planned trajectory reads its
 * data. The cached reader is `readHomeFigures` of `src/app/home-figures-data.ts`.
 */
export function getHomeFigures(db: AppDatabase, today: string): HomeFigures {
  const accounts = listAccounts(db, { includeArchived: true }).map((account) => ({
    ...toProjectionAccount(account),
    name: account.name,
    kind: account.kind,
  }));
  const plannedItems = listPlannedItems(db, { includeCancelled: false });
  const links = linksByItem(
    db,
    plannedItems.map((item) => item.id),
  );
  const monthEnd = lastDayOfMonth(monthOf(today));
  const items = plannedItems.map((item) =>
    resolveItem(item, links.get(item.id) ?? [], today, monthEnd),
  );
  return computeHomeFigures({
    accounts,
    realFlows: listRealFlows(db),
    items,
    rates: listExchangeRates(db),
    referenceCurrency: getReferenceCurrency(db),
    today,
  });
}
