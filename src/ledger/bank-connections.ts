import type { AppDatabase } from "../storage/database";
import { bankConnections } from "../storage/schema";

/** An ended consent counts: it can still be renewed with the same application. */
export function hasBankConnection(db: AppDatabase): boolean {
  return db.select({ id: bankConnections.id }).from(bankConnections).limit(1).get() !== undefined;
}
