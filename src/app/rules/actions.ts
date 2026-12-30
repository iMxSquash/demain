"use server";

import { redirect } from "next/navigation";

import { messageRef, type FeedbackKey, type MessageRef } from "../../domain/message";
import type { AppDatabase } from "../../storage/database";
import { withDatabase } from "../../storage/with-database";
import { AccountNotFoundError } from "../../ledger/accounts";
import { CategoryNotFoundError } from "../../ledger/categories";
import {
  createRule,
  deleteRule,
  moveRule,
  RuleNotFoundError,
  updateRule,
} from "../../ledger/categorization-rules";
import { requireSession } from "../auth/session";
import { refreshData } from "../data-cache";
import { flashError, flashSuccess, runWithNotice } from "../feedback/flash";
import { getTranslator } from "../translator";
import {
  parseRuleInput,
  readRuleFormValues,
  type RuleFormInput,
  type RuleFormState,
} from "./rule-form-data";

/** Reads the form and writes the rule: null once saved, or the refusal to show in the form. */
async function saveRule(
  formData: FormData,
  write: (db: AppDatabase, input: RuleFormInput) => void,
): Promise<RuleFormState | null> {
  await requireSession();
  const translate = await getTranslator();
  const values = readRuleFormValues(formData);
  const parsed = parseRuleInput(formData, translate);
  if (!parsed.ok) {
    return { field: parsed.field, message: parsed.message, values };
  }

  try {
    withDatabase((db) => write(db, parsed.input));
  } catch (error) {
    if (error instanceof CategoryNotFoundError) {
      return {
        field: "categoryId",
        message: translate(messageRef("categoryGone")),
        values,
      };
    }
    if (error instanceof AccountNotFoundError) {
      return {
        field: "accountId",
        message: translate(messageRef("ruleAccountUnknown")),
        values,
      };
    }
    const ref = describeSaveFailure(error);
    await flashError(ref);
    return { message: translate(ref), values };
  }

  refreshData();
  return null;
}

function describeSaveFailure(error: unknown): MessageRef {
  if (error instanceof RuleNotFoundError) return messageRef("ruleGone");
  // Unexpected failures are logged with their detail, the user sees a generic message.
  console.error("Rule action failed", error);
  return messageRef("nothingSaved");
}

export async function createRuleAction(
  _previous: RuleFormState | null,
  formData: FormData,
): Promise<RuleFormState | null> {
  const state = await saveRule(formData, createRule);
  if (state === null) await flashSuccess("ruleCreated");
  return state;
}

export async function updateRuleAction(
  id: number,
  _previous: RuleFormState | null,
  formData: FormData,
): Promise<RuleFormState | null> {
  const state = await saveRule(formData, (db, input) => updateRule(db, id, input));
  if (state !== null) return state;

  await flashSuccess("ruleSaved");
  redirect("/rules");
}

function describeChangeFailure(error: unknown): MessageRef {
  // Already gone since the page was loaded: the refreshed page shows it.
  if (error instanceof RuleNotFoundError) return messageRef("ruleGone");
  console.error("Rule change failed", error);
  return messageRef("ruleNotChanged");
}

async function changeRules(
  change: (db: AppDatabase) => void,
  success?: FeedbackKey,
): Promise<void> {
  await requireSession();
  await runWithNotice(() => withDatabase(change), {
    success,
    describeFailure: describeChangeFailure,
  });
  refreshData();
}

export async function moveRuleAction(id: number, direction: "up" | "down"): Promise<void> {
  await changeRules((db) => moveRule(db, id, direction));
}

export async function deleteRuleAction(id: number): Promise<void> {
  await changeRules((db) => deleteRule(db, id), "ruleDeleted");
}
