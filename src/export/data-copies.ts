import { type Dirent, lstatSync, readdirSync, rmSync } from "node:fs";
import path from "node:path";

import { FAILED_UPDATE_FILE_NAME } from "../storage/data-files";
import { isMigrationCopy } from "../storage/upgrade";
import { BackupError } from "./backup-error";
import { BEFORE_RESTORE_FILE_NAME, SCRATCH_DIR_PREFIX } from "./snapshot";

// What SQLite leaves beside a file it was writing when the process stopped.
const SQLITE_SIDE_FILE = /-(?:journal|wal|shm)$/;

const withoutSideSuffix = (name: string) => name.replace(SQLITE_SIDE_FILE, "");

function isScratchDirectory(entry: Dirent): boolean {
  return entry.isDirectory() && entry.name.startsWith(SCRATCH_DIR_PREFIX);
}

function isCopy(entry: Dirent): boolean {
  if (entry.isDirectory()) {
    return isScratchDirectory(entry);
  }
  const name = withoutSideSuffix(entry.name);
  return (
    name === BEFORE_RESTORE_FILE_NAME || name === FAILED_UPDATE_FILE_NAME || isMigrationCopy(name)
  );
}

/** Each entry on its own: one that cannot be removed must not save the others. Returns the failures. */
function removeEntries(dataDir: string, matches: (entry: Dirent) => boolean): unknown[] {
  const failures: unknown[] = [];
  for (const { name } of readdirSync(dataDir, { withFileTypes: true }).filter(matches)) {
    try {
      rmSync(path.join(dataDir, name), { recursive: true, force: true });
    } catch (error) {
      failures.push(error);
    }
  }
  return failures;
}

/** Removes every copy of the data the app keeps beside the database. Returns the failures. */
export function deleteAllCopies(dataDir: string): unknown[] {
  return removeEntries(dataDir, isCopy);
}

/**
 * Removes the plain copies a crash left in the middle of a snapshot. Only at startup: later, one of
 * them can be a snapshot in progress. Returns the failures.
 */
export function deleteLeftoverScratchDirectories(dataDir: string): unknown[] {
  return removeEntries(dataDir, isScratchDirectory);
}

/** When the last restore put aside what it replaced. Null: there is no such copy. */
export function beforeRestoreCopyDate(dataDir: string): Date | null {
  const entry = lstatSync(path.join(dataDir, BEFORE_RESTORE_FILE_NAME), { throwIfNoEntry: false });
  return entry?.isFile() ? entry.mtime : null;
}

export function deleteBeforeRestoreCopy(dataDir: string): void {
  if (beforeRestoreCopyDate(dataDir) === null) {
    throw new BackupError("copyMissing");
  }
  const [failure] = removeEntries(
    dataDir,
    (entry) => entry.isFile() && withoutSideSuffix(entry.name) === BEFORE_RESTORE_FILE_NAME,
  );
  if (failure !== undefined) {
    throw failure;
  }
}
