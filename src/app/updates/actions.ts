"use server";

import { APP_VERSION } from "../../app-version";
import { type FeedbackKey, messageRef } from "../../domain/message";
import {
  getUpdateStatus,
  requestLatestRelease,
  saveReleaseAnswer,
  setDailyUpdateCheckEnabled,
} from "../../ledger/update-check";
import { parseEnv } from "../../storage/env";
import { requestUpdate } from "../../storage/update-files";
import { withDatabase } from "../../storage/with-database";
import { readText } from "../auth/auth-form-data";
import { confirmPassword } from "../auth/confirm-password";
import { requireSession } from "../auth/session";
import { refreshData } from "../data-cache";
import { getTranslator } from "../translator";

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

/** Why the update was not requested. A new object each time, so the same refusal moves the focus again. */
export interface RequestUpdateState {
  /** Absent when the password is not what went wrong. */
  field?: "password";
  message: string;
}

const REQUEST_REFUSALS = {
  noUpdater: "updaterMissing",
  running: "updateRunning",
} as const satisfies Record<string, FeedbackKey>;

/**
 * Asks the updater for the version the page showed, after the password. Null once requested: the
 * refreshed page then shows the progress. The app itself installs nothing (ADR-029).
 */
export async function requestUpdateAction(
  _previous: RequestUpdateState | null,
  formData: FormData,
): Promise<RequestUpdateState | null> {
  await requireSession();
  const translate = await getTranslator();
  const refusal = await confirmPassword(formData);
  if (refusal) return { field: "password", message: translate(refusal) };

  try {
    const offered = withDatabase((db) => getUpdateStatus(db, APP_VERSION)).update?.version;
    if (offered === undefined || offered !== readText(formData, "version")) {
      return { message: translate(messageRef("updateNotOffered")) };
    }
    const outcome = requestUpdate(parseEnv(process.env).DEMAIN_DATA_DIR, offered, new Date());
    if (outcome !== "requested") {
      return { message: translate(messageRef(REQUEST_REFUSALS[outcome])) };
    }
  } catch (error) {
    console.error("Update request failed", error);
    return { message: translate(messageRef("updateRequestFailed")) };
  }
  refreshData();
  return null;
}
