import { type Dirent, readdirSync, rmSync } from "node:fs";
import path from "node:path";

import type { SQLiteTable } from "drizzle-orm/sqlite-core";

import { revokeOtherSessions } from "../auth/sessions";
import type { AppDatabase } from "../storage/database";
import {
  accounts,
  balanceAssertions,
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
import { isMigrationCopy } from "../storage/upgrade";
import { BEFORE_RESTORE_FILE_NAME, SCRATCH_DIR_PREFIX } from "./snapshot";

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
  accounts,
  categories,
  exchangeRates,
  settings,
];

// What SQLite leaves beside a file it was writing when the process stopped.
const SQLITE_SIDE_FILE = /-(?:journal|wal|shm)$/;

/**
 * Erases the user's data and signs the other devices out, in one transaction: an error thrown from
 * here leaves everything as it was. Then removes what SQLite and the app keep of the erased rows on
 * the disk. The failures of that second part are returned, since the data is already gone; calling
 * this again retries it.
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
  // Each step on its own: a copy that cannot be removed must not save the others.
  const attempt = (step: () => void) => {
    try {
      step();
    } catch (error) {
      failures.push(error);
    }
  };
  attempt(() => {
    const dataDir = path.dirname(db.$client.name);
    for (const { name } of readdirSync(dataDir, { withFileTypes: true }).filter(isCopy)) {
      attempt(() => rmSync(path.join(dataDir, name), { recursive: true, force: true }));
    }
  });
  attempt(() => rewriteDatabaseFile(db));
  return failures;
}

function isCopy(entry: Dirent): boolean {
  if (entry.isDirectory()) {
    return entry.name.startsWith(SCRATCH_DIR_PREFIX);
  }
  const name = entry.name.replace(SQLITE_SIDE_FILE, "");
  return name === BEFORE_RESTORE_FILE_NAME || isMigrationCopy(name);
}

/** Deleted rows stay readable in the free pages of the file and in the WAL until both are rewritten. */
function rewriteDatabaseFile(db: AppDatabase): void {
  db.$client.exec("VACUUM");
  // A checkpoint held back by a reader does not throw: it says so in its result.
  if (db.$client.pragma("wal_checkpoint(TRUNCATE)", { simple: true }) !== 0) {
    throw new Error("The write-ahead log could not be truncated: the database is in use");
  }
}
