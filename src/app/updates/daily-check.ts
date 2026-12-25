import { after } from "next/server";

import { checkForUpdate, isUpdateCheckDue } from "../../ledger/update-check";
import { withDatabase, withDatabaseAsync } from "../../storage/with-database";

/**
 * Called when a signed-in page is rendered. A due check runs once the response is sent, so it never
 * delays a page; its result shows on the next one.
 */
export function scheduleDailyUpdateCheck(now: Date): void {
  if (!withDatabase((db) => isUpdateCheckDue(db, now))) return;
  after(async () => {
    try {
      await withDatabaseAsync(async (db) => {
        // Several pages can be answered at once: the first check done serves the others.
        if (isUpdateCheckDue(db, now)) await checkForUpdate(db, now);
      });
    } catch (error) {
      console.error("Daily update check failed", error);
    }
  });
}
