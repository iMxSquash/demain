import { connection } from "next/server";
import { cache } from "react";

import { listAccounts, listOverflowAccounts } from "../../ledger/accounts";
import { withDatabase } from "../../storage/with-database";
import { requireSession } from "../auth/session";
import { tagDataRead } from "../data-cache";

/** One read for the whole request: the page and the add form ask for it and get the same answer. */
export const readAccounts = cache(async () => {
  // Inside the `Suspense` of each section, so the page itself joins the prefetched App Shell (ADR-023).
  await requireSession();
  // The page reads the database: it must run per request, never at build time.
  await connection();
  return readAccountsFromDatabase();
});

async function readAccountsFromDatabase() {
  "use cache";
  tagDataRead();
  return withDatabase((db) => ({
    all: listAccounts(db, { includeArchived: true }),
    balances: new Map(listOverflowAccounts(db).map((account) => [account.id, account.balance])),
  }));
}
