import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { createTranslator } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import EditCategoryPage from "../../../src/app/categories/[id]/edit/page";
import { CategorizeForm } from "../../../src/app/categories/categorize-form";
import { CategoryForm } from "../../../src/app/categories/category-form";
import CategoriesPage from "../../../src/app/categories/page";
import { QueueSearch } from "../../../src/app/categories/queue-search";
import {
  QueueSelectionBar,
  QueueSelectionProvider,
  SelectTransaction,
} from "../../../src/app/categories/queue-selection-bar";
import { ConfirmActionButton } from "../../../src/app/confirm-action-button";
import { FocusKeeper } from "../../../src/components/focus-keeper";
import { loadMessages } from "../../../src/i18n/message-files";
import { createAccount } from "../../../src/ledger/accounts";
import { archiveCategory, createCategory } from "../../../src/ledger/categories";
import { createTransaction, recordManualTransfer } from "../../../src/ledger/transactions";
import { migrateDatabase, openDatabase } from "../../../src/storage/database";
import { renderPage } from "../render-page";

vi.mock("next/cache", () => ({
  cacheTag: () => undefined,
  cacheLife: () => undefined,
  updateTag: () => undefined,
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: () => undefined }) }));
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

const CLIENT = [
  CategorizeForm,
  CategoryForm,
  ConfirmActionButton,
  FocusKeeper,
  QueueSearch,
  QueueSelectionBar,
  QueueSelectionProvider,
  SelectTransaction,
];

