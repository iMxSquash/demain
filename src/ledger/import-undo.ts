import { and, eq, inArray, ne, sql } from "drizzle-orm";

import { digestBatchTransactions } from "../domain/import-digest";
import type { AppDatabase } from "../storage/database";
import { importBatches, transactions } from "../storage/schema";
import { keepBatchDigests } from "./batch-digest";
import { getImportBatch, pointsToBatch } from "./import-batch-lookup";
import { getOpenAccount } from "./transactions";

export class ImportBatchUnverifiableError extends Error {
  constructor(id: number) {
    super(`Import batch ${id} was recorded without a digest: its content cannot be verified`);
    this.name = "ImportBatchUnverifiableError";
  }
}

export class ImportBatchChangedError extends Error {
  constructor(id: number) {
    super(`Import batch ${id} changed since it was recorded`);
    this.name = "ImportBatchChangedError";
  }
}

/**
 * Gives back to the other files their side of the transfers linked with this one: an expense or an
 * income again, waiting for a category. It moves no balance, and those files stay undoable.
 */
function releaseLinkedLegs(db: Pick<AppDatabase, "select" | "update">, batchId: number): void {
  const isLinkedLeg = and(pointsToBatch(batchId), ne(transactions.importBatchId, batchId));
  const legs = db
    .select({ batchId: transactions.importBatchId })
    .from(transactions)
    .where(isLinkedLeg)
    .all();
  keepBatchDigests(
    db,
    legs.flatMap((leg) => leg.batchId ?? []),
    () => {
      db.update(transactions)
        .set({
          kind: sql`case when ${transactions.amount} < 0 then 'expense' else 'income' end`,
          transferCounterpartId: null,
          // An expense cannot settle a planned transfer.
          plannedItemId: null,
          occurrenceDate: null,
        })
        .where(isLinkedLeg)
        .run();
    },
  );
}

/**
 * Removes a recorded file as a whole: its transactions (both legs of a
 * transfer) and the batch, in one database transaction. The other side of a
 * linked transfer stays with the file that recorded it. Refused, with nothing
 * removed, when the batch cannot be verified, when any of its transactions
 * changed or disappeared since it was recorded, or when an account it touches
 * is archived. Returns the number of transactions removed. The rules, the
 * balance assertions, the opening balance and the overflow accounts created with the file stay.
 */
export function undoImportBatch(db: AppDatabase, batchId: number): number {
  return db.transaction((tx) => {
    const batch = getImportBatch(tx, batchId);
    if (batch.contentDigest === null) throw new ImportBatchUnverifiableError(batchId);

    const rows = tx
      .select()
      .from(transactions)
      .where(eq(transactions.importBatchId, batchId))
      .all();
    if (digestBatchTransactions(rows) !== batch.contentDigest) {
      throw new ImportBatchChangedError(batchId);
    }

    // Same guard as deleteTransaction: an archived account keeps a zero balance.
    // `db` is the one connection the transaction runs on, it reads the same state.
    const accountIds = new Set([batch.accountId, ...rows.map((row) => row.accountId)]);
    for (const accountId of accountIds) {
      getOpenAccount(db, accountId);
    }

    // Before the deletion: SQLite checks the foreign key at the end of each statement.
    releaseLinkedLegs(tx, batchId);
    // One statement: the legs reference each other, and SQLite checks the
    // foreign key at the end of the statement.
    tx.delete(transactions)
      .where(
        inArray(
          transactions.id,
          rows.map((row) => row.id),
        ),
      )
      .run();
    tx.delete(importBatches).where(eq(importBatches.id, batchId)).run();
    return rows.length;
  });
}
