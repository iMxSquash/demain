"use client";

import { useTranslations } from "next-intl";

import { ENTERED_TRANSACTION_KINDS } from "../../domain/transaction";
import type { Found } from "../search/found";
import { SearchFilters } from "../search/search-filters";
import { usePageQuery } from "../search/use-page-query";
import { queueHref, type QueueQuery } from "./queue-query";

interface QueueSearchProps {
  query: QueueQuery;
  accounts: readonly { id: number; name: string }[];
  found: Found | null;
}

export function QueueSearch({ query, accounts, found }: QueueSearchProps) {
  const t = useTranslations("transactions");
  const search = useTranslations("search");

  return (
    <SearchFilters
      label={t("searchLabel")}
      query={usePageQuery(query, queueHref)}
      found={found}
      filters={[
        {
          name: "type",
          label: t("columns.type"),
          choice: {
            all: search("allTypes"),
            options: ENTERED_TRANSACTION_KINDS.map((type) => ({
              id: type,
              name: t(`kinds.${type}`),
            })),
          },
        },
        {
          name: "account",
          label: t("columns.account"),
          choice: { all: search("allAccounts"), options: accounts },
        },
      ]}
    />
  );
}
