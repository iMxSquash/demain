import { customEndBounds, horizonRange } from "../../domain/horizon";
import type { MessageRef } from "../../domain/message";
import type { Modification, SavingsGoal } from "../../domain/modification";
import { evaluateScenario } from "../../domain/simulation";
import type { ValidationPlan } from "../../domain/scenario-validation";
import { ComparisonValidationError, type Comparison } from "../../domain/simulation-comparison";
import {
  completeMonthCount,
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
  loadScenarioModifications,
  ScenarioValidationError,
  type ScenarioDetail,
  type ScenarioSummary,
} from "../../ledger/scenarios";
import {
  getPlannedItem,
  listPlannedItems,
  type PlannedItemWithDetails,
} from "../../ledger/planned-items";
import { previewScenarioValidation } from "../../ledger/scenario-validation";
import { getComparison, getEstimateLines, loadSimulationData } from "../../ledger/simulation";
import { getSimulationSettings } from "../../ledger/simulation-settings";
import type { AppDatabase } from "../../storage/database";
import { withDatabase } from "../../storage/with-database";
import { tagDataRead } from "../data-cache";
import type {
  AccountLookup,
  FormLookups,
  GoalPreview,
  LineEstimates,
} from "./[id]/modification-registry";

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
): Promise<
  | { ok: true; comparison: Comparison; categoryNames: Record<number, string> }
  | { ok: false; error: MessageRef }
> {
  "use cache";
  tagDataRead();
  return withDatabase((db) => {
    try {
      const comparison = getComparison(db, options);
      // Read with the comparison, so every category it spends in has a name, archived included.
      const categories = listCategories(db, { includeArchived: true });
      return {
        ok: true,
        comparison,
        categoryNames: Object.fromEntries(categories.map(({ id, name }) => [id, name])),
      };
    } catch (error) {
      if (error instanceof ScenarioValidationError) return { ok: false, error: error.messageRef };
      if (error instanceof ComparisonValidationError) return { ok: false, error: error.ref };
      throw error;
    }
  });
}

/** The plan of a draft's validation; a refusal (unknown or validated scenario) is data, as above. */
export async function readValidationPreview(
  id: number,
  today: string,
): Promise<{ ok: true; plan: ValidationPlan } | { ok: false; error: MessageRef }> {
  "use cache";
  tagDataRead();
  return withDatabase((db) => {
    try {
      return { ok: true, plan: previewScenarioValidation(db, id, today).plan };
    } catch (error) {
      if (error instanceof ScenarioValidationError) return { ok: false, error: error.messageRef };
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
    ({ id, name, kind, currency, archived }) => ({ id, name, kind, currency, archived }),
  );
  const categories = listCategories(db, { includeArchived: true }).map(
    ({ id, name, archived }) => ({ id, name, archived }),
  );
  const targets = listPlannedItems(db, { includeCancelled: true }).map((item) => ({
    id: item.id,
    name: item.name,
    kind: item.kind,
    accountId: item.accountId,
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

/** The estimate lines and the history of each active account, for the category budget form. */
export function loadLineEstimates(db: AppDatabase, today: string): LineEstimates {
  const { window } = getSimulationSettings(db);
  const monthsByAccount = Object.fromEntries(
    listAccounts(db).map(({ id, openingDate }) => [
      id,
      completeMonthCount(openingDate, window, today),
    ]),
  );
  return { lines: getEstimateLines(db, today), monthsByAccount };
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

/** A goal is evaluated over 24 months at least, and up to its target date (owner, 7 Dec 2026). */
const GOAL_PREVIEW_MONTHS = 24;
/** The id of a goal not saved yet: stored ids are positive. */
const DRAFT_ID = 0;

/**
 * What a savings goal does in its scenario (D8): the draft takes the place of the stored goal, or
 * comes last when it is new: last of the scenario, or of its life event. Refuses an unknown scenario with `ScenarioValidationError`.
 */
export function loadGoalPreview(
  db: AppDatabase,
  scenarioId: number,
  modificationId: number | null,
  parentId: number | null,
  parameters: SavingsGoal["parameters"],
  accounts: readonly AccountLookup[],
  today: string,
): GoalPreview {
  const { mode } = parameters;
  // Each candidate amount runs the projection day by day up to the target date: a date past the
  // longest horizon a comparison accepts (D12) is not run on every pause in typing.
  if (mode.kind === "target" && mode.targetDate > customEndBounds(today).max)
    return { kind: "incomplete" };
  const { modifications } = loadScenarioModifications(db, scenarioId);
  const draftId = modificationId ?? DRAFT_ID;
  const draft = (position: number): SavingsGoal => ({
    id: draftId,
    position,
    label: "",
    type: "savings_goal",
    parameters,
  });
  const nextPosition = (list: readonly Modification[]) =>
    Math.max(0, ...list.map(({ position }) => position)) + 1;
  const place = (modification: Modification): Modification => {
    if (modification.id === modificationId) return draft(modification.position);
    if (modification.type !== "life_event") return modification;
    const children = modification.children.map((child) =>
      child.id === modificationId ? draft(child.position) : child,
    );
    // A new goal added to an event is its last child (owner, 7 Dec 2026).
    if (modificationId === null && modification.id === parentId)
      children.push(draft(nextPosition(modification.children)));
    return { ...modification, children };
  };
  const placed = modifications.map(place);
  if (modificationId === null && parentId === null) placed.push(draft(nextPosition(modifications)));

  const horizonEnd = horizonRange({ kind: "months", months: GOAL_PREVIEW_MONTHS }, today).to;
  const to = mode.kind === "target" && mode.targetDate > horizonEnd ? mode.targetDate : horizonEnd;
  const { input } = loadSimulationData(db, today, to);
  const { goals } = evaluateScenario({ ...input, range: { from: today, to } }, placed);
  const outcome = goals.find((goal) => goal.modificationId === draftId);
  const source = accounts.find(({ id }) => id === parameters.sourceAccountId);
  const savings = accounts.find(({ id }) => id === parameters.savingsAccountId);
  // An invalid goal has no outcome, only a problem: the form says why on the field.
  if (outcome === undefined || source === undefined || savings === undefined)
    return { kind: "incomplete" };
  const { transfers } = outcome;
  return {
    kind: "result",
    status: outcome.status,
    monthlyAmount: outcome.monthlyAmount,
    transferCount: transfers.length,
    firstDate: transfers[0]?.date ?? null,
    lastDate: transfers.at(-1)?.date ?? null,
    unplacedTotal: outcome.unplacedTotal,
    currency: source.currency,
    savingsCurrency: savings.currency,
    sourceName: source.name,
    savingsName: savings.name,
    targetAmount: mode.kind === "target" ? mode.targetAmount : null,
  };
}
