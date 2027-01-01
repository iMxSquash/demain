import { createHash, timingSafeEqual } from "node:crypto";

import { asc, eq } from "drizzle-orm";
import { z } from "zod";

import type { BankAccountInfo, BankSession } from "../domain/bank-source";
import { digestAccountNumber } from "../domain/import-digest";
import { canonicalAccountNumber } from "../domain/statement-account";
import type { AppDatabase } from "../storage/database";
import {
  BANK_PENDING_AUTHORIZATION_KEY,
  bankAccounts,
  bankConnections,
  settings,
} from "../storage/schema";
import { writeSetting } from "./settings";

const AUTHORIZATION_LIFETIME_MS = 30 * 60 * 1000;
const SHOWN_DIGITS = 4;

const pendingSchema = z.object({
  stateHash: z.string(),
  bank: z.string(),
  startedAt: z.iso.datetime(),
});

const hashOf = (state: string): Buffer => createHash("sha256").update(state).digest();

/** An ended consent counts: it can still be renewed with the same application. */
export function hasBankConnection(db: AppDatabase): boolean {
  return db.select({ id: bankConnections.id }).from(bankConnections).limit(1).get() !== undefined;
}

/** Stores the hash of `state`, never `state`. A new start replaces the previous one. */
export function savePendingAuthorization(
  db: AppDatabase,
  { state, bank, now }: { state: string; bank: string; now: Date },
): void {
  const pending: z.infer<typeof pendingSchema> = {
    stateHash: hashOf(state).toString("hex"),
    bank,
    startedAt: now.toISOString(),
  };
  writeSetting(db, BANK_PENDING_AUTHORIZATION_KEY, JSON.stringify(pending));
}

/** The bank of a pending start, once: it is deleted whatever the answer. Null when unknown or too old. */
export function takePendingAuthorization(
  db: AppDatabase,
  state: string,
  now: Date,
): { bank: string } | null {
  // One statement, so that two returns at the same time cannot both get it.
  const stored = db
    .delete(settings)
    .where(eq(settings.key, BANK_PENDING_AUTHORIZATION_KEY))
    .returning()
    .get();
  if (stored === undefined) return null;
  const pending = pendingSchema.parse(JSON.parse(stored.value));
  const isKnown = timingSafeEqual(hashOf(state), Buffer.from(pending.stateHash, "hex"));
  const age = now.getTime() - Date.parse(pending.startedAt);
  return isKnown && age <= AUTHORIZATION_LIFETIME_MS ? { bank: pending.bank } : null;
}

export interface SavedSession {
  /** To close at the bank. Null for a first connection. */
  replacedSessionId: string | null;
  /** A shared account is neither linked nor ignored. */
  hasAccountToChoose: boolean;
}

function accountValues({ iban, uid, label, currency }: BankAccountInfo) {
  const number = iban === null ? null : canonicalAccountNumber(iban);
  return {
    uid,
    label,
    currency,
    lastDigits: number && number.slice(-SHOWN_DIGITS),
    accountFingerprint: number && digestAccountNumber(number),
  };
}

/** Creates the connection of a bank, or renews it: the accounts already known keep their links. */
export function saveBankSession(
  db: AppDatabase,
  { bank, session, now }: { bank: string; session: BankSession; now: Date },
): SavedSession {
  return db.transaction(
    (tx) => {
      const previous = tx
        .select({ sessionId: bankConnections.sessionId })
        .from(bankConnections)
        .where(eq(bankConnections.bank, bank))
        .get();
      const consent = {
        sessionId: session.sessionId,
        validUntil: new Date(session.validUntil).toISOString(),
        connectedAt: now.toISOString(),
        status: "active",
        lastFailure: null,
        failureCount: 0,
        syncStartedAt: null,
      } as const;
      const { connectionId } = tx
        .insert(bankConnections)
        .values({ bank, ...consent })
        .onConflictDoUpdate({ target: bankConnections.bank, set: consent })
        .returning({ connectionId: bankConnections.id })
        .get();

      const ofConnection = eq(bankAccounts.connectionId, connectionId);
      // The accounts of the session get theirs back just below.
      tx.update(bankAccounts).set({ uid: null }).where(ofConnection).run();
      for (const account of session.accounts) {
        const { identificationHash, uid, label, currency } = account;
        tx.insert(bankAccounts)
          .values({ connectionId, identificationHash, ...accountValues(account) })
          .onConflictDoUpdate({
            target: [bankAccounts.connectionId, bankAccounts.identificationHash],
            set: { uid, label, currency },
          })
          .run();
      }

      const saved = tx.select().from(bankAccounts).where(ofConnection).all();
      return {
        replacedSessionId: previous?.sessionId ?? null,
        // An account that is not shared any more is not offered: it must not ask for a choice.
        hasAccountToChoose: saved.some(
          ({ uid, accountId, ignored }) => uid !== null && accountId === null && !ignored,
        ),
      };
    },
    { behavior: "immediate" },
  );
}

/** Holds neither the session id, a `uid` nor a hash: it can reach a component. */
export interface BankConnectionView {
  id: number;
  bank: string;
  validUntil: string;
  status: "active" | "ended";
  accounts: {
    id: number;
    label: string | null;
    lastDigits: string | null;
    currency: string | null;
    accountId: number | null;
    ignored: boolean;
    /** False when the bank does not share it any more. */
    isShared: boolean;
  }[];
}

export function listBankConnections(db: AppDatabase): BankConnectionView[] {
  const accounts = db.select().from(bankAccounts).orderBy(asc(bankAccounts.id)).all();
  return db
    .select()
    .from(bankConnections)
    .orderBy(asc(bankConnections.id))
    .all()
    .map(({ id, bank, validUntil, status }) => ({
      id,
      bank,
      validUntil,
      status,
      accounts: accounts
        .filter(({ connectionId }) => connectionId === id)
        .map((account) => ({
          id: account.id,
          label: account.label,
          lastDigits: account.lastDigits,
          currency: account.currency,
          accountId: account.accountId,
          ignored: account.ignored,
          isShared: account.uid !== null,
        })),
    }));
}
