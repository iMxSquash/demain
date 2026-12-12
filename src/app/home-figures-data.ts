import { getHomeFigures } from "../ledger/home-figures";
import { withDatabase } from "../storage/with-database";
import { tagDataRead } from "./data-cache";

/**
 * The figures Home and Overview open on (ADR-023). Today is an argument, so the entry of yesterday
 * is not served once the day changes.
 */
export async function readHomeFigures(today: string) {
  "use cache";
  tagDataRead();
  return withDatabase((db) => getHomeFigures(db, today));
}
