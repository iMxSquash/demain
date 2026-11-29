import type { MessageRef } from "../../domain/message";
import { ComparisonValidationError, type Comparison } from "../../domain/simulation-comparison";
import { ScenarioValidationError } from "../../ledger/scenarios";
import { getComparison, getEstimateLines } from "../../ledger/simulation";
import { withDatabase } from "../../storage/with-database";
import { tagDataRead } from "../data-cache";

// The cached readers of the simulation pages (ADR-023). Plain data only: the arguments are the
// cache key. Today is an argument, so the entry of yesterday is not served once the day changes.
// The real months drawn before today are those of the real chart: `readChartMonths` of
// `../real-chart-data`.

/**
 * A refusal (an unknown or validated scenario, a wrong number of scenarios) is data too, cached
 * with the rest: an error class and its message reference do not survive the cache boundary.
 */
export async function readComparison(
  options: Parameters<typeof getComparison>[1],
): Promise<{ ok: true; comparison: Comparison } | { ok: false; error: MessageRef }> {
  "use cache";
  tagDataRead();
  return withDatabase((db) => {
    try {
      return { ok: true, comparison: getComparison(db, options) };
    } catch (error) {
      if (error instanceof ScenarioValidationError) return { ok: false, error: error.messageRef };
      if (error instanceof ComparisonValidationError) return { ok: false, error: error.ref };
      throw error;
    }
  });
}

export async function readEstimateLines(today: string) {
  "use cache";
  tagDataRead();
  return withDatabase((db) => getEstimateLines(db, today));
}
