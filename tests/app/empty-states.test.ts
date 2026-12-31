import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { createTranslator } from "next-intl";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import AccountsPage from "../../src/app/accounts/page";
import AllBalancesPage from "../../src/app/balances/page";
import SummaryBalancesPage from "../../src/app/balances/summary/page";
import { CalendarControls } from "../../src/app/calendar/calendar-controls";
import { KeepMonth } from "../../src/app/calendar/keep-month";
import CalendarLinesPage from "../../src/app/calendar/lines/page";
import CalendarPage from "../../src/app/calendar/page";
import CategoriesPage from "../../src/app/categories/page";
import CurrenciesPage from "../../src/app/currencies/page";
import { EcbPanel } from "../../src/app/currencies/ecb-panel";
import { RateForm } from "../../src/app/currencies/rate-form";
import { ReferenceCurrencyForm } from "../../src/app/currencies/reference-currency-form";
import { BalanceAssertionForm } from "../../src/app/accounts/[id]/balances/balance-assertion-form";
import { CategoryForm } from "../../src/app/categories/category-form";
import ImportsPage from "../../src/app/imports/page";
import { RecentImports } from "../../src/app/imports/recent-imports";
import PlannedPage from "../../src/app/planned/page";
import RulesPage from "../../src/app/rules/page";
import { RuleForm } from "../../src/app/rules/rule-form";
import { VocabularyForm } from "../../src/app/rules/vocabulary-form";
import ComparePage from "../../src/app/simulations/compare/page";
import SimulationsPage from "../../src/app/simulations/page";
import { AddScenario } from "../../src/app/simulations/scenario-controls";
import { EstimationWindowForm } from "../../src/app/simulations/settings/estimation-forms";
import EstimationSettingsPage from "../../src/app/simulations/settings/page";
import SynthesisPage from "../../src/app/synthesis/page";
import TransactionsPage from "../../src/app/transactions/page";
import { EstimateBlock } from "../../src/components/estimate-block";
import { FocusKeeper } from "../../src/components/focus-keeper";
import { IconButton } from "../../src/components/icon-button";
import { Select } from "../../src/components/select";
import { loadMessages } from "../../src/i18n/message-files";
import { createAccount } from "../../src/ledger/accounts";
import { createCategory } from "../../src/ledger/categories";
import type { AppDatabase } from "../../src/storage/database";
import { migrateDatabase, openDatabase } from "../../src/storage/database";
import { renderPage, textOf } from "./render-page";

vi.mock("next/cache", () => ({
  cacheTag: () => undefined,
  cacheLife: () => undefined,
  updateTag: () => undefined,
}));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined }),
  headers: async () => new Headers(),
}));
vi.mock("next/server", () => ({ connection: async () => undefined }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: () => undefined }) }));
vi.mock("next-intl/server", () => ({
  getLocale: async () => "en",
  getTimeZone: async () => "Europe/Paris",
  getTranslations: async (namespace: string) =>
    createTranslator({ locale: "en", messages: loadMessages("en"), namespace }),
}));
// Server components that call the hook run here outside a React render.
vi.mock("next-intl", async (importOriginal) => {
  const original = await importOriginal<typeof import("next-intl")>();
  return {
    ...original,
    useTranslations: (namespace: string) =>
      original.createTranslator({ locale: "en", messages: loadMessages("en"), namespace }),
  };
});
vi.mock("../../src/app/auth/session", () => ({ requireSession: async () => undefined }));

const CLIENT = [
  CalendarControls,
  KeepMonth,
  AddScenario,
  BalanceAssertionForm,
  CategoryForm,
  EcbPanel,
  EstimateBlock,
  EstimationWindowForm,
  FocusKeeper,
  IconButton,
  RateForm,
  RecentImports,
  ReferenceCurrencyForm,
  RuleForm,
  Select,
  VocabularyForm,
];

/** The words of each button that opens an add dialog, in order. */
const addButtons = (html: string) =>
  [...html.matchAll(/<button[^>]*aria-haspopup="dialog"[^>]*>(.*?)<\/button>/gs)].map((match) =>
    textOf(match[1]!),
  );

describe("a page without content", () => {
  let dataDir: string;
  let db: AppDatabase;

  beforeEach(() => {
    dataDir = mkdtempSync(path.join(tmpdir(), "demain-test-"));
    vi.stubEnv("DEMAIN_DATA_DIR", dataDir);
    db = openDatabase(dataDir);
    migrateDatabase(db);
  });

  afterEach(() => {
    db.$client.close();
    vi.unstubAllEnvs();
    rmSync(dataDir, { recursive: true, force: true });
  });

  const buttonsOf = async (page: () => Promise<ReactNode>) =>
    addButtons(await renderPage(await page(), CLIENT));
  const addAccount = () =>
    createAccount(db, {
      name: "Current",
      kind: "checking",
      currency: "EUR",
      openingDate: "2020-01-01",
      openingBalance: 0,
    });

  it.each([
    ["planned items", PlannedPage],
    ["balances", AllBalancesPage],
    ["Summary balances", SummaryBalancesPage],
    ["imports", ImportsPage],
    ["synthesis", SynthesisPage],
    ["transactions", () => TransactionsPage({ searchParams: Promise.resolve({}) })],
    ["the calendar", async () => CalendarPage({ searchParams: Promise.resolve({}) })],
    [
      "the lines of the month",
      async () => CalendarLinesPage({ searchParams: Promise.resolve({}) }),
    ],
    ["estimation settings", EstimationSettingsPage],
  ])("asks once for an account, and for nothing else, on %s", async (_name, page) => {
    expect(await buttonsOf(page)).toEqual(["Add an account"]);
  });

  it("asks for a category before a rule", async () => {
    expect(await buttonsOf(RulesPage)).toEqual(["Add a category", "Add or change a word"]);
  });

  it("sends to the add-transaction flow once an account exists", async () => {
    addAccount();

    for (const page of [
      () => TransactionsPage({ searchParams: Promise.resolve({}) }),
      EstimationSettingsPage,
    ]) {
      const html = await renderPage(await page(), CLIENT);
      expect(addButtons(html)).toEqual([]);
      expect(html).toMatch(/<a[^>]*href="\/transactions\/new"[^>]*>.*?Add a transaction<\/a>/);
    }
  });

  it("offers a scenario where there is none to list or to compare", async () => {
    expect(await buttonsOf(SimulationsPage)).toEqual(["New scenario", "New scenario"]);
    expect(await buttonsOf(() => ComparePage({ searchParams: Promise.resolve({}) }))).toEqual([
      "New scenario",
    ]);
  });

  it("offers in the title row and in the empty list what the page adds", async () => {
    addAccount();
    createCategory(db, { name: "Groceries" });

    expect(await buttonsOf(PlannedPage)).toEqual(["Add a planned item", "Add a planned item"]);
    expect(await buttonsOf(AllBalancesPage)).toEqual(["Record a balance", "Record a balance"]);
    expect(await buttonsOf(RulesPage)).toEqual([
      "Add a rule",
      "Add a rule",
      "Add or change a word",
    ]);
  });

  it("offers it without any account where none is needed", async () => {
    expect(await buttonsOf(AccountsPage)).toEqual(["Add an account", "Add an account"]);
    expect(await buttonsOf(() => CategoriesPage({ searchParams: Promise.resolve({}) }))).toEqual([
      "Add a category",
      "Add a category",
    ]);
    expect(await buttonsOf(CurrenciesPage)).toEqual(["Add a rate", "Add a rate"]);
  });
});
