import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { createTranslator } from "next-intl";
import { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import HomePage, { generateMetadata } from "../../../src/app/page";
import { MonthEndChart } from "../../../src/charts/month-end-chart";
import { AmountsProvider } from "../../../src/components/amount";
import type { PlannedItemInput } from "../../../src/domain/planned-item";
import { loadMessages } from "../../../src/i18n/message-files";
import { archiveAccount, createAccount } from "../../../src/ledger/accounts";
import { createCategory } from "../../../src/ledger/categories";
import { createPlannedItem } from "../../../src/ledger/planned-items";
import { createTransaction } from "../../../src/ledger/transactions";
import { migrateDatabase, openDatabase, type AppDatabase } from "../../../src/storage/database";
import { renderPage } from "../render-page";

const TODAY = "2026-12-10";
const request = vi.hoisted(() => ({ locale: "en" as "en" | "fr" }));

vi.mock("next/cache", () => ({
  cacheTag: () => undefined,
  cacheLife: () => undefined,
  updateTag: () => undefined,
}));
vi.mock("next/server", () => ({ connection: async () => undefined }));
vi.mock("next-intl/server", () => ({
  getLocale: async () => request.locale,
  getTimeZone: async () => "Europe/Paris",
  getTranslations: async (namespace: string) =>
    createTranslator({
      locale: request.locale,
      messages: loadMessages(request.locale),
      namespace,
      onError: (error) => {
        throw error;
      },
    }),
}));
vi.mock("../../../src/app/auth/session", () => ({ requireSession: async () => undefined }));

function seedAccounts(db: AppDatabase) {
  const open = { currency: "EUR", openingDate: "2026-09-01" };
  const checking = createAccount(db, {
    ...open,
    name: "Current account",
    kind: "checking",
    openingBalance: 300_000,
  });
  const savings = createAccount(db, {
    ...open,
    name: "Savings A",
    kind: "savings",
    openingBalance: 856_394,
    depositCeiling: 2_295_000,
  });
  createAccount(db, {
    ...open,
    name: "Savings Full",
    kind: "savings",
    openingBalance: 160_000,
    depositCeiling: 160_000,
    overflowAccountId: savings.id,
  });
  createAccount(db, { ...open, name: "Savings Open", kind: "savings", openingBalance: 5_000 });
  const old = createAccount(db, { ...open, name: "Old", kind: "savings", openingBalance: 0 });
  archiveAccount(db, old.id, TODAY);
  return { checking: checking.id, savings: savings.id };
}

function seedMonth(db: AppDatabase) {
  const { checking, savings } = seedAccounts(db);
  const housing = createCategory(db, { name: "Housing", color: "peach" }).id;
  const car = createCategory(db, { name: "Car" }).id;
  const move = (date: string, amount: number, label: string, categoryId?: number) =>
    createTransaction(db, {
      accountId: checking,
      date,
      amount,
      kind: amount > 0 ? "income" : "expense",
      label,
      ...(categoryId === undefined ? {} : { categoryId }),
    });
  move("2026-12-02", 214_000, "SALARY", car);
  move("2026-12-03", -60_000, "PLUMBER", housing);
  move("2026-12-04", -20_000, "SHOP");
  move("2026-12-05", -20_000, "BAKERY");

  const plan = (name: string, date: string, amount: number, over: Partial<PlannedItemInput> = {}) =>
    createPlannedItem(db, {
      name,
      kind: "expense",
      accountId: checking,
      startDate: date,
      repetition: null,
      amount,
      ...over,
    });
  plan("Phone", "2026-12-06", -2_000);
  plan("Rent", "2026-12-12", -72_000, { categoryId: housing });
  plan("Fuel", "2026-12-15", -9_000, {
    categoryId: car,
    acceptsMultipleTransactions: true,
    repetition: { kind: "monthly_on_day", day: 15 },
  });
  plan("To savings", "2026-12-28", -20_000, { kind: "transfer", destinationAccountId: savings });
}

describe("the Home page", () => {
  let dataDir: string;

  beforeEach(() => {
    request.locale = "en";
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(`${TODAY}T12:00:00Z`));
    dataDir = mkdtempSync(path.join(tmpdir(), "demain-test-"));
    vi.stubEnv("DEMAIN_DATA_DIR", dataDir);
    migrate(() => undefined);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    rmSync(dataDir, { recursive: true, force: true });
  });

  function migrate(seed: (db: AppDatabase) => void) {
    const db = openDatabase(dataDir);
    migrateDatabase(db);
    seed(db);
    db.$client.close();
  }

  const render = async () => renderPage(await HomePage(), [MonthEndChart], request.locale);

  /** What is read on screen: no tag, and the no-break spaces as plain ones. */
  const textOf = (html: string) =>
    html
      .replace(/<[^>]+>/g, "|")
      .replace(/&#x27;/g, "'")
      .replace(/[  ]/g, " ")
      .replace(/\|+/g, "|");
  const flat = (html: string) => textOf(html).replace(/\|/g, "");
  const headings = (html: string, level: 1 | 2) =>
    [...html.matchAll(new RegExp(`<h${level}[^>]*>(.*?)</h${level}>`, "g"))].map((match) =>
      flat(match[1]!),
    );
  /** From the title of a block to the end of its section. */
  const block = (html: string, title: string) => {
    const start = html.indexOf(`>${title}</h2>`);
    expect(start).toBeGreaterThan(-1);
    return html.slice(start, html.indexOf("</section>", start));
  };

  it("is titled Home, with one h1 and one h2 per block", async () => {
    migrate(seedMonth);
    const html = await render();

    expect((await generateMetadata()).title).toBe("Home | Demain");
    expect(headings(html, 1)).toEqual(["Home"]);
    expect(headings(html, 2)).toEqual([
      "Accounts",
      "Month-end balances",
      "Upcoming to month end",
      "December, to the 10th",
    ]);
    expect(html).not.toContain('href="/synthesis"');
  });

  it("is written in French", async () => {
    request.locale = "fr";
    migrate(seedMonth);
    const html = await render();

    expect((await generateMetadata()).title).toBe("Accueil | Demain");
    expect(headings(html, 1)).toEqual(["Accueil"]);
    expect(headings(html, 2)).toEqual([
      "Comptes",
      "Soldes de fin de mois",
      "À venir d'ici la fin du mois",
      "Décembre, au 10",
    ]);
    expect(flat(html)).toContain("Jeudi 10 décembre 2026");
    expect(flat(html)).toContain("Fin décembre, ");
  });

  it("opens on the balance, the month end and the lowest point", async () => {
    migrate(seedMonth);
    const html = await render();
    const text = flat(html);

    expect(text).toContain("Thursday, December 10, 2026");
    expect(text).toContain("Available today");
    // 3 000,00 + 1 140,00 on the checking account, 10 213,94 of savings.
    expect(text).toContain("€14,353.94");
    // Less the phone, the rent and the fuel; the transfer moves nothing overall.
    expect(text).toContain("End of December, €13,523.94 planned.");
    expect(text).toContain("Lowest point of the checking account: €3,110.00 on Dec 28.");
    expect(html).not.toMatch(/<p[^>]*aria-label/);
  });

  it("hides the lowest point without a checking account", async () => {
    migrate((db) => {
      createAccount(db, {
        name: "Savings",
        kind: "savings",
        currency: "EUR",
        openingDate: "2026-09-01",
        openingBalance: 5_000,
      });
    });

    expect(flat(await render())).not.toContain("Lowest point");
  });

  it("links the two shortcuts to what is left to handle", async () => {
    migrate(seedMonth);
    const html = await render();

    const link = (href: string) =>
      flat(new RegExp(`<a[^>]*href="${href}"[^>]*>.*?</a>`).exec(html)?.[0] ?? "");
    expect(link("/categories")).toBe("2 transactions to categorize");
    expect(link("/planned/due")).toBe("1 payment due");
  });

  it("keeps the shortcuts at zero, in words and without a link", async () => {
    migrate(seedAccounts);
    const html = await render();

    expect(flat(html)).toContain("Nothing to categorize");
    expect(flat(html)).toContain("No payment due");
    expect(html).not.toContain('href="/categories"');
    expect(html).not.toContain('href="/planned/due"');
  });

  it("lists the open accounts with the detail of their type", async () => {
    migrate(seedMonth);
    const accounts = block(await render(), "Accounts");
    const text = flat(accounts);

    expect(text).toContain("Current accountPlanned month end €3,110.00€4,140.00");
    expect(text).toContain("Savings ACeiling €22,950.00 (37 % full)€8,563.94");
    expect(text).toContain("Savings FullFull · overflows into Savings AFull€1,600.00");
    expect(text).toContain("Savings OpenNo ceiling€50.00");
    expect(text).not.toContain("Old");
    const meters = [...accounts.matchAll(/<svg[^>]*role="img"[^>]*aria-label="([^"]*)"/g)];
    expect(meters.map((match) => flat(match[1]!))).toEqual(["Ceiling 37 % full", "Full"]);
    expect(accounts).toMatch(/<rect[^>]*width="37%"/);
  });

  it("draws the month-end chart in its Home variant", async () => {
    migrate(seedMonth);
    const chart = block(await render(), "Month-end balances");

    expect(chart).toContain(
      'aria-label="Month-end balances of the checking accounts and the savings"',
    );
    expect(chart).toContain("Real values up to November, then dated planned items.");
    expect(chart).toContain("See the values");
  });

  it("lists what comes before the month end", async () => {
    migrate(seedMonth);
    const upcoming = block(await render(), "Upcoming to month end");
    const text = flat(upcoming);

    expect(text).toContain("Dec 12RentHousing−€720.00");
    expect(text).toContain("Dec 15FuelProvision · €90.00 left of €90.00100 % left−€90.00");
    expect(text).toContain("Dec 28To savingsInternal transfer€200.00");
    expect(upcoming).toContain("bg-cat-peach");
    expect(upcoming).toMatch(/<a[^>]*href="\/calendar"[^>]*>See the calendar<\/a>/);
  });

  it("says that nothing is planned", async () => {
    migrate(seedAccounts);

    expect(flat(block(await render(), "Upcoming to month end"))).toContain(
      "Nothing planned before month end.",
    );
  });

  it("sums the current month and names its largest outflow", async () => {
    migrate(seedMonth);
    const text = flat(block(await render(), "December, to the 10th"));

    expect(text).toContain("In+€2,140.00");
    expect(text).toContain("Out−€1,000.00");
    expect(text).toContain("Net for the month+€1,140.00");
    expect(text).toContain("Saved this month€0.00");
    expect(text).toContain("The largest outflow is Housing: 60 % of outflows.");
  });

  it("hides the largest outflow when nothing is categorized", async () => {
    migrate(seedAccounts);

    expect(flat(await render())).not.toContain("The largest outflow");
  });

  it("names the currencies without a rate where each total leaves them out", async () => {
    migrate((db) => {
      seedMonth(db);
      const open = { kind: "checking", openingDate: "2026-09-01", openingBalance: 100 } as const;
      createAccount(db, { ...open, name: "Dollars", currency: "USD" });
      const pounds = createAccount(db, { ...open, name: "Pounds", currency: "GBP" });
      createTransaction(db, {
        accountId: pounds.id,
        date: "2026-12-04",
        amount: -50,
        kind: "expense",
        label: "TEA",
      });
    });
    const html = await render();

    expect(flat(html)).toContain("Accounts in GBP, USD have no exchange rate today");
    expect(flat(block(html, "December, to the 10th"))).toContain(
      "Flows in GBP have no exchange rate on their date",
    );
  });

  it("does not mention exchange rates when every currency has one", async () => {
    migrate(seedMonth);

    expect(flat(await render())).not.toContain("exchange rate");
  });

  it("leads to the accounts page without an account", async () => {
    const accounts = block(await render(), "Accounts");

    expect(flat(accounts)).toContain("No account yet: add your first account.");
    expect(accounts).toMatch(/<a[^>]*href="\/accounts"[^>]*>Add an account<\/a>/);
  });

  it("puts every amount in Amount, which hides them all", async () => {
    migrate(seedMonth);
    const html = await renderPage(
      // eslint-disable-next-line react/no-children-prop -- the provider's props type requires `children`
      createElement(AmountsProvider, { hidden: true, children: await HomePage() }),
      [MonthEndChart, AmountsProvider],
    );

    // Amount holds no tag but the runs of the balance, so its spans are removed innermost first.
    const withoutAmounts = html
      .replace(/<span class="[^"]*minor[^"]*">([^<]*)<\/span>/gi, "$1")
      .replace(/<span data-amount=""[^>]*aria-hidden="true"[^>]*>[^<]*<\/span>/g, "");
    expect(html).toContain('data-amount=""');
    expect(withoutAmounts).not.toContain("€");
  });

  it("carries no style attribute, which the content security policy blocks", async () => {
    migrate(seedMonth);

    expect(await render()).not.toMatch(/\sstyle="/);
  });
});
