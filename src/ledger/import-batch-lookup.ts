import { eq, inArray, sql, type SQL } from "drizzle-orm";

import type { AppDatabase } from "../storage/database";
import { importBatches, transactions } from "../storage/schema";

export class ImportBatchNotFoundError extends Error {
  constructor(id: number) {
    super(`Import batch ${id} does not exist`);
    this.name = "ImportBatchNotFoundError";
  }
}

/** The legs whose other side is a row of the batch. */
export function pointsToBatch(batchId: number): SQL {
  return inArray(
    transactions.transferCounterpartId,
    sql`(select ${transactions.id} from ${transactions} where ${transactions.importBatchId} = ${batchId})`,
  );
}

export function getImportBatch(
  reader: Pick<AppDatabase, "select">,
  batchId: number,
): typeof importBatches.$inferSelect {
  const batch = reader.select().from(importBatches).where(eq(importBatches.id, batchId)).get();
  if (batch === undefined) throw new ImportBatchNotFoundError(batchId);
  return batch;
}
