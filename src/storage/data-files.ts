import { readdirSync } from "node:fs";

// Names only, without SQLite: the updater reads this module too, and it has no packages.
export const DATABASE_FILE_NAME = "demain.db";
/** The database of a version that did not start, put aside when an update is undone. */
export const FAILED_UPDATE_FILE_NAME = "failed-update.db";
/** Mode of the plain copies of the data. */
export const OWNER_ONLY = 0o600;

export const MIGRATION_COPY_NAME = /^before-migration-.+\.db$/;

/** The complete copies made before migrations, newest first: their timestamp sorts by time as text. */
export function listMigrationCopies(dataDir: string): string[] {
  return readdirSync(dataDir)
    .filter((name) => MIGRATION_COPY_NAME.test(name))
    .sort()
    .reverse();
}
