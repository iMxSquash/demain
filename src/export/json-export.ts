import { asc, ne } from "drizzle-orm";

import { parseModificationParameters } from "../domain/modification-parameters";
import type { AppDatabase } from "../storage/database";
import {
  accounts,
  balanceAssertions,
  BANK_PENDING_AUTHORIZATION_KEY,
  categories,
  categorizationRules,
  estimateOverrides,
  exchangeRates,
  importBatches,
  modifications,
  occurrenceOverrides,
  plannedItems,
  plannedItemVersions,
  scenarios,
  settings,
  transactions,
} from "../storage/schema";
import { encryptPayload } from "./envelope";
import {
  EXPORT_FORMAT,
  EXPORT_SCHEMA_VERSION,
  exportSchema,
  jsonValue,
  type DemainExport,
  type Money,
} from "./export-schema";

const JSON_INDENT = 2;

/**
 * A readable copy of the data for leaving Demain or inspecting it. With a
 * password the file is encrypted like a snapshot; without one it is plain
 * JSON, which the interface warns about. The credentials of the account are
 * never part of it. It cannot be restored: that goes through the snapshot.
 */
export async function createJsonExport(
  db: AppDatabase,
  now: Date,
  password?: string,
): Promise<Buffer> {
  const document = buildExport(db, now);
  // Parsing the result guards the published format against drift in this file.
  const text = JSON.stringify(exportSchema.parse(document), null, JSON_INDENT);
  const bytes = Buffer.from(text, "utf8");
  return password === undefined ? bytes : encryptPayload(bytes, password, "json-export");
}

function exportPlannedItems(db: AppDatabase) {
  return db
    .select({
      id: plannedItems.id,
      name: plannedItems.name,
      kind: plannedItems.kind,
      accountId: plannedItems.accountId,
      destinationAccountId: plannedItems.destinationAccountId,
      categoryId: plannedItems.categoryId,
      startDate: plannedItems.startDate,
      endDate: plannedItems.endDate,
      acceptsMultipleTransactions: plannedItems.acceptsMultipleTransactions,
      provisionLabelFilter: plannedItems.provisionLabelFilter,
      matchWindowDays: plannedItems.matchWindowDays,
      matchAmountToleranceBp: plannedItems.matchAmountToleranceBp,
      cancelled: plannedItems.cancelled,
      sourceScenarioId: plannedItems.sourceScenarioId,
    })
    .from(plannedItems)
    .orderBy(asc(plannedItems.id))
    .all();
}

type MoneyOf = (accountId: number, minorUnits: number) => Money;
type ItemMoneyOf = (plannedItemId: number, minorUnits: number) => Money;

function buildExport(db: AppDatabase, now: Date): DemainExport {
  const moneyOf = createMoneyBuilder(db);
  const itemMoneyOf = createItemMoneyBuilder(db, moneyOf);
  return {
    format: EXPORT_FORMAT,
    schemaVersion: EXPORT_SCHEMA_VERSION,
    exportedAt: now.toISOString(),
    settings: db
      .select()
      .from(settings)
      .where(ne(settings.key, BANK_PENDING_AUTHORIZATION_KEY))
      .orderBy(asc(settings.key))
      .all(),
    accounts: exportAccounts(db, moneyOf),
    categories: db.select().from(categories).orderBy(asc(categories.id)).all(),
    categorizationRules: db
      .select()
      .from(categorizationRules)
      .orderBy(asc(categorizationRules.id))
      .all(),
    importBatches: exportImportBatches(db),
    plannedItems: exportPlannedItems(db),
    plannedItemVersions: exportPlannedItemVersions(db, itemMoneyOf),
    occurrenceOverrides: exportOccurrenceOverrides(db, itemMoneyOf),
    scenarios: exportScenarios(db),
    modifications: exportModifications(db),
    estimateOverrides: exportEstimateOverrides(db, moneyOf),
    transactions: exportTransactions(db, moneyOf),
    balanceAssertions: exportBalanceAssertions(db, moneyOf),
    exchangeRates: db.select().from(exchangeRates).orderBy(asc(exchangeRates.id)).all(),
  };
}

/** An amount is exported with the currency of its account, which every amount belongs to. */
function createMoneyBuilder(db: AppDatabase): MoneyOf {
  const currencyByAccount = new Map(
    db
      .select({ id: accounts.id, currency: accounts.currency })
      .from(accounts)
      .all()
      .map((row) => [row.id, row.currency]),
  );
  return (accountId, minorUnits) => {
    const currency = currencyByAccount.get(accountId);
    if (currency === undefined) {
      throw new Error(`Cannot export an amount of the unknown account ${accountId}`);
    }
    return { minorUnits, currency };
  };
}

function exportAccounts(db: AppDatabase, moneyOf: MoneyOf): DemainExport["accounts"] {
  return db
    .select()
    .from(accounts)
    .orderBy(asc(accounts.id))
    .all()
    .map((row) => ({
      id: row.id,
      name: row.name,
      kind: row.kind,
      currency: row.currency,
      openingDate: row.openingDate,
      openingBalance: moneyOf(row.id, row.openingBalance),
      archived: row.archived,
      depositCeiling: row.depositCeiling === null ? null : moneyOf(row.id, row.depositCeiling),
      overflowAccountId: row.overflowAccountId,
    }));
}

