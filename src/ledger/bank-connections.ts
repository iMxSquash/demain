import { timingSafeEqual } from "node:crypto";

import { and, asc, eq, inArray, isNotNull, isNull, max } from "drizzle-orm";
import { z } from "zod";

import { findAccountOf } from "../domain/account-match";
import type { BankAccountInfo, BankSession } from "../domain/bank-source";
import { digestAccountNumber, sha256 } from "../domain/import-digest";
import { canonicalAccountNumber } from "../domain/statement-account";
import type { AppDatabase } from "../storage/database";
import {
  BANK_PENDING_AUTHORIZATION_KEY,
  bankAccounts,
  bankConnections,
  settings,
  transactions,
} from "../storage/schema";
import { getAccount, listAccounts } from "./accounts";
import { listKnownStatementAccounts } from "./import-history";
import { writeSetting } from "./settings";

const AUTHORIZATION_LIFETIME_MS = 30 * 60 * 1000;
const SHOWN_DIGITS = 4;

const pendingSchema = z.object({
  stateHash: z.string(),
  bank: z.string(),
  startedAt: z.iso.datetime(),
});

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
    stateHash: sha256(state),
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
  const isKnown = timingSafeEqual(Buffer.from(sha256(state)), Buffer.from(pending.stateHash));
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

/**
 * The first day to fetch for an account: the one of its latest imported movement, included because a
 * file downloaded at noon misses the afternoon, else its opening date.
 */
export function defaultSyncStart(db: Pick<AppDatabase, "select">, accountId: number): string {
  const { openingDate } = getAccount(db, accountId);
  const latest = db
    .select({ date: max(transactions.date) })
    .from(transactions)
    .where(and(eq(transactions.accountId, accountId), isNotNull(transactions.importFingerprint)))
    .get();
  return latest?.date ?? openingDate;
}

/** A bank account with no known currency accepts any account. */
const isSameCurrency = (bankCurrency: string | null, currency: string) =>
  bankCurrency === null || bankCurrency === currency;

/** A shared bank account and what the user can choose for it. Holds no `uid` nor hash. */
export interface BankAccountToLink {
  id: number;
  /** Key of the supported bank. */
  bank: string;
  label: string | null;
  lastDigits: string | null;
  currency: string | null;
  ignored: boolean;
  /** The saved destination, else the one Demain proposes, else null. */
  accountId: number | null;
  /** The user already chose. */
  isSaved: boolean;
  /** `syncFrom`: the first day whose movements are received with this choice. */
  options: { id: number; name: string; syncFrom: string }[];
}

export function listBankAccountsToLink(db: AppDatabase): BankAccountToLink[] {
  const shared = db
    .select({ bank: bankConnections.bank, account: bankAccounts })
    .from(bankAccounts)
    .innerJoin(bankConnections, eq(bankConnections.id, bankAccounts.connectionId))
    .where(isNotNull(bankAccounts.uid))
    .orderBy(asc(bankAccounts.id))
    .all()
    .map(({ bank, account }) => ({ ...account, bank }));
  const active = listAccounts(db).map((account) => ({
    ...account,
    syncFrom: defaultSyncStart(db, account.id),
  }));
  const known = listKnownStatementAccounts(db);

  type Shared = (typeof shared)[number];
  const receiversOf = ({ currency }: Shared) =>
    active.filter((account) => isSameCurrency(currency, account.currency));
  const byStatement = (bankAccount: Shared, title: string | null) =>
    findAccountOf(
      // An empty fingerprint is the one of no statement.
      { fingerprint: bankAccount.accountFingerprint ?? "", title },
      receiversOf(bankAccount),
      known,
    );

  // The surest first, each one for every bank account: a guess by name must not take the account
  // that the number of another bank account designates.
  const finders: ((bankAccount: Shared) => number | null)[] = [
    (bankAccount) =>
      receiversOf(bankAccount).find(({ id }) => id === bankAccount.accountId)?.id ?? null,
    (bankAccount) => byStatement(bankAccount, null),
    (bankAccount) => byStatement(bankAccount, bankAccount.label),
    (bankAccount) => {
      const [checking, ...others] = receiversOf(bankAccount).filter(
        ({ kind }) => kind === "checking",
      );
      return shared.length === 1 && others.length === 0 ? (checking?.id ?? null) : null;
    },
  ];
  const proposed = new Map<number, number>();
  const taken = new Set<number>();
  for (const find of finders) {
    for (const bankAccount of shared) {
      if (bankAccount.ignored || proposed.has(bankAccount.id)) continue;
      const accountId = find(bankAccount);
      if (accountId === null || taken.has(accountId)) continue;
      proposed.set(bankAccount.id, accountId);
      taken.add(accountId);
    }
  }

  return shared.map((bankAccount) => ({
    id: bankAccount.id,
    bank: bankAccount.bank,
    label: bankAccount.label,
    lastDigits: bankAccount.lastDigits,
    currency: bankAccount.currency,
    ignored: bankAccount.ignored,
    accountId: proposed.get(bankAccount.id) ?? null,
    isSaved: bankAccount.ignored || bankAccount.accountId !== null,
    options: receiversOf(bankAccount).map(({ id, name, syncFrom }) => ({
      id,
      name,
      // An unchanged link keeps its date.
      syncFrom: (id === bankAccount.accountId ? bankAccount.syncFrom : null) ?? syncFrom,
    })),
  }));
}

