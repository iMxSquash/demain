import { connection } from "next/server";
import { cache } from "react";

import { listAccounts } from "../../ledger/accounts";
import { listCategories } from "../../ledger/categories";
import { listPlannedItems } from "../../ledger/planned-items";
import { withDatabase } from "../../storage/with-database";
import { requireSession } from "../auth/session";
import { tagDataRead } from "../data-cache";

/** One read for the whole request: the page and the add form ask for it and get the same answer. */
export const readPlanned = cache(async () => {
  // Inside the `Suspense` of each section, so the page itself joins the prefetched App Shell (ADR-023).
  await requireSession();
  // The page reads the database: it must run per request, never at build time.
  await connection();
  return readPlannedFromDatabase();
});

async function readPlannedFromDatabase() {
  "use cache";
  tagDataRead();
  return withDatabase((db) => ({
    items: listPlannedItems(db, { includeCancelled: false }),
    accounts: listAccounts(db, { includeArchived: true }),
    categories: listCategories(db),
  }));
}
