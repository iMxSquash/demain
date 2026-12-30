import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { createTranslator } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import EditRulePage from "../../../src/app/rules/[id]/edit/page";
import { RuleForm } from "../../../src/app/rules/rule-form";
import { loadMessages } from "../../../src/i18n/message-files";
import { archiveAccount, createAccount } from "../../../src/ledger/accounts";
import { archiveCategory, createCategory } from "../../../src/ledger/categories";
import { createRule } from "../../../src/ledger/categorization-rules";
import { type AppDatabase, migrateDatabase, openDatabase } from "../../../src/storage/database";
import { renderPage } from "../render-page";

vi.mock("next/cache", () => ({
  cacheTag: () => undefined,
  cacheLife: () => undefined,
  updateTag: () => undefined,
}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("not found");
  },
}));
vi.mock("next/server", () => ({ connection: async () => undefined }));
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
vi.mock("../../../src/app/auth/session", () => ({ requireSession: async () => undefined }));

describe("the edit page of a rule", () => {
  let dataDir: string;
  let db: AppDatabase;

  beforeEach(() => {
    dataDir = mkdtempSync(path.join(tmpdir(), "demain-test-"));
    vi.stubEnv("DEMAIN_DATA_DIR", dataDir);
    db = openDatabase(dataDir);
    migrateDatabase(db);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    db.$client.close();
    rmSync(dataDir, { recursive: true, force: true });
  });

  const render = async (id: string) =>
    renderPage(await EditRulePage({ params: Promise.resolve({ id }) }), [RuleForm]);

  it("keeps the archived category and account of the rule, and offers no other archived one", async () => {
    const addAccount = (name: string) =>
      createAccount(db, {
        name,
        kind: "checking",
        currency: "EUR",
        openingDate: "2020-01-01",
        openingBalance: 0,
      }).id;
    addAccount("Current");
    const [closed, forgotten] = [addAccount("Closed"), addAccount("Forgotten")];
    createCategory(db, { name: "Groceries" });
    const trips = createCategory(db, { name: "Trips" }).id;
    const rule = createRule(db, {
      operator: "equals",
      value: "bakery",
      accountId: closed,
      categoryId: trips,
    });
    for (const id of [closed, forgotten]) archiveAccount(db, id, "2020-02-01");
    archiveCategory(db, trips);
    archiveCategory(db, createCategory(db, { name: "Hobby" }).id);

    const html = await render(String(rule.id));

    expect(
      [...html.matchAll(/<option[^>]*selected=""[^>]*>([^<]*)/g)].map(([, text]) => text),
    ).toEqual(["Label equals", "Closed (archived)", "Trips (archived)"]);
    expect(html).toContain('value="bakery"');
    expect(html).toContain(">Current</option>");
    expect(html).toContain(">Groceries</option>");
    expect(html).not.toMatch(/Forgotten|Hobby/);
    expect(html).toMatch(/<h1[^>]*>Edit the rule<\/h1>/);
    expect(html).toMatch(/<a[^>]*href="\/rules"[^>]*>.*Back to rules<\/a>/);
    expect(html).toContain("Save changes");
  });

  it.each(["abc", "1.5", "999"])("answers 404 for the id %s", async (id) => {
    await expect(render(id)).rejects.toThrow("not found");
  });
});
