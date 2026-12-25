import { cache } from "react";

import { APP_VERSION } from "../../app-version";
import type { UpdateFailure, UpdaterView } from "../../domain/update-protocol";
import { getUpdateStatus } from "../../ledger/update-check";
import { parseEnv } from "../../storage/env";
import { readUpdaterView } from "../../storage/update-files";
import { withDatabase } from "../../storage/with-database";

/**
 * One read for the whole request, shared by the dot of the navigation and the Updates section. Not
 * a `"use cache"` read: the daily check writes after the response, where no tag can be refreshed.
 * The caller has read the session, so this never runs in a prerender.
 */
export const readUpdateStatus = cache(() => withDatabase((db) => getUpdateStatus(db, APP_VERSION)));

/** What the updater says, in the shape the browser gets. Null: there is no updater. */
export function readUpdater(): UpdaterView | null {
  return readUpdaterView(parseEnv(process.env).DEMAIN_DATA_DIR, new Date());
}

const CONFIRMATION_MS = 24 * 60 * 60 * 1000;

export interface LastUpdate {
  version: string;
  failure: UpdateFailure | null;
}

/** The end of the last update, as long as it is worth saying: null once it is old or overtaken. */
export function describeLastUpdate(
  updater: UpdaterView | null,
  { installed, offered, now }: { installed: string; offered: string | null; now: Date },
): LastUpdate | null {
  if (updater?.state === "succeeded" && updater.version === installed) {
    const age = now.getTime() - updater.finishedAt.getTime();
    return age < CONFIRMATION_MS ? { version: installed, failure: null } : null;
  }
  return updater?.state === "failed" && updater.version === offered
    ? { version: offered, failure: updater.reason }
    : null;
}
