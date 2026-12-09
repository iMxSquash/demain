// The plan of the validation of a scenario (DOMAIN, Comparison and diagrams, Validation, D13): the
// planned item changes and the notes its modifications become, and the problems that refuse it as
// a whole. It writes nothing: the ledger applies the plan. Pure: "today" and the data are arguments.

import { z } from "zod";

import { addDays } from "./calendar-date";
import { loanSchedule } from "./loan";
import {
  applyFlowModifications,
  BASIS_POINTS,
  monthlyOnDay,
  SUBSCRIPTION_REPETITIONS,
  subscriptionDestination,
  type CategoryBudgetChange,
  type ChildModification,
  type IncomeChange,
  type Loan,
  type Modification,
  type ModificationContext,
  type ModificationProblem,
  type ModificationProblemReason,
  type SavingsGoal,
  type SubscriptionChange,
} from "./modification";
import { divideRound } from "./money";
import type { PlannedSchedule } from "./occurrences";
import {
  isOneOff,
  latestBlockingNominalDate,
  versionInEffectAt,
  type BlockingOccurrences,
  type PlannedItemInput,
  type PlannedItemVersionInput,
} from "./planned-item";
import { nominalDates } from "./recurrence";
import type { GoalOutcome } from "./simulation";

export type PlannedItemChange =
  | {
      kind: "create";
      modificationId: number;
      input: PlannedItemInput;
      /** The override of the last occurrence, signed, when it differs from the regular amount. */
      lastOccurrenceAmount: { nominalDate: string; amount: number } | null;
    }
  | { kind: "end"; modificationId: number; plannedItemId: number; endDate: string }
  | {
      kind: "version";
      modificationId: number;
      plannedItemId: number;
      input: PlannedItemVersionInput;
    };

export type ValidationNote =
  | { kind: "interestNotConverted"; modificationId: number }
  | {
      kind: "estimateOverride";
      modificationId: number;
      accountId: number;
      categoryId: number | null;
      monthlyAmount: number;
      /**
       * YYYY-MM, shown only: the shared override has no date, so it applies from the validation
       * on (owner, 27 Nov 2026, #231).
       */
      startMonth: string;
    };

export interface ValidationPlan {
  changes: PlannedItemChange[];
  notes: ValidationNote[];
  /** Not empty: the plan is not to be applied, the ledger refuses it as a whole. */
  problems: ModificationProblem[];
}

const currency = z.string().regex(/^[A-Z]{3}$/);

/**
 * What a validation ended, changed and noted, with the names, dates and amounts of that moment: the
 * page of the validated scenario shows it as "Also changed" without reading the data again (#295).
 * Stored as JSON on the scenario, checked against this schema on write and on read, like the
 * parameters of a modification (D6). Amounts are signed integers in minor units.
 */
export const validationRecordSchema = z.array(
  z.discriminatedUnion("kind", [
    z.strictObject({ kind: z.literal("ended"), plannedItem: z.string(), endDate: z.iso.date() }),
    z.strictObject({
      kind: z.literal("changed"),
      plannedItem: z.string(),
      effectiveFrom: z.iso.date(),
      amount: z.int(),
      currency,
    }),
    z.strictObject({
      kind: z.literal("estimateOverride"),
      account: z.string(),
      /** Null: the uncategorized line of the account. */
      category: z.string().nullable(),
      monthlyAmount: z.int().min(0),
      currency,
    }),
    z.strictObject({ kind: z.literal("interestNotConverted"), account: z.string() }),
  ]),
);

export type ValidationRecord = z.infer<typeof validationRecordSchema>;

export interface ValidationContext extends ModificationContext {
  schedules: ReadonlyMap<number, PlannedSchedule>;
  /** Monthly amount of each savings goal, from the GoalOutcomes of the evaluation. */
  goalAmounts: ReadonlyMap<number, { monthlyAmount: number; status: GoalOutcome["status"] }>;
  /** The settled and overridden occurrences of each item, as the planned item writes read them. */
  blockingOccurrences: ReadonlyMap<number, BlockingOccurrences>;
  /** Stage A reads every category, archived ones included: an estimate override accepts them. */
  archivedCategoryIds: ReadonlySet<number>;
}

interface Planned {
  changes: PlannedItemChange[];
  notes: ValidationNote[];
}

