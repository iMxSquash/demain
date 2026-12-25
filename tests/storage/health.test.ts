import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { GET } from "../../src/app/health/route";
import { DATABASE_FILE_NAME } from "../../src/storage/data-files";
import { migrateDatabase, openDatabase } from "../../src/storage/database";
import { isDatabaseReadable } from "../../src/storage/health";

vi.mock("next/server", async (original) => ({
  ...(await original<typeof import("next/server")>()),
  connection: async () => {},
}));

let dataDir: string;

beforeEach(() => {
  dataDir = mkdtempSync(path.join(tmpdir(), "demain-test-"));
  vi.stubEnv("DEMAIN_DATA_DIR", dataDir);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  rmSync(dataDir, { recursive: true, force: true });
});

function createDatabase() {
  const db = openDatabase(dataDir);
  migrateDatabase(db);
  return db;
}

describe("isDatabaseReadable", () => {
  it("accepts a migrated database", () => {
    createDatabase().$client.close();

    expect(isDatabaseReadable(dataDir)).toBe(true);
  });

  it("does not wait for a writer, as during an import", () => {
    const db = createDatabase();
    db.$client.exec("begin exclusive");

    expect(isDatabaseReadable(dataDir)).toBe(true);

    db.$client.close();
  });

  it("refuses a missing database without creating it", () => {
    expect(isDatabaseReadable(dataDir)).toBe(false);
    expect(readdirSync(dataDir)).toEqual([]);
  });

  it("refuses a missing data directory without creating it", () => {
    const missing = path.join(dataDir, "missing");

    expect(isDatabaseReadable(missing)).toBe(false);
    expect(existsSync(missing)).toBe(false);
  });

  it("refuses a file that is not a database", () => {
    writeFileSync(path.join(dataDir, DATABASE_FILE_NAME), "not a database".repeat(100));

    expect(isDatabaseReadable(dataDir)).toBe(false);
  });

  it("refuses a database whose migrations have not run", () => {
    openDatabase(dataDir).$client.close();

    expect(isDatabaseReadable(dataDir)).toBe(false);
  });
});

describe("GET /health", () => {
  it("answers 200 with only a status", async () => {
    createDatabase().$client.close();

    const response = await GET();

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).toEqual({ status: "ok" });
  });

  it("answers 503 with only a status when the database cannot be read", async () => {
    const response = await GET();

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ status: "error" });
  });
});
