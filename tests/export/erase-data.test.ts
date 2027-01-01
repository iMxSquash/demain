import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { getTableName, is } from "drizzle-orm";
import { getTableConfig, SQLiteTable } from "drizzle-orm/sqlite-core";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createSession, getSession } from "../../src/auth/sessions";
import { ERASED_TABLES, eraseAllData } from "../../src/export/erase-data";
import { BEFORE_RESTORE_FILE_NAME } from "../../src/export/snapshot";
import { readBankCredentials } from "../../src/storage/bank-credentials";
import { BANK_CREDENTIALS_FILE_NAME, DATABASE_FILE_NAME } from "../../src/storage/data-files";
import { type AppDatabase, migrateDatabase, openDatabase } from "../../src/storage/database";
import * as schema from "../../src/storage/schema";
import { saveTestBankCredentials } from "../bank-credentials";

const NOW = new Date("2026-03-01T10:00:00.000Z");
const LABEL = "Zanzibar-7f3a-label";
/** Kept on purpose. A new table goes here or in `ERASED_TABLES`. */
const KEPT_TABLES = ["owner", "sessions"];
/** Tables that are not in the schema: drizzle's own, which records the migrations applied. */
const MIGRATIONS_TABLE = "__drizzle_migrations";

const erasedNames = ERASED_TABLES.map((table) => getTableName(table));

