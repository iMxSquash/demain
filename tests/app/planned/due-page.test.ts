import { createTranslator } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";

import { MarkPaidCardForm } from "../../../src/app/planned/mark-paid-form";
import ToPayPage from "../../../src/app/planned/due/page";
import { loadMessages } from "../../../src/i18n/message-files";
import { createAccount } from "../../../src/ledger/accounts";
import { createPlannedItem } from "../../../src/ledger/planned-items";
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

async function renderDue(seed: (db: AppDatabase) => void): Promise<string> {
  cleanUp = openSeededDataDir(seed);
  return renderPage(await ToPayPage(), [MarkPaidCardForm]);
}

function seedOccurrences(db: AppDatabase) {
  const account = createAccount(db, {
    name: "Current",
    kind: "checking",
    currency: "EUR",
    openingBalance: 100_000,
    openingDate: "2026-01-01",
  });
  const once = { accountId: account.id, repetition: null, kind: "expense" } as const;
  createPlannedItem(db, { ...once, name: "Water bill", startDate: "2026-11-03", amount: -4_210 });
  createPlannedItem(db, { ...once, name: "Internet", startDate: TODAY, amount: -2_990 });
  createPlannedItem(db, { ...once, name: "Insurance", startDate: "2026-12-10", amount: -6_000 });
  createPlannedItem(db, { ...once, name: "Far away", startDate: "2027-02-10", amount: -9_900 });
}

const cards = (html: string) => html.match(/<li\b.*?<\/li>/gs) ?? [];

describe("the To pay page", () => {
  it("has one h1, which can take the focus, and its two section headings", async () => {
    const html = await renderDue(seedOccurrences);

    expect(headings(html, 1)).toEqual(["To pay"]);
    expect(html).toMatch(/<h1 id="to-pay-heading" tabindex="-1"[^>]*>To pay<\/h1>/);
    expect(headings(html, 2)).toEqual(["Due", "Due in the next 7 days"]);
  });

  it("draws one card per due occurrence, each with its fields and a named button", async () => {
    const html = await renderDue(seedOccurrences);

    expect(cards(html)).toHaveLength(3);
    for (const [index, name] of ["Water bill", "Internet", "Insurance"].entries()) {
      const card = cards(html)[index]!;
      expect(card).toContain(name);
      expect(card).toMatch(new RegExp(`<button.*>Mark as paid, ${name}, due .*</button>`));
      expect(card).toContain('data-tip="Mark as paid"');
      expect(card.match(/<form\b/g)).toHaveLength(1);
    }
    expect(cards(html)[0]).toContain("Current. Due Tue, Nov 3, 2026");
  });

  it("says a late occurrence in words with an icon, and never as a button", async () => {
    const [late, planned] = cards(await renderDue(seedOccurrences));

    expect(late).toMatch(/<span class="[^"]*text-warning[^"]*"><svg[^>]*width="15"[^]*?Overdue/);
    const lateButtons = late!.match(/<button\b.*?<\/button>/gs) ?? [];
    expect(lateButtons.length).toBeGreaterThan(0);
    expect(lateButtons.join("")).not.toContain("Overdue");
    expect(planned).not.toContain("text-warning");
    expect(planned).toContain("Planned");
  });

  it("shows each amount unsigned and uncoloured in its field, with its currency", async () => {
    const html = await renderDue(seedOccurrences);

    expect(cards(html)[0]).toMatch(/<input[^>]*name="amount"[^>]*value="42.10"/);
    expect(cards(html)[0]).toMatch(/<span aria-hidden="true"[^>]*>€<\/span>/);
    // No other amount than those of the fields: one written as text would need `data-amount`.
    expect(html.replaceAll(/<[^>]*>/g, " ")).not.toMatch(/\d\.\d{2}/);
    expect(html).not.toMatch(/text-(positive|negative)(?!\])/);
  });

  it("says that nothing is due, without a section nor an action", async () => {
    const html = await renderDue(() => undefined);

    expect(html).toContain("Nothing to pay.");
    expect(html).toContain("<svg");
    expect(cards(html)).toEqual([]);
    expect(html).not.toMatch(/<(h2|button|a)\b/);
  });
});
