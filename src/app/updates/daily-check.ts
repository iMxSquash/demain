import { after } from "next/server";

import { APP_VERSION } from "../../app-version";
import {
  getUpdateStatus,
  isUpdateCheckDue,
  requestLatestRelease,
  saveReleaseAnswer,
} from "../../ledger/update-check";
import type { AppDatabase } from "../../storage/database";
import { withDatabase } from "../../storage/with-database";
import { readUpdateStatus } from "./update-status";

const isStillDue = (db: AppDatabase) =>
  isUpdateCheckDue(getUpdateStatus(db, APP_VERSION), new Date());

/**
 * Called when a signed-in page is rendered. A due check runs once the response is sent, so it never
 * delays a page; its result shows on the next one.
 */
export function scheduleDailyUpdateCheck(now: Date): void {
  if (!isUpdateCheckDue(readUpdateStatus(), now)) return;
  after(async () => {
    try {
      // Several pages can be answered at once: the first check done serves the others.
      if (!withDatabase(isStillDue)) return;
      const answer = await requestLatestRelease();
      withDatabase((db) => {
        // While GitHub answered, the owner may have erased the data, turned the check off or checked.
        if (isStillDue(db)) saveReleaseAnswer(db, answer, new Date());
      });
    } catch (error) {
      console.error("Daily update check failed", error);
    }
  });
}
