import type { MessageRef } from "../../domain/message";
import { ComparisonValidationError, type Comparison } from "../../domain/simulation-comparison";
import {
  getScenario,
  listScenarios,
  ScenarioValidationError,
  type ScenarioSummary,
} from "../../ledger/scenarios";
import { getComparison, getEstimateLines } from "../../ledger/simulation";
import type { AppDatabase } from "../../storage/database";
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

/** A row of the list: the modifications counted with the children of a life event (DESIGN 19). */
export interface ScenarioRow extends ScenarioSummary {
  /** The planned items a validated scenario created, named by its delete dialog. */
  plannedItemCount: number;
}

const STATUS_ORDER = { draft: 0, validated: 1 } as const;

/** Drafts, then validated scenarios, each newest first; the same day by the latest id first. */
export function orderScenarios(rows: readonly ScenarioRow[]): ScenarioRow[] {
  return rows.toSorted(
    (a, b) =>
      STATUS_ORDER[a.status] - STATUS_ORDER[b.status] ||
      b.createdAt.localeCompare(a.createdAt) ||
      b.id - a.id,
  );
}

// shortcut: one read per scenario, as `listScenarios` counts top-level modifications only and
// gives no planned items; a grouped count in the ledger would replace it if the list grows long.
export function loadScenarioRows(db: AppDatabase): ScenarioRow[] {
  return orderScenarios(
    listScenarios(db).map((summary) => {
      const { modifications, plannedItemIds } = getScenario(db, summary.id);
      return {
        ...summary,
        modificationCount: modifications.length,
        plannedItemCount: plannedItemIds.length,
      };
    }),
  );
}

export async function readScenarioRows(): Promise<ScenarioRow[]> {
  "use cache";
  tagDataRead();
  return withDatabase(loadScenarioRows);
}
