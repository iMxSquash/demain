"use server";

import { getTimeZone } from "next-intl/server";
import { redirect } from "next/navigation";

import { messageRef, type MessageRef } from "../../../domain/message";
import type { ModificationType, SavingsGoal } from "../../../domain/modification";
import { todayIn } from "../../../i18n/dates";
import {
  addModification,
  deleteModification,
  getScenario,
  moveModification,
  ScenarioValidationError,
  updateModification,
} from "../../../ledger/scenarios";
import type { AppDatabase } from "../../../storage/database";
import { withDatabase } from "../../../storage/with-database";
import { requireSession } from "../../auth/session";
import { refreshData } from "../../data-cache";
import { flashError, flashSuccess } from "../../feedback/flash";
import { getTranslator } from "../../translator";
import { scenarioPath } from "../scenario-name";
import { loadFormLookups, loadGoalPreview } from "../data";
import { formValuesOf } from "./form-reading";
import {
  formOf,
  readModificationForm,
  type FieldRefusal,
  type FormLookups,
  type FormValues,
  type GoalPreview,
  type ModificationFormState,
} from "./modification-registry";

function describeFailure(error: unknown): MessageRef {
  if (error instanceof ScenarioValidationError) return error.messageRef;
  // Unexpected failures are logged with their detail, the user sees a generic message.
  console.error("Modification action failed", error);
  return messageRef("nothingSaved");
}

type Saved = { ok: true; label: string } | (FieldRefusal & { goal?: GoalPreview });

/** A refusal on a field is told under it; any other one in a toast and above Save. */
async function toFormState(
  outcome: (FieldRefusal & { goal?: GoalPreview }) | { error: unknown },
  values: FormValues,
): Promise<ModificationFormState> {
  const translate = await getTranslator();
  if ("field" in outcome) {
    const { field, ref, goal } = outcome;
    return { field, message: translate(ref), values, ...(goal === undefined ? {} : { goal }) };
  }
  const ref = describeFailure(outcome.error);
  await flashError(ref);
  return { message: translate(ref), values };
}

const INCOMPLETE: GoalPreview = { kind: "incomplete" };

const isId = (value: unknown) => Number.isSafeInteger(value) && (value as number) > 0;

/**
 * Where a savings goal is evaluated: its scenario, its stored id or null while it is new, and the
 * life event a new one is added to.
 */
interface GoalPlace {
  scenarioId: number;
  modificationId: number | null;
  parentId: number | null;
}

/** The result of the savings goal typed, at its place in the scenario; incomplete while unreadable. */
function goalPreviewOf(
  db: AppDatabase,
  { scenarioId, modificationId, parentId }: GoalPlace,
  formData: FormData,
  lookups: FormLookups,
  today: string,
): GoalPreview {
  const read = formOf("savings_goal")?.read(formData, lookups, today);
  if (read === undefined || !read.ok) return INCOMPLETE;
  try {
    // The schema of the type has accepted the parameters.
    const parameters = read.parameters as SavingsGoal["parameters"];
    return loadGoalPreview(
      db,
      scenarioId,
      modificationId,
      parentId,
      parameters,
      lookups.accounts,
      today,
    );
  } catch (error) {
    if (error instanceof ScenarioValidationError) return INCOMPLETE;
    throw error;
  }
}

/**
 * Reads the form with the rule of the browser, then writes through the ledger, which checks the
 * schema of the type again. A refused savings goal carries its result, for the page without
 * JavaScript.
 */
function saveForm(
  db: AppDatabase,
  type: ModificationType,
  formData: FormData,
  today: string,
  place: GoalPlace,
  write: (input: { label: string; parameters: unknown }) => void,
): Saved {
  const entry = formOf(type);
  if (entry === undefined)
    throw new ScenarioValidationError(
      `No form for ${type}`,
      messageRef("modificationParametersInvalid"),
    );
  const lookups = loadFormLookups(db);
  const read = readModificationForm(entry, formData, lookups, today);
  if (!read.ok) {
    if (type !== "savings_goal") return read;
    // The label is read first: refused on another field, the goal itself could not be read.
    const goal =
      read.field === "label" ? goalPreviewOf(db, place, formData, lookups, today) : INCOMPLETE;
    return { ...read, goal };
  }
  write(read);
  return { ok: true, label: read.label };
}

async function readToday(): Promise<string> {
  return todayIn(await getTimeZone(), new Date());
}

