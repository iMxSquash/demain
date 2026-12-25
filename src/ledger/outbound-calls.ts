import path from "node:path";

import type { AppDatabase } from "../storage/database";
import { readUpdaterView } from "../storage/update-files";
import { isEcbFetchEnabled } from "./exchange-rates";
import { isDailyUpdateCheckEnabled } from "./update-check";

/** Every call this server can make to another machine, with its current state. A new one is added here. */
export function listOutboundCalls(db: AppDatabase, now: Date) {
  return [
    { key: "ecbRates", isEnabled: isEcbFetchEnabled(db) },
    { key: "updateCheck", isEnabled: isDailyUpdateCheckEnabled(db) },
    // Made by Docker, on the click, and only where the optional updater runs.
    {
      key: "updateDownload",
      isEnabled: readUpdaterView(path.dirname(db.$client.name), now) !== null,
    },
  ] as const;
}
