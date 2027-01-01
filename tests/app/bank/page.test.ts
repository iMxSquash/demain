import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { eq } from "drizzle-orm";
import { createTranslator } from "next-intl";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ConnectButton } from "../../../src/app/bank/connect-button";
import { Notice } from "../../../src/components/notice";
import { createSession } from "../../../src/auth/sessions";
import { loadMessages } from "../../../src/i18n/message-files";
import { createAccount } from "../../../src/ledger/accounts";
import { saveBankSession } from "../../../src/ledger/bank-connections";
import { BANK_CREDENTIALS_FILE_NAME } from "../../../src/storage/data-files";
import { type AppDatabase, migrateDatabase, openDatabase } from "../../../src/storage/database";
import { bankAccounts } from "../../../src/storage/schema";
import { saveTestBankCredentials } from "../../bank-credentials";
import { renderPage, textOf } from "../render-page";
import { FAKE_SESSION } from "./fake-bank-source";

const request = vi.hoisted(() => ({
  sessionToken: undefined as string | undefined,
  headers: {} as Record<string, string>,
  locale: "en" as "en" | "fr",
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: () => (request.sessionToken === undefined ? undefined : { value: request.sessionToken }),
  }),
  headers: async () => new Headers(request.headers),
}));
vi.mock("next/navigation", () => ({
  redirect: (location: string) => {
    throw new Error(`redirect:${location}`);
  },
  notFound: () => {
    throw new Error("notFound");
  },
  unstable_rethrow: () => undefined,
}));
vi.mock("next/cache", () => ({ cacheTag: () => undefined, cacheLife: () => undefined }));
vi.mock("next/server", () => ({ connection: async () => undefined }));
vi.mock("next-intl/server", () => ({
  getLocale: async () => request.locale,
  getTimeZone: async () => "UTC",
  getTranslations: async (namespace: string) =>
    createTranslator({ locale: request.locale, messages: loadMessages(request.locale), namespace }),
}));
vi.mock("../../../src/app/bank/actions", () => ({}));

const SET_UP = 'href="/bank/setup"';
const GIVE_FILE = 'href="/bank/setup?step=3"';
const CONNECT = 'href="/bank/connect"';
const SECRETS = [
  "3f2b8c1e",
  "secret-session",
  "secret-uid",
  "hash-",
  "FR7612345678900001112223310",
];

let dataDir: string;
let db: AppDatabase;
const api = vi.fn<typeof fetch>();

beforeEach(() => {
  dataDir = mkdtempSync(path.join(tmpdir(), "demain-test-"));
  vi.stubEnv("DEMAIN_DATA_DIR", dataDir);
  vi.stubGlobal("fetch", api);
  request.headers = { "x-forwarded-proto": "https", host: "demain.example.com" };
  request.locale = "en";
  db = openDatabase(dataDir);
  migrateDatabase(db);
  request.sessionToken = createSession(db, new Date(), { mfaPending: false });
});

afterEach(() => {
  // Opening a page sends nothing.
  expect(api).not.toHaveBeenCalled();
  db.$client.close();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  rmSync(dataDir, { recursive: true, force: true });
});

async function render(page: ReactNode | Promise<ReactNode>): Promise<string> {
  const html = await renderPage(await page, [ConnectButton, Notice], request.locale);
  for (const secret of SECRETS) expect(html).not.toContain(secret);
  return html;
}

const secondAccount = {
  ...FAKE_SESSION.accounts[0]!,
  identificationHash: "hash-b",
  uid: "secret-uid-b",
  iban: null,
  label: null,
};

function connect(accounts = FAKE_SESSION.accounts) {
  saveBankSession(db, {
    bank: "societe-generale",
    session: { ...FAKE_SESSION, accounts },
    now: new Date("2027-01-01T10:00:00Z"),
  });
}