describe("the categories pages", () => {
  let dataDir: string;
  let groceriesId: number;

  beforeEach(() => {
    dataDir = mkdtempSync(path.join(tmpdir(), "demain-test-"));
    vi.stubEnv("DEMAIN_DATA_DIR", dataDir);
    const db = openDatabase(dataDir);
    migrateDatabase(db);
    const [accountId, savingsId] = ["Current", "Savings"].map(
      (name) =>
        createAccount(db, {
          name,
          kind: "checking",
          currency: "EUR",
          openingDate: "2020-01-01",
          openingBalance: 100_000,
        }).id,
    ) as [number, number];
    groceriesId = createCategory(db, { name: "Groceries", icon: "basket", color: "blue" }).id;
    archiveCategory(db, createCategory(db, { name: "Old trips" }).id);
    const entry = { accountId, date: "2020-03-01", categoryId: null };
    createTransaction(db, { ...entry, label: "Bakery", kind: "expense", amount: -480 });
    createTransaction(db, { ...entry, label: "Refund", kind: "income", amount: 2_400 });
    createTransaction(db, {
      ...entry,
      label: "Market",
      kind: "expense",
      amount: -5_610,
      categoryId: groceriesId,
    });
    recordManualTransfer(
      db,
      {
        sourceId: accountId,
        destinationId: savingsId,
        amount: 1_000,
        date: "2020-03-02",
        label: "To savings",
      },
      null,
    );
    db.$client.close();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    rmSync(dataDir, { recursive: true, force: true });
  });

  const render = async (search: Record<string, string> = {}) =>
    renderPage(await CategoriesPage({ searchParams: Promise.resolve(search) }), CLIENT);
  const queueRows = (html: string) => {
    const list = /<ul[^>]*aria-label="Transactions waiting for a category"[^>]*>(.*?)<\/ul>/s.exec(
      html,
    )?.[1];
    expect(list).toBeDefined();
    return list!.split("<li").slice(1);
  };

  it("titles the queue with a heading that links and the focus can reach, and its count", async () => {
    const html = await render();

    expect(html).toMatch(/<h2 id="queue-heading" tabindex="-1"[^>]*>To categorize<\/h2>/i);
    expect(html).toMatch(/To categorize<\/h2><span aria-hidden="true"[^>]*>2<\/span>/);
    expect(html).toContain('id="list-heading"');
    expect(html).toMatch(/<button[^>]*aria-haspopup="dialog"[^>]*>.*?Add a category<\/button>/);
    expect(html.match(/<main/g)).toHaveLength(1);
    expect(html).not.toContain("style=");
  });

  it("links to the rules in the title row, before the add button", async () => {
    expect(await render()).toMatch(
      /<\/h1>.*<a[^>]*href="\/rules"[^>]*>Rules<\/a>.*?Add a category<\/button>/s,
    );
  });

  it("lists one row per uncategorized transaction, without the transfer", async () => {
    const rows = queueRows(await render());

    expect(rows).toHaveLength(2);
    expect(rows[0]).toContain("Bakery");
    expect(rows[1]).toContain("Refund");
  });

  it("names the controls of each inline form with its transaction", async () => {
    const rows = queueRows(await render());

    for (const [index, label] of ["Bakery", "Refund"].entries()) {
      const id = new RegExp(`<label for="([^"]+)"[^>]*>Category for ${label}</label>`).exec(
        rows[index]!,
      )?.[1];
      expect(id).toBeDefined();
      expect(rows[index]).toMatch(new RegExp(`<select[^>]*id="${id}"`));
      expect(rows[index]).toContain(`Categorize ${label}</span>`);
      expect(rows[index]).toContain("Create a rule for the next imports");
    }
  });

  it("wraps the amounts in Amount: money in green, money out uncoloured, the sign on both", async () => {
    const html = await render();
    const [out, income] = queueRows(html) as [string, string];
    const amount = /<span data-amount=""[^>]*>([^<]*)<\/span>/;

    expect(amount.exec(out)?.[1]).toBe("\u2212€4.80");
    expect(amount.exec(income)?.[1]).toBe("+€24.00");
    expect(out).not.toMatch(/text-(positive|negative)/);
    expect(income).toContain("text-positive");
    expect(html.replace(new RegExp(amount, "g"), "")).not.toContain("€");
  });

  it("names the row actions, and the archived categories with their number", async () => {
    const text = (await render()).replace(/<[^>]*>/g, "|");

    expect(text).toMatch(/Edit\|* Groceries/);
    expect(text).toMatch(/Archive\|* Groceries/);
    expect(text).toContain("Archived categories (1)");
    expect(text).toMatch(/Reactivate\|* Old trips/);
    expect(text).toMatch(/Groceries\|+Blue/);
  });

  it("offers a selection bar and a named checkbox outside each row form", async () => {
    const html = await render();
    const rows = queueRows(html);

    expect(html).toContain("Select all");
    expect(html).toMatch(/<p role="status"[^>]*>No transaction selected<\/p>/);
    expect(html).not.toContain("Category for the selected transactions");
    expect(html).not.toContain('name="transactionId"');
    expect(html).not.toContain('name="createRules"');

    for (const [index, label] of ["Bakery", "Refund"].entries()) {
      const [beforeForm, insideForm] = rows[index]!.split("<form");
      expect(beforeForm).toContain(`aria-label="Select ${label}"`);
      expect(beforeForm).toContain('type="checkbox"');
      expect(insideForm).not.toContain(`aria-label="Select ${label}"`);
    }
  });

  it("shows the state of an empty queue", async () => {
    const db = openDatabase(dataDir);
    db.$client.exec("DELETE FROM transactions");
    db.$client.close();

    const html = await render();
    expect(html).toContain("Nothing to categorize: every transaction has a category.");
    expect(html).not.toContain("Transactions waiting for a category");
    expect(html).not.toContain("Select all");
    expect(html).not.toContain("No transaction selected");
    expect(html).not.toContain('type="checkbox"');
  });

  it("lists the rows a search finds, a typo included, and keeps the count of the whole queue", async () => {
    const html = await render({ q: "bakrey" });

    expect(queueRows(html)).toHaveLength(1);
    expect(queueRows(html)[0]).toContain("Bakery");
    expect(html).toContain("No exact result. 1 close result");
    expect(html).toMatch(/To categorize<\/h2><span aria-hidden="true"[^>]*>2<\/span>/);
  });

  it("does not say the queue is done when a search finds nothing", async () => {
    const html = await render({ q: "Bakery", type: "income" });

    expect(html).toContain("No results");
    expect(html).not.toContain("Nothing to categorize");
    expect(html).not.toContain("Select all");
  });

  it("edits a category under one h1, with the way back", async () => {
    const html = await renderPage(
      await EditCategoryPage({ params: Promise.resolve({ id: String(groceriesId) }) }),
      CLIENT,
    );

    expect([...html.matchAll(/<h1[^>]*>([^<]*)<\/h1>/g)].map((match) => match[1])).toEqual([
      "Edit Groceries",
    ]);
    expect(html).toMatch(/<a[^>]*href="\/categories"[^>]*>.*Back to categories<\/a>/);
    expect(html).not.toContain("style=");
  });
});
