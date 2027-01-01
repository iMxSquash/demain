import { lstatSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";

// Without SQLite: the updater reads this module too, and it has no packages.
export const DATABASE_FILE_NAME = "demain.db";
/** The database of a version that did not start, put aside when an update is undone. */
export const FAILED_UPDATE_FILE_NAME = "failed-update.db";
/** The Enable Banking application. Never in the database, a snapshot or an export: it holds a private key. */
export const BANK_CREDENTIALS_FILE_NAME = "enable-banking.json";
/** Mode of the plain copies of the data, and of the private key. */
export const OWNER_ONLY = 0o600;

export const MIGRATION_COPY_NAME = /^before-migration-.+\.db$/;

/** The complete copies made before migrations, newest first: their timestamp sorts by time as text. */
export function listMigrationCopies(dataDir: string): string[] {
  return readdirSync(dataDir)
    .filter((name) => MIGRATION_COPY_NAME.test(name))
    .sort()
    .reverse();
}

/** Where `writeWhole` writes before the rename: a crash can leave it behind. */
export const partialFileOf = (file: string) => `${file}.partial`;

/** Renamed once complete, so a reader never sees half a file and a failure keeps the previous one. */
export function writeWhole(file: string, text: string, mode: number): void {
  const partial = partialFileOf(file);
  rmSync(partial, { recursive: true, force: true });
  try {
    // `wx` refuses a link put there in the meantime.
    writeFileSync(partial, text, { flag: "wx", mode });
    // A rename replaces a file or a link, not a folder.
    if (lstatSync(file, { throwIfNoEntry: false })?.isDirectory())
      rmSync(file, { recursive: true });
    renameSync(partial, file);
  } catch (error) {
    rmSync(partial, { recursive: true, force: true });
    throw error;
  }
}