describe("erasing all data", () => {
  let dataDir: string;
  let db: AppDatabase;
  let token: string;

  beforeEach(() => {
    dataDir = mkdtempSync(path.join(tmpdir(), "demain-test-"));
    db = openDatabase(dataDir);
    migrateDatabase(db);
    db.insert(schema.owner)
      .values({
        id: 1,
        passwordHash: "hash",
        totpSecret: "secret",
        totpLastStep: 12,
        backupCodeHashes: '["code"]',
        createdAt: NOW.toISOString(),
      })
      .run();
    token = createSession(db, NOW, { mfaPending: false });
    fillEveryTable(db);
  });

  afterEach(() => {
    db.$client.close();
    rmSync(dataDir, { recursive: true, force: true });
  });

  const rowCount = (name: string) =>
    db.$client.prepare(`select count(*) from "${name}"`).pluck().get() as number;
  const rowCounts = () => Object.fromEntries(erasedNames.map((name) => [name, rowCount(name)]));

  function filesHolding(text: string): string[] {
    return readdirSync(dataDir, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => path.join(entry.parentPath, entry.name))
      .filter((file) => readFileSync(file).includes(text));
  }

  it("handles every table of the schema: each one is erased or kept on purpose", () => {
    const inSchema = Object.values(schema)
      .filter((value) => is(value, SQLiteTable))
      .map((table) => getTableConfig(table).name);
    const inDatabase = db.$client
      .prepare("select name from sqlite_master where type = 'table' and name not like 'sqlite_%'")
      .pluck()
      .all();

    expect([...erasedNames, ...KEPT_TABLES].sort()).toEqual(inSchema.sort());
    expect([...inSchema, MIGRATIONS_TABLE].sort()).toEqual(inDatabase.sort());
  });

  it("erases a table before the ones it references", () => {
    for (const [position, table] of ERASED_TABLES.entries()) {
      for (const key of getTableConfig(table).foreignKeys) {
        const target = key.reference().foreignTable;
        if (target === table) continue;
        expect(
          erasedNames.indexOf(getTableName(target)),
          `${getTableName(table)} goes before ${getTableName(target)}`,
        ).toBeGreaterThan(position);
      }
    }
  });

  it("empties every table, linked and self-referencing rows included", () => {
    for (const [name, count] of Object.entries(rowCounts())) {
      expect(count, `${name} is filled before`).toBeGreaterThan(0);
    }

    expect(eraseAllData(db, token)).toEqual([]);

    expect(new Set(Object.values(rowCounts()))).toEqual(new Set([0]));
    expect(db.$client.pragma("integrity_check", { simple: true })).toBe("ok");
    expect(rowCount(MIGRATIONS_TABLE)).toBeGreaterThan(0);
  });

  it("changes nothing when a deletion fails", () => {
    const otherToken = createSession(db, NOW, { mfaPending: false });
    const copy = path.join(dataDir, BEFORE_RESTORE_FILE_NAME);
    writeFileSync(copy, LABEL);
    const before = rowCounts();
    // `settings` is the last table: everything else is already deleted when it refuses.
    db.$client.exec(
      "create trigger refuse before delete on settings begin select raise(abort, 'refused'); end",
    );

    expect(() => eraseAllData(db, token)).toThrow("refused");

    expect(rowCounts()).toEqual(before);
    expect(getSession(db, otherToken, NOW)).not.toBeNull();
    expect(existsSync(copy)).toBe(true);
  });

  it("keeps the account and the current session, and signs the others out", () => {
    const owner = db.select().from(schema.owner).all();
    const others = [
      createSession(db, NOW, { mfaPending: false }),
      createSession(db, NOW, { mfaPending: true }),
    ];

    eraseAllData(db, token);

    expect(db.select().from(schema.owner).all()).toEqual(owner);
    expect(getSession(db, token, NOW)).toEqual({ mfaPending: false });
    expect(others.map((other) => getSession(db, other, NOW))).toEqual([null, null]);
  });

  it("removes the copies the app made, with their side files, and nothing else", () => {
    const copies = [
      BEFORE_RESTORE_FILE_NAME,
      "before-migration-2026-12-24T09-30-00-000Z.db",
      "before-migration-2026-12-24T09-30-00-000Z.db-wal",
      "before-migration.partial.db",
      "before-migration.partial.db-journal",
      "failed-update.db",
      "failed-update.db-wal",
    ];
    const foreign = ["notes.txt", "my-before-restore.db", "before-migration-notes.txt"];
    for (const name of [...copies, ...foreign]) {
      writeFileSync(path.join(dataDir, name), "content");
    }
    mkdirSync(path.join(dataDir, ".snapshot-aB3dE6"));
    writeFileSync(path.join(dataDir, ".snapshot-aB3dE6", "database.db"), LABEL);

    expect(eraseAllData(db, token)).toEqual([]);

    const left = readdirSync(dataDir).filter((name) => !name.startsWith(DATABASE_FILE_NAME));
    expect(left.sort()).toEqual(foreign.sort());
  });

  it("removes the key of the bank application", () => {
    const keyLine = saveTestBankCredentials(dataDir);
    writeFileSync(path.join(dataDir, `${BANK_CREDENTIALS_FILE_NAME}.partial`), keyLine);

    expect(eraseAllData(db, token)).toEqual([]);

    expect(readBankCredentials(dataDir)).toBeNull();
    expect(filesHolding(keyLine)).toEqual([]);
  });

  it("finishes the other steps when the key of the bank application cannot be removed", () => {
    const locked = path.join(dataDir, BANK_CREDENTIALS_FILE_NAME);
    mkdirSync(locked);
    writeFileSync(path.join(locked, "content"), "");
    chmodSync(locked, 0o500);

    try {
      expect(eraseAllData(db, token)).toHaveLength(1);
    } finally {
      chmodSync(locked, 0o700);
    }

    expect(filesHolding(LABEL)).toEqual([]);
  });

  it("removes the other copies when one of them cannot be, and reports it", () => {
    const locked = path.join(dataDir, ".snapshot-locked");
    mkdirSync(locked);
    writeFileSync(path.join(locked, "database.db"), "content");
    // A folder listed before the other copies, whose content cannot be deleted.
    chmodSync(locked, 0o500);
    writeFileSync(path.join(dataDir, BEFORE_RESTORE_FILE_NAME), LABEL);

    try {
      expect(eraseAllData(db, token)).toHaveLength(1);
    } finally {
      chmodSync(locked, 0o700);
    }

    expect(filesHolding(LABEL)).toEqual([]);
    expect(eraseAllData(db, token)).toEqual([]);
    expect(existsSync(locked)).toBe(false);
  });

  it("leaves a known label in no file of the data directory", async () => {
    await db.$client.backup(path.join(dataDir, BEFORE_RESTORE_FILE_NAME));
    // Moves the label from the WAL to the database file, then writes it to the WAL again.
    db.$client.pragma("wal_checkpoint(TRUNCATE)");
    db.insert(schema.settings).values({ key: "again", value: LABEL }).run();
    expect(
      filesHolding(LABEL)
        .map((file) => path.basename(file))
        .sort(),
    ).toEqual([BEFORE_RESTORE_FILE_NAME, DATABASE_FILE_NAME, `${DATABASE_FILE_NAME}-wal`]);

    expect(eraseAllData(db, token)).toEqual([]);

    expect(filesHolding(LABEL)).toEqual([]);
    expect(statSync(path.join(dataDir, `${DATABASE_FILE_NAME}-wal`)).size).toBe(0);
  });

  it("reports a file it could not rewrite, and finishes on the next try", () => {
    const reader = openDatabase(dataDir);
    try {
      db.$client.pragma("busy_timeout = 10");
      reader.$client.exec("begin");
      reader.select().from(schema.accounts).all();

      expect(eraseAllData(db, token)).toHaveLength(1);

      expect(rowCount("accounts")).toBe(0);
    } finally {
      reader.$client.close();
    }

    expect(eraseAllData(db, token)).toEqual([]);
    expect(filesHolding(LABEL)).toEqual([]);
  });
});

