import { countUncategorizedTransactions } from "../../ledger/transactions";
import { withDatabase } from "../../storage/with-database";
import { tagDataRead } from "../data-cache";

/** The size of the to-categorize queue, for the shortcut of Home and Overview. */
export async function readUncategorizedCount(): Promise<number> {
  "use cache";
  tagDataRead();
  return withDatabase(countUncategorizedTransactions);
}
