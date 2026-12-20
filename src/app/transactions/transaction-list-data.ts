import { listAccounts } from "../../ledger/accounts";
import { listCategories } from "../../ledger/categories";
import { listTransactionPage, type TransactionCursor } from "../../ledger/transactions";
import { withDatabase } from "../../storage/with-database";
import { tagDataRead } from "../data-cache";
import { toTransactionRows, type TransactionPage } from "./transaction-list-view";

/** One stretch of the list: the first rows of the page, then each batch. */
export async function readTransactionPage(
  after: TransactionCursor | null,
  limit: number,
): Promise<TransactionPage> {
  "use cache";
  tagDataRead();
  return withDatabase((db) => {
    const { transactions, hasMore } = listTransactionPage(db, { after, limit });
    return {
      rows: toTransactionRows(
        transactions,
        listAccounts(db, { includeArchived: true }),
        listCategories(db, { includeArchived: true }),
      ),
      hasMore,
    };
  });
}
