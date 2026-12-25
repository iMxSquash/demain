import type { AppDatabase } from "../storage/database";
import { isEcbFetchEnabled } from "./exchange-rates";
import { isDailyUpdateCheckEnabled } from "./update-check";

/** Every call this server can make to another machine, with its current state. A new one is added here. */
export function listOutboundCalls(db: AppDatabase) {
  return [
    { key: "ecbRates", isEnabled: isEcbFetchEnabled(db) },
    { key: "updateCheck", isEnabled: isDailyUpdateCheckEnabled(db) },
  ] as const;
}
