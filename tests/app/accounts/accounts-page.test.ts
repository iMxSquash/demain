import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { createTranslator } from "next-intl";
import { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AccountForm } from "../../../src/app/accounts/account-form";
import BalanceAssertionsPage from "../../../src/app/accounts/[id]/balances/page";
import { BalanceAssertionForm } from "../../../src/app/accounts/[id]/balances/balance-assertion-form";
import EditAccountPage from "../../../src/app/accounts/[id]/edit/page";
import { NewAccount } from "../../../src/app/accounts/add-account";
import AccountsPage from "../../../src/app/accounts/page";
import AllBalancesPage from "../../../src/app/balances/page";
import {
  BalancesTable,
  SummaryBalancesForm,
} from "../../../src/app/balances/summary/summary-balances-form";
import SummaryBalancesPage from "../../../src/app/balances/summary/page";
import { ConfirmActionButton } from "../../../src/app/confirm-action-button";
import { loadMessages } from "../../../src/i18n/message-files";
import { archiveAccount, createAccount } from "../../../src/ledger/accounts";
import { saveBalanceAssertion } from "../../../src/ledger/balance-assertions";
import { createTransaction } from "../../../src/ledger/transactions";
import { migrateDatabase, openDatabase } from "../../../src/storage/database";
import { labelsByName, renderPage } from "../render-page";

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
// The table heads are server components that call the hook: here they run outside a React render.
vi.mock("next-intl", async (importOriginal) => {
  const original = await importOriginal<typeof import("next-intl")>();
  return {
    ...original,
    useTranslations: (namespace: string) =>
      original.createTranslator({ locale: "en", messages: loadMessages("en"), namespace }),
  };
});
vi.mock("../../../src/app/auth/session", () => ({ requireSession: async () => undefined }));

const CLIENT = [AccountForm, BalanceAssertionForm, ConfirmActionButton, SummaryBalancesForm];
const TODAY = "2026-12-20";

