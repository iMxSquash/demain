import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { createTranslator } from "next-intl";
import { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import HomePage, { generateMetadata } from "../../../src/app/page";
import { MonthEndChart } from "../../../src/charts/month-end-chart";
import { AmountsProvider } from "../../../src/components/amount";
import { loadMessages } from "../../../src/i18n/message-files";
import { createAccount } from "../../../src/ledger/accounts";
import { createTransaction } from "../../../src/ledger/transactions";
import { migrateDatabase, openDatabase, type AppDatabase } from "../../../src/storage/database";
import { renderPage } from "../render-page";
import { block, flat, headings, withoutHiddenAmounts } from "../page-text";
import { seedAccounts, seedMonth, TODAY } from "./seed-month";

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
// Server components that call the hook run here outside a React render.
vi.mock("next-intl", async (importOriginal) => {
  const original = await importOriginal<typeof import("next-intl")>();
  return {
    ...original,
    useTranslations: (namespace: string) =>
      original.createTranslator({
        locale: request.locale,
        messages: loadMessages(request.locale),
        namespace,
      }),
  };
});
vi.mock("../../../src/app/auth/session", () => ({ requireSession: async () => undefined }));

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

  it("adds the first account from a dialog of the page", async () => {
    const accounts = block(await render(), "Accounts");

    expect(flat(accounts)).toContain("No account yet: add your first account.");
    expect(accounts).toMatch(/<button[^>]*aria-haspopup="dialog"[^>]*>.*?Add an account<\/button>/);
    // One request at a time: nothing else can be added before the account.
    expect(flat(await render())).not.toContain("Add a planned item");
  });

  it("puts every amount in Amount, which hides them all", async () => {
    migrate(seedMonth);
    const html = await renderPage(
      // eslint-disable-next-line react/no-children-prop -- the provider's props type requires `children`
      createElement(AmountsProvider, { hidden: true, children: await HomePage() }),
      [MonthEndChart, AmountsProvider],
    );

    expect(html).toContain('data-amount=""');
    expect(withoutHiddenAmounts(html)).not.toContain("€");
  });

  it("carries no style attribute, which the content security policy blocks", async () => {
    migrate(seedMonth);

    expect(await render()).not.toMatch(/\sstyle="/);
  });
});
