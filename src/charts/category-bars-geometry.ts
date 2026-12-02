/**
 * Geometry of diagram 3 of the comparison (DESIGN.md section 20): one block per simulation, the
 * same rows in each, in one order, on one scale. The 6 categories and "Other" are chosen here, not
 * in the domain, since they only serve the drawing. Scales come from `d3-scale`; there is no
 * rendering, so the layout is tested without a DOM (ADR-012).
 */

import { scaleLinear } from "d3-scale";

import type { CategoryExpenses } from "../domain/simulation-indicators";
import { MAX_SIMULATED_SERIES } from "./trajectory-types";

/** One simulation: its expenses by category, as `expensesByCategory` returns them. */
export interface CategorySimulation {
  id: string;
  /** Its name. */
  label: string;
  expenses: readonly CategoryExpenses[];
}

export interface CategoryRow {
  key: string;
  /** The category of the row, or for "Other" the categories it sums, in the common order. */
  categoryIds: (number | null)[];
  isOther: boolean;
  /** One per simulation, in their order: positive integers in minor units. */
  amounts: number[];
  /** One per simulation: the bar as a percentage of the bar column, one scale for every bar. */
  widths: number[];
}

// Seven rows fit a block on a phone without a scroll (DESIGN.md section 20).
export const SHOWN_CATEGORIES = 6;
// Domain of a scale with nothing but zeros, so that it still has one.
const FLAT_MAX = 1;

const isAmount = (value: number) => Number.isSafeInteger(value) && value >= 0;
const idOrder = (id: number | null) => id ?? Number.POSITIVE_INFINITY;
const rowKey = (id: number | null) => (id === null ? "uncategorized" : `category-${id}`);

function assertSimulations(simulations: readonly CategorySimulation[]): void {
  if (simulations.length < 1 || simulations.length > MAX_SIMULATED_SERIES) {
    throw new RangeError(
      `A comparison draws 1 to ${MAX_SIMULATED_SERIES} simulations, got ${simulations.length}`,
    );
  }
  const ids = new Set<string>();
  for (const entry of simulations) {
    if (ids.has(entry.id)) throw new RangeError(`Two simulations share the id ${entry.id}`);
    ids.add(entry.id);
    const categories = new Set<number | null>();
    for (const { categoryId, amount } of entry.expenses) {
      if (categories.has(categoryId)) {
        throw new RangeError(`Simulation ${entry.id} has the category ${categoryId} twice`);
      }
      categories.add(categoryId);
      if (!isAmount(amount)) {
        throw new RangeError(
          `Simulation ${entry.id}: expenses are positive integers in minor units`,
        );
      }
    }
  }
}

/**
 * The rows of every block and of the table. Categories go by the largest amount any simulation
 * spends in them, so a category a draft adds is not hidden in "Other" and the rows line up from
 * block to block; a tie goes by category id, uncategorized last, as `expensesByCategory`. After 6
 * categories, "Other" sums the rest, unless the rest is a single category, which keeps its name.
 */
export function buildCategoryRows(simulations: readonly CategorySimulation[]): CategoryRow[] {
  assertSimulations(simulations);
  const amountsOf = simulations.map(
    (entry) => new Map(entry.expenses.map((row) => [row.categoryId, row.amount])),
  );
  const largest = new Map<number | null, number>();
  for (const amounts of amountsOf) {
    for (const [id, amount] of amounts) largest.set(id, Math.max(largest.get(id) ?? 0, amount));
  }
  const order = [...largest]
    .sort(([a, x], [b, y]) => y - x || idOrder(a) - idOrder(b))
    .map(([id]) => id);

  const named = order.length > SHOWN_CATEGORIES + 1 ? order.slice(0, SHOWN_CATEGORIES) : order;
  const sum = (ids: readonly (number | null)[]) =>
    amountsOf.map((amounts) =>
      ids.reduce<number>((total, id) => total + (amounts.get(id) ?? 0), 0),
    );
  const rows = named.map((id) => ({
    key: rowKey(id),
    categoryIds: [id],
    isOther: false,
    amounts: sum([id]),
  }));
  const rest = order.slice(named.length);
  if (rest.length > 0)
    rows.push({ key: "other", categoryIds: rest, isOther: true, amounts: sum(rest) });

  const max = Math.max(FLAT_MAX, ...rows.flatMap((row) => row.amounts));
  const scale = scaleLinear().domain([0, max]).range([0, 100]);
  // A tenth of a percent is finer than a pixel of the widest bar column.
  const width = (amount: number) => Math.round(scale(amount) * 10) / 10;
  return rows.map((row) => ({ ...row, widths: row.amounts.map(width) }));
}