/** One linked row at least in each table, with every reference the schema allows. */
function fillEveryTable(db: AppDatabase): void {
  const account = { kind: "savings", currency: "EUR", openingDate: "2026-01-01" } as const;
  db.insert(schema.accounts)
    .values([
      { id: 1, name: LABEL, openingBalance: 100, ...account },
      { id: 2, name: "Savings", openingBalance: 0, overflowAccountId: 1, ...account },
      { id: 3, name: "Full", openingBalance: 0, overflowAccountId: 2, ...account },
    ])
    .run();
  // The first account points at a later one too, so no order of deletion would do.
  db.$client.exec("update accounts set overflow_account_id = 3 where id = 1");
  // Not the first categories: the migrations may create some.
  const { id: categoryId } = db.insert(schema.categories).values({ name: LABEL }).returning().get();
  db.insert(schema.categorizationRules)
    .values({ operator: "contains", value: LABEL, accountId: 1, categoryId, priority: 1 })
    .run();
  db.insert(schema.importBatches)
    .values({ id: 1, accountId: 1, format: "csv", importedAt: NOW.toISOString(), fileName: LABEL })
    .run();
  db.insert(schema.scenarios).values({ id: 1, name: LABEL, createdAt: NOW.toISOString() }).run();
  const modification = {
    scenarioId: 1,
    type: "life_event",
    label: LABEL,
    parameters: "{}",
  } as const;
  db.insert(schema.modifications)
    .values([
      { id: 1, position: 0, ...modification },
      { id: 2, position: 0, parentId: 1, ...modification },
    ])
    .run();
  db.insert(schema.plannedItems)
    .values({
      id: 1,
      name: LABEL,
      kind: "transfer",
      accountId: 1,
      destinationAccountId: 2,
      categoryId,
      startDate: "2026-02-01",
      sourceScenarioId: 1,
    })
    .run();
  db.insert(schema.plannedItemVersions)
    .values({ plannedItemId: 1, effectiveFrom: "2026-02-01", amount: 100 })
    .run();
  db.insert(schema.occurrenceOverrides)
    .values({ plannedItemId: 1, nominalDate: "2026-02-01", status: "cancelled" })
    .run();
  const movement = { date: "2026-02-01", kind: "transfer", label: LABEL } as const;
  db.insert(schema.transactions)
    .values([
      { id: 1, accountId: 1, amount: -100, importBatchId: 1, plannedItemId: 1, ...movement },
      { id: 2, accountId: 2, amount: 100, categoryId, transferCounterpartId: 1, ...movement },
    ])
    .run();
  db.$client.exec("update transactions set transfer_counterpart_id = 2 where id = 1");
  db.insert(schema.estimateOverrides).values({ accountId: 1, categoryId, monthlyAmount: 1 }).run();
  db.insert(schema.balanceAssertions)
    .values({ accountId: 1, date: "2026-02-01", amount: 100, note: LABEL })
    .run();
  db.insert(schema.exchangeRates)
    .values({ date: "2026-02-01", base: "USD", quote: "EUR", rate: 1, source: "manual" })
    .run();
  db.insert(schema.bankConnections)
    .values({
      id: 1,
      bank: LABEL,
      sessionId: LABEL,
      validUntil: NOW.toISOString(),
      connectedAt: NOW.toISOString(),
    })
    .run();
  db.insert(schema.bankAccounts)
    .values({ connectionId: 1, identificationHash: LABEL, accountId: 1 })
    .run();
  db.insert(schema.bankRows)
    .values({
      accountId: 1,
      state: "held",
      fingerprint: LABEL,
      date: "2026-02-01",
      amount: -100,
      label: LABEL,
    })
    .run();
  db.insert(schema.settings).values({ key: "test", value: LABEL }).run();
}
