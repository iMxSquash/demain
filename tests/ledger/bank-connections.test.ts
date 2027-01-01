import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import type { BankAccountInfo, BankSession } from "../../src/domain/bank-source";
import { digestAccountNumber } from "../../src/domain/import-digest";
import { createJsonExport } from "../../src/export/json-export";
import {
  hasBankConnection,
  listBankConnections,
  saveBankSession,
  savePendingAuthorization,
  takePendingAuthorization,
} from "../../src/ledger/bank-connections";
import { type AppDatabase, migrateDatabase, openDatabase } from "../../src/storage/database";
import { accounts, bankAccounts, bankConnections, settings } from "../../src/storage/schema";

const BANK = "societe-generale";
const NOW = new Date("2027-01-02T10:00:00.000Z");
const minutesLater = (minutes: number) => new Date(NOW.getTime() + minutes * 60_000);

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

describe("hasBankConnection", () => {
  it("is true once a bank is connected, even when its consent ended", () => {
    expect(hasBankConnection(db)).toBe(false);

    db.insert(bankConnections)
      .values({
        bank: "societe-generale",
        sessionId: "session",
        validUntil: "2027-01-01T00:00:00Z",
        status: "ended",
        connectedAt: "2026-07-01T00:00:00Z",
      })
      .run();

    expect(hasBankConnection(db)).toBe(true);
  });
});

describe("the start that waits for the return from the bank", () => {
  const save = (state: string, now = NOW) =>
    savePendingAuthorization(db, { state, bank: BANK, now });

  it("is found once by its state", () => {
    save("state-1");

    expect(takePendingAuthorization(db, "state-1", minutesLater(1))).toEqual({ bank: BANK });
    expect(takePendingAuthorization(db, "state-1", minutesLater(1))).toBeNull();
  });

  it("lasts 30 minutes", () => {
    save("state-1");
    expect(takePendingAuthorization(db, "state-1", minutesLater(30))).toEqual({ bank: BANK });

    save("state-2");
    expect(takePendingAuthorization(db, "state-2", minutesLater(30.1))).toBeNull();
  });

  it("is refused and deleted for another state", () => {
    save("state-1");

    expect(takePendingAuthorization(db, "state-2", NOW)).toBeNull();
    expect(db.select().from(settings).all()).toEqual([]);
  });

  it("is replaced by a new start", () => {
    save("state-1");
    save("state-2");
    expect(takePendingAuthorization(db, "state-2", NOW)).toEqual({ bank: BANK });

    save("state-1");
    save("state-2");
    expect(takePendingAuthorization(db, "state-1", NOW)).toBeNull();
  });

  it("is stored without its state, and left out of the JSON export", async () => {
    save("state-1");

    const stored = db.select().from(settings).all();
    expect(stored.map(({ key }) => key)).toEqual(["bank_pending_authorization"]);
    expect(JSON.stringify(stored)).not.toContain("state-1");
    const exported = await createJsonExport(db, NOW);
    expect(exported.toString()).not.toContain("bank_pending_authorization");
  });
});