/** Adds at the end of the scenario, or of the life event `parentId`, which the ledger checks. */
async function add(
  scenarioId: number,
  parentId: number | null,
  type: ModificationType,
  formData: FormData,
): Promise<ModificationFormState | null> {
  await requireSession();
  const today = await readToday();
  let saved: Saved;
  try {
    // Bound in the browser, so read again here; the ledger checks the event itself.
    if (parentId !== null && !isId(parentId))
      throw new ScenarioValidationError(
        `Parent ${String(parentId)} is not an id`,
        messageRef("modificationMissing"),
      );
    // `saveForm` refuses a type without a form, which a forged request could send.
    saved = withDatabase((db) =>
      saveForm(db, type, formData, today, { scenarioId, modificationId: null, parentId }, (input) =>
        addModification(db, scenarioId, { type, parentId, ...input }),
      ),
    );
  } catch (error) {
    return toFormState({ error }, formValuesOf(formData));
  }
  if (!saved.ok) return toFormState(saved, formValuesOf(formData));

  refreshData();
  await flashSuccess("modificationAdded", { label: saved.label });
  // redirect throws, so it stays outside the try block.
  redirect(scenarioPath(scenarioId));
}

export async function addModificationAction(
  scenarioId: number,
  type: ModificationType,
  _previous: ModificationFormState | null,
  formData: FormData,
): Promise<ModificationFormState | null> {
  return add(scenarioId, null, type, formData);
}

export async function addToLifeEventAction(
  scenarioId: number,
  parentId: number,
  type: ModificationType,
  _previous: ModificationFormState | null,
  formData: FormData,
): Promise<ModificationFormState | null> {
  // A forged null is no event: 0 fails the id check, so it is never added at the top level.
  return add(scenarioId, parentId ?? 0, type, formData);
}

/** The type comes from the stored row, never from the form. */
export async function updateModificationAction(
  scenarioId: number,
  modificationId: number,
  _previous: ModificationFormState | null,
  formData: FormData,
): Promise<ModificationFormState | null> {
  await requireSession();
  const today = await readToday();
  let saved: Saved;
  try {
    saved = withDatabase((db) => {
      const stored = getScenario(db, scenarioId).modifications.find(
        ({ id }) => id === modificationId,
      );
      if (stored === undefined)
        throw new ScenarioValidationError(
          `Modification ${modificationId} is not in scenario ${scenarioId}`,
          messageRef("modificationMissing"),
        );
      const place = { scenarioId, modificationId, parentId: stored.parentId };
      return saveForm(db, stored.type, formData, today, place, (input) =>
        updateModification(db, modificationId, input),
      );
    });
  } catch (error) {
    return toFormState({ error }, formValuesOf(formData));
  }
  if (!saved.ok) return toFormState(saved, formValuesOf(formData));

  refreshData();
  await flashSuccess("modificationSaved", { label: saved.label });
  redirect(scenarioPath(scenarioId));
}

/**
 * Read only: the result of the savings goal being typed, for its form (owner, 7 Dec 2026). Writes
 * nothing, so nothing to refresh; a form that cannot be read yet gives the waiting sentence.
 */
export async function previewSavingsGoalAction(
  scenarioId: number,
  modificationId: number | null,
  parentId: number | null,
  formData: FormData,
): Promise<GoalPreview> {
  await requireSession();
  // Bound in the browser, so read again here.
  const isOptionalId = (value: unknown) => value === null || isId(value);
  if (!isId(scenarioId) || !isOptionalId(modificationId) || !isOptionalId(parentId))
    return INCOMPLETE;
  if (!(formData instanceof FormData)) return INCOMPLETE;
  const today = await readToday();
  const place = { scenarioId, modificationId, parentId };
  return withDatabase((db) => goalPreviewOf(db, place, formData, loadFormLookups(db), today));
}

/** The list announces the new position itself: only a refusal is a toast. */
export async function moveModificationAction(
  modificationId: number,
  direction: "up" | "down",
): Promise<void> {
  await requireSession();
  // Bound in the browser, so read again here.
  if (direction !== "up" && direction !== "down") return;
  try {
    withDatabase((db) => moveModification(db, modificationId, direction));
  } catch (error) {
    await flashError(describeFailure(error));
    return;
  }

  refreshData();
}

/** Runs after the confirm dialog; the children of a life event go with it. */
export async function deleteModificationAction(modificationId: number): Promise<void> {
  await requireSession();
  try {
    withDatabase((db) => deleteModification(db, modificationId));
  } catch (error) {
    await flashError(describeFailure(error));
    return;
  }

  refreshData();
  await flashSuccess("modificationDeleted");
}
