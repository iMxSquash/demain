import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { createTranslator } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import en from "../../../messages/en.json";
import { decodeFlash, FLASH_COOKIE } from "../../../src/app/feedback/flash-codec";
import { loadEstimationSettings } from "../../../src/app/simulations/data";
import {
  removeEstimateOverrideAction,
  saveEstimationWindowAction,
  setEstimateOverrideAction,
  setEstimationWindowAction,
} from "../../../src/app/simulations/settings/actions";
import {
  describeEstimateRow,
  lineKey,
  overrideFieldName,
} from "../../../src/app/simulations/settings/estimate-rows";
import { checkAmountSyntax, isAmountDraft } from "../../../src/domain/amount-syntax";
import { messageRef } from "../../../src/domain/message";
import { createAccount } from "../../../src/ledger/accounts";
import { createCategory } from "../../../src/ledger/categories";
import { saveExchangeRate, setReferenceCurrency } from "../../../src/ledger/exchange-rates";
import { getEstimateLines } from "../../../src/ledger/simulation";
import {
  getSimulationSettings,
  SimulationSettingsError,
} from "../../../src/ledger/simulation-settings";
import { createTransaction } from "../../../src/ledger/transactions";
import { type AppDatabase, migrateDatabase, openDatabase } from "../../../src/storage/database";
import { translateKey } from "../translate-key";

const TODAY = "2026-12-04";

const holder = vi.hoisted(() => ({
  db: null as unknown,
  jar: new Map<string, string>(),
  refreshData: vi.fn(),
  requireSession: vi.fn(async () => undefined),
  setEstimateOverride: vi.fn(),
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    set: (name: string, value: string) => holder.jar.set(name, value),
    get: (name: string) => {
      const value = holder.jar.get(name);
      return value === undefined ? undefined : { value };
    },
  }),
}));
vi.mock("next-intl/server", () => ({ getTimeZone: async () => "UTC" }));
vi.mock("../../../src/app/translator", () => ({ getTranslator: async () => translateKey }));
vi.mock("../../../src/app/data-cache", () => ({ refreshData: holder.refreshData }));
vi.mock("../../../src/app/auth/session", () => ({ requireSession: holder.requireSession }));
vi.mock("../../../src/ledger/simulation-settings", async (importOriginal) => {
  const original = await importOriginal<typeof import("../../../src/ledger/simulation-settings")>();
  holder.setEstimateOverride.mockImplementation(original.setEstimateOverride);
  return { ...original, setEstimateOverride: holder.setEstimateOverride };
});
vi.mock("../../../src/storage/with-database", () => ({
  withDatabase: <T>(work: (db: AppDatabase) => T): T => work(holder.db as AppDatabase),
}));

const t = createTranslator({ locale: "en", messages: en, namespace: "simulations.settings" });

function formOf(fields: Record<string, string>): FormData {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  return form;
}

