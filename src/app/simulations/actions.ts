"use server";

import { getTimeZone, getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";

import { messageRef, type MessageRef } from "../../domain/message";
import { PlannedItemValidationError } from "../../domain/planned-item";
import { todayIn } from "../../i18n/dates";
import {
  createScenario,
  deleteScenario,
  duplicateScenario,
  getScenario,
  renameScenario,
  ScenarioValidationError,
} from "../../ledger/scenarios";
import { validateScenario, type ValidationResult } from "../../ledger/scenario-validation";
import { withDatabase } from "../../storage/with-database";
import { requireSession } from "../auth/session";
import { refreshData } from "../data-cache";
import { flashError, flashSuccess } from "../feedback/flash";
import { getTranslator } from "../translator";
import { looseTranslator, validatedSummary } from "./[id]/validate/validation-view";
import { REFUSED_QUERY, scenarioPath, validatePath, type ScenarioNameState } from "./scenario-name";

const SIMULATIONS_PATH = "/simulations";

function readName(formData: FormData): string {
  const value = formData.get("name");
  return typeof value === "string" ? value : "";
}

function describeFailure(error: unknown): MessageRef {
  if (error instanceof ScenarioValidationError) return error.messageRef;
  // Unexpected failures are logged with their detail, the user sees a generic message.
  console.error("Scenario action failed", error);
  return messageRef("nothingSaved");
}

/** A refused name is told on its field; any other refusal in a toast. The typed name comes back. */
async function toNameState(error: unknown, name: string): Promise<ScenarioNameState> {
  const ref = describeFailure(error);
  const message = (await getTranslator())(ref);
  if (ref.key === "scenarioNameInvalid") return { field: "name", message, name };
  await flashError(ref);
  return { message, name };
}

export async function createScenarioAction(
  _previous: ScenarioNameState | null,
  formData: FormData,
): Promise<ScenarioNameState | null> {
  await requireSession();
  const name = readName(formData);
  const today = todayIn(await getTimeZone(), new Date());
  let id: number;
  try {
    id = withDatabase((db) => createScenario(db, name, today)).id;
  } catch (error) {
    return toNameState(error, name);
  }

  refreshData();
  // redirect throws, so it stays outside the try block.
  redirect(scenarioPath(id));
}

export async function renameScenarioAction(
  id: number,
  _previous: ScenarioNameState | null,
  formData: FormData,
): Promise<ScenarioNameState | null> {
  await requireSession();
  const name = readName(formData);
  try {
    withDatabase((db) => renameScenario(db, id, name));
  } catch (error) {
    return toNameState(error, name);
  }

  refreshData();
  await flashSuccess("scenarioRenamed");
  return null;
}

/** A new draft named "<name> (copy)" in the language of the request, opened at once (D14). */
export async function duplicateScenarioAction(id: number): Promise<void> {
  await requireSession();
  const [t, timeZone] = await Promise.all([getTranslations("simulations"), getTimeZone()]);
  const today = todayIn(timeZone, new Date());
  let copy: { id: number; name: string };
  try {
    copy = withDatabase((db) =>
      duplicateScenario(db, id, t("copyName", { name: getScenario(db, id).name }), today),
    );
  } catch (error) {
    await flashError(describeFailure(error));
    return;
  }

  refreshData();
  await flashSuccess("scenarioDuplicated", { name: copy.name });
  redirect(scenarioPath(copy.id));
}

/**
 * Runs after the confirm dialog. The planned items the scenario created stay (D14). From the page
 * of the scenario, `leave` goes back to the list, since that page no longer exists.
 */
export async function deleteScenarioAction(id: number, leave = false): Promise<void> {
  await requireSession();
  try {
    withDatabase((db) => deleteScenario(db, id));
  } catch (error) {
    await flashError(describeFailure(error));
    return;
  }

  refreshData();
  await flashSuccess("scenarioDeleted");
  if (leave === true) redirect(SIMULATIONS_PATH);
}

/**
 * Validates a draft with the plan recomputed inside the write, never one sent by the browser (D13).
 * A refusal, by the plan or by the planned items (#275), rolls everything back and returns to the
 * confirmation, which says so. A scenario already validated (a second submit) is simply shown.
 */
export async function validateScenarioAction(id: number): Promise<void> {
  await requireSession();
  const [t, timeZone] = await Promise.all([getTranslations("simulations.validate"), getTimeZone()]);
  const today = todayIn(timeZone, new Date());
  let result: ValidationResult & { name: string };
  try {
    result = withDatabase((db) => ({
      name: getScenario(db, id).name,
      ...validateScenario(db, id, today),
    }));
  } catch (error) {
    if (
      error instanceof ScenarioValidationError &&
      error.messageRef.key === "scenarioAlreadyValidated"
    )
      redirect(scenarioPath(id));
    // Unexpected failures are logged with their detail; the confirmation tells the user.
    if (
      !(error instanceof ScenarioValidationError) &&
      !(error instanceof PlannedItemValidationError)
    )
      console.error("Scenario validation failed", error);
    redirect(`${validatePath(id)}?${REFUSED_QUERY}`);
  }

  refreshData();
  const { name, endedCount, changedCount, createdItemIds } = result;
  const changes = validatedSummary(
    { ended: endedCount, changed: changedCount, created: createdItemIds.length },
    looseTranslator(t),
  );
  await (changes === null
    ? flashSuccess("scenarioValidatedNotice", { name })
    : flashSuccess("scenarioValidatedWithChanges", { name, changes }));
  redirect(scenarioPath(id));
}
