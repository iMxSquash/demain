import { ENTERED_TRANSACTION_KINDS } from "../../domain/transaction";
import type { TransactionFilters } from "../../ledger/transactions";
import {
  hrefWith,
  parseChoice,
  parseDateParam,
  parseIdParam,
  parseSearchText,
  type SearchParam,
} from "../search/search-params";

export const TRANSACTION_TYPES = [...ENTERED_TRANSACTION_KINDS, "transfer"] as const;
/** The value of `category` for the transactions still to categorize. */
export const NO_CATEGORY = "none";

/** The search of the list of transactions; an empty text is a filter that is not set. */
export type TransactionQuery = {
  q: string;
  type: (typeof TRANSACTION_TYPES)[number] | "";
  account: string;
  category: string;
  from: string;
  to: string;
};

export function parseTransactionQuery(
  params: Partial<Record<keyof TransactionQuery, SearchParam>>,
): TransactionQuery {
  return {
    q: parseSearchText(params.q),
    type: parseChoice(params.type, TRANSACTION_TYPES),
    account: parseIdParam(params.account),
    category: parseChoice(params.category, [NO_CATEGORY]) || parseIdParam(params.category),
    from: parseDateParam(params.from),
    to: parseDateParam(params.to),
  };
}

export const transactionsHref = (query: TransactionQuery): string =>
  hrefWith("/transactions", query);

/** What the database filters; the text is searched on the rows as the list names them. */
export function ledgerFiltersOf(query: TransactionQuery): TransactionFilters {
  const { type, account, category, from, to } = query;
  return {
    ...(type === "" ? {} : { kind: type }),
    ...(account === "" ? {} : { accountId: Number(account) }),
    ...(category === "" ? {} : { categoryId: category === NO_CATEGORY ? null : Number(category) }),
    ...(from === "" ? {} : { from }),
    ...(to === "" ? {} : { to }),
  };
}
