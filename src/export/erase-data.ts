import path from "node:path";

import type { SQLiteTable } from "drizzle-orm/sqlite-core";

import { revokeOtherSessions } from "../auth/sessions";
import { deleteBankCredentials } from "../storage/bank-credentials";
import type { AppDatabase } from "../storage/database";
import {
  accounts,
  balanceAssertions,
  bankAccounts,
  bankConnections,
  bankRows,
  categories,
  categorizationRules,
  estimateOverrides,
  exchangeRates,
  importBatches,
  modifications,
  occurrenceOverrides,
  plannedItems,
  plannedItemVersions,
  scenarios,
  settings,
  transactions,
} from "../storage/schema";
import { deleteAllCopies } from "./data-copies";

/** Every table of the user's data, the referencing ones first. The sign-in tables are kept. */
export const ERASED_TABLES: readonly SQLiteTable[] = [
  occurrenceOverrides,
  plannedItemVersions,
  transactions,
  plannedItems,
  modifications,
  scenarios,
  estimateOverrides,
  balanceAssertions,
  importBatches,
  categorizationRules,
  bankRows,
  bankAccounts,
  bankConnections,
  accounts,
  categories,
  exchangeRates,
  settings,
];

/**
 * Erases the user's data and signs the other devices out, in one transaction: an error thrown from
 * here leaves everything as it was. Then removes the key of the bank application, and what SQLite
 * and the app keep of the erased rows on the disk. The failures of that second part are returned,
 * since the data is already gone; calling this again retries it.
 */
export function eraseAllData(db: AppDatabase, currentToken: string): unknown[] {
  db.transaction(
    () => {
      // `restrict` is checked row by row, so an account cannot go while another one points at it.
      db.update(accounts).set({ overflowAccountId: null }).run();
      for (const table of ERASED_TABLES) {
        db.delete(table).run();
      }
      revokeOtherSessions(db, currentToken);
    },
    { behavior: "immediate" },
  );

  const failures: unknown[] = [];
  // Each step on its own: copies that cannot be listed must not keep the file from being rewritten.
  const attempt = (step: () => void) => {
    try {
      step();
    } catch (error) {
      failures.push(error);
    }
  };
  const dataDir = path.dirname(db.$client.name);
  attempt(() => failures.push(...deleteAllCopies(dataDir)));
  attempt(() => deleteBankCredentials(dataDir));
  attempt(() => rewriteDatabaseFile(db));
  return failures;
}

/** Deleted rows stay readable in the free pages of the file and in the WAL until both are rewritten. */
function rewriteDatabaseFile(db: AppDatabase): void {
  db.$client.exec("VACUUM");
  // A checkpoint held back by a reader does not throw: it says so in its result.
  if (db.$client.pragma("wal_checkpoint(TRUNCATE)", { simple: true }) !== 0) {
    throw new Error("The write-ahead log could not be truncated: the database is in use");
  }
}
