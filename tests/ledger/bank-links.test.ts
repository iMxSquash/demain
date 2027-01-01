import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import type { AccountInput } from "../../src/domain/account";
import type { BankAccountInfo } from "../../src/domain/bank-source";
import { detailsFromSign } from "../../src/domain/import-draft";
import { digestAccountNumber } from "../../src/domain/import-digest";
import { archiveAccount, createAccount, updateAccount } from "../../src/ledger/accounts";
import {
  BankAccountNotFoundError,
  type BankLink,
  BankLinksError,
  defaultSyncStart,
  listBankAccountsToLink,
  saveBankLinks,
  saveBankSession,
} from "../../src/ledger/bank-connections";
import { commitImport } from "../../src/ledger/imports";
import { createTransaction } from "../../src/ledger/transactions";
import { type AppDatabase, migrateDatabase, openDatabase } from "../../src/storage/database";
import { bankAccounts } from "../../src/storage/schema";

const NOW = new Date("2027-01-02T10:00:00.000Z");
const OPENING = "2026-01-01";
// Made up, with valid check digits.
const IBAN = "FR7612345678900001112223310";
const FINGERPRINT = digestAccountNumber("00011122233");

let dataDir: string;
let db: AppDatabase;

beforeEach(() => {
  dataDir = mkdtempSync(path.join(tmpdir(), "demain-test-"));
  db = openDatabase(dataDir);
  migrateDatabase(db);
});

afterEach(() => {
  db.$client.close();
  rmSync(dataDir, { recursive: true, force: true });
});

const addAccount = (name: string, changes: Partial<AccountInput> = {}) =>
  createAccount(db, {
    name,
    kind: "checking",
    currency: "EUR",
    openingDate: OPENING,
    openingBalance: 0,
    ...changes,
  }).id;

function importStatement(accountId: number, accountFingerprint: string | null, ...dates: string[]) {
  commitImport(db, {
    accountId,
    accountFingerprint,
    rows: dates.map((date) => ({
      date,
      label: `CARD ${date}`,
      amount: -500,
      externalId: null,
      details: detailsFromSign(-500),
    })),
    format: "csv",
    fileName: "statement.csv",
    mapping: null,
    now: NOW,
    today: "2027-01-02",
  });
}

function enterByHand(accountId: number, date: string) {
  createTransaction(db, { accountId, date, amount: -500, kind: "expense", label: "By hand" });
}

/** Shares one bank account per entry, and gives their ids. */
function share(...shared: Partial<BankAccountInfo>[]): number[] {
  const session = {
    sessionId: "session",
    validUntil: "2027-06-30T10:00:00Z",
    accounts: shared.map((changes, index) => ({
      identificationHash: `hash-${index}`,
      uid: `uid-${index}`,
      iban: null,
      label: null,
      currency: "EUR",
      ...changes,
    })),
  };
  saveBankSession(db, { bank: "societe-generale", session, now: NOW });
  return rows().map(({ id }) => id);
}

const rows = () => db.select().from(bankAccounts).orderBy(bankAccounts.id).all();
const linksOf = () =>
  rows().map(({ accountId, ignored, syncFrom, lastSyncedDate }) => ({
    accountId,
    ignored,
    syncFrom,
    lastSyncedDate,
  }));
const markSynced = (id: number, syncFrom: string) =>
  db
    .update(bankAccounts)
    .set({ syncFrom, lastSyncedDate: "2027-01-01" })
    .where(eq(bankAccounts.id, id))
    .run();

describe("defaultSyncStart", () => {
  it("is the day of the latest imported movement, whatever was entered by hand after", () => {
    const account = addAccount("Checking");
    importStatement(account, null, "2026-11-20", "2026-12-14", "2026-12-03");
    enterByHand(account, "2026-12-28");

    expect(defaultSyncStart(db, account)).toBe("2026-12-14");
  });

  it("is the opening date with only movements entered by hand", () => {
    const account = addAccount("Checking");
    enterByHand(account, "2026-12-28");

    expect(defaultSyncStart(db, account)).toBe(OPENING);
  });

  it("is the opening date of an empty account, whatever the others hold", () => {
    importStatement(addAccount("Other"), null, "2026-12-14");

    expect(defaultSyncStart(db, addAccount("Empty"))).toBe(OPENING);
  });
});