/** Why a modification cannot be planned, with the date its reason names. */
type Refusal = ModificationProblemReason | { reason: ModificationProblemReason; date: string };

type Planner<M extends ChildModification> = (
  modification: M,
  context: ValidationContext,
) => Planned | Refusal;

const NOTHING: Planned = { changes: [], notes: [] };

function created(
  modificationId: number,
  input: Omit<PlannedItemInput, "businessDayRule" | "amountMode">,
  lastOccurrenceAmount: { nominalDate: string; amount: number } | null = null,
): PlannedItemChange {
  return {
    kind: "create",
    modificationId,
    input: { ...input, businessDayRule: "none", amountMode: "fixed" },
    lastOccurrenceAmount,
  };
}

/** The schedule of a target item, or why there is none: its reference was checked in stage A. */
function scheduleOf(
  plannedItemId: number,
  { schedules }: ValidationContext,
): PlannedSchedule | ModificationProblemReason {
  return schedules.get(plannedItemId) ?? "plannedItemMissing";
}

function endsBefore({ endDate }: PlannedSchedule, date: string): boolean {
  return endDate !== null && endDate < date;
}

// The write keeps a settled or overridden occurrence as it is: a change from `date` that would end
// or rewrite one is refused, and the first date it could take effect is the day after the last one.
function changedOccurrenceFrom(
  plannedItemId: number,
  date: string,
  { blockingOccurrences }: ValidationContext,
): Refusal | null {
  const blocking = blockingOccurrences.get(plannedItemId);
  const latest = blocking === undefined ? null : latestBlockingNominalDate(blocking);
  if (latest === null || latest < date) return null;
  return { reason: "plannedItemChangedOccurrence", date: addDays(latest, 1) };
}

/**
 * The end the day before `date`, unless the item already ends before it (owner, 27 Nov 2026, #231)
 * or is a one-off before it (owner, 8 Dec 2026, #275).
 */
function endBefore(
  modificationId: number,
  plannedItemId: number,
  schedule: PlannedSchedule,
  date: string,
  context: ValidationContext,
): PlannedItemChange[] | Refusal {
  if (endsBefore(schedule, date)) return [];
  if (isOneOff(schedule.versions)) return schedule.startDate < date ? [] : "plannedItemOneOff";
  if (date <= schedule.startDate) return "dateBeforeItemStart";
  const blocked = changedOccurrenceFrom(plannedItemId, date, context);
  if (blocked !== null) return blocked;
  return [{ kind: "end", modificationId, plannedItemId, endDate: addDays(date, -1) }];
}

function planSubscriptionChange(
  { id, label, parameters }: SubscriptionChange,
  context: ValidationContext,
): Planned | Refusal {
  const { target, mode, amount, startDate } = parameters;
  const destination = subscriptionDestination(target, context);
  if (typeof destination === "string") return destination;
  const changes: PlannedItemChange[] = [];
  if (target.kind === "existing") {
    const schedule = scheduleOf(target.plannedItemId, context);
    if (typeof schedule === "string") return schedule;
    const ended = endBefore(id, target.plannedItemId, schedule, startDate, context);
    if (!Array.isArray(ended)) return ended;
    changes.push(...ended);
  }
  if (mode !== "none" && amount !== undefined) {
    changes.push(
      created(id, {
        name: label,
        kind: "expense",
        ...destination,
        startDate,
        endDate: null,
        repetition: SUBSCRIPTION_REPETITIONS[mode](startDate),
        amount: -amount,
      }),
    );
  }
  return { changes, notes: [] };
}

// The payments repeat on the day of the date received, which a shorter month clamps: the first
// payment of a loan received on the 31st can fall on the 28th.
function planLoan({ id, label, parameters }: Loan): Planned {
  const {
    principal,
    months,
    annualRateBp,
    receivedOn,
    paymentAccountId,
    principalAccountId,
    categoryId,
  } = parameters;
  // A payment of zero moves nothing, as in stage A.
  const payments = loanSchedule(principal, months, annualRateBp, receivedOn).filter(
    ({ amount }) => amount > 0,
  );
  const first = payments[0];
  const last = payments.at(-1);
  const changes: PlannedItemChange[] = [];
  if (first !== undefined && last !== undefined) {
    changes.push(
      created(
        id,
        {
          name: label,
          kind: "expense",
          accountId: paymentAccountId,
          categoryId,
          startDate: first.date,
          endDate: last.date,
          repetition: monthlyOnDay(receivedOn),
          amount: -first.amount,
        },
        last.amount === first.amount ? null : { nominalDate: last.date, amount: -last.amount },
      ),
    );
  }
  if (principalAccountId !== null) {
    // The principal received is not an income of a category (D10).
    changes.push(
      created(id, {
        name: label,
        kind: "income",
        accountId: principalAccountId,
        categoryId: null,
        startDate: receivedOn,
        endDate: null,
        repetition: null,
        amount: principal,
      }),
    );
  }
  return { changes, notes: [] };
}