describe("the account and balance pages", () => {
  let dataDir: string;
  let ids: { checking: number; savings: number; full: number };

  beforeEach(() => {
    dataDir = mkdtempSync(path.join(tmpdir(), "demain-test-"));
    vi.stubEnv("DEMAIN_DATA_DIR", dataDir);
    const db = openDatabase(dataDir);
    migrateDatabase(db);
    const account = (name: string, kind: "checking" | "savings", openingBalance: number) => ({
      name,
      kind,
      currency: "EUR",
      openingDate: "2026-01-01",
      openingBalance,
    });
    const checking = createAccount(db, account("Current", "checking", -12_345)).id;
    const savings = createAccount(db, {
      ...account("Savings A", "savings", 37_000),
      depositCeiling: 100_000,
    }).id;
    const full = createAccount(db, {
      ...account("Savings B", "savings", 160_000),
      depositCeiling: 160_000,
      overflowAccountId: savings,
    }).id;
    const old = createAccount(db, account("Old one", "checking", 0)).id;
    archiveAccount(db, old, TODAY);
    saveBalanceAssertion(db, { accountId: checking, date: "2026-02-01", amount: -10_000 });
    db.$client.close();
    ids = { checking, savings, full };
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    rmSync(dataDir, { recursive: true, force: true });
  });

  const params = (id: number) => Promise.resolve({ id: String(id) });
  const render = async (page: Parameters<typeof renderPage>[0]) => renderPage(page, CLIENT);

  /** The markup of the table row whose heading starts with `name`. */
  function row(html: string, name: string): string {
    const found = html.split("<tr").find((part) => part.includes(`>${name}<`));
    expect(found).toBeDefined();
    return found!;
  }
  const amounts = (html: string) =>
    [...html.matchAll(/<span data-amount=""[^>]*>([^<]*)<\/span>/g)].map((match) => match[1]);

  it("keeps one h1 and no inline style on every page", async () => {
    const pages = {
      Accounts: await render(await AccountsPage()),
      "Edit Current": await render(await EditAccountPage({ params: params(ids.checking) })),
      "Balance assertions: Current": await render(
        await BalanceAssertionsPage({ params: params(ids.checking) }),
      ),
      "Balance assertions of all accounts": await render(await AllBalancesPage()),
      "Record the balances of the Summary tab": await render(await SummaryBalancesPage()),
    };

    for (const [title, html] of Object.entries(pages)) {
      expect([...html.matchAll(/<h1[^>]*>([^<]*)<\/h1>/g)].map((match) => match[1])).toEqual([
        title,
      ]);
      expect(html.match(/<main/g)).toHaveLength(1);
      expect(html).not.toContain("style=");
    }
  });

  it("lists the accounts in a captioned table and keeps the ids that links point at", async () => {
    const html = await render(await AccountsPage());

    expect(html).toContain("Active accounts with their balance and deposit ceiling</caption>");
    for (const id of ["active-heading", "archived-heading"]) expect(html).toContain(`id="${id}"`);
    // The add form waits in its dialog.
    expect(html).toMatch(/<button[^>]*aria-haspopup="dialog"[^>]*>.*?Add an account<\/button>/);
    expect(html).not.toContain("<form");
    expect(html).toContain('href="/balances"');
  });

  it("wraps every amount in Amount, the sign alone carrying the direction", async () => {
    const html = await render(await AccountsPage());

    expect(amounts(row(html, "Current"))).toEqual(["−€123.45", "−€123.45"]);
    expect(amounts(row(html, "Savings A"))).toEqual([
      "€1,000.00",
      "€370.00",
      "€370.00",
      "€1,000.00",
    ]);
    // Nothing that looks like an amount is left outside.
    expect(html.replace(/<span data-amount=""[^>]*>[^<]*<\/span>/g, "")).not.toContain("€");
    expect(html).not.toContain("text-positive");
  });

  it("tells the fill of a savings ceiling in words, with a meter", async () => {
    const html = await render(await AccountsPage());

    const savings = row(html, "Savings A");
    expect(savings).toMatch(
      /Ceiling <span data-amount=""[^>]*>€1,000\.00<\/span> \(37\u00a0% full\)/,
    );
    expect(savings).toMatch(/<svg[^>]*role="img"[^>]*aria-label="Ceiling 37\u00a0% full"/);
    const full = row(html, "Savings B");
    expect(full).toContain("Full · overflows into Savings A");
    expect(full).toMatch(/<svg[^>]*role="img"[^>]*aria-label="Full"/);
    expect(row(html, "Current")).not.toContain('role="img"');
  });

  it("fills the meter with the balance of today, as Home does", async () => {
    const db = openDatabase(dataDir);
    createTransaction(db, {
      accountId: ids.savings,
      date: "2999-01-01",
      amount: 63_000,
      label: "Later",
      kind: "income",
      categoryId: null,
    });
    db.$client.close();

    const savings = row(await render(await AccountsPage()), "Savings A");
    expect(savings).toMatch(/aria-label="Ceiling 37\u00a0% full"/);
  });

  it("says in words, next to the name, why an account cannot be archived", async () => {
    const current = row(await render(await AccountsPage()), "Current");
    const id = /aria-describedby="([^"]+)"/.exec(current)?.[1];
    expect(id).toBeDefined();
    expect(current).toMatch(new RegExp(`id="${id}"[^>]*>Balance is not zero`));
  });

  it("marks the replaced balance of the Summary as an amount", async () => {
    const status = { key: "status.replaced", previous: "€990.00" } as const;
    const html = await renderPage(
      createElement(BalancesTable, {
        rows: [{ month: "February 2026", date: "Feb 28, 2026", balance: null, status }],
      }),
      [BalancesTable],
    );

    expect(amounts(html)).toEqual(["€990.00"]);
    expect(html).toContain("Replaced the balance ");
  });

  it("names the row actions with their account", async () => {
    const savings = row(await render(await AccountsPage()), "Savings B").replace(/<[^>]*>/g, "|");

    expect(savings).toMatch(/Edit\|* Savings B/);
    expect(savings).toMatch(/Balances\|* Savings B/);
  });

  it("labels every field of the new account form", async () => {
    const html = await render(NewAccount({}));

    expect(labelsByName(html)).toMatchObject({
      name: "Name",
      kind: "Kind",
      currency: "Currency",
      openingDate: "Opening date",
      openingBalance: "Opening balance",
      depositCeiling: expect.stringMatching(/^Deposit ceiling/),
      overflowAccountId: expect.stringMatching(/^Overflow account/),
    });
    // Not a fixed id: the dialog opens over pages that can hold their own `name` field.
    expect(html).not.toContain(' id="name"');
    expect(html).toMatch(/<legend[^>]*>Side of the balance<\/legend>/);
  });

  it("writes the gap of a balance as an amount and words", async () => {
    for (const html of [
      await render(await AllBalancesPage()),
      await render(await BalanceAssertionsPage({ params: params(ids.checking) })),
    ]) {
      const line = row(html, "2026-02-01");
      expect(amounts(line)).toEqual(["−€100.00", "−€123.45", "−€23.45"]);
      expect(line).toContain("(The bank shows more than Demain)");
      expect(html).toMatch(/<button[^>]*aria-haspopup="dialog"[^>]*>.*?Record a balance<\/button>/);
      expect(html).toContain('id="list-heading"');
    }
  });
});
