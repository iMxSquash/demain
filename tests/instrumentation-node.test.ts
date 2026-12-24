import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import Database from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it, type MockInstance, vi } from "vitest";

import { initializeStorage } from "../src/instrumentation-node";
import {
  DATABASE_FILE_NAME,
  latestAppliedMigrationTime,
  latestKnownMigrationTime,
  migrateDatabase,
  openDatabase,
} from "../src/storage/database";
import { migrateUpTo } from "./storage/older-database";

const OLDER_MIGRATION = "0013_planned_items";
const OLD_COPIES = [
  "before-migration-2026-01-01T00-00-00-000Z.db",
  "before-migration-2026-02-01T00-00-00-000Z.db",
  "before-migration-2026-03-01T00-00-00-000Z.db",
];

describe("startup", () => {
  let dataDir: string;
  let exit: MockInstance;
  let log: MockInstance;

  beforeEach(() => {
    dataDir = mkdtempSync(path.join(tmpdir(), "demain-test-"));
    vi.stubEnv("DEMAIN_DATA_DIR", dataDir);
    vi.stubEnv("DEMAIN_SETUP_TOKEN", "");
    exit = vi.spyOn(process, "exit").mockImplementation((() => undefined) as never);
    log = vi.spyOn(console, "error").mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    rmSync(dataDir, { recursive: true, force: true });
  });

  function createOlderDatabase(directory = dataDir): void {
    const workDir = mkdtempSync(path.join(tmpdir(), "demain-test-migrations-"));
    const db = openDatabase(directory);
    migrateUpTo(db, workDir, OLDER_MIGRATION);
    db.$client.exec("insert into settings (key, value) values ('locale', 'fr')");
    db.$client.close();
    rmSync(workDir, { recursive: true, force: true });
  }

  function createNewerDatabase(): void {
    const db = openDatabase(dataDir);
    migrateDatabase(db);
    db.$client
      .prepare("insert into __drizzle_migrations (hash, created_at) values ('future', ?)")
      .run(Date.UTC(2999, 0, 1));
    db.$client.close();
  }

  /** Every file the copies left, complete or not. */
  function copies(): string[] {
    return readdirSync(dataDir)
      .filter((name) => name.startsWith("before-migration"))
      .sort();
  }

  function read<T>(file: string, query: (sqlite: Database.Database) => T): T {
    const sqlite = new Database(path.join(dataDir, file));
    try {
      return query(sqlite);
    } finally {
      sqlite.close();
    }
  }

  const locale = (sqlite: Database.Database) =>
    sqlite.prepare("select value from settings where key = 'locale'").pluck().get();

  it("copies the database before the pending migrations, readable by its owner only", async () => {
    createOlderDatabase();

    await initializeStorage();

    expect(exit).not.toHaveBeenCalled();
    expect(copies()).toEqual([
      expect.stringMatching(/^before-migration-\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d-\d{3}Z\.db$/),
    ]);
    const copy = copies()[0] ?? "";
    expect(statSync(path.join(dataDir, copy)).mode & 0o777).toBe(0o600);
    expect(read(copy, locale)).toBe("fr");
    expect(read(copy, latestAppliedMigrationTime)).toBeLessThan(latestKnownMigrationTime());
    expect(read(DATABASE_FILE_NAME, locale)).toBe("fr");
    expect(read(DATABASE_FILE_NAME, latestAppliedMigrationTime)).toBe(latestKnownMigrationTime());
  });

  it("makes no copy of a new database, nor when nothing is pending", async () => {
    await initializeStorage();
    expect(read(DATABASE_FILE_NAME, latestAppliedMigrationTime)).toBe(latestKnownMigrationTime());
    expect(copies()).toEqual([]);

    await initializeStorage();
    expect(copies()).toEqual([]);
    expect(exit).not.toHaveBeenCalled();
  });

  it("keeps the three newest copies", async () => {
    createOlderDatabase();
    for (const name of OLD_COPIES) {
      writeFileSync(path.join(dataDir, name), "");
    }

    await initializeStorage();

    expect(copies()).toHaveLength(3);
    expect(copies().slice(0, 2)).toEqual(OLD_COPIES.slice(1));
    expect(read(copies()[2] ?? "", locale)).toBe("fr");
  });

  it("keeps the copy just made when the others are dated later", async () => {
    createOlderDatabase();
    const later = OLD_COPIES.map((name) => name.replace("2026", "2999"));
    for (const name of later) {
      writeFileSync(path.join(dataDir, name), "");
    }

    await initializeStorage();

    expect(copies()).toHaveLength(3);
    expect(copies().slice(1)).toEqual(later.slice(1));
    expect(read(copies()[0] ?? "", locale)).toBe("fr");
  });

  it("stops before migrating when the copy fails", async () => {
    createOlderDatabase();
    const before = read(DATABASE_FILE_NAME, latestAppliedMigrationTime);
    vi.spyOn(Database.prototype, "backup").mockRejectedValue(new Error("database or disk is full"));

    await initializeStorage();

    expect(exit).toHaveBeenCalledWith(1);
    expect(log).toHaveBeenCalledWith(expect.stringContaining("database or disk is full"));
    expect(read(DATABASE_FILE_NAME, latestAppliedMigrationTime)).toBe(before);
    expect(copies()).toEqual([]);
  });

  it("a failed migration leaves the data and the older copies as they were", async () => {
    createOlderDatabase();
    // The pending migrations create this table: they fail on it.
    read(DATABASE_FILE_NAME, (sqlite) => sqlite.exec("create table scenarios (id integer)"));
    const before = read(DATABASE_FILE_NAME, latestAppliedMigrationTime);
    for (const name of OLD_COPIES) {
      writeFileSync(path.join(dataDir, name), "");
    }

    await initializeStorage();

    expect(exit).toHaveBeenCalledWith(1);
    expect(read(DATABASE_FILE_NAME, latestAppliedMigrationTime)).toBe(before);
    expect(copies()).toEqual(OLD_COPIES);
  });

  it("refuses a newer database and names the newest copy this version can open", async () => {
    createNewerDatabase();
    const usable = OLD_COPIES[0] ?? "";
    const older = path.join(dataDir, "older");
    createOlderDatabase(older);
    writeFileSync(path.join(dataDir, usable), readFileSync(path.join(older, DATABASE_FILE_NAME)));
    writeFileSync(
      path.join(dataDir, OLD_COPIES[1] ?? ""),
      readFileSync(path.join(dataDir, DATABASE_FILE_NAME)),
    );
    writeFileSync(path.join(dataDir, OLD_COPIES[2] ?? ""), "not a database");

    await initializeStorage();

    expect(exit).toHaveBeenCalledWith(1);
    expect(log).toHaveBeenCalledWith(expect.stringContaining(`restore the copy ${usable}`));
    expect(copies()).toEqual(OLD_COPIES);
    expect(read(DATABASE_FILE_NAME, latestAppliedMigrationTime)).toBe(Date.UTC(2999, 0, 1));
  });

  it("refuses a newer database without a copy and says which version to run", async () => {
    createNewerDatabase();

    await initializeStorage();

    expect(exit).toHaveBeenCalledWith(1);
    expect(log).toHaveBeenCalledWith(
      expect.stringContaining("Run the version that last used this database, or a newer one."),
    );
    expect(log).toHaveBeenCalledWith(expect.stringContaining("No copy"));
    expect(copies()).toEqual([]);
  });
});
