"use server";

import {
  requestLatestRelease,
  saveReleaseAnswer,
  setDailyUpdateCheckEnabled,
} from "../../ledger/update-check";
import { withDatabase } from "../../storage/with-database";
import { requireSession } from "../auth/session";
import { refreshData } from "../data-cache";

/** Asks GitHub on the owner's click. What GitHub answered is shown by the page, a failure included. */
export async function checkForUpdateAction(): Promise<{ checked: boolean }> {
  await requireSession();
  try {
    const answer = await requestLatestRelease();
    withDatabase((db) => saveReleaseAnswer(db, answer, new Date()));
    refreshData();
    return { checked: true };
  } catch (error) {
    console.error("Update check failed", error);
    return { checked: false };
  }
}

/** Saved as soon as it is chosen: the outcome is said beside the choice. */
export async function saveDailyUpdateCheckAction(requested: unknown): Promise<{ saved: boolean }> {
  await requireSession();
  // Only a tampered post sends anything else.
  if (requested !== "true" && requested !== "false") return { saved: false };
  try {
    withDatabase((db) => setDailyUpdateCheckEnabled(db, requested === "true"));
    refreshData();
    return { saved: true };
  } catch (error) {
    console.error("Daily update check setting failed", error);
    return { saved: false };
  }
}
