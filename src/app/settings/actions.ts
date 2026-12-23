"use server";

import { TransactionValidationError } from "../../domain/transaction";
import { setDefaultPaymentMode } from "../../ledger/default-payment-mode";
import { withDatabase } from "../../storage/with-database";
import { requireSession } from "../auth/session";
import { refreshData } from "../data-cache";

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
