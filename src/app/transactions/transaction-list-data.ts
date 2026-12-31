import { fuzzySearch } from "../../domain/fuzzy-search";
import { listAccounts } from "../../ledger/accounts";
import { listCategories } from "../../ledger/categories";
import {
  listFilteredTransactions,
  listTransactionPage,
  type ListedTransaction,
  type TransactionCursor,
} from "../../ledger/transactions";
import { withDatabase } from "../../storage/with-database";
import { tagDataRead } from "../data-cache";
import { foundOf, isSearching } from "../search/found";
import {
  rowsAfter,
  searchedTextOf,
  toTransactionRows,
  type TransactionPage,
} from "./transaction-list-view";
import { ledgerFiltersOf, type TransactionQuery } from "./transaction-query";

/** One stretch of the list: the first rows of the page, then each batch. */
export async function readTransactionPage(
  after: TransactionCursor | null,
  limit: number,
  query: TransactionQuery,
): Promise<TransactionPage> {
  "use cache";
  tagDataRead();
  return withDatabase((db) => {
    const accounts = listAccounts(db, { includeArchived: true });
    const categories = listCategories(db, { includeArchived: true });
    const toRows = (transactions: ListedTransaction[]) =>
      toTransactionRows(transactions, accounts, categories);
    if (!isSearching(query)) {
      const { transactions, hasMore } = listTransactionPage(db, { after, limit });
      return { rows: toRows(transactions), hasMore, found: null };
    }
    // Every row is read, whatever the batch: how the whole list matches decides whether near words
    // count, and how many there are is said above it.
    const result = fuzzySearch(
      toRows(listFilteredTransactions(db, ledgerFiltersOf(query))),
      query.q,
      searchedTextOf,
    );
    const rows = after === null ? result.matches : rowsAfter(result.matches, after);
    return { rows: rows.slice(0, limit), hasMore: rows.length > limit, found: foundOf(result) };
  });
}
