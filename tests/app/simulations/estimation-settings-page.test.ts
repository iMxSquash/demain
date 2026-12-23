import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { createTranslator } from "next-intl";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import {
  EstimateLinesForm,
  EstimationWindowForm,
} from "../../../src/app/simulations/settings/estimation-forms";
import EstimationSettingsPage from "../../../src/app/simulations/settings/page";
import { EstimateBlock } from "../../../src/components/estimate-block";
import { loadMessages } from "../../../src/i18n/message-files";
import { createAccount } from "../../../src/ledger/accounts";
import { createTransaction } from "../../../src/ledger/transactions";
import { migrateDatabase, openDatabase, type AppDatabase } from "../../../src/storage/database";
import { block, flat, headings } from "../page-text";
import { renderPage } from "../render-page";

vi.mock("next/cache", () => ({
  cacheTag: () => undefined,
  cacheLife: () => undefined,
  updateTag: () => undefined,
}));
vi.mock("next/server", () => ({ connection: async () => undefined }));
vi.mock("next-intl/server", () => ({
  getLocale: async () => "en",
  getTimeZone: async () => "UTC",
  getTranslations: async (namespace: string) =>
    createTranslator({ locale: "en", messages: loadMessages("en"), namespace }),
}));
vi.mock("next-intl", async (importOriginal) => {
  const original = await importOriginal<typeof import("next-intl")>();
  return {
    ...original,
    useTranslations: (namespace: string) =>
      original.createTranslator({ locale: "en", messages: loadMessages("en"), namespace }),
  };
});
vi.mock("../../../src/app/auth/session", () => ({ requireSession: async () => undefined }));

let dataDir: string;
let db: AppDatabase;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-04T12:00:00Z"));
  dataDir = mkdtempSync(path.join(tmpdir(), "demain-test-"));
  vi.stubEnv("DEMAIN_DATA_DIR", dataDir);
  vi.stubEnv("DEMAIN_SETUP_TOKEN", "");
  db = openDatabase(dataDir);
  migrateDatabase(db);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  db.$client.close();
  rmSync(dataDir, { recursive: true, force: true });
});

async function renderSettings(): Promise<string> {
  return renderPage(await EstimationSettingsPage(), [
    EstimationWindowForm,
    EstimateLinesForm,
    EstimateBlock,
  ]);
}

it("puts the window and the total in one card, and the lines in the other", async () => {
  const account = createAccount(db, {
    name: "Current account",
    kind: "checking",
    currency: "EUR",
    openingDate: "2026-01-01",
    openingBalance: 0,
  });
  createTransaction(db, {
    accountId: account.id,
    date: "2026-11-10",
    amount: -12_000,
    kind: "expense",
    label: "Groceries",
    categoryId: null,
  });

  const html = await renderSettings();

  expect(headings(html, 1)).toEqual(["Estimation settings"]);
  expect(headings(html, 2)).toEqual(["Window", "Estimate lines"]);

  const rail = block(html, "Window");
  expect(rail).toContain('aria-describedby="estimation-window-hint"');
  expect(flat(rail)).toContain("Saved as soon as you choose.");
  expect(rail).toMatch(/<p role="status"[^>]*><\/p>/);
  expect(rail).not.toContain('type="submit"');
  expect(rail).toMatch(/data-estimate=""[^>]*border-dashed border-border-control/);
  expect(rail).toContain('<span data-amount="">−€40.00</span>');
  // The word is said to assistive technology, never shown in a tag.
  expect(rail).toContain('Estimated variable spending<span class="sr-only">, estimate</span>');

  const lines = block(html, "Estimate lines");
  expect(lines.match(/<th scope="col"/g)).toHaveLength(7);
  expect(lines).toContain('id="save-overrides"');
  expect(lines).toContain('<span data-amount="">−€40.00</span>');
  expect(html).not.toMatch(/holo|text-negative/);
});

it("says that there is nothing to estimate yet, with a total of zero without a sign", async () => {
  createAccount(db, {
    name: "Current account",
    kind: "checking",
    currency: "EUR",
    openingDate: "2026-01-01",
    openingBalance: 0,
  });

  const html = await renderSettings();

  expect(block(html, "Window")).toContain('<span data-amount="">€0.00</span>');
  expect(flat(block(html, "Estimate lines"))).toContain("No spending to estimate yet.");
  expect(html).not.toContain('id="save-overrides"');
});
