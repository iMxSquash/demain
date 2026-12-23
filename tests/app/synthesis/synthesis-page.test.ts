import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { createTranslator } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import SynthesisPage from "../../../src/app/synthesis/page";
import { loadMessages } from "../../../src/i18n/message-files";
import { createAccount } from "../../../src/ledger/accounts";
import { createTransaction } from "../../../src/ledger/transactions";
import { migrateDatabase, openDatabase, type AppDatabase } from "../../../src/storage/database";
import { renderPage } from "../render-page";

vi.mock("next/cache", () => ({
  cacheTag: () => undefined,
  cacheLife: () => undefined,
  updateTag: () => undefined,
}));
vi.mock("next/server", () => ({ connection: async () => undefined }));
vi.mock("next-intl/server", () => ({
  getLocale: async () => "en",
  getTimeZone: async () => "Europe/Paris",
  getTranslations: async (namespace: string) =>
    createTranslator({ locale: "en", messages: loadMessages("en"), namespace }),
}));
// `Notice` is a server component that calls the hook: here it runs outside a React render.
vi.mock("next-intl", async (importOriginal) => {
  const original = await importOriginal<typeof import("next-intl")>();
  return {
    ...original,
    useTranslations: (namespace: string) =>
      original.createTranslator({ locale: "en", messages: loadMessages("en"), namespace }),
  };
});
vi.mock("../../../src/app/auth/session", () => ({ requireSession: async () => undefined }));

const open = { openingDate: "2026-11-01", kind: "checking" as const };

describe("the monthly synthesis page", () => {
  let dataDir: string;
  let db: AppDatabase;

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-07T12:00:00Z"));
    dataDir = mkdtempSync(path.join(tmpdir(), "demain-test-"));
    vi.stubEnv("DEMAIN_DATA_DIR", dataDir);
    db = openDatabase(dataDir);
    migrateDatabase(db);
  });

  afterEach(() => {
    db.$client.close();
    vi.useRealTimers();
    vi.unstubAllEnvs();
    rmSync(dataDir, { recursive: true, force: true });
  });

  const render = async () => renderPage(await SynthesisPage());

  /** The text of each amount, in reading order. */
  const amounts = (html: string) =>
    [...html.matchAll(/<span data-amount="">([^<]*)<\/span>/g)].map(([, text]) => text);

  function seedCurrent() {
    const { id } = createAccount(db, {
      ...open,
      name: "Current",
      currency: "EUR",
      openingBalance: 100_000,
    });
    const move = (date: string, amount: number) =>
      createTransaction(db, {
        accountId: id,
        date,
        amount,
        kind: amount > 0 ? "income" : "expense",
        label: "MOVE",
      });
    move("2026-11-10", 50_000);
    move("2026-12-02", -170_000);
  }

  it("has one h1 and names its table with the caption", async () => {
    seedCurrent();
    const html = await render();
    expect(html.match(/<h1/g)).toHaveLength(1);
    expect(html).toMatch(/<h1[^>]*>Monthly synthesis<\/h1>/);
    expect(html).toMatch(
      /<caption>Net, savings, cumulative figures and end-of-month balances, month by month, in EUR unless stated\.<\/caption>/,
    );
    expect(html).toContain('role="region" aria-label="Monthly synthesis table" tabindex="0"');
    expect(html).not.toContain("style=");
  });

  it("marks every figure as an amount, signed and uncoloured", async () => {
    seedCurrent();
    const html = await render();
    // Net, savings, cumulative savings, cumulative account, the balance of Current, total.
    const november = ["+€500.00", "€0.00", "€0.00", "+€500.00", "€1,500.00", "€1,500.00"];
    const december = [
      "\u2212€1,700.00",
      "€0.00",
      "€0.00",
      "\u2212€1,200.00",
      "\u2212€200.00",
      "\u2212€200.00",
    ];
    const rows = [...html.matchAll(/<tr>(?:(?!<\/tr>).)*<time dateTime="([^"]+)".*?<\/tr>/g)];
    const byMonth = new Map(rows.map(([row, month]) => [month, row]));
    expect(amounts(byMonth.get("2026-11")!)).toEqual(november);
    expect(amounts(byMonth.get("2026-12")!)).toEqual(december);
    expect(amounts(html)).toHaveLength(12);
    expect(html.replace(/<span data-amount="">[^<]*<\/span>/g, "")).not.toContain("€");
    expect(html).not.toMatch(/text-(positive|negative)/);
  });

  it("warns about a currency without a rate", async () => {
    createAccount(db, { ...open, name: "Dollars", currency: "USD", openingBalance: 5_000 });
    const html = await render();
    expect(html).toMatch(/<div role="status">.*Warning:.*Accounts and flows in USD have no/);
  });

  it("offers to add an account when there is nothing to show", async () => {
    const html = await render();
    expect(html).toMatch(/<button[^>]*aria-haspopup="dialog"[^>]*>.*?Add an account<\/button>/);
    expect(html).not.toContain("<table");
  });
});
