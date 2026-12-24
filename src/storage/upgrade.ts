import { readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

import Database from "better-sqlite3";

import {
  type AppDatabase,
  latestAppliedMigrationTime,
  latestKnownMigrationTime,
  migrateDatabase,
  OWNER_ONLY,
} from "./database.ts";

const COPY_NAME = /^before-migration-.+\.db$/;
// Renamed once complete, so a copy cut short is never taken for a good one.
const PARTIAL_COPY_FILE_NAME = "before-migration.partial.db";
const COPIES_KEPT = 3;

/** A refusal to start the owner can act on: its message is enough, without a stack trace. */
export class UpgradeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UpgradeError";
  }
}

/**
 * Brings the database to the schema of this build. The data is copied next to
 * the database before any pending migration, and a database made by a newer
 * release is refused untouched.
 */
export async function upgradeDatabase(db: AppDatabase): Promise<void> {
  const dataDir = path.dirname(db.$client.name);
  const applied = hasMigrations(db.$client) ? latestAppliedMigrationTime(db.$client) : null;
  const known = latestKnownMigrationTime();

  if (applied !== null && applied > known) {
    throw new UpgradeError(newerDatabaseMessage(dataDir, known));
  }

  const copy = applied !== null && applied < known ? await copyDatabase(db, dataDir) : null;
  try {
    migrateDatabase(db);
  } catch (error) {
    // The migrations were rolled back, so the copy repeats the database. Kept, a
    // container restarting in a loop would fill the disk with them.
    if (copy !== null) {
      rmSync(copy, { force: true });
    }
    throw error;
  }
  if (copy !== null) {
    deleteOldCopies(dataDir, path.basename(copy));
  }
}

/** False for a new database: drizzle creates the table with the first migration. */
function hasMigrations(sqlite: Database.Database): boolean {
  return (
    sqlite
      .prepare("select 1 from sqlite_master where type = 'table' and name = '__drizzle_migrations'")
      .get() !== undefined
  );
}

async function copyDatabase(db: AppDatabase, dataDir: string): Promise<string> {
  const partial = path.join(dataDir, PARTIAL_COPY_FILE_NAME);
  // No colon: some file systems refuse it.
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  const copy = path.join(dataDir, `before-migration-${timestamp}.db`);
  try {
    rmSync(partial, { force: true });
    // Created first: SQLite would give the file the default permissions.
    writeFileSync(partial, "", { mode: OWNER_ONLY });
    await db.$client.backup(partial);
    renameSync(partial, copy);
    return copy;
  } catch (error) {
    rmSync(partial, { force: true });
    const reason = error instanceof Error ? error.message : "unknown error";
    throw new UpgradeError(
      `The database could not be copied before its migrations (${reason}), so none was applied and the data is unchanged.\nCheck the free space and the permissions of ${dataDir}, then start Demain again.`,
    );
  }
}

/** A copy made before migrations, a cut-short one included. */
export function isMigrationCopy(name: string): boolean {
  return COPY_NAME.test(name) || name === PARTIAL_COPY_FILE_NAME;
}

/** Newest first: the timestamp of the names sorts by time as text. */
function listCopies(dataDir: string): string[] {
  return readdirSync(dataDir)
    .filter((name) => COPY_NAME.test(name))
    .sort()
    .reverse();
}

/** The copy just made always stays: a clock set back would date it before the others. */
function deleteOldCopies(dataDir: string, latest: string): void {
  const others = listCopies(dataDir).filter((name) => name !== latest);
  for (const name of others.slice(COPIES_KEPT - 1)) {
    rmSync(path.join(dataDir, name), { force: true });
  }
}

function newerDatabaseMessage(dataDir: string, known: number): string {
  const copy = listCopies(dataDir).find((name) => isReadable(path.join(dataDir, name), known));
  const restore =
    copy === undefined
      ? "No copy in the data directory suits this version."
      : `To stay on this version, restore the copy ${copy}: what was entered since is lost.`;
  return `The database comes from a newer version of Demain, so this version does not start. Nothing was changed.\nRun the version that last used this database, or a newer one.\n${restore}\nSee docs/BACKUPS.md, "Going back to the previous version".`;
}

/** Copies can come from several upgrades: only one this build can open is worth naming. */
function isReadable(file: string, known: number): boolean {
  let candidate: Database.Database | undefined;
  try {
    candidate = new Database(file, { fileMustExist: true });
    const applied = latestAppliedMigrationTime(candidate);
    return applied !== null && applied <= known;
  } catch {
    return false;
  } finally {
    candidate?.close();
  }
}
