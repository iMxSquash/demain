import { chmodSync, existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { deleteBeforeRestoreCopyAction } from "../../../src/app/backup/actions";
import { decodeFlash } from "../../../src/app/feedback/flash-codec";
import { createSession } from "../../../src/auth/sessions";
import { type AppDatabase, migrateDatabase, openDatabase } from "../../../src/storage/database";

const mocks = vi.hoisted(() => ({
  sessionToken: undefined as string | undefined,
  flashes: [] as string[],
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: () => (mocks.sessionToken === undefined ? undefined : { value: mocks.sessionToken }),
    set: (_name: string, value: string) => mocks.flashes.push(value),
  }),
  headers: async () => new Headers(),
}));
vi.mock("next/server", () => ({ connection: async () => undefined }));
vi.mock("next/navigation", () => ({
  redirect: (location: string) => {
    throw new Error(`redirect:${location}`);
  },
}));

describe("deleting the copy made before the last restore", () => {
  let dataDir: string;
  let copy: string;
  let db: AppDatabase;

  beforeEach(() => {
    dataDir = mkdtempSync(path.join(tmpdir(), "demain-test-"));
    vi.stubEnv("DEMAIN_DATA_DIR", dataDir);
    vi.stubEnv("DEMAIN_SETUP_TOKEN", "");
    db = openDatabase(dataDir);
    migrateDatabase(db);
    mocks.sessionToken = createSession(db, new Date(), { mfaPending: false });
    mocks.flashes.length = 0;
    copy = path.join(dataDir, "before-restore.db");
    writeFileSync(copy, "content");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    db.$client.close();
    rmSync(dataDir, { recursive: true, force: true });
  });

  const outcomes = () =>
    mocks.flashes.map((value) => {
      const flash = decodeFlash(value);
      return [flash?.kind, flash?.ref.key];
    });

  it("deletes the file, then says there is nothing left to delete", async () => {
    await deleteBeforeRestoreCopyAction();
    expect(existsSync(copy)).toBe(false);

    await deleteBeforeRestoreCopyAction();
    expect(outcomes()).toEqual([
      ["success", "backupCopyDeleted"],
      ["error", "backupCopyMissing"],
    ]);
  });

  it("refuses a visitor without a session, or one who still owes the second factor", async () => {
    mocks.sessionToken = undefined;
    await expect(deleteBeforeRestoreCopyAction()).rejects.toThrow("redirect:/login");

    mocks.sessionToken = createSession(db, new Date(), { mfaPending: true });
    await expect(deleteBeforeRestoreCopyAction()).rejects.toThrow("redirect:/login");

    expect(existsSync(copy)).toBe(true);
  });

  it("says so when the file cannot be deleted", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);
    chmodSync(dataDir, 0o500);
    try {
      await deleteBeforeRestoreCopyAction();
    } finally {
      chmodSync(dataDir, 0o700);
    }

    expect(outcomes()).toEqual([["error", "backupFailed"]]);
    expect(logged).toHaveBeenCalledOnce();
    expect(existsSync(copy)).toBe(true);
  });
});
