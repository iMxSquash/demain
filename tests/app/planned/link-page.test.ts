import { createTranslator } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";

import { DatePicker } from "../../../src/components/date-picker";
import { FormField } from "../../../src/app/form-field";
import { LinkTransactionList } from "../../../src/app/planned/link/link-transaction-list";
import LinkTransactionPage from "../../../src/app/planned/link/page";
import { loadMessages } from "../../../src/i18n/message-files";
import { createAccount } from "../../../src/ledger/accounts";
import { createPlannedItem } from "../../../src/ledger/planned-items";
import { createTransaction } from "../../../src/ledger/transactions";
import type { AppDatabase } from "../../../src/storage/database";
import { headings } from "../page-text";
import { renderPage } from "../render-page";
import { openSeededDataDir, TODAY } from "./occurrence-pages";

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
vi.mock("../../../src/app/auth/session", () => ({ requireSession: async () => undefined }));

let cleanUp = () => undefined as void;

afterEach(() => cleanUp());

let itemId: number;

function seed(db: AppDatabase) {
  const account = createAccount(db, {
    name: "Current",
    kind: "checking",
    currency: "EUR",
    openingBalance: 100_000,
    openingDate: "2026-01-01",
  });
  const item = createPlannedItem(db, {
    name: "Internet",
    kind: "expense",
    accountId: account.id,
    startDate: TODAY,
    repetition: null,
    amount: -2_990,
  });
  itemId = item.id;
  createTransaction(db, {
    kind: "expense",
    accountId: account.id,
    date: "2026-12-06",
    label: "Pharmacy",
    amount: -1_850,
  });
}

async function renderLink(query: Record<string, string> = {}): Promise<string> {
  cleanUp = openSeededDataDir(seed);
  const params = { item: String(itemId), date: TODAY, back: "lines", ...query };
  return renderPage(await LinkTransactionPage({ searchParams: Promise.resolve(params) }), [
    FormField,
    DatePicker,
    LinkTransactionList,
  ]);
}

describe("the Link a transaction page", () => {
  it("has one h1 after the link back to the calendar view it came from", async () => {
    const html = await renderLink();

    expect(headings(html, 1)).toEqual(["Link a transaction"]);
    expect(html).toMatch(
      /<a [^>]*href="\/calendar\/lines\?month=2026-12"[^>]*><svg[^]*?Back to the calendar<\/a>[^]*<h1/,
    );
  });

  it("wraps every amount shown, uncoloured, and names the button with its transaction", async () => {
    const html = await renderLink();

    const amounts = [...html.matchAll(/<span data-amount="">(.*?)<\/span>/g)].map(
      ([, text]) => text,
    );
    // The occurrence, then the transaction in the table and in the stacked list.
    expect(amounts).toEqual(["−€29.90", "−€18.50", "−€18.50"]);
    // The names of the buttons say it too, and drop it while amounts are hidden.
    const rest = html
      .replaceAll(/<span data-amount="">.*?<\/span>/g, "")
      .replaceAll(/<button.*?<\/button>/g, "");
    expect(rest).not.toMatch(/€\d/);
    expect(html).not.toMatch(/text-(positive|negative)(?!\])/);
    expect(html).toContain(
      ">Link, Pharmacy, Dec 6, 2026, −€18.50, to Internet due Dec 7, 2026</span></button>",
    );
  });

  it("marks the occurrence as planned with a dashed border and its full date", async () => {
    const html = await renderLink();

    expect(html).toMatch(/class="[^"]*border-dashed border-border-control[^"]*"/);
    expect(html).toContain("Current. Planned for Mon, Dec 7, 2026");
  });

  it("says in a card that no transaction matches the search", async () => {
    const html = await renderLink({ q: "nothing like it" });

    expect(html).toMatch(/role="status"[^>]*>0 transactions</);
    expect(html).toContain("No unlinked transaction matches.");
    expect(html).not.toContain("<table");
  });
});
