import { mkdirSync, readFileSync } from "node:fs";
import path from "node:path";

import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { z } from "zod";

import * as schema from "./schema.ts";

export const DATABASE_FILE_NAME = "demain.db";
/** Mode of the plain copies of the data. */
export const OWNER_ONLY = 0o600;

// Resolved from the working directory: the app is always started from the
// project root (or the image workdir), where drizzle-kit writes its output.
const MIGRATIONS_FOLDER = path.join(process.cwd(), "drizzle");

const journalSchema = z.object({ entries: z.array(z.object({ when: z.number() })).min(1) });

export type AppDatabase = ReturnType<typeof openDatabase>;

export function openDatabase(dataDir: string) {
  mkdirSync(dataDir, { recursive: true });

  const sqlite = new Database(path.join(dataDir, DATABASE_FILE_NAME));
  // WAL: readers are not blocked by the single writer.
  sqlite.pragma("journal_mode = WAL");
  // SQLite ignores foreign keys unless asked, per connection.
  sqlite.pragma("foreign_keys = ON");

  return drizzle(sqlite, { schema });
}

export function migrateDatabase(db: AppDatabase): void {
  migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });
}

/**
 * Creation time of the newest migration this build knows, as drizzle records
 * it. A database whose latest migration is newer comes from a later release.
 */
export function latestKnownMigrationTime(): number {
  const journal = journalSchema.parse(
    JSON.parse(readFileSync(path.join(MIGRATIONS_FOLDER, "meta", "_journal.json"), "utf8")),
  );
  return Math.max(...journal.entries.map((entry) => entry.when));
}

/**
 * Creation time of the newest migration applied to a database, null when there
 * is none. Throws a SqliteError without the table drizzle keeps them in: only a
 * database made by Demain has it.
 */
export function latestAppliedMigrationTime(sqlite: Database.Database): number | null {
  return (
    sqlite
      .prepare<[], { latest: number | null }>(
        "select max(created_at) as latest from __drizzle_migrations",
      )
      .get()?.latest ?? null
  );
}
