"use server";

import { redirect } from "next/navigation";

import { messageRef } from "../../domain/message";
import { TransactionValidationError } from "../../domain/transaction";
import { eraseAllData } from "../../export/erase-data";
import { setDefaultPaymentMode } from "../../ledger/default-payment-mode";
import { withDatabase } from "../../storage/with-database";
import { confirmPassword } from "../auth/confirm-password";
import { readSessionToken, requireSession } from "../auth/session";
import { refreshData } from "../data-cache";
import { flashError, flashSuccess } from "../feedback/flash";
import { getTranslator } from "../translator";

const HOME_PATH = "/";

/** A mode saved as soon as it is chosen: the outcome is said beside the choice, no toast does. */
export async function saveDefaultPaymentModeAction(
  requested: unknown,
): Promise<{ saved: boolean }> {
  await requireSession();
  try {
    withDatabase((db) => setDefaultPaymentMode(db, requested));
    refreshData();
    return { saved: true };
  } catch (error) {
    // Only a tampered post sends an unknown mode: nothing to log then.
    if (!(error instanceof TransactionValidationError)) {
      console.error("Default payment mode action failed", error);
    }
    return { saved: false };
  }
}

/** Why nothing was erased. A new object each time, so the same refusal twice moves the focus twice. */
export interface EraseDataState {
  /** Absent when the password is not what went wrong. */
  field?: "password";
  message: string;
}

/**
 * Erases everything but the sign-in. It cannot be undone, so the current password is asked again.
 * The user stays signed in, on the empty app.
 */
export async function deleteAllDataAction(
  _previous: EraseDataState | null,
  formData: FormData,
): Promise<EraseDataState> {
  await requireSession();
  const translate = await getTranslator();
  const refusal = await confirmPassword(formData);
  if (refusal) {
    return { field: "password", message: translate(refusal) };
  }

  // `requireSession` has just read this token.
  const token = (await readSessionToken()) ?? "";
  let failures: unknown[];
  try {
    failures = withDatabase((db) => eraseAllData(db, token));
  } catch (error) {
    console.error("Erasing the data failed, nothing was erased:", error);
    return { message: translate(messageRef("dataEraseFailed")) };
  }

  refreshData();
  if (failures.length === 0) {
    await flashSuccess("dataErased");
  } else {
    console.error("The data is erased, but its traces are not all removed:", failures);
    await flashError(messageRef("dataTracesLeft"));
  }
  redirect(HOME_PATH);
}
