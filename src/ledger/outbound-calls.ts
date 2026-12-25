import path from "node:path";

import { isUpdaterPresent } from "../domain/update-protocol";
import type { AppDatabase } from "../storage/database";
import type { InstallKind } from "../storage/env";
import { readUpdaterStatus } from "../storage/update-files";
import { isEcbFetchEnabled } from "./exchange-rates";
import { isDailyUpdateCheckEnabled } from "./update-check";

/** Every call this server can make to another machine, with its current state. A new one is added here. */
export function listOutboundCalls(db: AppDatabase, now: Date, install: InstallKind) {
  return [
    { key: "ecbRates", isEnabled: isEcbFetchEnabled(db) },
    { key: "updateCheck", isEnabled: isDailyUpdateCheckEnabled(db) },
    // On the click, and only where the optional updater runs: by Docker, or to build the release.
    {
      key: install === "docker" ? "updateDownload" : "updateBuild",
      isEnabled: isUpdaterPresent(readUpdaterStatus(path.dirname(db.$client.name)), now),
    },
  ] as const;
}
