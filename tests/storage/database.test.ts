import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { DATABASE_FILE_NAME } from "../../src/storage/data-files";
import { type AppDatabase, migrateDatabase, openDatabase } from "../../src/storage/database";
import {
  accounts,
  bankAccounts,
  bankConnections,
  bankRows,
  plannedItems,
  scenarios,
  settings,
  transactions,
} from "../../src/storage/schema";
import { migrateUpTo } from "./older-database";

const LAST_MIGRATION_BEFORE_SCENARIOS = "0013_planned_items";
const LAST_MIGRATION_BEFORE_BANK_SYNC = "0018_account_fingerprint";
const NOW = "2027-01-01T10:00:00.000Z";

describe("database migrations", () => {
  let dataDir: string;

  beforeEach(() => {
    dataDir = mkdtempSync(path.join(tmpdir(), "demain-test-"));
  });

  afterEach(() => {
    rmSync(dataDir, { recursive: true, force: true });
  });

  it("creates the data directory and the database file when missing", () => {
    const nestedDir = path.join(dataDir, "nested", "data");

    const db = openDatabase(nestedDir);
    db.$client.close();

    const reopened = openDatabase(nestedDir);
    expect(reopened.$client.name).toBe(path.join(nestedDir, DATABASE_FILE_NAME));
    reopened.$client.close();
  });

  it("applies the migrations on a real SQLite file", () => {
    const db = openDatabase(dataDir);

    migrateDatabase(db);
    db.insert(settings).values({ key: "locale", value: "fr" }).run();

    expect(db.select().from(settings).all()).toEqual([{ key: "locale", value: "fr" }]);
    db.$client.close();
  });

  it("keeps the data across restarts and tolerates running migrations twice", () => {
    const first = openDatabase(dataDir);
    migrateDatabase(first);
    first.insert(settings).values({ key: "locale", value: "en" }).run();
    first.$client.close();

    const second = openDatabase(dataDir);
    migrateDatabase(second);

    expect(second.select().from(settings).all()).toEqual([{ key: "locale", value: "en" }]);
    second.$client.close();
  });

  it("enforces foreign keys", () => {
    const db = openDatabase(dataDir);

    const foreignKeys = db.$client.pragma("foreign_keys", { simple: true });

    expect(foreignKeys).toBe(1);
    db.$client.close();
  });

  it("the migration applies on a database of the previous version", () => {
    const db = openDatabase(dataDir);
    migrateUpTo(db, dataDir, LAST_MIGRATION_BEFORE_SCENARIOS);
    db.$client.exec(`
      insert into accounts (id, name, kind, currency, opening_date, opening_balance)
        values (1, 'Checking', 'checking', 'EUR', '2026-01-01', 0);
      insert into planned_items (id, name, kind, account_id, start_date)
        values (1, 'Rent', 'expense', 1, '2026-01-05');
      insert into planned_item_versions (planned_item_id, effective_from, repetition_kind, repetition_value, amount)
        values (1, '2026-01-05', 'monthly_on_day', 5, -80000);
      insert into transactions (account_id, date, amount, kind, label, planned_item_id, occurrence_date)
        values (1, '2026-01-05', -80000, 'expense', 'Rent', 1, '2026-01-05');
    `);

    migrateDatabase(db);

    expect(db.select().from(plannedItems).all()).toEqual([
      expect.objectContaining({ id: 1, name: "Rent", sourceScenarioId: null }),
    ]);
    expect(db.select().from(transactions).all()).toEqual([
      expect.objectContaining({ plannedItemId: 1, occurrenceDate: "2026-01-05" }),
    ]);
    const [scenario] = db
      .insert(scenarios)
      .values({ name: "Plan", createdAt: "2026-11-27" })
      .returning()
      .all();
    db.update(plannedItems).set({ sourceScenarioId: scenario?.id }).run();
    db.delete(scenarios)
      .where(eq(scenarios.id, scenario?.id ?? 0))
      .run();
    expect(db.select().from(plannedItems).all()).toEqual([
      expect.objectContaining({ id: 1, sourceScenarioId: null }),
    ]);
    db.$client.close();
  });
});

