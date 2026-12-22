import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { vi } from "vitest";

import { migrateDatabase, openDatabase, type AppDatabase } from "../../../src/storage/database";

export const TODAY = "2026-12-07";

/** Freezes the day and gives the pages a fresh database filled by `seed`. Returns the clean-up. */
export function openSeededDataDir(seed: (db: AppDatabase) => void): () => void {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(`${TODAY}T12:00:00Z`));
  const dataDir = mkdtempSync(path.join(tmpdir(), "demain-test-"));
  vi.stubEnv("DEMAIN_DATA_DIR", dataDir);
  const db = openDatabase(dataDir);
  migrateDatabase(db);
  seed(db);
  db.$client.close();
  return () => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    rmSync(dataDir, { recursive: true, force: true });
  };
}

export const countOf = (html: string, pattern: RegExp) => [...html.matchAll(pattern)].length;
