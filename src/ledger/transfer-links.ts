import { and, asc, eq, inArray, isNotNull, isNull, or } from "drizzle-orm";

import { transferReferenceOf } from "../domain/bank-label";
import type { TransferSide } from "../domain/transfer-matching";
import type { AppDatabase } from "../storage/database";
import { accounts, transactions } from "../storage/schema";

/** A recorded row that may be the other side of a transfer. */
export interface TransferCandidate extends TransferSide {
  label: string;
  accountName: string;
}

/** The review links the row at `index` with this recorded transaction. */
export interface TransferLink {
  index: number;
  counterpartId: number;
}

/** The imported expenses and incomes that a transfer may still take, every account included. */
export function listTransferCandidates(db: Pick<AppDatabase, "select">): TransferCandidate[] {
  return db
    .select({
      id: transactions.id,
      accountId: transactions.accountId,
      accountName: accounts.name,
      currency: accounts.currency,
      date: transactions.date,
      amount: transactions.amount,
      label: transactions.label,
      description: transactions.description,
      paymentMode: transactions.paymentMode,
    })
    .from(transactions)
    .innerJoin(accounts, eq(accounts.id, transactions.accountId))
    .where(
      and(
        isNotNull(transactions.importBatchId),
        inArray(transactions.kind, ["expense", "income"]),
        isNull(transactions.transferCounterpartId),
        isNull(transactions.plannedItemId),
        or(isNull(transactions.paymentMode), eq(transactions.paymentMode, "transfer")),
      ),
    )
    .orderBy(asc(transactions.id))
    .all()
    .map(({ description, ...row }) => ({
      ...row,
      reference: transferReferenceOf({ label: row.label, description }),
    }));
}
