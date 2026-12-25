import {
  chmodSync,
  constants,
  copyFileSync,
  existsSync,
  lstatSync,
  renameSync,
  rmSync,
} from "node:fs";
import path from "node:path";

import {
  DATABASE_FILE_NAME,
  FAILED_UPDATE_FILE_NAME,
  listMigrationCopies,
  OWNER_ONLY,
} from "../src/storage/data-files.ts";
import { giveToOwner } from "../src/storage/update-files.ts";

/**
 * Puts back the copy made before the migrations of a version that did not start. The database it
 * replaces is put aside, nothing is deleted. Without a new copy, no migration was applied and the
 * previous version still reads the database: it stays. The app must be stopped.
 */
export function restoreDatabase(dataDir: string, copiesBefore: readonly string[]): boolean {
  // The oldest one: it is the closest to what the previous version left.
  const copy = listMigrationCopies(dataDir)
    .filter((name) => !copiesBefore.includes(name))
    .at(-1);
  if (copy === undefined) return false;

  const source = path.join(dataDir, copy);
  const database = path.join(dataDir, DATABASE_FILE_NAME);
  const aside = path.join(dataDir, FAILED_UPDATE_FILE_NAME);
  const partial = `${database}.partial`;
  // Root would follow a link out of the data directory.
  if (!lstatSync(source).isFile()) throw new Error(`${copy} is not a file`);

  rmSync(partial, { force: true });
  copyFileSync(source, partial, constants.COPYFILE_EXCL);
  chmodSync(partial, OWNER_ONLY);
  giveToOwner(partial, dataDir);

  // The write-ahead log first, and with its database: the last changes can be only there.
  for (const suffix of ["-wal", ""]) {
    if (existsSync(database + suffix)) renameSync(database + suffix, aside + suffix);
  }
  rmSync(`${database}-shm`, { force: true });
  renameSync(partial, database);
  return true;
}

export function removeFailedDatabase(dataDir: string): void {
  for (const suffix of ["", "-wal", "-shm"]) {
    rmSync(path.join(dataDir, FAILED_UPDATE_FILE_NAME + suffix), { force: true });
  }
}
