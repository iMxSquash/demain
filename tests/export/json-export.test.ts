import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { z } from "zod";

import { setupOwner } from "../../src/auth/owner";
import { decryptPayload } from "../../src/export/envelope";
import { exportSchema } from "../../src/export/export-schema";
import { createJsonExport } from "../../src/export/json-export";
import { createAccount } from "../../src/ledger/accounts";
import { createCategory } from "../../src/ledger/categories";
import { commitImport } from "../../src/ledger/imports";
import { addModification, createScenario } from "../../src/ledger/scenarios";
import { setEstimateOverride, setEstimationWindow } from "../../src/ledger/simulation-settings";
import { setVocabularyWord } from "../../src/ledger/type-vocabulary";
import { createTransaction, createTransfer } from "../../src/ledger/transactions";
import { type AppDatabase, migrateDatabase, openDatabase } from "../../src/storage/database";
import {
  balanceAssertions,
  bankAccounts,
  bankConnections,
  bankRows,
  exchangeRates,
  modifications,
  occurrenceOverrides,
  plannedItems,
  plannedItemVersions,
  scenarios,
  settings,
  transactions as transactionsTable,
} from "../../src/storage/schema";
import { saveTestBankCredentials } from "../bank-credentials";

const NOW = new Date("2026-10-30T09:15:00.000Z");
const TODAY = "2026-10-30";
const PASSWORD = "a long enough backup passphrase";
const SCHEMA_FILE = path.join(process.cwd(), "docs", "export.schema.json");

