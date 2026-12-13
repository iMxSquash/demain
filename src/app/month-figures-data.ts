import { getMonthOverview } from "../ledger/month-figures";
import { withDatabase } from "../storage/with-database";
import { tagDataRead } from "./data-cache";

/**
 * The blocks of the current month on Home and Overview (ADR-023). Today is an argument, so the
 * entry of yesterday is not served once the day changes.
 */
export async function readMonthOverview(today: string) {
  "use cache";
  tagDataRead();
  return withDatabase((db) => getMonthOverview(db, today));
}