function planIncomeChange(
  { id, label, parameters }: IncomeChange,
  context: ValidationContext,
): Planned | Refusal {
  const { target, change, effectiveDate } = parameters;
  if (target.kind === "new") {
    // Stage A refuses an end on a new income.
    if (change.kind === "end") return "parametersInvalid";
    const { accountId, categoryId } = target;
    const input = {
      name: label,
      kind: "income",
      accountId,
      categoryId,
      startDate: effectiveDate,
      endDate: null,
      repetition: monthlyOnDay(effectiveDate),
      amount: change.amount,
    } as const;
    return { changes: [created(id, input)], notes: [] };
  }
  const { plannedItemId } = target;
  const schedule = scheduleOf(plannedItemId, context);
  if (typeof schedule === "string") return schedule;
  if (change.kind === "end") {
    const ended = endBefore(id, plannedItemId, schedule, effectiveDate, context);
    return Array.isArray(ended) ? { changes: ended, notes: [] } : ended;
  }
  // A raise on an item already over would revive it (owner, 27 Nov 2026, #231).
  if (endsBefore(schedule, effectiveDate)) return "plannedItemEnded";
  if (effectiveDate < schedule.startDate) return "dateBeforeItemStart";
  const blocked = changedOccurrenceFrom(plannedItemId, effectiveDate, context);
  if (blocked !== null) return blocked;
  const inEffect = versionInEffectAt(schedule.versions, effectiveDate);
  const input: PlannedItemVersionInput = {
    effectiveFrom: effectiveDate,
    repetition: inEffect.repetition,
    businessDayRule: inEffect.businessDayRule,
    amount: change.amount,
    amountMode: "fixed",
  };
  return { changes: [{ kind: "version", modificationId: id, plannedItemId, input }], notes: [] };
}

/** The monthly amount of a goal, null when it moves nothing, or the reason it cannot apply (D8). */
function goalMonthlyAmount(
  { id, parameters: { mode } }: SavingsGoal,
  { goalAmounts }: ValidationContext,
): number | null | ModificationProblemReason {
  if (mode.kind === "monthly") return mode.amount;
  const outcome = goalAmounts.get(id);
  // A goal the evaluation did not resolve is unreachable, as in `evaluateScenario`.
  if (outcome === undefined || outcome.status === "unreachable") return "goalUnreachable";
  return outcome.status === "alreadyReached" ? null : outcome.monthlyAmount;
}

// In target mode, the transfers run up to the last monthly date on or before the target date: the
// same dates the simulation gives the goal.
function planSavingsGoal(
  goal: SavingsGoal,
  context: ValidationContext,
): Planned | ModificationProblemReason {
  const amount = goalMonthlyAmount(goal, context);
  if (typeof amount === "string") return amount;
  if (amount === null) return NOTHING;
  const { sourceAccountId, savingsAccountId, firstTransferDate, mode } = goal.parameters;
  const repetition = monthlyOnDay(firstTransferDate);
  const endDate =
    mode.kind === "monthly"
      ? mode.endDate
      : (nominalDates(repetition, firstTransferDate, {
          from: firstTransferDate,
          to: mode.targetDate,
        }).at(-1) ?? null);
  const input = {
    name: goal.label,
    kind: "transfer",
    accountId: sourceAccountId,
    destinationAccountId: savingsAccountId,
    categoryId: null,
    startDate: firstTransferDate,
    endDate,
    repetition,
    amount: -amount,
  } as const;
  return { changes: [created(goal.id, input)], notes: [] };
}