describe("saveBankLinks", () => {
  it("links an account from its start date, and ignores the one not to synchronise", () => {
    const account = addAccount("Checking");
    importStatement(account, null, "2026-12-14");
    const [first, second] = share({}, {}) as [number, number];

    saveBankLinks(db, [
      { bankAccountId: first, accountId: account },
      { bankAccountId: second, accountId: null },
    ]);

    expect(linksOf()).toEqual([
      { accountId: account, ignored: false, syncFrom: "2026-12-14", lastSyncedDate: null },
      { accountId: null, ignored: true, syncFrom: null, lastSyncedDate: null },
    ]);
  });

  it("keeps the dates of an unchanged link and starts a changed one again", () => {
    const [a, b, c] = [addAccount("A"), addAccount("B"), addAccount("C")];
    const [first, second] = share({}, {}) as [number, number];
    saveBankLinks(db, [
      { bankAccountId: first, accountId: a },
      { bankAccountId: second, accountId: b },
    ]);
    markSynced(first, "2026-10-01");
    markSynced(second, "2026-10-01");

    saveBankLinks(db, [
      { bankAccountId: first, accountId: a },
      { bankAccountId: second, accountId: c },
    ]);

    expect(linksOf()).toEqual([
      { accountId: a, ignored: false, syncFrom: "2026-10-01", lastSyncedDate: "2027-01-01" },
      { accountId: c, ignored: false, syncFrom: OPENING, lastSyncedDate: null },
    ]);
  });

  it("stops and takes back an account", () => {
    const account = addAccount("A");
    const [id] = share({}) as [number];
    saveBankLinks(db, [{ bankAccountId: id, accountId: account }]);
    markSynced(id, "2026-10-01");

    saveBankLinks(db, [{ bankAccountId: id, accountId: null }]);
    expect(linksOf()).toEqual([
      { accountId: null, ignored: true, syncFrom: null, lastSyncedDate: null },
    ]);

    saveBankLinks(db, [{ bankAccountId: id, accountId: account }]);
    expect(linksOf()).toEqual([
      { accountId: account, ignored: false, syncFrom: OPENING, lastSyncedDate: null },
    ]);
  });

  it("swaps two destinations", () => {
    const [a, b] = [addAccount("A"), addAccount("B")];
    const [first, second] = share({}, {}) as [number, number];
    saveBankLinks(db, [
      { bankAccountId: first, accountId: a },
      { bankAccountId: second, accountId: b },
    ]);

    saveBankLinks(db, [
      { bankAccountId: first, accountId: b },
      { bankAccountId: second, accountId: a },
    ]);

    expect(rows().map(({ accountId }) => accountId)).toEqual([b, a]);
  });

  it("takes the account of a bank account that is not shared any more", () => {
    const account = addAccount("A");
    const [first] = share({}) as [number];
    saveBankLinks(db, [{ bankAccountId: first, accountId: account }]);
    const [, second] = share({ identificationHash: "hash-new" }) as [number, number];

    saveBankLinks(db, [{ bankAccountId: second, accountId: account }]);

    expect(linksOf()).toEqual([
      { accountId: null, ignored: false, syncFrom: null, lastSyncedDate: null },
      { accountId: account, ignored: false, syncFrom: OPENING, lastSyncedDate: null },
    ]);
  });

  it("accepts any currency for a bank account that gives none", () => {
    const dollars = addAccount("Dollars", { currency: "USD" });
    const [id] = share({ currency: null }) as [number];

    saveBankLinks(db, [{ bankAccountId: id, accountId: dollars }]);

    expect(rows()[0]?.accountId).toBe(dollars);
  });

  describe("refuses and writes nothing for", () => {
    let account: number;
    let other: number;
    let first: number;
    let second: number;

    beforeEach(() => {
      account = addAccount("A");
      other = addAccount("B");
      [first, second] = share({}, {}) as [number, number];
      saveBankLinks(db, [
        { bankAccountId: first, accountId: account },
        { bankAccountId: second, accountId: null },
      ]);
      markSynced(first, "2026-10-01");
    });

    function problemsOf(links: BankLink[]) {
      const before = rows();
      try {
        saveBankLinks(db, links);
      } catch (error) {
        expect(rows()).toEqual(before);
        if (error instanceof BankLinksError) return [...error.problems];
        throw error;
      }
      throw new Error("The links were saved");
    }

    // The first choice is always a valid change: it must not be written either.
    const withSecond = (accountId: number) =>
      problemsOf([
        { bankAccountId: first, accountId: other },
        { bankAccountId: second, accountId },
      ]);

    it("an unknown account", () => {
      expect(withSecond(999)).toEqual([[second, "unavailable"]]);
    });

    it("an archived account", () => {
      const archived = addAccount("Archived");
      archiveAccount(db, archived, "2027-01-02");

      expect(withSecond(archived)).toEqual([[second, "unavailable"]]);
    });

    it("an account in another currency", () => {
      expect(withSecond(addAccount("Dollars", { currency: "USD" }))).toEqual([
        [second, "unavailable"],
      ]);
    });

    it("the same account twice", () => {
      expect(withSecond(other)).toEqual([[second, "twice"]]);
    });

    it("a bank account left without a choice", () => {
      expect(problemsOf([{ bankAccountId: first, accountId: other }])).toEqual([
        [second, "required"],
      ]);
    });

    it("a bank account that does not exist, or is not shared any more", () => {
      const links = [
        { bankAccountId: first, accountId: other },
        { bankAccountId: second, accountId: null },
      ];
      expect(() => problemsOf([...links, { bankAccountId: 999, accountId: null }])).toThrow(
        BankAccountNotFoundError,
      );

      share({});
      expect(() => problemsOf(links)).toThrow(BankAccountNotFoundError);
    });
  });
});

