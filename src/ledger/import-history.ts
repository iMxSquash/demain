import { and, asc, count, desc, eq, isNotNull, isNull, max, min, ne } from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";

import type { KnownStatementAccount } from "../domain/account-match";
import { normalizeLabel } from "../domain/import-row";
import { overflowChainHead } from "../domain/overflow";
import type { AppDatabase } from "../storage/database";
import { accounts, importBatches, transactions } from "../storage/schema";

/**
 * The labels whose last import on the account was a transfer to or from an active savings account,
 * with that account. Keys are normalized labels.
 */
export function listSavingsLabels(db: AppDatabase, accountId: number): Map<string, number> {
  const chains = db
    .select({ id: accounts.id, overflowAccountId: accounts.overflowAccountId })
    .from(accounts)
    // Only what the review may offer: the head found is proposed as the savings account of a row.
    .where(
      and(eq(accounts.kind, "savings"), eq(accounts.archived, false), ne(accounts.id, accountId)),
    )
    .all();
  const counterparts = alias(transactions, "counterparts");
  const rows = db
    .select({
      label: transactions.label,
      amount: transactions.amount,
      savingsAccountId: accounts.id,
    })
    .from(transactions)
    // Two sides linked at import both have a fingerprint, and teach nothing: the label is often the
    // name of the user, whatever the account.
    .leftJoin(
      counterparts,
      and(
        eq(counterparts.id, transactions.transferCounterpartId),
        isNull(counterparts.importFingerprint),
      ),
    )
    .leftJoin(
      accounts,
      and(
        eq(accounts.id, counterparts.accountId),
        eq(accounts.kind, "savings"),
        eq(accounts.archived, false),
      ),
    )
    // A row split along the overflow chain carries its fingerprint on its first transfer only:
    // the account a deposit was meant for, the end of the chain for a withdrawal.
    .where(and(eq(transactions.accountId, accountId), isNotNull(transactions.importFingerprint)))
    .orderBy(asc(transactions.id))
    .all();
  const last = new Map(rows.map((row) => [normalizeLabel(row.label), row]));
  return new Map(
    [...last].flatMap(([label, { amount, savingsAccountId: id }]) =>
      // A withdrawal is taken from the end of the chain first: the account chosen is its head.
      id === null ? [] : [[label, amount > 0 ? overflowChainHead(id, chains) : id] as const],
    ),
  );
}

/** The accounts that have their own imported statements. */
export function listAccountsWithImports(db: AppDatabase): number[] {
  return db
    .selectDistinct({ accountId: importBatches.accountId })
    .from(importBatches)
    .orderBy(asc(importBatches.accountId))
    .all()
    .map(({ accountId }) => accountId);
}

/**
 * The active account that last received the statements of each number. An import that is undone is
 * forgotten: its number goes with its batch.
 */
export function listKnownStatementAccounts(db: AppDatabase): KnownStatementAccount[] {
  const batches = db
    .select({
      fingerprint: importBatches.accountFingerprint,
      accountId: importBatches.accountId,
    })
    .from(importBatches)
    .innerJoin(accounts, eq(accounts.id, importBatches.accountId))
    .where(and(isNotNull(importBatches.accountFingerprint), eq(accounts.archived, false)))
    .orderBy(asc(importBatches.id))
    .all();
  const last = new Map(batches.map(({ fingerprint, accountId }) => [fingerprint, accountId]));
  return [...last].flatMap(([fingerprint, accountId]) =>
    fingerprint === null ? [] : [{ fingerprint, accountId }],
  );
}

export interface RecentImport {
  batchId: number;
  fileName: string;
  accountId: number;
  accountName: string;
  /** Movements of the file on its account: the other side of a transfer is not counted. */
  movementCount: number;
  /** YYYY-MM-DD, first and last movement. */
  firstDate: string;
  lastDate: string;
}

/** The files recorded last, newest first. A file whose movements were all deleted is left out. */
export function listRecentImports(db: AppDatabase, limit: number): RecentImport[] {
  return db
    .select({
      batchId: importBatches.id,
      fileName: importBatches.fileName,
      accountId: importBatches.accountId,
      accountName: accounts.name,
      movementCount: count(),
      firstDate: min(transactions.date),
      lastDate: max(transactions.date),
    })
    .from(importBatches)
    .innerJoin(accounts, eq(accounts.id, importBatches.accountId))
    .innerJoin(
      transactions,
      and(
        eq(transactions.importBatchId, importBatches.id),
        eq(transactions.accountId, importBatches.accountId),
        isNotNull(transactions.importFingerprint),
      ),
    )
    .groupBy(importBatches.id)
    .orderBy(desc(importBatches.id))
    .limit(limit)
    .all()
    .map((row) => ({ ...row, firstDate: row.firstDate ?? "", lastDate: row.lastDate ?? "" }));
}