describe("/bank", () => {
  async function renderBank() {
    const { default: BankPage } = await import("../../../src/app/bank/page");
    return render(BankPage());
  }

  it("sends a visitor without a session to the login page", async () => {
    request.sessionToken = undefined;

    await expect(renderBank()).rejects.toThrow("redirect:/login");
  });

  it("A: offers the setup when no application was given", async () => {
    const html = await renderBank();

    expect(html).toContain("How it works</h2>");
    expect(html).toContain(SET_UP);
    expect(html).not.toContain(GIVE_FILE);
    expect(html).not.toContain(CONNECT);
  });

  it.each(["an unreadable file", "a connection without a file", "both"])(
    "B: asks for the file again with %s",
    async (reason) => {
      if (reason !== "a connection without a file") {
        writeFileSync(path.join(dataDir, BANK_CREDENTIALS_FILE_NAME), "{}");
      }
      if (reason !== "an unreadable file") connect();

      const html = await renderBank();

      expect(html).toContain('role="alert"');
      expect(textOf(html)).toContain("Demain no longer has the file of Enable Banking.");
      expect(html.split(GIVE_FILE)).toHaveLength(2);
      expect(html).not.toContain(SET_UP);
      expect(html).not.toContain(CONNECT);
      expect(html).not.toContain("Société Générale");
    },
  );

  it("C: offers to connect a bank once the file is there", async () => {
    saveTestBankCredentials(dataDir);

    const html = await renderBank();

    expect(textOf(html)).toContain("No bank is connected.");
    expect(html).toContain(CONNECT);
    expect(html).toContain(GIVE_FILE);
    expect(html).not.toContain(SET_UP);
    expect(html).not.toContain('role="alert"');
  });

  it("D: shows the bank, the end of the consent and where each account goes", async () => {
    saveTestBankCredentials(dataDir);
    connect([...FAKE_SESSION.accounts, secondAccount]);
    const { id } = createAccount(db, {
      name: "Joint account",
      kind: "checking",
      currency: "EUR",
      openingDate: "2026-01-01",
      openingBalance: 0,
      depositCeiling: null,
      overflowAccountId: null,
    });
    db.update(bankAccounts)
      .set({ accountId: id })
      .where(eq(bankAccounts.identificationHash, "hash-a"))
      .run();

    const html = await renderBank();

    const text = textOf(html);
    expect(html).toContain("Société Générale</h2>");
    expect(text).toContain("Connected until Jun 30, 2027");
    expect(text).toContain("Compte de particulier, ••2233");
    expect(text).toContain("EUR · Goes to Joint account");
    expect(text).toContain("AccountEUR · No destination yet");
    expect(html).toMatch(/href="\/bank\/accounts"[^>]*>Change the accounts</);
    expect(html).toContain(GIVE_FILE);
    expect(html).not.toContain(CONNECT);
  });

  it("D: tells an account left out from one the bank does not share any more", async () => {
    saveTestBankCredentials(dataDir);
    connect([...FAKE_SESSION.accounts, secondAccount]);
    db.update(bankAccounts).set({ ignored: true }).run();
    connect([secondAccount]);

    const text = textOf(await renderBank());

    expect(text).toContain("••2233EUR · No longer shared by the bank");
    expect(text).toContain("AccountEUR · Not synchronised");
  });
});

describe("/bank/connect", () => {
  async function renderChoice() {
    const { default: ConnectPage } = await import("../../../src/app/bank/connect/page");
    return render(ConnectPage());
  }

  it("has one row per bank, with its initials hidden from assistive technology", async () => {
    const html = await renderChoice();

    expect(html).toContain("Which bank?</h1>");
    expect(html.match(/<li/g)).toHaveLength(1);
    expect(html).toContain('href="/bank/connect/societe-generale"');
    expect(html).toMatch(/<span aria-hidden="true"[^>]*>SG<\/span>/);
    expect(textOf(html)).toContain("Société GénéraleFrance");
    expect(html).toContain('href="/imports"');
    expect(html).not.toContain("<img");
  });

  it("sends a visitor without a session to the login page", async () => {
    request.sessionToken = undefined;

    await expect(renderChoice()).rejects.toThrow("redirect:/login");
  });
});

describe("/bank/connect/[bank]", () => {
  async function pageOf(bank: string) {
    const { default: ConsentPage } = await import("../../../src/app/bank/connect/[bank]/page");
    return ConsentPage({ params: Promise.resolve({ bank }) } as Parameters<typeof ConsentPage>[0]);
  }

  it("says what is shared, with whom, and what Demain cannot do", async () => {
    saveTestBankCredentials(dataDir);
    const html = await render(pageOf("societe-generale"));

    const text = textOf(html);
    expect(html).toContain("Société Générale</h1>");
    const headings = [...html.matchAll(/<h2[^>]*>([^<]*)<\/h2>/g)].map(([, heading]) => heading);
    expect(headings).toEqual([
      "What Demain receives",
      "Who sees them on the way",
      "What Demain cannot do",
    ]);
    expect(text).toContain("relays them between Société Générale and Demain");
    expect(text).toContain("Savings accounts are usually not shared.");
    expect(html).toMatch(/<button type="button"[^>]*>Continue to Société Générale<\/button>/);
    expect(html).not.toContain("<input");
  });

  it("refuses an unknown bank, and a visitor without a session", async () => {
    await expect(render(pageOf("unknown"))).rejects.toThrow("notFound");

    request.sessionToken = undefined;
    await expect(render(pageOf("societe-generale"))).rejects.toThrow("redirect:/login");
  });
});
