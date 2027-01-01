import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { createTranslator } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AddAccount } from "../../../src/app/accounts/add-account";
import { LinkForm } from "../../../src/app/bank/accounts/link-form";
import { saveBankLinksAction } from "../../../src/app/bank/actions";
import { createSession } from "../../../src/auth/sessions";
import { detailsFromSign } from "../../../src/domain/import-draft";
import { digestAccountNumber } from "../../../src/domain/import-digest";
import { loadMessages } from "../../../src/i18n/message-files";
import { createAccount } from "../../../src/ledger/accounts";
import { saveBankSession } from "../../../src/ledger/bank-connections";
import { commitImport } from "../../../src/ledger/imports";
import { type AppDatabase, migrateDatabase, openDatabase } from "../../../src/storage/database";
import { bankAccounts } from "../../../src/storage/schema";
import { renderPage, textOf } from "../render-page";
import { FAKE_SESSION } from "./fake-bank-source";

const request = vi.hoisted(() => ({
  sessionToken: undefined as string | undefined,
  updateTag: vi.fn(),
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: () => (request.sessionToken === undefined ? undefined : { value: request.sessionToken }),
  }),
  headers: async () => new Headers(),
}));
vi.mock("next/navigation", () => ({
  redirect: (location: string) => {
    throw new Error(`redirect:${location}`);
  },
}));
vi.mock("next/cache", () => ({
  cacheTag: () => undefined,
  cacheLife: () => undefined,
  updateTag: request.updateTag,
}));
vi.mock("next/server", () => ({ connection: async () => undefined }));
vi.mock("next-intl/server", () => ({
  getLocale: async () => "en",
  getTimeZone: async () => "UTC",
  getTranslations: async (namespace: string) =>
    createTranslator({ locale: "en", messages: loadMessages("en"), namespace }),
}));

const NOW = new Date("2027-01-02T10:00:00.000Z");
const FINGERPRINT = digestAccountNumber("00011122233");
const SECOND = {
  ...FAKE_SESSION.accounts[0]!,
  identificationHash: "hash-b",
  uid: "secret-uid-b",
  iban: null,
  label: null,
};

let dataDir: string;
let db: AppDatabase;

beforeEach(() => {
  dataDir = mkdtempSync(path.join(tmpdir(), "demain-test-"));
  vi.stubEnv("DEMAIN_DATA_DIR", dataDir);
  db = openDatabase(dataDir);
  migrateDatabase(db);
  request.updateTag.mockReset();
  request.sessionToken = createSession(db, new Date(), { mfaPending: false });
});

afterEach(() => {
  db.$client.close();
  vi.unstubAllEnvs();
  rmSync(dataDir, { recursive: true, force: true });
});

const addAccount = (name: string, currency = "EUR") =>
  createAccount(db, {
    name,
    kind: "checking",
    currency,
    openingDate: "2026-01-01",
    openingBalance: 0,
  }).id;

function connect(accounts = FAKE_SESSION.accounts): number[] {
  const session = { ...FAKE_SESSION, accounts };
  saveBankSession(db, { bank: "societe-generale", session, now: NOW });
  return rows().map(({ id }) => id);
}

const rows = () => db.select().from(bankAccounts).orderBy(bankAccounts.id).all();

