import { cache } from "react";

import { APP_VERSION } from "../../app-version";
import { getUpdateStatus } from "../../ledger/update-check";
import { withDatabase } from "../../storage/with-database";

/**
 * One read for the whole request, shared by the dot of the navigation and the Updates section. Not
 * a `"use cache"` read: the daily check writes after the response, where no tag can be refreshed.
 * The caller has read the session, so this never runs in a prerender.
 */
export const readUpdateStatus = cache(() => withDatabase((db) => getUpdateStatus(db, APP_VERSION)));
