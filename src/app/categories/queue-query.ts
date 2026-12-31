import { fuzzySearch } from "../../domain/fuzzy-search";
import { ENTERED_TRANSACTION_KINDS, type EnteredTransactionKind } from "../../domain/transaction";
import type { Transaction } from "../../ledger/transactions";
import { foundOf, isSearching, type Found } from "../search/found";
import {
  hrefWith,
  parseChoice,
  parseIdParam,
  parseSearchText,
  type SearchParam,
} from "../search/search-params";

/** The search of the queue; an empty text is a filter that is not set. */
export type QueueQuery = {
  q: string;
  /** No transfer: it never needs a category. */
  type: EnteredTransactionKind | "";
  account: string;
};

export const parseQueueQuery = (params: Record<string, SearchParam>): QueueQuery => ({
  q: parseSearchText(params.q),
  type: parseChoice(params.type, ENTERED_TRANSACTION_KINDS),
  account: parseIdParam(params.account),
});

export const queueHref = (query: QueueQuery): string => hrefWith("/categories", query);

/** The rows of the queue a search finds, in the order of the queue. */
export function searchQueue(
  queue: readonly Transaction[],
  query: QueueQuery,
  accounts: readonly { id: number; name: string }[],
): { rows: readonly Transaction[]; found: Found | null } {
  if (!isSearching(query)) return { rows: queue, found: null };
  const names = new Map(accounts.map(({ id, name }) => [id, name]));
  const result = fuzzySearch(
    queue.filter(
      (row) =>
        (query.type === "" || row.kind === query.type) &&
        (query.account === "" || String(row.accountId) === query.account),
    ),
    query.q,
    (row) => `${row.label} ${names.get(row.accountId) ?? ""}`,
  );
  return { rows: result.matches, found: foundOf(result) };
}
