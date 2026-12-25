import { after } from "next/server";

import { APP_VERSION } from "../../app-version";
import { checkForUpdate, getUpdateStatus, isUpdateCheckDue } from "../../ledger/update-check";
import { withDatabaseAsync } from "../../storage/with-database";
import { readUpdateStatus } from "./update-status";

/**
 * Called when a signed-in page is rendered. A due check runs once the response is sent, so it never
 * delays a page; its result shows on the next one.
 */
export function scheduleDailyUpdateCheck(now: Date): void {
  if (!isUpdateCheckDue(readUpdateStatus(), now)) return;
  after(async () => {
    try {
      await withDatabaseAsync(async (db) => {
        // Several pages can be answered at once: the first check done serves the others.
        if (isUpdateCheckDue(getUpdateStatus(db, APP_VERSION), now)) await checkForUpdate(db, now);
      });
    } catch (error) {
      console.error("Daily update check failed", error);
    }
  });
}
