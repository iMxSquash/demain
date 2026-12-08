// The validation of a scenario (DOMAIN, Comparison and diagrams, Validation, D13): its plan,
// previewed or applied in one database transaction. Applying it only creates or changes planned
// items and estimate overrides, never transactions (DOMAIN, invariant 7).

import { eq } from "drizzle-orm";

import { horizonRange } from "../domain/horizon";
import { messageRef } from "../domain/message";
import type { Modification } from "../domain/modification";
import { planScenarioValidation, type ValidationPlan } from "../domain/scenario-validation";
import { evaluateScenario } from "../domain/simulation";
import type { AppDatabase } from "../storage/database";
import { scenarios } from "../storage/schema";
import { listCategories } from "./categories";
import {
  addPlannedItemVersion,
  createPlannedItem,
  listPlannedItems,
  readSettledNominalDates,
  saveOccurrenceOverride,
  setPlannedItemEnd,
} from "./planned-items";
import { loadScenarioModifications, ScenarioValidationError } from "./scenarios";
import { loadSimulationData } from "./simulation";
import { setEstimateOverride } from "./simulation-settings";

type Reader = Pick<AppDatabase, "select">;

export interface ValidationPreview {
  scenarioId: number;
  plan: ValidationPlan;
}

/** How far the plan reads the data, as the longest horizon preset (D12). */
const PLAN_MONTHS = 24;

/** The latest target date of the goals in target mode, life events included; null without one. */
function latestTargetDate(modifications: readonly Modification[]): string | null {
  return modifications
    .flatMap((modification) =>
      modification.type === "life_event" ? modification.children : [modification],
    )
    .reduce<string | null>((latest, modification) => {
      if (modification.type !== "savings_goal" || modification.parameters.mode.kind !== "target")
        return latest;
      const { targetDate } = modification.parameters.mode;
      return latest === null || targetDate > latest ? targetDate : latest;
    }, null);
}

/** A scenario that is not a draft is refused; an unknown id is refused by the loading of its modifications. */
function assertDraft(db: Reader, scenarioId: number): void {
  const scenario = db
    .select({ status: scenarios.status })
    .from(scenarios)
    .where(eq(scenarios.id, scenarioId))
    .get();
  if (scenario !== undefined && scenario.status !== "draft")
    throw new ScenarioValidationError(
      `Scenario ${scenarioId} is already validated`,
      messageRef("scenarioAlreadyValidated"),
    );
}

function planOf(db: Reader, scenarioId: number, today: string): ValidationPlan {
  assertDraft(db, scenarioId);
  const { modifications, invalid } = loadScenarioModifications(db, scenarioId);
  // Only a goal in target mode reads the evaluation, and nothing after its target date changes
  // its amount: the data reach the latest target date, so that its search sees every planned
  // occurrence and estimate up to it.
  const targetDate = latestTargetDate(modifications);
  const planEnd = horizonRange({ kind: "months", months: PLAN_MONTHS }, today).to;
  const range = {
    from: today,
    to: targetDate !== null && targetDate > planEnd ? targetDate : planEnd,
  };
  const data = loadSimulationData(db, today, range.to);
  const goals =
    targetDate === null ? [] : evaluateScenario({ ...data.input, range }, modifications).goals;
  const goalAmounts = new Map(goals.map((goal) => [goal.modificationId, goal]));
  // What the planned item writes check, read as they read it (#275).
  const blockingOccurrences = new Map(
    listPlannedItems(db, { includeCancelled: false }).map(({ id, overrides }) => [
      id,
      { settledNominalDates: readSettledNominalDates(db, id), overrides },
    ]),
  );
  const archivedCategoryIds = new Set(
    listCategories(db, { includeArchived: true })
      .filter(({ archived }) => archived)
      .map(({ id }) => id),
  );
  const plan = planScenarioValidation(modifications, {
    ...data.context,
    range,
    schedules: data.schedules,
    goalAmounts,
    blockingOccurrences,
    archivedCategoryIds,
  });
  // A stored modification whose parameters no longer pass is a problem too (D6).
  return { ...plan, problems: [...invalid, ...plan.problems] };
}

/** The plan the confirmation screen shows, for a draft only; it writes nothing. */
export function previewScenarioValidation(
  db: Reader,
  scenarioId: number,
  today: string,
): ValidationPreview {
  return { scenarioId, plan: planOf(db, scenarioId, today) };
}

/** What a validation wrote: the planned items created, and how many distinct ones it ended or changed. */
export interface ValidationResult {
  name: string;
  createdItemIds: number[];
  endedCount: number;
  changedCount: number;
}

/**
 * Applies the plan computed here, in the transaction of the write, never one received from the
 * browser. Refused as a whole, with every reason, when the plan has problems (D13): any failure
 * rolls back every write.
 */
export function validateScenario(
  db: AppDatabase,
  scenarioId: number,
  today: string,
): ValidationResult {
  return db.transaction((tx) => {
    const { changes, notes, problems } = planOf(tx, scenarioId, today);
    if (problems.length > 0)
      throw new ScenarioValidationError(
        `Scenario ${scenarioId} cannot be validated`,
        messageRef("scenarioCannotBeValidated"),
        problems,
      );

    const createdItemIds: number[] = [];
    // Planned items, not changes: two raises of one salary change one item.
    const endedIds = new Set<number>();
    const changedIds = new Set<number>();
    for (const change of changes) {
      if (change.kind === "end") {
        setPlannedItemEnd(tx, change.plannedItemId, change.endDate);
        endedIds.add(change.plannedItemId);
      } else if (change.kind === "version") {
        addPlannedItemVersion(tx, change.plannedItemId, change.input);
        changedIds.add(change.plannedItemId);
      } else {
        const { id } = createPlannedItem(tx, change.input, { sourceScenarioId: scenarioId });
        createdItemIds.push(id);
        const last = change.lastOccurrenceAmount;
        if (last !== null)
          saveOccurrenceOverride(tx, id, {
            nominalDate: last.nominalDate,
            status: "modified",
            overrideDate: null,
            overrideAmount: last.amount,
          });
      }
    }
    // In the order the modifications apply: on the same line, the last one wins (D-B).
    for (const note of notes) {
      if (note.kind !== "estimateOverride") continue;
      const { accountId, categoryId, monthlyAmount } = note;
      setEstimateOverride(tx, { accountId, categoryId, monthlyAmount });
    }
    // The plan was read for a draft that exists, so the update finds its row.
    const { name } = tx
      .update(scenarios)
      .set({ status: "validated", validatedAt: today })
      .where(eq(scenarios.id, scenarioId))
      .returning({ name: scenarios.name })
      .get()!;
    return {
      name,
      createdItemIds,
      endedCount: endedIds.size,
      changedCount: changedIds.size,
    };
  });
}
