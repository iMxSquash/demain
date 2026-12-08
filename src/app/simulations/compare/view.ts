// What the comparison page draws, from a `Comparison` and the real months of the real chart
// (DESIGN.md section 20). Pure: the words and the formats are arguments.

import type { BarChartData } from "../../../charts/bar-chart-types";
import type { CategorySimulation } from "../../../charts/category-bars-geometry";
import type { SimulationData, TrajectoryMonth } from "../../../charts/trajectory-types";
import type { GoalOutcome } from "../../../domain/simulation";
import type { ComparedSimulation, Comparison } from "../../../domain/simulation-comparison";
import type { MonthlySynthesis } from "../../../domain/synthesis";
import type { CompareFormValues } from "./query";

export const REFERENCE_ID = "reference";
/** The card of diagram 2: a link of the selector brings the reader back to it without JavaScript. */
export const INCOME_EXPENSES_ID = "compare-income-expenses";

/** The id of a simulation in the charts and the tables: the scenario id, or the reference. */
export function simulationKey({ scenarioId }: Pick<ComparedSimulation, "scenarioId">): string {
  return scenarioId === null ? REFERENCE_ID : String(scenarioId);
}

/**
 * Diagram 1 for one kind of account: the real month ends before today, shared and drawn once,
 * then every simulation from today's month (D12, "Shared real history"). The real months run
 * without a gap up to the last complete month, and `monthEnds` starts with today's month.
 */
export function comparisonChartData(
  realMonths: readonly Pick<MonthlySynthesis, "month" | "totalByKind">[],
  comparison: Comparison,
  kind: "checking" | "savings",
  format: {
    reference: string;
    month: (key: string) => TrajectoryMonth;
    money: (minorUnits: number) => string;
  },
): SimulationData {
  const realValues = realMonths.map((month) => month.totalByKind[kind]);
  const simulatedMonths = comparison.simulations[0]?.indicators.monthEnds ?? [];
  return {
    months: [...realMonths, ...simulatedMonths].map(({ month }) => format.month(month)),
    todayIndex: realMonths.length,
    real: { values: realValues, valueLabels: realValues.map(format.money) },
    simulations: comparison.simulations.map((simulation) => {
      const values = simulation.indicators.monthEnds.map((monthEnd) => monthEnd[kind]);
      return {
        id: simulationKey(simulation),
        label: simulation.name ?? format.reference,
        values,
        valueLabels: values.map(format.money),
      };
    }),
  };
}

/**
 * Diagram 2: income and expenses of every simulation from today's month, signed as the reader
 * sees them; zero stays unsigned.
 */
export function incomeExpenseChartData(
  comparison: {
    simulations: readonly Pick<ComparedSimulation, "scenarioId" | "name" | "incomeAndExpenses">[];
  },
  format: {
    reference: string;
    month: (key: string) => TrajectoryMonth;
    money: (minorUnits: number) => string;
  },
): BarChartData {
  const signed = (amount: number, sign: 1 | -1) =>
    amount === 0
      ? format.money(0)
      : sign === 1
        ? `+${format.money(amount)}`
        : format.money(-amount);
  const months = comparison.simulations[0]?.incomeAndExpenses ?? [];
  return {
    months: months.map(({ month }) => format.month(month)),
    simulations: comparison.simulations.map((simulation) => {
      const income = simulation.incomeAndExpenses.map((month) => month.income);
      const expenses = simulation.incomeAndExpenses.map((month) => month.expenses);
      return {
        id: simulationKey(simulation),
        label: simulation.name ?? format.reference,
        income,
        expenses,
        incomeLabels: income.map((amount) => signed(amount, 1)),
        expenseLabels: expenses.map((amount) => signed(amount, -1)),
      };
    }),
  };
}

/** Diagram 3: the expenses by category of every simulation, one block each. */
export function categorySimulations(
  comparison: {
    simulations: readonly Pick<ComparedSimulation, "scenarioId" | "name" | "categoryExpenses">[];
  },
  reference: string,
): CategorySimulation[] {
  return comparison.simulations.map((simulation) => ({
    id: simulationKey(simulation),
    label: simulation.name ?? reference,
    expenses: simulation.categoryExpenses,
  }));
}

/** The simulation diagram 2 shows alone (`bars`); any value that is not compared shows them all. */
export function shownBars(
  value: string | string[] | undefined,
  simulations: readonly Pick<ComparedSimulation, "scenarioId">[],
): string | undefined {
  const first = Array.isArray(value) ? value[0] : value;
  return simulations.some((simulation) => simulationKey(simulation) === first) ? first : undefined;
}

/** The comparison as the form sent it, with the simulation diagram 2 shows. */
export function barsHref(form: CompareFormValues, bars: string | undefined): string {
  const params = new URLSearchParams(form.scenarioIds.map((id) => ["s", String(id)]));
  params.set("h", form.h);
  if (form.end !== "") params.set("end", form.end);
  if (form.at !== "") params.set("at", form.at);
  if (bars !== undefined) params.set("bars", bars);
  return `/simulations/compare?${params.toString()}#${INCOME_EXPENSES_ID}`;
}

/** The total cost in words (D10): the reference, or more, less or the same as it. */
export type CostWords = { kind: "reference" } | { kind: "more" | "less" | "same"; amount: number };

export function costWords({ scenarioId, totalCost }: ComparedSimulation): CostWords {
  if (scenarioId === null) return { kind: "reference" };
  if (totalCost === 0) return { kind: "same", amount: 0 };
  return { kind: totalCost > 0 ? "more" : "less", amount: Math.abs(totalCost) };
}

/**
 * What the savings goals of a simulation left in their source accounts (D8), one line per
 * account: each amount is in the currency of its account, so accounts are never summed together.
 */
export function unplacedByAccount(
  goals: readonly Pick<GoalOutcome, "modificationId" | "unplacedTotal">[],
  goalSources: readonly { id: number; sourceAccountId: number }[],
): { accountId: number; amount: number }[] {
  const sourceOf = new Map(goalSources.map(({ id, sourceAccountId }) => [id, sourceAccountId]));
  const byAccount = new Map<number, number>();
  for (const { modificationId, unplacedTotal } of goals) {
    const accountId = sourceOf.get(modificationId);
    if (accountId === undefined || unplacedTotal === 0) continue;
    byAccount.set(accountId, (byAccount.get(accountId) ?? 0) + unplacedTotal);
  }
  return [...byAccount].map(([accountId, amount]) => ({ accountId, amount }));
}

/** The source account of each savings goal of a scenario, read from its stored parameters. */
export function goalSources(
  modifications: readonly { id: number; type: string; parameters: unknown }[],
): { id: number; sourceAccountId: number }[] {
  return modifications.flatMap(({ id, type, parameters }) => {
    if (type !== "savings_goal" || typeof parameters !== "object" || parameters === null) return [];
    const { sourceAccountId } = parameters as { sourceAccountId?: unknown };
    return typeof sourceAccountId === "number" ? [{ id, sourceAccountId }] : [];
  });
}
