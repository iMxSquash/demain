"use server";

import { getTimeZone } from "next-intl/server";

import { messageRef, type MessageRef } from "../../../domain/message";
import { ESTIMATION_WINDOWS, type EstimationWindow } from "../../../domain/variable-estimate";
import { todayIn } from "../../../i18n/dates";
import {
  removeEstimateOverride,
  setEstimateOverride,
  setEstimationWindow,
  SimulationSettingsError,
} from "../../../ledger/simulation-settings";
import { withDatabase } from "../../../storage/with-database";
import { requireSession } from "../../auth/session";
import { refreshData } from "../../data-cache";
import { flashError, flashSuccess, runWithNotice } from "../../feedback/flash";
import { getTranslator } from "../../translator";
import { loadEstimationSettings } from "../data";
import { parseLineKey, parseOverrides, type OverrideFormState } from "./estimate-rows";

function describeFailure(error: unknown): MessageRef {
  if (error instanceof SimulationSettingsError) return error.messageRef;
  // Unexpected failures are logged with their detail, the user sees a generic message.
  console.error("Estimation settings action failed", error);
  return messageRef("nothingSaved");
}

function windowOf(typed: unknown): EstimationWindow | undefined {
  return ESTIMATION_WINDOWS.find((choice) => String(choice) === typed);
}

function storeWindow(window: EstimationWindow): void {
  withDatabase((db) => setEstimationWindow(db, window));
  refreshData();
}

/** A window saved as soon as it is chosen: the form says the outcome beside the choice, no toast does. */
export async function saveEstimationWindowAction(typed: string): Promise<{ saved: boolean }> {
  await requireSession();
  const window = windowOf(typed);
  if (window === undefined) return { saved: false };
  try {
    storeWindow(window);
    return { saved: true };
  } catch (error) {
    describeFailure(error);
    return { saved: false };
  }
}

/** The form itself, for a browser that submits it on Enter. */
export async function setEstimationWindowAction(formData: FormData): Promise<void> {
  await requireSession();
  const window = windowOf(formData.get("window"));
  if (window === undefined) {
    await flashError(messageRef("estimationWindowInvalid"));
    return;
  }
  await runWithNotice(() => storeWindow(window), {
    success: "estimationWindowSaved",
    describeFailure,
  });
}

/** Saves every filled override field at once, or nothing when one of them is refused. */
export async function setEstimateOverrideAction(
  _previous: OverrideFormState | null,
  formData: FormData,
): Promise<OverrideFormState | null> {
  await requireSession();
  const [translate, timeZone] = await Promise.all([getTranslator(), getTimeZone()]);
  const today = todayIn(timeZone, new Date());
  let saved: number;
  try {
    const outcome = withDatabase((db) => {
      const parsed = parseOverrides(formData, loadEstimationSettings(db, today).rows, translate);
      if (parsed.ok && parsed.overrides.length > 0) {
        // One transaction: a line refused by the ledger leaves every other line as it was.
        db.transaction((tx) => {
          for (const override of parsed.overrides) setEstimateOverride(tx, override);
        });
      }
      return parsed;
    });
    if (!outcome.ok) return outcome.state;
    saved = outcome.overrides.length;
  } catch (error) {
    await flashError(describeFailure(error));
    // The typed values come back, since React resets the form after an action.
    const values = Object.fromEntries(
      [...formData].filter(
        (entry): entry is [string, string] =>
          entry[0].startsWith("override-") && typeof entry[1] === "string",
      ),
    );
    return { fields: {}, values };
  }

  if (saved === 0) {
    await flashError(messageRef("estimateOverridesEmpty"));
    return null;
  }
  refreshData();
  await flashSuccess("estimateOverridesSaved");
  return null;
}

/**
 * The "Reset" button of a line, bound to its key: React replaces the name and value of a button
 * that has its own action, so the key cannot travel as a field. The posted fields are ignored.
 */
export async function removeEstimateOverrideAction(key: string): Promise<void> {
  await requireSession();
  const line = typeof key === "string" ? parseLineKey(key) : null;
  if (line === null) {
    await flashError(messageRef("nothingSaved"));
    return;
  }
  await runWithNotice(
    () => {
      withDatabase((db) => removeEstimateOverride(db, line.accountId, line.categoryId));
      refreshData();
    },
    { success: "estimateOverrideRemoved", describeFailure },
  );
}
