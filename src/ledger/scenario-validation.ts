// The validation of a scenario (DOMAIN, Comparison and diagrams, Validation, D13): its plan,
// previewed or applied in one database transaction. Applying it only creates or changes planned
// items and estimate overrides, never transactions (DOMAIN, invariant 7).

import { eq } from "drizzle-orm";

import { horizonRange } from "../domain/horizon";
import { loanSchedule } from "../domain/loan";
import { messageRef } from "../domain/message";
import type { Modification } from "../domain/modification";
import { planScenarioValidation, type ValidationPlan } from "../domain/scenario-validation";
import { evaluateScenario } from "../domain/simulation";
import type { AppDatabase } from "../storage/database";
import { scenarios } from "../storage/schema";
import {
  addPlannedItemVersion,
  createPlannedItem,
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

/** How far an open-ended modification is evaluated. */
const OPEN_ENDED_MONTHS = 24;

/** The last date a modification needs: the last payment of a loan, the target date of a goal. */
function lastDateNeeded(modification: Modification): string | null {
  if (modification.type === "loan") {
    const { principal, months, annualRateBp, receivedOn } = modification.parameters;
    return loanSchedule(principal, months, annualRateBp, receivedOn).at(-1)?.date ?? null;
  }
  if (modification.type === "savings_goal" && modification.parameters.mode.kind === "target")
    return modification.parameters.mode.targetDate;
  return null;
}

// Both the occurrences read and the range end on the latest date needed, so that the search of a
// goal sees every planned occurrence and estimate up to its target date.
function evaluationEnd(modifications: readonly Modification[], today: string): string {
  return modifications
    .flatMap((modification) =>
      modification.type === "life_event" ? modification.children : [modification],
    )
    .map(lastDateNeeded)
    .reduce<string>(
      (latest, date) => (date !== null && date > latest ? date : latest),
      horizonRange({ kind: "months", months: OPEN_ENDED_MONTHS }, today).to,
    );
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
  const range = { from: today, to: evaluationEnd(modifications, today) };
  const data = loadSimulationData(db, today, range.to);
  const { goals } = evaluateScenario({ ...data.input, range }, modifications);
  const goalAmounts = new Map(goals.map((goal) => [goal.modificationId, goal]));
  const plan = planScenarioValidation(modifications, {
    ...data.context,
    range,
    schedules: data.schedules,
    goalAmounts,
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

/**
 * Applies the plan computed here, in the transaction of the write, never one received from the
 * browser. Refused as a whole, with every reason, when the plan has problems (D13): any failure
 * rolls back every write.
 */
export function validateScenario(
  db: AppDatabase,
  scenarioId: number,
  today: string,
): { createdItemIds: number[] } {
  return db.transaction((tx) => {
    const { changes, notes, problems } = planOf(tx, scenarioId, today);
    if (problems.length > 0)
      throw new ScenarioValidationError(
        `Scenario ${scenarioId} cannot be validated`,
        messageRef("scenarioCannotBeValidated"),
        problems,
      );

    const createdItemIds: number[] = [];
    for (const change of changes) {
      if (change.kind === "end") {
        setPlannedItemEnd(tx, change.plannedItemId, change.endDate);
      } else if (change.kind === "version") {
        addPlannedItemVersion(tx, change.plannedItemId, change.input);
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
    tx.update(scenarios)
      .set({ status: "validated", validatedAt: today })
      .where(eq(scenarios.id, scenarioId))
      .run();
    return { createdItemIds };
  });
}