export type BankLinkProblem = "required" | "twice" | "unavailable";

/** At least one choice is refused: nothing was written. */
export class BankLinksError extends Error {
  constructor(
    /** By id of bank account. */
    readonly problems: ReadonlyMap<number, BankLinkProblem>,
  ) {
    super("The choice of the accounts is refused");
    this.name = "BankLinksError";
  }
}

/** A link names a bank account that does not exist, or that the bank does not share any more. */
export class BankAccountNotFoundError extends Error {
  constructor(id: number) {
    super(`Bank account ${id} does not exist or is not shared`);
    this.name = "BankAccountNotFoundError";
  }
}

export interface BankLink {
  bankAccountId: number;
  /** Null: not synchronised. */
  accountId: number | null;
}

/** Saves the destination of every shared bank account. */
export function saveBankLinks(db: AppDatabase, links: readonly BankLink[]): void {
  db.transaction(
    (tx) => {
      const shared = tx
        .select()
        .from(bankAccounts)
        .where(isNotNull(bankAccounts.uid))
        .orderBy(asc(bankAccounts.id))
        .all();
      const unknown = links.find(
        ({ bankAccountId }) => !shared.some(({ id }) => id === bankAccountId),
      );
      if (unknown !== undefined) throw new BankAccountNotFoundError(unknown.bankAccountId);

      const active = new Map(listAccounts(tx).map((account) => [account.id, account]));
      const choices = new Map(
        links.map(({ bankAccountId, accountId }) => [bankAccountId, accountId]),
      );
      const problems = new Map<number, BankLinkProblem>();
      const destinations = new Set<number>();
      for (const { id, currency } of shared) {
        const accountId = choices.get(id);
        if (accountId === undefined) problems.set(id, "required");
        if (accountId === undefined || accountId === null) continue;
        const account = active.get(accountId);
        if (account === undefined || !isSameCurrency(currency, account.currency)) {
          problems.set(id, "unavailable");
        } else if (destinations.has(accountId)) {
          problems.set(id, "twice");
        } else {
          destinations.add(accountId);
        }
      }
      if (problems.size > 0) throw new BankLinksError(problems);

      const released = { accountId: null, syncFrom: null, lastSyncedDate: null };
      // One that is not shared any more cannot be shown to the user: it gives its account back.
      tx.update(bankAccounts)
        .set(released)
        .where(and(isNull(bankAccounts.uid), inArray(bankAccounts.accountId, [...destinations])))
        .run();
      const changed = shared.filter(({ id, accountId }) => choices.get(id) !== accountId);
      // All of them first: two destinations can be swapped, and each account is unique.
      tx.update(bankAccounts)
        .set(released)
        .where(
          inArray(
            bankAccounts.id,
            changed.map(({ id }) => id),
          ),
        )
        .run();
      for (const { id } of changed) {
        const accountId = choices.get(id) ?? null;
        if (accountId === null) continue;
        tx.update(bankAccounts)
          .set({ accountId, syncFrom: defaultSyncStart(tx, accountId) })
          .where(eq(bankAccounts.id, id))
          .run();
      }
      for (const [id, accountId] of choices) {
        tx.update(bankAccounts)
          .set({ ignored: accountId === null })
          .where(eq(bankAccounts.id, id))
          .run();
      }
    },
    { behavior: "immediate" },
  );
}
