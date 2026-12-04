"use server";

import { getTimeZone } from "next-intl/server";
import { redirect } from "next/navigation";

import { messageRef, type MessageRef } from "../../../domain/message";
import type { ModificationType } from "../../../domain/modification";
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
import { loadFormLookups } from "../data";
import {
  formOf,
  readModificationForm,
  type FormValues,
  type ModificationFormState,
} from "./modification-registry";

function valuesOf(formData: FormData): FormValues {
  return Object.fromEntries(
    [...formData].filter((entry): entry is [string, string] => typeof entry[1] === "string"),
  );
}

function describeFailure(error: unknown): MessageRef {
  if (error instanceof ScenarioValidationError) return error.messageRef;
  // Unexpected failures are logged with their detail, the user sees a generic message.
  console.error("Modification action failed", error);
  return messageRef("nothingSaved");
}

class FieldRefusal extends Error {
  constructor(
    readonly field: string,
    readonly ref: MessageRef,
  ) {
    super(`Refused on ${field}: ${ref.key}`);
  }
}

/** A refusal on a field is told under it; any other one in a toast and above Save. */
async function toFormState(error: unknown, values: FormValues): Promise<ModificationFormState> {
  const translate = await getTranslator();
  if (error instanceof FieldRefusal)
    return { field: error.field, message: translate(error.ref), values };
  const ref = describeFailure(error);
  if (ref.key === "modificationLabelInvalid")
    return { field: "label", message: translate(ref), values };
  await flashError(ref);
  return { message: translate(ref), values };
}

/**
 * Reads the form with the rule of the browser, then writes through the ledger, which checks the
 * schema of the type again. Returns the label saved.
 */
function saveForm(
  db: AppDatabase,
  type: ModificationType,
  formData: FormData,
  today: string,
  write: (input: { label: string; parameters: unknown }) => void,
): string {
  const entry = formOf(type);
  if (entry === undefined)
    throw new ScenarioValidationError(
      `No form for ${type}`,
      messageRef("modificationParametersInvalid"),
    );
  const read = readModificationForm(entry, formData, loadFormLookups(db), today);
  if (!read.ok) throw new FieldRefusal(read.field, read.ref);
  write(read);
  return read.label;
}

async function readToday(): Promise<string> {
  return todayIn(await getTimeZone(), new Date());
}

export async function addModificationAction(
  scenarioId: number,
  type: ModificationType,
  _previous: ModificationFormState | null,
  formData: FormData,
): Promise<ModificationFormState | null> {
  await requireSession();
  const today = await readToday();
  let label: string;
  try {
    // `saveForm` refuses a type without a form, which a forged request could send.
    label = withDatabase((db) =>
      saveForm(db, type, formData, today, (input) =>
        addModification(db, scenarioId, { type, ...input }),
      ),
    );
  } catch (error) {
    return toFormState(error, valuesOf(formData));
  }

  refreshData();
  await flashSuccess("modificationAdded", { label });
  // redirect throws, so it stays outside the try block.
  redirect(scenarioPath(scenarioId));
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
  let label: string;
  try {
    label = withDatabase((db) => {
      const stored = getScenario(db, scenarioId).modifications.find(
        ({ id }) => id === modificationId,
      );
      if (stored === undefined)
        throw new ScenarioValidationError(
          `Modification ${modificationId} is not in scenario ${scenarioId}`,
          messageRef("modificationMissing"),
        );
      return saveForm(db, stored.type, formData, today, (input) =>
        updateModification(db, modificationId, input),
      );
    });
  } catch (error) {
    return toFormState(error, valuesOf(formData));
  }

  refreshData();
  await flashSuccess("modificationSaved", { label });
  redirect(scenarioPath(scenarioId));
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