describe("JSON export", () => {
  let dataDir: string;
  let db: AppDatabase;

  beforeEach(() => {
    dataDir = mkdtempSync(path.join(tmpdir(), "demain-test-"));
    db = openDatabase(dataDir);
    migrateDatabase(db);
  });

  afterEach(() => {
    db.$client.close();
    rmSync(dataDir, { recursive: true, force: true });
  });

  async function exportAsObject(): Promise<unknown> {
    return JSON.parse((await createJsonExport(db, NOW)).toString("utf8"));
  }

  function seed() {
    const checking = createAccount(db, {
      name: "Checking",
      kind: "checking",
      currency: "EUR",
      openingDate: "2026-01-01",
      openingBalance: 5_627,
    });
    const savings = createAccount(db, {
      name: "Savings",
      kind: "savings",
      currency: "EUR",
      openingDate: "2026-01-01",
      openingBalance: 100_000,
    });
    const travel = createAccount(db, {
      name: "Travel",
      kind: "savings",
      currency: "USD",
      openingDate: "2026-01-01",
      openingBalance: 50_000,
      depositCeiling: 2_000_000,
    });
    const groceries = createCategory(db, { name: "Groceries", color: "peach" });
    createTransaction(db, {
      accountId: checking.id,
      date: "2026-02-03",
      amount: -1_234,
      kind: "expense",
      label: "Market",
      categoryId: groceries.id,
    });
    createTransfer(db, {
      sourceId: checking.id,
      destinationId: savings.id,
      date: "2026-02-05",
      amount: 5_000,
      label: "Monthly saving",
    });
    db.insert(balanceAssertions)
      .values({ accountId: checking.id, date: "2026-02-28", amount: 9_876, note: "from the app" })
      .run();
    db.insert(exchangeRates)
      .values({
        date: "2026-02-01",
        base: "EUR",
        quote: "USD",
        rate: 108_000_000,
        source: "manual",
      })
      .run();
    db.insert(settings).values({ key: "reference_currency", value: "EUR" }).run();
    return { checking, travel };
  }

  it("is valid against the documented schema", async () => {
    seed();

    const parsed = exportSchema.safeParse(await exportAsObject());

    expect(parsed.success).toBe(true);
  });

  it("carries the colour key of each category", async () => {
    seed();

    const exported = exportSchema.parse(await exportAsObject());

    expect(exported.categories).toEqual([
      expect.objectContaining({ name: "Groceries", icon: "tag", color: "peach" }),
    ]);
  });

  it("is valid when the instance holds nothing", async () => {
    expect(exportSchema.safeParse(await exportAsObject()).success).toBe(true);
  });

  it("is described by the schema file published in the documentation", () => {
    const published: unknown = JSON.parse(readFileSync(SCHEMA_FILE, "utf8"));

    // On a mismatch, regenerate the file (see docs/BACKUPS.md, "Regenerating the schema").
    expect(published).toEqual(z.toJSONSchema(exportSchema));
  });

  it("states its format, its version and when it was made", async () => {
    expect(await exportAsObject()).toMatchObject({
      format: "demain-export",
      schemaVersion: 7,
      exportedAt: "2026-10-30T09:15:00.000Z",
    });
  });

  it("carries the vocabulary words of the user with the settings", async () => {
    setVocabularyWord(db, { word: "bonus", type: "income" });

    const exported = exportSchema.parse(await exportAsObject());

    expect(exported.settings).toContainEqual({
      key: "type_vocabulary_overrides",
      value: '{"bonus":"income"}',
    });
  });

  it("writes every amount as integer minor units next to its currency code", async () => {
    const { checking, travel } = seed();

    const exported = exportSchema.parse(await exportAsObject());

    expect(exported.accounts.find((a) => a.id === checking.id)?.openingBalance).toEqual({
      minorUnits: 5_627,
      currency: "EUR",
    });
    expect(exported.accounts.find((a) => a.id === travel.id)?.depositCeiling).toEqual({
      minorUnits: 2_000_000,
      currency: "USD",
    });
    expect(exported.transactions.find((t) => t.label === "Market")?.amount).toEqual({
      minorUnits: -1_234,
      currency: "EUR",
    });
    expect(exported.balanceAssertions[0]?.amount).toEqual({ minorUnits: 9_876, currency: "EUR" });
  });

  function seedMonthlyRent(currency = "EUR") {
    const account = createAccount(db, {
      name: "Checking",
      kind: "checking",
      currency,
      openingDate: "2026-01-01",
      openingBalance: 0,
    });
    const item = db
      .insert(plannedItems)
      .values({
        name: "Rent",
        kind: "expense",
        accountId: account.id,
        startDate: "2026-01-05",
        matchAmountToleranceBp: 250,
      })
      .returning()
      .get();
    return { account, item };
  }

  it("exports a planned item with its versions and overrides", async () => {
    const { account, item } = seedMonthlyRent();
    db.insert(plannedItemVersions)
      .values([
        {
          plannedItemId: item.id,
          effectiveFrom: "2026-01-05",
          repetitionKind: "monthly_on_day",
          repetitionValue: 5,
          amount: -80_000,
        },
        {
          plannedItemId: item.id,
          effectiveFrom: "2026-07-05",
          repetitionKind: "monthly_on_day",
          repetitionValue: 5,
          businessDayRule: "next",
          amount: -85_050,
        },
      ])
      .run();
    db.insert(occurrenceOverrides)
      .values({
        plannedItemId: item.id,
        nominalDate: "2026-08-05",
        status: "modified",
        overrideDate: "2026-08-07",
        overrideAmount: -90_000,
      })
      .run();

    const exported = exportSchema.parse(await exportAsObject());

    expect(exported.plannedItems).toEqual([
      expect.objectContaining({
        id: item.id,
        name: "Rent",
        accountId: account.id,
        startDate: "2026-01-05",
        matchAmountToleranceBp: 250,
      }),
    ]);
    expect(exported.plannedItemVersions.map((v) => v.amount)).toEqual([
      { minorUnits: -80_000, currency: "EUR" },
      { minorUnits: -85_050, currency: "EUR" },
    ]);
    expect(exported.occurrenceOverrides).toEqual([
      expect.objectContaining({
        nominalDate: "2026-08-05",
        status: "modified",
        overrideDate: "2026-08-07",
        overrideAmount: { minorUnits: -90_000, currency: "EUR" },
      }),
    ]);
  });

  it("writes planned amounts in the currency of the account of the item", async () => {
    const { item } = seedMonthlyRent("USD");
    db.insert(plannedItemVersions)
      .values({
        plannedItemId: item.id,
        effectiveFrom: "2026-01-05",
        repetitionKind: "monthly_on_day",
        repetitionValue: 5,
        amount: -12_345,
      })
      .run();
    db.insert(occurrenceOverrides)
      .values({ plannedItemId: item.id, nominalDate: "2026-03-05", status: "cancelled" })
      .run();

    const exported = exportSchema.parse(await exportAsObject());

    expect(exported.plannedItemVersions[0]?.amount).toEqual({
      minorUnits: -12_345,
      currency: "USD",
    });
    expect(exported.occurrenceOverrides[0]).toMatchObject({
      status: "cancelled",
      overrideDate: null,
      overrideAmount: null,
    });
  });

  it("exports the occurrence a transaction settles", async () => {
    const { account, item } = seedMonthlyRent();
    const settled = createTransaction(db, {
      accountId: account.id,
      date: "2026-02-06",
      amount: -80_000,
      kind: "expense",
      label: "Rent February",
    });
    const unrelated = createTransaction(db, {
      accountId: account.id,
      date: "2026-02-10",
      amount: -1_500,
      kind: "expense",
      label: "Coffee beans",
    });
    db.update(transactionsTable)
      .set({ plannedItemId: item.id, occurrenceDate: "2026-02-05", categoryFromPlannedItem: true })
      .where(eq(transactionsTable.id, settled.id))
      .run();

    const exported = exportSchema.parse(await exportAsObject());

    expect(exported.transactions.find((t) => t.id === settled.id)).toMatchObject({
      plannedItemId: item.id,
      occurrenceDate: "2026-02-05",
      categoryFromPlannedItem: true,
    });
    expect(exported.transactions.find((t) => t.id === unrelated.id)).toMatchObject({
      plannedItemId: null,
      occurrenceDate: null,
      categoryFromPlannedItem: false,
    });
  });

  it("an export without planned items has empty arrays", async () => {
    const exported = exportSchema.parse(await exportAsObject());

    expect(exported.plannedItems).toEqual([]);
    expect(exported.plannedItemVersions).toEqual([]);
    expect(exported.occurrenceOverrides).toEqual([]);
  });

  it("the JSON export lists scenarios, modifications with their parameters, estimate overrides and the source scenario of planned items", async () => {
    const { account, item } = seedMonthlyRent();
    const scenario = createScenario(db, "Moving out", TODAY);
    const purchase = addModification(db, scenario.id, {
      type: "one_off_purchase",
      label: "Sofa",
      parameters: { accountId: account.id, date: "2027-03-01", amount: 50_000, categoryId: null },
    });
    const outOfSchema = db
      .insert(modifications)
      .values({
        scenarioId: scenario.id,
        position: 1,
        type: "loan",
        label: "Car loan",
        parameters: '{"principal":"not a number"}',
      })
      .returning()
      .get();
    const notJson = db
      .insert(modifications)
      .values({
        scenarioId: scenario.id,
        position: 2,
        type: "loan",
        label: "Broken",
        parameters: "not json {",
      })
      .returning()
      .get();
    db.update(plannedItems)
      .set({ sourceScenarioId: scenario.id })
      .where(eq(plannedItems.id, item.id))
      .run();
    setEstimateOverride(db, { accountId: account.id, categoryId: null, monthlyAmount: 30_000 });
    setEstimationWindow(db, 6);
    const validated = createScenario(db, "Validated", TODAY);
    db.update(scenarios)
      .set({
        status: "validated",
        validatedAt: TODAY,
        validationRecord: '[{"kind":"interestNotConverted","account":"Checking"}]',
      })
      .where(eq(scenarios.id, validated.id))
      .run();

    const exported = exportSchema.parse(await exportAsObject());

    expect(exported.scenarios).toEqual([
      {
        id: scenario.id,
        name: "Moving out",
        status: "draft",
        validatedAt: null,
        createdAt: TODAY,
        validationRecord: null,
      },
      {
        id: validated.id,
        name: "Validated",
        status: "validated",
        validatedAt: TODAY,
        createdAt: TODAY,
        validationRecord: [{ kind: "interestNotConverted", account: "Checking" }],
      },
    ]);
    expect(exported.modifications).toEqual([
      {
        id: purchase.id,
        scenarioId: scenario.id,
        parentId: null,
        position: 0,
        type: "one_off_purchase",
        label: "Sofa",
        parameters: { accountId: account.id, date: "2027-03-01", amount: 50_000, categoryId: null },
        valid: true,
      },
      {
        id: outOfSchema.id,
        scenarioId: scenario.id,
        parentId: null,
        position: 1,
        type: "loan",
        label: "Car loan",
        parameters: { principal: "not a number" },
        valid: false,
      },
      {
        id: notJson.id,
        scenarioId: scenario.id,
        parentId: null,
        position: 2,
        type: "loan",
        label: "Broken",
        parameters: "not json {",
        valid: false,
      },
    ]);
    expect(exported.estimateOverrides).toEqual([
      {
        id: expect.any(Number),
        accountId: account.id,
        categoryId: null,
        monthlyAmount: { minorUnits: 30_000, currency: "EUR" },
      },
    ]);
    expect(exported.plannedItems[0]?.sourceScenarioId).toBe(scenario.id);
    expect(exported.settings).toContainEqual({ key: "simulation.estimationWindow", value: "6" });
  });

  it("exports stored parameters that are not an object, or that JSON cannot carry, as invalid", async () => {
    const scenario = createScenario(db, "Edge cases", TODAY);
    const rows = ["[1,2]", '{"principal":1e500}'].map((parameters, position) =>
      db
        .insert(modifications)
        .values({ scenarioId: scenario.id, position, type: "loan", label: "Loan", parameters })
        .returning()
        .get(),
    );

    const exported = exportSchema.parse(await exportAsObject());

    expect(
      exported.modifications.map(({ id, parameters, valid }) => ({ id, parameters, valid })),
    ).toEqual([
      { id: rows[0]?.id, parameters: [1, 2], valid: false },
      { id: rows[1]?.id, parameters: '{"principal":1e500}', valid: false },
    ]);
  });

  it("writes each estimate override in the currency of its account", async () => {
    const { account } = seedMonthlyRent("USD");
    const groceries = createCategory(db, { name: "Groceries" });
    setEstimateOverride(db, { accountId: account.id, categoryId: groceries.id, monthlyAmount: 0 });

    const exported = exportSchema.parse(await exportAsObject());

    expect(exported.estimateOverrides).toEqual([
      {
        id: expect.any(Number),
        accountId: account.id,
        categoryId: groceries.id,
        monthlyAmount: { minorUnits: 0, currency: "USD" },
      },
    ]);
  });

  it("an export without scenarios has empty arrays and no source scenario", async () => {
    seedMonthlyRent();

    const exported = exportSchema.parse(await exportAsObject());

    expect(exported.scenarios).toEqual([]);
    expect(exported.modifications).toEqual([]);
    expect(exported.estimateOverrides).toEqual([]);
    expect(exported.plannedItems[0]?.sourceScenarioId).toBeNull();
  });

  it("keeps the two legs of a transfer linked to each other", async () => {
    seed();

    const { transactions } = exportSchema.parse(await exportAsObject());

    const legs = transactions.filter((t) => t.kind === "transfer");
    expect(legs).toHaveLength(2);
    expect(legs[0]?.transferCounterpartId).toBe(legs[1]?.id);
    expect(legs[1]?.transferCounterpartId).toBe(legs[0]?.id);
  });

  it("keeps exchange rates as exact scaled integers", async () => {
    seed();

    const { exchangeRates: rates } = exportSchema.parse(await exportAsObject());

    expect(rates).toEqual([
      expect.objectContaining({ base: "EUR", quote: "USD", rate: 108_000_000, source: "manual" }),
    ]);
  });

  it("does not carry the credentials of the account", async () => {
    seed();
    await setupOwner(db, {
      providedToken: "setup-token-of-at-least-thirty-two-characters",
      expectedToken: "setup-token-of-at-least-thirty-two-characters",
      password: "the owner password",
      now: NOW,
    });
    db.$client.exec(
      "update owner set totp_secret = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP', backup_code_hashes = '[\"abc123hash\"]'",
    );
    db.$client.exec(
      "insert into sessions (id, created_at, last_seen_at, expires_at) values ('session-hash-value', 'x', 'x', 'x')",
    );

    const text = (await createJsonExport(db, NOW)).toString("utf8");

    for (const secret of ["$argon2id", "JBSWY3DPEHPK3PXP", "abc123hash", "session-hash-value"]) {
      expect(text).not.toContain(secret);
    }
  });

  it("does not carry the key of the bank application", async () => {
    seed();
    const keyLine = saveTestBankCredentials(dataDir);

    const text = (await createJsonExport(db, NOW)).toString("utf8");

    expect(text).toContain("Checking");
    expect(text).not.toContain(keyLine);
  });

  it("carries the original label of an imported transaction, even once edited", async () => {
    const { checking } = seed();
    commitImport(db, {
      accountId: checking.id,
      rows: [{ date: "2026-03-10", amount: -1_000, label: "CARD  Bakery 42", externalId: "F1" }],
      format: "ofx",
      fileName: "march.ofx",
      mapping: null,
      now: NOW,
      today: TODAY,
    });
    db.update(transactionsTable)
      .set({ label: "Bread" })
      .where(eq(transactionsTable.date, "2026-03-10"))
      .run();

    const { transactions } = exportSchema.parse(await exportAsObject());

    expect(transactions.find((t) => t.label === "Bread")?.importContentKey).toBe(
      "row:2026-03-10|-1000|card bakery 42|0",
    );
    expect(transactions.find((t) => t.label === "Market")?.importContentKey).toBeNull();
  });

  it("exports an import batch without its content digest nor its account fingerprint", async () => {
    const account = createAccount(db, {
      name: "Checking",
      kind: "checking",
      currency: "EUR",
      openingDate: "2026-01-01",
      openingBalance: 0,
    });
    commitImport(db, {
      accountId: account.id,
      rows: [{ date: "2026-03-10", amount: -1_000, label: "A", externalId: null }],
      format: "csv",
      fileName: "march.csv",
      mapping: null,
      accountFingerprint: "f".repeat(64),
      now: NOW,
      today: TODAY,
    });

    const text = (await createJsonExport(db, NOW)).toString("utf8");

    expect(exportSchema.safeParse(JSON.parse(text)).success).toBe(true);
    expect(text).not.toContain("contentDigest");
    expect(text).not.toContain("ingerprint");
    expect(text).not.toContain("f".repeat(64));
  });

  it("exports a batch of format bank, without the bank tables nor the import alias", async () => {
    const { checking } = seed();
    commitImport(db, {
      accountId: checking.id,
      rows: [{ date: "2026-03-10", amount: -1_000, label: "Bakery", externalId: null }],
      format: "bank",
      fileName: "Example Bank",
      mapping: null,
      now: NOW,
      today: TODAY,
    });
    db.update(transactionsTable)
      .set({ importAlias: "secret-alias" })
      .where(eq(transactionsTable.date, "2026-03-10"))
      .run();
    db.insert(bankConnections)
      .values({
        id: 1,
        bank: "example",
        sessionId: "secret-session",
        validUntil: NOW.toISOString(),
        connectedAt: NOW.toISOString(),
      })
      .run();
    db.insert(bankAccounts)
      .values({
        connectionId: 1,
        identificationHash: "secret-hash",
        uid: "secret-uid",
        accountFingerprint: "secret-account-fingerprint",
        accountId: checking.id,
      })
      .run();
    db.insert(bankRows)
      .values({
        accountId: checking.id,
        state: "held",
        fingerprint: "secret-row-fingerprint",
        date: "2026-03-11",
        amount: -500,
        label: "secret-row-label",
      })
      .run();

    const text = (await createJsonExport(db, NOW)).toString("utf8");

    expect(exportSchema.parse(JSON.parse(text)).importBatches).toContainEqual(
      expect.objectContaining({ format: "bank", fileName: "Example Bank" }),
    );
    expect(text).not.toContain("secret-");
    expect(text).not.toMatch(/bankConnections|bankAccounts|bankRows|importAlias/);
  });

  it("is plain readable JSON when no password is given", async () => {
    seed();

    const file = await createJsonExport(db, NOW);

    expect(file.toString("utf8")).toContain('"Checking"');
  });

  it("can be encrypted with a password", async () => {
    seed();
    const plain = await createJsonExport(db, NOW);

    const encrypted = await createJsonExport(db, NOW, PASSWORD);
    const decrypted = await decryptPayload(encrypted, PASSWORD, "json-export");

    expect(encrypted.includes(Buffer.from("Checking"))).toBe(false);
    expect(decrypted.equals(plain)).toBe(true);
  });
});
