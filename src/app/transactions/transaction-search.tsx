"use client";

import { useTranslations } from "next-intl";

import type { Found } from "../search/found";
import { SearchFilters } from "../search/search-filters";
import { usePageQuery } from "../search/use-page-query";
import {
  NO_CATEGORY,
  TRANSACTION_TYPES,
  transactionsHref,
  type TransactionQuery,
} from "./transaction-query";

interface TransactionSearchProps {
  query: TransactionQuery;
  accounts: readonly { id: number; name: string }[];
  categories: readonly { id: number; name: string }[];
  found: Found | null;
}

export function TransactionSearch({ query, accounts, categories, found }: TransactionSearchProps) {
  const t = useTranslations("transactions");
  const search = useTranslations("search");

  return (
    <SearchFilters
      label={t("searchLabel")}
      query={usePageQuery(query, transactionsHref)}
      found={found}
      filters={[
        {
          name: "type",
          label: t("columns.type"),
          choice: {
            all: search("allTypes"),
            options: TRANSACTION_TYPES.map((type) => ({ id: type, name: t(`kinds.${type}`) })),
          },
        },
        {
          name: "account",
          label: t("columns.account"),
          choice: { all: search("allAccounts"), options: accounts },
        },
        {
          name: "category",
          label: t("columns.category"),
          choice: {
            all: search("allCategories"),
            options: [{ id: NO_CATEGORY, name: t("toCategorize") }, ...categories],
          },
        },
        { name: "from", label: search("from") },
        { name: "to", label: search("to") },
      ]}
    />
  );
}