describe("estimation settings", () => {
  let dataDir: string;
  let db: AppDatabase;
  let food: { accountId: number; categoryId: number };
  /** An account opened in the middle of last month: no complete month yet. */
  let young: { accountId: number; categoryId: null };

  const flashed = () => decodeFlash(holder.jar.get(FLASH_COOKIE));
  const lineOf = (accountId: number, categoryId: number | null) =>
    getEstimateLines(db, TODAY).find(
      (line) => line.accountId === accountId && line.categoryId === categoryId,
    );

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(`${TODAY}T12:00:00Z`));
    holder.jar.clear();
    holder.refreshData.mockClear();
    holder.requireSession.mockClear();
    dataDir = mkdtempSync(path.join(tmpdir(), "demain-test-"));
    db = openDatabase(dataDir);
    migrateDatabase(db);
    holder.db = db;

    const checking = createAccount(db, {
      name: "Current account",
      kind: "checking",
      currency: "EUR",
      openingDate: "2026-01-01",
      openingBalance: 100_000,
    });
    const category = createCategory(db, { name: "Food" });
    createTransaction(db, {
      accountId: checking.id,
      date: "2026-11-10",
      amount: -12_000,
      kind: "expense",
      label: "Groceries",
      categoryId: category.id,
    });
    food = { accountId: checking.id, categoryId: category.id };

    const recent = createAccount(db, {
      name: "New card",
      kind: "checking",
      currency: "EUR",
      openingDate: "2026-11-15",
      openingBalance: 0,
    });
    createTransaction(db, {
      accountId: recent.id,
      date: "2026-11-20",
      amount: -3_000,
      kind: "expense",
      label: "Lunch",
      categoryId: null,
    });
    young = { accountId: recent.id, categoryId: null };
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    db.$client.close();
    rmSync(dataDir, { recursive: true, force: true });
  });

  it("changes the window to 6 months", async () => {
    await setEstimationWindowAction(formOf({ window: "6" }));

    expect(getSimulationSettings(db).window).toBe(6);
    expect(holder.requireSession).toHaveBeenCalled();
    expect(holder.refreshData).toHaveBeenCalledTimes(1);
    expect(flashed()).toMatchObject({ kind: "success", ref: { key: "estimationWindowSaved" } });
    // 120.00 over 6 complete months.
    expect(lineOf(food.accountId, food.categoryId)?.averageSpending).toBe(2_000);
  });

  it.each(["7", "", "6.0"])("refuses the window %j and keeps the current one", async (typed) => {
    await setEstimationWindowAction(formOf({ window: typed }));

    expect(getSimulationSettings(db).window).toBe(3);
    expect(holder.refreshData).not.toHaveBeenCalled();
    expect(flashed()).toMatchObject({ kind: "error", ref: { key: "estimationWindowInvalid" } });
  });

  it("saves a window as soon as it is chosen, without a toast", async () => {
    await expect(saveEstimationWindowAction("12")).resolves.toEqual({ saved: true });

    expect(getSimulationSettings(db).window).toBe(12);
    expect(holder.refreshData).toHaveBeenCalledTimes(1);
    expect(holder.jar.has(FLASH_COOKIE)).toBe(false);
  });

  it("answers that a chosen window was not saved, and keeps the current one", async () => {
    await expect(saveEstimationWindowAction("7")).resolves.toEqual({ saved: false });
    expect(getSimulationSettings(db).window).toBe(3);

    const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);
    holder.db = null;
    await expect(saveEstimationWindowAction("6")).resolves.toEqual({ saved: false });
    holder.db = db;

    expect(logged).toHaveBeenCalled();
    expect(getSimulationSettings(db).window).toBe(3);
    expect(holder.refreshData).not.toHaveBeenCalled();
  });

  it("overrides a line and resets it", async () => {
    const state = await setEstimateOverrideAction(
      null,
      formOf({ [overrideFieldName(food)]: "250,50", [overrideFieldName(young)]: "" }),
    );

    expect(state).toBeNull();
    expect(lineOf(food.accountId, food.categoryId)).toMatchObject({
      overridden: true,
      monthlySpending: 25_050,
      averageSpending: 4_000,
    });
    // An empty field sets nothing.
    expect(lineOf(young.accountId, young.categoryId)?.overridden).toBe(false);
    expect(holder.refreshData).toHaveBeenCalledTimes(1);
    expect(flashed()).toMatchObject({ kind: "success", ref: { key: "estimateOverridesSaved" } });

    // Reset is bound to the key of its line: only that line is removed.
    await removeEstimateOverrideAction(lineKey(food));

    expect(lineOf(food.accountId, food.categoryId)).toMatchObject({
      overridden: false,
      monthlySpending: 4_000,
    });
    expect(holder.refreshData).toHaveBeenCalledTimes(2);
    expect(flashed()).toMatchObject({ kind: "success", ref: { key: "estimateOverrideRemoved" } });
  });

  it("accepts zero as an override and shows it without a sign", async () => {
    await setEstimateOverrideAction(null, formOf({ [overrideFieldName(young)]: "0" }));

    expect(lineOf(young.accountId, young.categoryId)).toMatchObject({
      overridden: true,
      monthlySpending: 0,
    });
    const settings = loadEstimationSettings(db, TODAY);
    const row = settings.rows.find((candidate) => candidate.accountId === young.accountId);
    if (row === undefined) throw new Error("The line of the young account is missing");
    expect(describeEstimateRow(row, settings.window, t, "en")).toMatchObject({
      estimate: "€0.00",
      overrideValue: "0.00",
    });
  });

  it("writes no line when the ledger refuses one of them, and keeps what was typed", async () => {
    const real = holder.setEstimateOverride.getMockImplementation();
    holder.setEstimateOverride
      .mockImplementationOnce((...args: unknown[]) => real?.(...args))
      .mockImplementationOnce(() => {
        throw new SimulationSettingsError("refused", messageRef("estimateOverrideAccountArchived"));
      });
    const fields = { [overrideFieldName(food)]: "50", [overrideFieldName(young)]: "10" };

    const state = await setEstimateOverrideAction(null, formOf(fields));

    expect(state).toEqual({ fields: {}, values: fields });
    expect(lineOf(food.accountId, food.categoryId)?.overridden).toBe(false);
    expect(holder.refreshData).not.toHaveBeenCalled();
    expect(flashed()).toMatchObject({
      kind: "error",
      ref: { key: "estimateOverrideAccountArchived" },
    });
  });

  it("writes nothing without a session", async () => {
    holder.requireSession.mockRejectedValue(new Error("no session"));
    const fields = { window: "6", [overrideFieldName(food)]: "50" };

    await expect(setEstimationWindowAction(formOf(fields))).rejects.toThrow("no session");
    await expect(saveEstimationWindowAction("6")).rejects.toThrow("no session");
    await expect(setEstimateOverrideAction(null, formOf(fields))).rejects.toThrow("no session");
    await expect(removeEstimateOverrideAction(lineKey(food))).rejects.toThrow("no session");

    expect(getSimulationSettings(db)).toEqual({ window: 3, overrides: [] });
    holder.requireSession.mockResolvedValue(undefined);
  });

  it("says that nothing was saved when every field is empty", async () => {
    const state = await setEstimateOverrideAction(null, formOf({ [overrideFieldName(food)]: " " }));

    expect(state).toBeNull();
    expect(holder.refreshData).not.toHaveBeenCalled();
    expect(flashed()).toMatchObject({ kind: "error", ref: { key: "estimateOverridesEmpty" } });
  });

  it("refuses a reset that names no line", async () => {
    await removeEstimateOverrideAction("1-food");

    expect(holder.refreshData).not.toHaveBeenCalled();
    expect(flashed()).toMatchObject({ kind: "error", ref: { key: "nothingSaved" } });
  });

  it.each([
    ["a sign", "-12", "amountSyntax"],
    ["a missing decimal", "12,", "amountMissingDecimals"],
    ["a grouping separator", "1.234,50", "amountSyntax"],
    ["a letter", "12a", "amountSyntax"],
  ])(
    "refuses a negative or malformed amount on its field, in the browser and on the server: %s",
    async (_label, typed, key) => {
      // The browser: the field refuses the character as it is typed, or flags it when left.
      expect(isAmountDraft(typed) && checkAmountSyntax(typed).ok).toBe(false);

      // The server: the error is on its field, every typed value comes back, nothing is written.
      const fields = { [overrideFieldName(food)]: typed, [overrideFieldName(young)]: "10" };
      const state = await setEstimateOverrideAction(null, formOf(fields));

      expect(state?.fields).toEqual({ [overrideFieldName(food)]: key });
      expect(state?.values).toEqual(fields);
      expect(lineOf(young.accountId, young.categoryId)?.overridden).toBe(false);
      expect(holder.refreshData).not.toHaveBeenCalled();
    },
  );

  it("refuses more decimals than the currency has, on the server", async () => {
    const state = await setEstimateOverrideAction(
      null,
      formOf({ [overrideFieldName(food)]: "12,345" }),
    );

    expect(Object.keys(state?.fields ?? {})).toEqual([overrideFieldName(food)]);
    expect(lineOf(food.accountId, food.categoryId)?.overridden).toBe(false);
  });

  it("shows Not enough history for a line without a complete month", () => {
    const settings = loadEstimationSettings(db, TODAY);
    const row = settings.rows.find((candidate) => candidate.accountId === young.accountId);
    if (row === undefined) throw new Error("The line of the young account is missing");

    expect(describeEstimateRow(row, settings.window, t, "en")).toMatchObject({
      account: "New card",
      category: "Uncategorized",
      monthsUsed: "None",
      average: "Not enough history",
      estimate: "No estimate",
      notEnoughHistory: true,
      overrideValue: "",
    });
  });

  it("says the months used in words and signs the figures", () => {
    const younger = createAccount(db, {
      name: "Joint account",
      kind: "checking",
      currency: "EUR",
      openingDate: "2026-10-01",
      openingBalance: 0,
    });
    createTransaction(db, {
      accountId: younger.id,
      date: "2026-10-05",
      amount: -5_000,
      kind: "expense",
      label: "Fuel",
      categoryId: food.categoryId,
    });
    const settings = loadEstimationSettings(db, TODAY);
    const describe = (accountId: number) => {
      const row = settings.rows.find((candidate) => candidate.accountId === accountId);
      if (row === undefined) throw new Error(`No line for account ${accountId}`);
      return describeEstimateRow(row, settings.window, t, "en");
    };

    expect(describe(food.accountId)).toMatchObject({
      account: "Current account",
      category: "Food",
      monthsUsed: "3 months",
      average: "-€40.00",
      estimate: "-€40.00",
      notEnoughHistory: false,
    });
    expect(describe(younger.id)).toMatchObject({
      monthsUsed: "2 months, since the opening on Oct 1, 2026",
      average: "-€25.00",
    });
  });

  it("totals the estimates in the reference currency and names a currency without a rate", () => {
    setReferenceCurrency(db, "EUR");
    const dollars = createAccount(db, {
      name: "Dollar account",
      kind: "checking",
      currency: "USD",
      openingDate: "2026-01-01",
      openingBalance: 0,
    });
    const pounds = createAccount(db, {
      name: "Pound account",
      kind: "checking",
      currency: "GBP",
      openingDate: "2026-01-01",
      openingBalance: 0,
    });
    for (const accountId of [dollars.id, pounds.id]) {
      createTransaction(db, {
        accountId,
        date: "2026-11-02",
        amount: -30_000,
        kind: "expense",
        label: "Rent share",
        categoryId: null,
      });
    }
    saveExchangeRate(db, { date: "2026-11-30", base: "EUR", quote: "USD", rate: "1.25" });

    const settings = loadEstimationSettings(db, TODAY);

    // 40.00 EUR, then 100.00 USD a month at 1.25, which is 80.00 EUR. The pounds are left out.
    expect(settings.total).toEqual({
      amount: 4_000 + 8_000,
      currency: "EUR",
      missingCurrencies: ["GBP"],
    });
  });

  it("keeps the overrides of the young account in the total", async () => {
    await setEstimateOverrideAction(null, formOf({ [overrideFieldName(young)]: "15" }));

    expect(loadEstimationSettings(db, TODAY).total.amount).toBe(4_000 + 1_500);
    const row = loadEstimationSettings(db, TODAY).rows.find(
      (candidate) => candidate.accountId === young.accountId,
    );
    if (row === undefined) throw new Error("The line of the young account is missing");
    expect(describeEstimateRow(row, 3, t, "en")).toMatchObject({
      average: "Not enough history",
      estimate: "-€15.00",
      overridden: true,
      overrideValue: "15.00",
    });
  });
});
