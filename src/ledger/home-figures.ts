import { computeHomeFigures, type HomeFigures } from "../domain/home-figures";
import { lastDayOfMonth } from "../domain/summary-assertions";
import { monthOf } from "../domain/synthesis";
import type { AppDatabase } from "../storage/database";
import { listAccounts } from "./accounts";
import { getReferenceCurrency, listExchangeRates } from "./exchange-rates";
import { listRealFlows, resolvePlannedItems, toProjectionAccount } from "./projection";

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
  return computeHomeFigures({
    accounts,
    realFlows: listRealFlows(db),
    items: resolvePlannedItems(db, today, lastDayOfMonth(monthOf(today))),
    rates: listExchangeRates(db),
    referenceCurrency: getReferenceCurrency(db),
    today,
  });
}