describe("saveBankSession", () => {
  // Made up, with valid check digits.
  const FRENCH_IBAN = "FR7612345678900001112223310";
  const ACCOUNT_PART = "00011122233";

  const account = (hash: string, changes: Partial<BankAccountInfo> = {}): BankAccountInfo => ({
    identificationHash: hash,
    uid: `uid-${hash}`,
    iban: null,
    label: `Account ${hash}`,
    currency: "EUR",
    ...changes,
  });
  const sessionOf = (sessionId: string, ...shared: BankAccountInfo[]): BankSession => ({
    sessionId,
    validUntil: "2027-06-30T12:00:00+02:00",
    accounts: shared,
  });
  const save = (session: BankSession, now = NOW) =>
    saveBankSession(db, { bank: BANK, session, now });
  const rows = () => db.select().from(bankAccounts).all();

  it("creates the connection and its accounts, with no account number in any column", () => {
    const saved = save(
      sessionOf(
        "session-1",
        account("a", { iban: FRENCH_IBAN }),
        account("b", { iban: "FR00 not a number" }),
        account("c"),
      ),
    );

    expect(saved).toEqual({ replacedSessionId: null, hasAccountToChoose: true });
    expect(db.select().from(bankConnections).all()).toEqual([
      expect.objectContaining({
        bank: BANK,
        sessionId: "session-1",
        validUntil: "2027-06-30T10:00:00.000Z",
        connectedAt: NOW.toISOString(),
        status: "active",
      }),
    ]);
    expect(rows()).toEqual([
      expect.objectContaining({
        identificationHash: "a",
        uid: "uid-a",
        label: "Account a",
        currency: "EUR",
        lastDigits: "2233",
        accountFingerprint: digestAccountNumber(ACCOUNT_PART),
        accountId: null,
        ignored: false,
      }),
      expect.objectContaining({ lastDigits: null, accountFingerprint: null }),
      expect.objectContaining({ lastDigits: null, accountFingerprint: null }),
    ]);
    const stored = JSON.stringify([rows(), db.select().from(bankConnections).all()]);
    expect(stored).not.toContain(FRENCH_IBAN);
    expect(stored).not.toContain(ACCOUNT_PART);
    expect(stored).not.toContain("not a number");
  });

  it("keeps the links at a renewal, adds a new account and clears the uid of a missing one", () => {
    const { id: accountId } = db
      .insert(accounts)
      .values({
        name: "Checking",
        kind: "checking",
        currency: "EUR",
        openingDate: "2026-01-01",
        openingBalance: 0,
      })
      .returning()
      .get();
    save(sessionOf("session-1", account("a", { iban: FRENCH_IBAN }), account("b"), account("c")));
    const link = { accountId, syncFrom: "2026-12-01", lastSyncedDate: "2027-01-01" };
    db.update(bankAccounts).set(link).where(eq(bankAccounts.identificationHash, "a")).run();
    db.update(bankAccounts)
      .set({ ignored: true })
      .where(eq(bankAccounts.identificationHash, "b"))
      .run();
    db.update(bankConnections)
      .set({
        status: "ended",
        lastFailure: "consentEnded",
        failureCount: 3,
        syncStartedAt: NOW.toISOString(),
      })
      .run();

    const later = minutesLater(60);
    const renewed = [
      account("a", { uid: "new-a", label: "Renamed", currency: "USD" }),
      account("b", { uid: "new-b" }),
    ];
    // "c" was never chosen, but it is not shared any more.
    expect(save(sessionOf("session-2", ...renewed), later)).toEqual({
      replacedSessionId: "session-1",
      hasAccountToChoose: false,
    });

    expect(db.select().from(bankConnections).all()).toEqual([
      expect.objectContaining({
        sessionId: "session-2",
        connectedAt: later.toISOString(),
        status: "active",
        lastFailure: null,
        failureCount: 0,
        syncStartedAt: null,
      }),
    ]);
    expect(rows()).toEqual([
      expect.objectContaining({
        ...link,
        uid: "new-a",
        label: "Renamed",
        currency: "USD",
        lastDigits: "2233",
      }),
      expect.objectContaining({ uid: "new-b", ignored: true }),
      expect.objectContaining({ uid: null, label: "Account c" }),
    ]);

    expect(save(sessionOf("session-3", ...renewed, account("d")))).toEqual({
      replacedSessionId: "session-2",
      hasAccountToChoose: true,
    });
    expect(rows()).toHaveLength(4);
  });

  it("lists the connections without a session id, a uid or a hash", () => {
    save(sessionOf("session-1", account("hash-a", { iban: FRENCH_IBAN })));
    save(sessionOf("session-2", account("hash-b")));

    const view = listBankConnections(db);

    expect(view).toEqual([
      {
        id: expect.any(Number),
        bank: BANK,
        validUntil: "2027-06-30T10:00:00.000Z",
        status: "active",
        accounts: [
          {
            id: expect.any(Number),
            label: "Account hash-a",
            lastDigits: "2233",
            currency: "EUR",
            accountId: null,
            ignored: false,
            isShared: false,
          },
          expect.objectContaining({ lastDigits: null, isShared: true }),
        ],
      },
    ]);
    expect(JSON.stringify(view)).not.toMatch(/session-|uid/);
  });
});
