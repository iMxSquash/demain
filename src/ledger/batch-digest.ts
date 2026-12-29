import { eq } from "drizzle-orm";

import { digestBatchTransactions } from "../domain/import-digest";
import type { AppDatabase } from "../storage/database";
import { importBatches, transactions } from "../storage/schema";
import { getImportBatch } from "./import-batch-lookup";

/** The digest of what the rows of a batch hold now. */
export function readBatchDigest(db: Pick<AppDatabase, "select">, batchId: number): string {
  return digestBatchTransactions(
    db.select().from(transactions).where(eq(transactions.importBatchId, batchId)).all(),
  );
}

/** Stores on the batch the digest of what its rows hold now. */
export function recordBatchDigest(
  db: Pick<AppDatabase, "select" | "update">,
  batchId: number,
): void {
  db.update(importBatches)
    .set({ contentDigest: readBatchDigest(db, batchId) })
    .where(eq(importBatches.id, batchId))
    .run();
}

/**
 * Runs a write that changes rows of other batches, and keeps those batches undoable: the digest of
 * a batch that matched its rows before the write is taken again after it. A batch the user had
 * already changed stays as it was.
 */
export function keepBatchDigests(
  db: Pick<AppDatabase, "select" | "update">,
  batchIds: readonly number[],
  write: () => void,
): void {
  const unchanged = [...new Set(batchIds)].filter(
    (batchId) => getImportBatch(db, batchId).contentDigest === readBatchDigest(db, batchId),
  );
  write();
  for (const batchId of unchanged) recordBatchDigest(db, batchId);
}
