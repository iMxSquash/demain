import path from "node:path";

import Database from "better-sqlite3";

import { DATABASE_FILE_NAME } from "./data-files";
import { latestAppliedMigrationTime } from "./database";

/**
 * Whether the migrated database can be read. Opened read-only, unlike
 * `openDatabase`: a check must not create the missing file it looks for.
 */
export function isDatabaseReadable(dataDir: string): boolean {
  try {
    const sqlite = new Database(path.join(dataDir, DATABASE_FILE_NAME), {
      readonly: true,
      fileMustExist: true,
      // The wait for a lock blocks the server, and Docker gives up after 5 s.
      timeout: 1000,
    });
    try {
      return latestAppliedMigrationTime(sqlite) !== null;
    } finally {
      sqlite.close();
    }
  } catch (error) {
    console.error("Health check: the database cannot be read:", error);
    return false;
  }
}