// The content digest only guards the undo of a batch, and the account fingerprint only recognizes
// the next statements: like the fingerprints of the movements, they are internal keys, left out.
function exportImportBatches(db: AppDatabase): DemainExport["importBatches"] {
  return db
    .select()
    .from(importBatches)
    .orderBy(asc(importBatches.id))
    .all()
    .map((row) => ({
      id: row.id,
      accountId: row.accountId,
      format: row.format,
      importedAt: row.importedAt,
      fileName: row.fileName,
      mapping: row.mapping,
    }));
}

// The import fingerprint is an internal key for spotting a movement imported
// twice and is left out, like the import alias. The content key holds the label the bank gave.
function exportTransactions(db: AppDatabase, moneyOf: MoneyOf): DemainExport["transactions"] {
  return db
    .select()
    .from(transactions)
    .orderBy(asc(transactions.id))
    .all()
    .map((row) => ({
      id: row.id,
      accountId: row.accountId,
      date: row.date,
      amount: moneyOf(row.accountId, row.amount),
      kind: row.kind,
      label: row.label,
      description: row.description,
      paymentMode: row.paymentMode,
      categoryId: row.categoryId,
      transferCounterpartId: row.transferCounterpartId,
      importBatchId: row.importBatchId,
      plannedItemId: row.plannedItemId,
      occurrenceDate: row.occurrenceDate,
      categoryFromPlannedItem: row.categoryFromPlannedItem,
      importContentKey: row.importContentKey,
    }));
}

/** The amounts of a planned item are in the currency of its account. */
function createItemMoneyBuilder(db: AppDatabase, moneyOf: MoneyOf): ItemMoneyOf {
  const accountByItem = new Map(
    db
      .select({ id: plannedItems.id, accountId: plannedItems.accountId })
      .from(plannedItems)
      .all()
      .map((row) => [row.id, row.accountId]),
  );
  return (plannedItemId, minorUnits) => {
    const accountId = accountByItem.get(plannedItemId);
    if (accountId === undefined) {
      throw new Error(`Cannot export an amount of the unknown planned item ${plannedItemId}`);
    }
    return moneyOf(accountId, minorUnits);
  };
}

function exportPlannedItemVersions(
  db: AppDatabase,
  itemMoneyOf: ItemMoneyOf,
): DemainExport["plannedItemVersions"] {
  return db
    .select()
    .from(plannedItemVersions)
    .orderBy(asc(plannedItemVersions.id))
    .all()
    .map((row) => ({
      ...row,
      amount: itemMoneyOf(row.plannedItemId, row.amount),
    }));
}

function exportOccurrenceOverrides(
  db: AppDatabase,
  itemMoneyOf: ItemMoneyOf,
): DemainExport["occurrenceOverrides"] {
  return db
    .select()
    .from(occurrenceOverrides)
    .orderBy(asc(occurrenceOverrides.id))
    .all()
    .map((row) => ({
      ...row,
      overrideAmount:
        row.overrideAmount === null ? null : itemMoneyOf(row.plannedItemId, row.overrideAmount),
    }));
}

/**
 * Parameters as stored, so that nothing is lost: parsed JSON, or the text itself when it is not
 * JSON or holds a number too large for it. `valid` tells whether they still pass the schema of
 * their type (D6).
 */
function exportScenarios(db: AppDatabase): DemainExport["scenarios"] {
  return db
    .select()
    .from(scenarios)
    .orderBy(asc(scenarios.id))
    .all()
    .map((row) => {
      if (row.validationRecord === null) return { ...row, validationRecord: null };
      const record = parseStoredJson(row.validationRecord);
      return { ...row, validationRecord: record.ok ? record.value : row.validationRecord };
    });
}

function exportModifications(db: AppDatabase): DemainExport["modifications"] {
  return db
    .select()
    .from(modifications)
    .orderBy(asc(modifications.id))
    .all()
    .map((row) => {
      const parameters = parseStoredJson(row.parameters);
      const valid = parameters.ok && parseModificationParameters(row.type, parameters.value).ok;
      return { ...row, parameters: parameters.ok ? parameters.value : row.parameters, valid };
    });
}

type JsonValue = DemainExport["modifications"][number]["parameters"];

function parseStoredJson(text: string): { ok: true; value: JsonValue } | { ok: false } {
  try {
    const parsed = jsonValue.safeParse(JSON.parse(text));
    return parsed.success ? { ok: true, value: parsed.data } : { ok: false };
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    return { ok: false };
  }
}

function exportEstimateOverrides(
  db: AppDatabase,
  moneyOf: MoneyOf,
): DemainExport["estimateOverrides"] {
  return db
    .select()
    .from(estimateOverrides)
    .orderBy(asc(estimateOverrides.id))
    .all()
    .map((row) => ({ ...row, monthlyAmount: moneyOf(row.accountId, row.monthlyAmount) }));
}

function exportBalanceAssertions(
  db: AppDatabase,
  moneyOf: MoneyOf,
): DemainExport["balanceAssertions"] {
  return db
    .select()
    .from(balanceAssertions)
    .orderBy(asc(balanceAssertions.id))
    .all()
    .map((row) => ({
      id: row.id,
      accountId: row.accountId,
      date: row.date,
      amount: moneyOf(row.accountId, row.amount),
      note: row.note,
    }));
}
