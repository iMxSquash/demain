import { and, asc, count, desc, eq, isNotNull, isNull, max, min } from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";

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
    .select({
      id: accounts.id,
      archived: accounts.archived,
      overflowAccountId: accounts.overflowAccountId,
    })
    .from(accounts)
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
    // the account it was meant for.
    .where(and(eq(transactions.accountId, accountId), isNotNull(transactions.importFingerprint)))
    .orderBy(asc(transactions.id))
    .all();
  const last = new Map(
    rows.map(({ label, amount, savingsAccountId }) => [
      normalizeLabel(label),
      // A withdrawal is taken from the end of the chain first: the account chosen is its head.
      savingsAccountId !== null && amount > 0
        ? overflowChainHead(savingsAccountId, chains)
        : savingsAccountId,
    ]),
  );
  return new Map([...last].flatMap(([label, id]) => (id === null ? [] : [[label, id] as const])));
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
