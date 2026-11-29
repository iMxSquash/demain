import { lastCompleteMonth } from "../domain/synthesis";
import { getReferenceCurrency } from "../ledger/exchange-rates";
import { getPlannedTrajectory } from "../ledger/projection";
import { getMonthlySynthesis } from "../ledger/synthesis";
import { withDatabase } from "../storage/with-database";
import { tagDataRead } from "./data-cache";

// The longest horizon the view offers: it is read once and sliced in the browser.
const PLANNED_MONTHS = 12;

/**
 * The months of the real chart: real up to the last complete month, then the dated planned items.
 * The simulation pages draw the same real months before today (D12 of #217), so they read them
 * here too rather than a second way.
 *
 * Today is an argument, so the entry of yesterday is not served once the day changes (planned
 * occurrences depend on the day, not only on the month).
 */
export async function readChartMonths(today: string) {
  "use cache";
  tagDataRead();
  return withDatabase((db) => {
    const referenceCurrency = getReferenceCurrency(db);
    return {
      months: getMonthlySynthesis(db, {
        referenceCurrency,
        throughMonth: lastCompleteMonth(today),
      }),
      plannedMonths: getPlannedTrajectory(db, { referenceCurrency, today, months: PLANNED_MONTHS }),
      referenceCurrency,
    };
  });
}
