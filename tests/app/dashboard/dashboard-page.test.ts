import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { createTranslator } from "next-intl";
import { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import OverviewPage, { generateMetadata } from "../../../src/app/dashboard/page";
import { MonthEndChart } from "../../../src/charts/month-end-chart";
import { AmountsProvider } from "../../../src/components/amount";
import { loadMessages } from "../../../src/i18n/message-files";
import { createCategory } from "../../../src/ledger/categories";
import { createPlannedItem } from "../../../src/ledger/planned-items";
import { createTransaction, createTransfer } from "../../../src/ledger/transactions";
import { migrateDatabase, openDatabase, type AppDatabase } from "../../../src/storage/database";
import { seedAccounts, seedMonth, TODAY } from "../home/seed-month";
import { block, flat, headings, withoutHiddenAmounts } from "../page-text";
import { renderPage } from "../render-page";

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

describe("the Overview page", () => {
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

  const render = async () => renderPage(await OverviewPage(), [MonthEndChart], request.locale);

  const roundLinks = (html: string) =>
    [...html.matchAll(/<a[^>]*aria-label="[^"]*"[^>]*>/g)].map(([tag]) => [
      /aria-label="([^"]*)"/.exec(tag)![1],
      /href="([^"]*)"/.exec(tag)![1],
    ]);

  it("is titled Aperçu, with six h2 and the h3 of the breakdown", async () => {
    request.locale = "fr";
    migrate(seedMonth);
    const html = await render();

    expect((await generateMetadata()).title).toBe("Aperçu | Demain");
    expect(headings(html, 1)).toEqual(["Aperçu"]);
    expect(headings(html, 2)).toEqual([
      "Solde",
      "Comptes",
      "Soldes de fin de mois",
      "À venir d'ici la fin du mois",
      "Décembre, au 10",
      "Transactions récentes",
    ]);
    expect(headings(html, 3)).toEqual(["Sorties par catégorie"]);
  });

  it("names the round link of each card that leads to a page", async () => {
    migrate(seedMonth);
    expect(roundLinks(await render())).toEqual([
      ["See accounts", "/accounts"],
      ["See the calendar", "/calendar"],
      ["See the synthesis", "/synthesis"],
      ["See transactions", "/transactions"],
    ]);

    request.locale = "fr";
    expect(roundLinks(await render())).toEqual([
      ["Voir les comptes", "/accounts"],
      ["Voir le calendrier", "/calendar"],
      ["Voir la synthèse", "/synthesis"],
      ["Voir les transactions", "/transactions"],
    ]);
  });

  it("draws the outflows as a bar with one segment and one legend line per category", async () => {
    migrate(seedMonth);
    const month = block(await render(), "December, to the 10th");

    const bar =
      /<svg[^>]*role="img"[^>]*aria-label="Breakdown of December outflows by category".*?<\/svg>/.exec(
        month,
      )![0];
    expect([...bar.matchAll(/<rect[^>]*width="([^"]*)"/g)].map((match) => match[1])).toEqual([
      "60%",
      "40%",
    ]);
    // One 2 px gap between the two segments.
    expect([...bar.matchAll(/<line[^>]*x1="([^"]*)"/g)].map((match) => match[1])).toEqual(["60%"]);
    expect(bar).toContain("fill-cat-peach");
    expect(bar).toContain("fill-cat-neutral");
    const legend = [...month.matchAll(/<li.*?<\/li>/g)].map(([row]) => row);
    expect(legend.map(flat)).toEqual(["Housing−€600.0060 %", "To categorize−€400.0040 %"]);
    for (const row of legend) expect(row).toContain("data-amount");
  });

  it("groups what follows the four largest lines under Other, in neutral", async () => {
    migrate((db) => {
      const { checking } = seedAccounts(db);
      for (const [index, color] of (["peach", "blue", "aqua", "rose", "sand"] as const).entries()) {
        createTransaction(db, {
          accountId: checking,
          date: "2026-12-03",
          amount: -(50_000 - index * 10_000),
          kind: "expense",
          label: "SHOP",
          categoryId: createCategory(db, { name: `Category ${index + 1}`, color }).id,
        });
      }
    });
    const month = block(await render(), "December, to the 10th");

    expect(month.match(/<rect/g)).toHaveLength(5);
    const last = [...month.matchAll(/<li.*?<\/li>/g)].at(-1)![0];
    expect(flat(last)).toBe("Other−€100.007 %");
    expect(last).toContain("bg-cat-neutral");
  });

  it.each([
    ["2026-04-10", "Répartition des sorties d'avril par catégorie"],
    ["2026-05-10", "Répartition des sorties de mai par catégorie"],
    ["2026-08-10", "Répartition des sorties d'août par catégorie"],
    ["2026-10-10", "Répartition des sorties d'octobre par catégorie"],
  ])("elides the month in the French label of the bar on %s", async (today, label) => {
    request.locale = "fr";
    vi.setSystemTime(new Date(`${today}T12:00:00Z`));
    migrate((db) => {
      const { checking } = seedAccounts(db, "2026-01-01");
      createTransaction(db, {
        accountId: checking,
        date: today,
        amount: -100,
        kind: "expense",
        label: "SHOP",
      });
    });

    expect((await render()).replaceAll("&#x27;", "'")).toContain(`aria-label="${label}"`);
  });

  it("lists the recent transactions, the uncategorized tagged and a transfer without sign", async () => {
    migrate((db) => {
      const { checking, savings } = seedMonth(db);
      createTransfer(db, {
        sourceId: checking,
        destinationId: savings,
        date: "2026-12-09",
        amount: 10_000,
        label: "TO SAVINGS",
      });
    });
    const rows = [...block(await render(), "Recent transactions").matchAll(/<li.*?<\/li>/g)].map(
      ([row]) => row,
    );

    expect(rows.map(flat)).toEqual([
      "Dec 9TO SAVINGSInternal transfer€100.00",
      "Dec 5BAKERYTo categorize−€200.00",
      "Dec 4SHOPTo categorize−€200.00",
      "Dec 3PLUMBERHousing−€600.00",
      "Dec 2SALARYCar+€2,140.00",
    ]);
    for (const row of rows) expect(row).toContain("data-amount");
    expect(rows[0]).toContain("<svg");
    expect(rows[0]).toContain("bg-cat-neutral");
    // The hollow dot: a ring, no category colour.
    expect(rows[1]).toContain("border-text-muted");
    expect(rows[1]).not.toContain("bg-cat-");
  });

  it("says in words that there is no outflow and no transaction", async () => {
    request.locale = "fr";
    migrate(seedAccounts);
    const html = await render();

    expect(flat(html)).toContain("Aucune sortie ce mois-ci.");
    expect(flat(html)).toContain("Aucune transaction pour l'instant.");
    expect(html).toMatch(/<a[^>]*href="\/transactions\/new"[^>]*>.*?Ajouter une transaction<\/a>/);
    expect(html).not.toContain("Répartition des sorties");
  });

  it("offers one transaction button per overview, in the card that lacks something", async () => {
    const addLinks = (html: string) =>
      [...html.matchAll(/<a[^>]*href="\/transactions\/new"/g)].length;
    migrate(seedAccounts);
    expect(addLinks(await render())).toBe(1);

    // A transaction, but no outflow this month: the breakdown asks for one.
    migrate((db) => {
      const { checking, savings } = seedAccounts(db);
      createTransfer(db, {
        sourceId: checking,
        destinationId: savings,
        date: "2026-12-09",
        amount: 10_000,
        label: "TO SAVINGS",
      });
    });
    expect(addLinks(await render())).toBe(1);
  });

  it("shows five upcoming rows, then how many are left, without a link", async () => {
    const seed = (extra: number) => (db: AppDatabase) => {
      const { checking } = seedMonth(db);
      for (let index = 0; index < extra; index++) {
        createPlannedItem(db, {
          name: `Bill ${index}`,
          kind: "expense",
          accountId: checking,
          startDate: "2026-12-30",
          repetition: null,
          amount: -1_000,
        });
      }
    };
    // Three upcoming rows in the month of the seed.
    migrate(seed(4));
    const upcoming = block(await render(), "Upcoming to month end");

    expect(upcoming.match(/<li/g)).toHaveLength(5);
    expect(upcoming).toMatch(/<p[^>]*>2 more before month end<\/p>/);
  });

  it("puts every amount in Amount, which hides them all", async () => {
    migrate(seedMonth);
    const html = await renderPage(
      // eslint-disable-next-line react/no-children-prop -- the provider's props type requires `children`
      createElement(AmountsProvider, { hidden: true, children: await OverviewPage() }),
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