// A percentage scales the current monthly estimate of the line with one rounding (D4 rule 5). A
// line without estimate starts from 0, as in stage A.
function planCategoryBudgetChange(
  { id, parameters }: CategoryBudgetChange,
  { estimates }: ValidationContext,
): Planned | ModificationProblemReason {
  const { accountId, categoryId, startMonth, change } = parameters;
  let monthlyAmount: number;
  if (change.kind === "amount") {
    monthlyAmount = change.monthlyAmount;
  } else {
    const line = estimates.lines.find(
      (candidate) => candidate.accountId === accountId && candidate.categoryId === categoryId,
    );
    const product = (line?.monthlySpending ?? 0) * (BASIS_POINTS + change.basisPoints);
    // Reported, never thrown, like the stacked percentages of stage A.
    if (!Number.isSafeInteger(product)) return "parametersInvalid";
    monthlyAmount = divideRound(product, BASIS_POINTS);
  }
  const note: ValidationNote = {
    kind: "estimateOverride",
    modificationId: id,
    accountId,
    categoryId,
    monthlyAmount,
    startMonth,
  };
  return { changes: [], notes: [note] };
}

/** Why the write would refuse a planned item the modification creates (owner, 8 Dec 2026, #275). */
function creationProblem(
  changes: readonly PlannedItemChange[],
  { accounts, archivedCategoryIds }: ValidationContext,
): ModificationProblemReason | null {
  const currencyOf = (id: number) => accounts.find((account) => account.id === id)?.currency;
  for (const change of changes) {
    if (change.kind !== "create") continue;
    const { accountId, destinationAccountId, categoryId } = change.input;
    if (categoryId != null && archivedCategoryIds.has(categoryId)) return "categoryArchived";
    if (destinationAccountId != null && currencyOf(destinationAccountId) !== currencyOf(accountId))
      return "transferCrossCurrency";
  }
  return null;
}

/** One entry per type of the union, as in stage A. A life event is expanded before. */
const PLANNERS: { [M in ChildModification as M["type"]]: Planner<M> } = {
  subscription_change: planSubscriptionChange,
  one_off_purchase: ({ id, label, parameters }) => ({
    changes: [
      created(id, {
        name: label,
        kind: "expense",
        accountId: parameters.accountId,
        categoryId: parameters.categoryId,
        startDate: parameters.date,
        endDate: null,
        repetition: null,
        amount: -parameters.amount,
      }),
    ],
    notes: [],
  }),
  loan: planLoan,
  income_change: planIncomeChange,
  savings_goal: planSavingsGoal,
  interest_projection: ({ id }) => ({
    changes: [],
    notes: [{ kind: "interestNotConverted", modificationId: id }],
  }),
  category_budget_change: planCategoryBudgetChange,
};

/** The plan of one modification, or why it cannot apply, the refusals of its creations included. */
function planOne(modification: ChildModification, context: ValidationContext): Planned | Refusal {
  // The mapped table pairs each type with the planner of that type.
  const planner = PLANNERS[modification.type] as Planner<ChildModification>;
  const planned = planner(modification, context);
  if (typeof planned === "string" || "reason" in planned) return planned;
  return creationProblem(planned.changes, context) ?? planned;
}

/**
 * The changes and notes of each valid modification, in the order they apply (D5): by position,
 * then id, a life event replaced by its children. The invalid modifications are those stage A
 * reports (D6), then those that cannot be planned, an unreachable goal among them (D8).
 */
export function planScenarioValidation(
  modifications: readonly Modification[],
  context: ValidationContext,
): ValidationPlan {
  const stageA = applyFlowModifications(
    { items: [...context.items], flows: [] },
    modifications,
    context,
  );
  const plan: ValidationPlan = { changes: [], notes: [], problems: [...stageA.problems] };
  // Each end planned is seen by the modifications after it, as stage A sees the occurrences an
  // earlier change removed: ending an item again later would bring them back.
  const schedules = new Map(context.schedules);
  for (const modification of stageA.applied) {
    const planned = planOne(modification, { ...context, schedules });
    if (typeof planned === "string" || "reason" in planned) {
      const refusal = typeof planned === "string" ? { reason: planned } : planned;
      plan.problems.push({ modificationId: modification.id, ...refusal });
      continue;
    }
    for (const change of planned.changes) {
      if (change.kind !== "end") continue;
      const schedule = schedules.get(change.plannedItemId);
      if (schedule !== undefined)
        schedules.set(change.plannedItemId, { ...schedule, endDate: change.endDate });
    }
    plan.changes.push(...planned.changes);
    plan.notes.push(...planned.notes);
  }
  return plan;
}