describe("listBankAccountsToLink", () => {
  const chosen = () => listBankAccountsToLink(db).map(({ accountId }) => accountId);

  it("proposes the account that received the statements of the same number", () => {
    addAccount("Compte de particulier");
    const known = addAccount("Joint");
    importStatement(known, FINGERPRINT, "2026-12-14");
    share({ iban: IBAN, label: "Compte de particulier" });

    expect(listBankAccountsToLink(db)).toEqual([
      expect.objectContaining({
        accountId: known,
        isSaved: false,
        ignored: false,
        lastDigits: "2233",
        options: [
          expect.objectContaining({ syncFrom: OPENING }),
          { id: known, name: "Joint", syncFrom: "2026-12-14" },
        ],
      }),
    ]);
  });

  it("gives the saved link first, with its own date", () => {
    const known = addAccount("Joint");
    const saved = addAccount("Saved");
    importStatement(known, FINGERPRINT, "2026-12-14");
    const [id] = share({ iban: IBAN }) as [number];
    saveBankLinks(db, [{ bankAccountId: id, accountId: saved }]);
    markSynced(id, "2026-10-01");

    const [bankAccount] = listBankAccountsToLink(db);
    expect(bankAccount).toMatchObject({ accountId: saved, isSaved: true });
    expect(bankAccount?.options.map(({ syncFrom }) => syncFrom)).toEqual([
      "2026-12-14",
      "2026-10-01",
    ]);
  });

  it("proposes an account once, to the bank account with its number before one with its name", () => {
    const joint = addAccount("Joint");
    addAccount("Other");
    importStatement(joint, FINGERPRINT, "2026-12-14");
    share({ label: "Joint" }, { iban: IBAN, label: "Compte" });

    expect(chosen()).toEqual([null, joint]);
  });

  it("proposes the account named like the product of the bank", () => {
    const joint = addAccount("Joint");
    addAccount("Other");
    share({ label: "Joint" }, { label: "Unknown product" });

    expect(chosen()).toEqual([joint, null]);
  });

  it("proposes the only checking account to a lone bank account", () => {
    addAccount("Savings", { kind: "savings" });
    const checking = addAccount("Everyday");
    share({ label: "Unknown product" });
    expect(chosen()).toEqual([checking]);

    share({ label: "Unknown product" }, { label: "Another" });
    expect(chosen()).toEqual([null, null]);

    share({ label: "Unknown product" });
    addAccount("Second checking");
    expect(chosen()).toEqual([null]);
  });

  it("proposes nothing for an ignored account, nor an account in another currency", () => {
    addAccount("Dollars", { currency: "USD" });
    const [id] = share({}) as [number];
    expect(listBankAccountsToLink(db)).toEqual([
      expect.objectContaining({ accountId: null, options: [] }),
    ]);

    addAccount("Everyday");
    saveBankLinks(db, [{ bankAccountId: id, accountId: null }]);
    expect(listBankAccountsToLink(db)).toEqual([
      expect.objectContaining({ accountId: null, ignored: true, isSaved: true }),
    ]);
  });

  it("asks again when the saved account no longer fits", () => {
    const first = addAccount("First");
    const [id] = share({ label: "Unknown product" }) as [number];
    saveBankLinks(db, [{ bankAccountId: id, accountId: first }]);
    addAccount("Second");
    updateAccount(db, first, {
      name: "First",
      kind: "checking",
      currency: "USD",
      openingDate: OPENING,
      openingBalance: 0,
    });
    addAccount("Third");

    expect(chosen()).toEqual([null]);
  });

  it("leaves out a bank account that is not shared any more", () => {
    share({}, {});
    share({});

    expect(listBankAccountsToLink(db)).toHaveLength(1);
  });
});
