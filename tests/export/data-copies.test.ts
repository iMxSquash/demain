import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  symlinkSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { BackupError } from "../../src/export/backup-error";
import { beforeRestoreCopyDate, deleteBeforeRestoreCopy } from "../../src/export/data-copies";

describe("the copy made before the last restore", () => {
  let dataDir: string;

  beforeEach(() => {
    dataDir = mkdtempSync(path.join(tmpdir(), "demain-test-"));
  });

  afterEach(() => {
    rmSync(dataDir, { recursive: true, force: true });
  });

  const write = (name: string) => writeFileSync(path.join(dataDir, name), "content");

  it("is dated by its file, and has no date when there is none", () => {
    expect(beforeRestoreCopyDate(dataDir)).toBeNull();

    write("before-restore.db");
    const madeAt = new Date("2026-12-11T10:00:00.000Z");
    utimesSync(path.join(dataDir, "before-restore.db"), madeAt, madeAt);

    expect(beforeRestoreCopyDate(dataDir)).toEqual(madeAt);
  });

  it("is deleted with its side files, and nothing else", () => {
    const kept = [
      "demain.db",
      "demain.db-wal",
      "demain.db-shm",
      "before-migration-2026-12-24T09-30-00-000Z.db",
      "my-before-restore.db",
    ];
    for (const name of [...kept, "before-restore.db", "before-restore.db-journal"]) write(name);
    mkdirSync(path.join(dataDir, ".snapshot-running"));

    deleteBeforeRestoreCopy(dataDir);

    expect(readdirSync(dataDir).sort()).toEqual([...kept, ".snapshot-running"].sort());
  });

  it("is only ever a real file: a link of that name is not shown as a copy", () => {
    write("elsewhere.db");
    symlinkSync(path.join(dataDir, "elsewhere.db"), path.join(dataDir, "before-restore.db"));

    expect(beforeRestoreCopyDate(dataDir)).toBeNull();
  });

  it("cannot be deleted twice: the second time is a refusal the user can read", () => {
    expect(() => deleteBeforeRestoreCopy(dataDir)).toThrow(new BackupError("copyMissing"));
  });
});