describe("bank sync tables", () => {
  let dataDir: string;
  let db: AppDatabase;

  beforeEach(() => {
    dataDir = mkdtempSync(path.join(tmpdir(), "demain-test-"));
    db = openDatabase(dataDir);
  });

  afterEach(() => {
    db.$client.close();
    rmSync(dataDir, { recursive: true, force: true });
  });

  /** Two accounts of Demain and one connection. */
  function seed(): void {
    migrateDatabase(db);
    const account = {
      kind: "checking",
      currency: "EUR",
      openingDate: "2026-01-01",
      openingBalance: 0,
    } as const;
    db.insert(accounts)
      .values([
        { id: 1, name: "Checking", ...account },
        { id: 2, name: "Joint", ...account },
      ])
      .run();
    connect(1, "first-bank");
  }

  const connect = (id: number, bank: string) =>
    db
      .insert(bankConnections)
      .values({ id, bank, sessionId: "session", validUntil: NOW, connectedAt: NOW })
      .run();

  const addBankAccount = (identificationHash: string, accountId: number | null, connectionId = 1) =>
    db.insert(bankAccounts).values({ connectionId, identificationHash, accountId }).run();

  const addRow = (accountId: number, fingerprint: string) =>
    db
      .insert(bankRows)
      .values({
        accountId,
        state: "ignored",
        fingerprint,
        date: "2026-12-01",
        amount: -100,
        label: "Shop",
      })
      .run();

  const addTransaction = (accountId: number, importAlias: string | null) =>
    db
      .insert(transactions)
      .values({
        accountId,
        date: "2026-12-01",
        amount: -100,
        kind: "expense",
        label: "Shop",
        importAlias,
      })
      .run();

  it("keeps the transactions of the previous version, with no import alias", () => {
    migrateUpTo(db, dataDir, LAST_MIGRATION_BEFORE_BANK_SYNC);
    db.$client.exec(`
      insert into accounts (id, name, kind, currency, opening_date, opening_balance)
        values (1, 'Checking', 'checking', 'EUR', '2026-01-01', 0);
      insert into import_batches (id, account_id, format, imported_at, file_name)
        values (1, 1, 'ofx', '2026-12-31T10:00:00.000Z', 'december.ofx');
      insert into transactions
        (account_id, date, amount, kind, label, import_batch_id, import_fingerprint, import_content_key)
        values
        (1, '2026-12-01', -1250, 'expense', 'Shop', 1, 'fitid:1', 'row:a'),
        (1, '2026-12-02', 5000, 'income', 'Refund', null, null, null);
    `);
    const before = db.$client.prepare("select * from transactions order by id").all() as object[];

    migrateDatabase(db);

    expect(before).toHaveLength(2);
    expect(db.$client.prepare("select * from transactions order by id").all()).toEqual(
      before.map((row) => ({ ...row, import_alias: null })),
    );
  });

  it("starts a connection active with no failure, and a bank account synchronised", () => {
    seed();
    addBankAccount("hash", null);

    expect(db.select().from(bankConnections).get()).toMatchObject({
      status: "active",
      failureCount: 0,
      lastFailure: null,
      syncStartedAt: null,
    });
    expect(db.select().from(bankAccounts).get()).toMatchObject({ ignored: false, uid: null });
  });

  it("refuses two connections of one bank", () => {
    seed();

    expect(() => connect(2, "first-bank")).toThrow();
    expect(() => connect(2, "second-bank")).not.toThrow();
  });

  it("refuses the same bank account twice in one connection", () => {
    seed();
    connect(2, "second-bank");
    addBankAccount("hash", null);

    expect(() => addBankAccount("hash", null)).toThrow();
    expect(() => addBankAccount("hash", null, 2)).not.toThrow();
  });

  it("refuses two bank accounts on one account of Demain, but not two without one", () => {
    seed();
    addBankAccount("a", 1);

    expect(() => addBankAccount("b", 1)).toThrow();
    addBankAccount("c", null);
    expect(() => addBankAccount("d", null)).not.toThrow();
  });

  it("refuses the same fingerprint twice among the rows set aside of one account", () => {
    seed();
    addRow(1, "same");

    expect(() => addRow(1, "same")).toThrow();
    expect(() => addRow(2, "same")).not.toThrow();
  });

  it("refuses the same import alias twice on one account, but not its absence", () => {
    seed();
    addTransaction(1, "same");

    expect(() => addTransaction(1, "same")).toThrow();
    expect(() => addTransaction(2, "same")).not.toThrow();
    addTransaction(1, null);
    expect(() => addTransaction(1, null)).not.toThrow();
  });

  it("refuses to delete an account of Demain that a bank account or a row set aside uses", () => {
    seed();
    addBankAccount("hash", 1);
    addRow(2, "row");

    expect(() => db.delete(accounts).where(eq(accounts.id, 1)).run()).toThrow();
    expect(() => db.delete(accounts).where(eq(accounts.id, 2)).run()).toThrow();
  });

  it("deletes the bank accounts of a deleted connection, not the transactions nor the rows", () => {
    seed();
    addBankAccount("hash", 1);
    addRow(1, "row");
    addTransaction(1, "alias");

    db.delete(bankConnections).run();

    expect(db.select().from(bankAccounts).all()).toEqual([]);
    expect(db.select().from(bankRows).all()).toHaveLength(1);
    expect(db.select().from(transactions).all()).toHaveLength(1);
  });
});
