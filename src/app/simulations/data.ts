import type { MessageRef } from "../../domain/message";
import { ComparisonValidationError, type Comparison } from "../../domain/simulation-comparison";
import {
  estimateTotal,
  type EstimateLine,
  type EstimationWindow,
} from "../../domain/variable-estimate";
import { listAccounts } from "../../ledger/accounts";
import { listCategories } from "../../ledger/categories";
import { getReferenceCurrency, listExchangeRates } from "../../ledger/exchange-rates";
import {
  getScenario,
  listScenarios,
  ScenarioValidationError,
  type ScenarioDetail,
  type ScenarioSummary,
} from "../../ledger/scenarios";
import {
  getPlannedItem,
  listPlannedItems,
  type PlannedItemWithDetails,
} from "../../ledger/planned-items";
import { getComparison, getEstimateLines } from "../../ledger/simulation";
import { getSimulationSettings } from "../../ledger/simulation-settings";
import type { AppDatabase } from "../../storage/database";
import { withDatabase } from "../../storage/with-database";
import { tagDataRead } from "../data-cache";
import type { FormLookups } from "./[id]/modification-registry";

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

/** An estimate line with what the settings page names it by. */
export interface EstimateRow extends EstimateLine {
  accountName: string;
  currency: string;
  /** For "since the opening on ..." when the account is younger than the window (D2). */
  openingDate: string;
  /** Null for the uncategorized spending of the account (D1). */
  categoryName: string | null;
}

export interface EstimationSettings {
  window: EstimationWindow;
  rows: EstimateRow[];
  /** The monthly estimates in the reference currency, without the currencies that have no rate. */
  total: { amount: number; currency: string; missingCurrencies: string[] };
}

export function loadEstimationSettings(db: AppDatabase, today: string): EstimationSettings {
  const accounts = new Map(listAccounts(db, { includeArchived: true }).map((a) => [a.id, a]));
  const categories = new Map(
    listCategories(db, { includeArchived: true }).map(({ id, name }) => [id, name]),
  );
  // Lines exist for active accounts only, so their account is always found.
  const rows = getEstimateLines(db, today).map((line) => {
    const account = accounts.get(line.accountId)!;
    return {
      ...line,
      accountName: account.name,
      currency: account.currency,
      openingDate: account.openingDate,
      categoryName: line.categoryId === null ? null : (categories.get(line.categoryId) ?? null),
    };
  });
  const currency = getReferenceCurrency(db);
  const { total, missingCurrencies } = estimateTotal(rows, currency, listExchangeRates(db), today);
  return {
    window: getSimulationSettings(db).window,
    rows,
    total: { amount: total, currency, missingCurrencies },
  };
}

export async function readEstimationSettings(today: string): Promise<EstimationSettings> {
  "use cache";
  tagDataRead();
  return withDatabase((db) => loadEstimationSettings(db, today));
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

/** Every account, category and planned item, by what the modification forms and summaries show. */
export function loadFormLookups(db: AppDatabase): FormLookups {
  const accounts = listAccounts(db, { includeArchived: true }).map(
    ({ id, name, currency, archived }) => ({ id, name, currency, archived }),
  );
  const categories = listCategories(db, { includeArchived: true }).map(
    ({ id, name, archived }) => ({ id, name, archived }),
  );
  const targets = listPlannedItems(db, { includeCancelled: true }).map((item) => ({
    id: item.id,
    name: item.name,
    kind: item.kind,
    accountId: item.accountId,
    categoryId: item.categoryId,
    startDate: item.startDate,
    endDate: item.endDate,
    cancelled: item.cancelled,
    versions: item.versions.map(({ effectiveFrom, repetitionKind, repetitionValue, amount }) => ({
      effectiveFrom,
      repetitionKind,
      repetitionValue,
      amount,
    })),
  }));
  return { accounts, categories, targets };
}

export interface ScenarioPageData extends FormLookups {
  scenario: ScenarioDetail;
  /** The planned items a validated scenario created and that still exist (D14). */
  plannedItems: PlannedItemWithDetails[];
}

/** Null for an unknown scenario. */
export function loadScenarioPage(db: AppDatabase, id: number): ScenarioPageData | null {
  let scenario: ScenarioDetail;
  try {
    scenario = getScenario(db, id);
  } catch (error) {
    if (error instanceof ScenarioValidationError) return null;
    throw error;
  }
  return {
    scenario,
    plannedItems: scenario.plannedItemIds.map((itemId) => getPlannedItem(db, itemId)),
    ...loadFormLookups(db),
  };
}

export async function readScenarioPage(id: number): Promise<ScenarioPageData | null> {
  "use cache";
  tagDataRead();
  return withDatabase((db) => loadScenarioPage(db, id));
}