describe("/bank/accounts", () => {
  async function render() {
    const { default: BankAccountsPage } = await import("../../../src/app/bank/accounts/page");
    return renderPage(await BankAccountsPage(), [LinkForm, AddAccount]);
  }

  /** The value chosen in each native select. */
  const chosenIn = (html: string) =>
    html
      .split("<select")
      .slice(1)
      .map((select) => /<option value="([^"]*)" selected=""/.exec(select)?.[1]);

  it("sends a visitor without a session to the login page", async () => {
    request.sessionToken = undefined;

    await expect(render()).rejects.toThrow("redirect:/login");
  });

  it("goes back to the bank page when no account is shared", async () => {
    await expect(render()).rejects.toThrow("redirect:/bank");
  });

  it("asks for an account first when Demain has none", async () => {
    connect();

    const html = await render();

    expect(textOf(html)).toContain("Add an account before choosing where your movements go.");
    expect(html).not.toContain("account-1");
  });

  it("chooses in advance the account of a statement already imported", async () => {
    addAccount("Everyday");
    const joint = addAccount("Joint");
    commitImport(db, {
      accountId: joint,
      accountFingerprint: FINGERPRINT,
      rows: [
        {
          date: "2026-12-14",
          label: "CARD",
          amount: -500,
          externalId: null,
          details: detailsFromSign(-500),
        },
      ],
      format: "csv",
      fileName: "statement.csv",
      mapping: null,
      now: NOW,
      today: "2027-01-02",
    });
    connect();

    const html = await render();

    expect(chosenIn(html)).toEqual([String(joint)]);
    const text = textOf(html);
    expect(text).toContain("For each account at Société Générale");
    expect(text).toContain("Movements from Dec 14, 2026");
    expect(text).toContain("Start the sync");
  });

  it("shows the last 4 characters, and no account number, uid nor hash", async () => {
    addAccount("Everyday");
    connect([...FAKE_SESSION.accounts, SECOND]);

    const html = await render();

    expect(textOf(html)).toContain("Compte de particulier, ••2233");
    expect(html).toContain('aria-label="Demain account for Compte de particulier, ending in 2233"');
    expect(html).toContain('aria-label="Demain account for Account"');
    for (const secret of [
      "FR7612345678900001112223310",
      "00011122233",
      "secret-",
      "hash-",
      FINGERPRINT,
    ]) {
      expect(html).not.toContain(secret);
    }
  });

  it("names the currency only when the accounts do not share one", async () => {
    addAccount("Everyday");
    connect();
    expect(textOf(await render())).not.toContain("EUR");

    addAccount("Dollars", "USD");
    const html = await render();
    expect(textOf(html)).toContain("EUR");
    expect(html).not.toContain("Dollars");
  });

  it("offers to save once every account has its choice", async () => {
    addAccount("Everyday");
    connect();
    db.update(bankAccounts).set({ ignored: true }).run();

    const html = await render();

    expect(chosenIn(html)).toEqual(["ignore"]);
    expect(textOf(html)).not.toContain("Start the sync");
    expect(html).toContain(">Save</button>");
  });
});

describe("saveBankLinksAction", () => {
  function submit(values: Record<string, string>) {
    const formData = new FormData();
    for (const [name, value] of Object.entries(values)) formData.set(name, value);
    return saveBankLinksAction(null, formData);
  }

  it("does nothing without a session", async () => {
    const account = addAccount("Everyday");
    const [id] = connect();
    request.sessionToken = undefined;

    await expect(submit({ [`account-${id}`]: String(account) })).rejects.toThrow("redirect:/login");
    expect(rows()[0]?.accountId).toBeNull();
  });

  it("saves the choices, refreshes the pages and goes back to the bank page", async () => {
    const account = addAccount("Everyday");
    const [first, second] = connect([...FAKE_SESSION.accounts, SECOND]);

    await expect(
      submit({ [`account-${first}`]: String(account), [`account-${second}`]: "ignore" }),
    ).rejects.toThrow(/^redirect:\/bank$/);

    expect(rows()).toMatchObject([{ accountId: account }, { accountId: null, ignored: true }]);
    expect(request.updateTag).toHaveBeenCalled();
  });

  it("gives each refusal back to its field, with what was sent", async () => {
    const account = addAccount("Everyday");
    const [first, second, third, fourth] = connect([
      ...FAKE_SESSION.accounts,
      SECOND,
      { ...SECOND, identificationHash: "hash-c" },
      { ...SECOND, identificationHash: "hash-d" },
    ]);
    const values = {
      [`account-${first}`]: String(account),
      [`account-${second}`]: String(account),
      [`account-${third}`]: "999",
      [`account-${fourth}`]: "",
    };

    expect(await submit(values)).toEqual({
      values,
      errors: {
        [`account-${second}`]:
          "This account already receives another one. Choose a different account.",
        [`account-${third}`]: "This account is no longer available. Choose another one.",
        [`account-${fourth}`]: 'Choose an account, or "Do not synchronise"',
      },
    });
    expect(rows().every(({ accountId }) => accountId === null)).toBe(true);
  });

  it.each([
    ["an account id", (id: number) => ({ [`account-${id}`]: "1 OR 1=1" })],
    ["a bank account id", () => ({ "account-__proto__": "ignore" })],
    ["an unknown bank account", () => ({ "account-999": "ignore" })],
  ])("refuses a hostile form: %s", async (_name, valuesOf) => {
    addAccount("Everyday");
    const [id] = connect();

    expect(await submit(valuesOf(id!))).toMatchObject({
      errors: {},
      message: "The accounts shared by your bank changed. Check your choices, then try again.",
    });
    expect(rows()).toMatchObject([{ accountId: null, ignored: false }]);
  });

  it("tells an unexpected failure without its detail", async () => {
    addAccount("Everyday");
    const [id] = connect();
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    db.$client.exec(
      "CREATE TRIGGER fail BEFORE UPDATE ON bank_accounts BEGIN SELECT RAISE(ABORT, 'broken'); END",
    );

    expect(await submit({ [`account-${id}`]: "ignore" })).toMatchObject({
      errors: {},
      message: "Your choices were not saved. Try again.",
    });
    expect(log).toHaveBeenCalledOnce();
    log.mockRestore();
  });
});
