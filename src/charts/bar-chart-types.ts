/**
 * Data and words of diagram 2 of the comparison (DESIGN.md section 20), shared by the bar chart
 * (a client component) and its table (rendered on the server).
 */

import { fillTemplate, MAX_SIMULATED_SERIES, type TrajectoryMonth } from "./trajectory-types";

/** One simulation: income and expenses of each month, in minor units, both positive. */
export interface BarSimulation {
  id: string;
  /** Its name. */
  label: string;
  income: number[];
  expenses: number[];
  /** Signed as the reader sees them: "+€2,450.00". */
  incomeLabels: string[];
  /** Signed as the reader sees them: "-€2,312.97". */
  expenseLabels: string[];
}

export interface BarChartData {
  /** Today's month, then every month to the end of the range. */
  months: TrajectoryMonth[];
  /** 1 to 4 simulations: the constant pace first, then the drafts in the order of the URL. */
  simulations: BarSimulation[];
}

/**
 * In grouped mode a simulation is told apart by the pattern of its position (proposed), as the
 * line styles of diagram 1: never by colour, and never by the 45 degree hatch, which means
 * "expenses" when one simulation is shown.
 */
export const BAR_PATTERNS = ["solid", "striped", "dotted", "hollow"] as const;
export type BarPattern = (typeof BAR_PATTERNS)[number] | "hatched";

export function assertBarData({ months, simulations }: BarChartData): void {
  if (simulations.length < 1 || simulations.length > MAX_SIMULATED_SERIES) {
    throw new RangeError(
      `A comparison draws 1 to ${MAX_SIMULATED_SERIES} simulations, got ${simulations.length}`,
    );
  }
  const ids = new Set<string>();
  for (const entry of simulations) {
    if (ids.has(entry.id)) throw new RangeError(`Two simulations share the id ${entry.id}`);
    ids.add(entry.id);
    const lengths = [entry.income, entry.expenses, entry.incomeLabels, entry.expenseLabels].map(
      (list) => list.length,
    );
    if (lengths.some((length) => length !== months.length)) {
      throw new RangeError(
        `Simulation ${entry.id} needs ${months.length} months of income and expenses, got ${lengths.join(", ")}`,
      );
    }
  }
}

/** Index of the simulation shown alone, or null for every simulation grouped. */
export function shownPosition(data: BarChartData, shownId: string | undefined): number | null {
  if (shownId === undefined) return null;
  const position = data.simulations.findIndex((entry) => entry.id === shownId);
  if (position === -1) throw new RangeError(`The simulation ${shownId} is not compared`);
  return position;
}

export interface BarReadingText {
  /** One simulation of the month, with `{name}`, `{income}` and `{expenses}`. */
  reading: string;
  simulated: string;
}

/**
 * What the reader is told of a month: the simulation shown then the constant pace, or every
 * simulation when they are grouped.
 */
export function readBarMonth(
  data: BarChartData,
  index: number,
  shown: number | null,
  text: BarReadingText,
) {
  const positions =
    shown === null ? data.simulations.map((_, position) => position) : [...new Set([shown, 0])];
  const rows = positions.flatMap((position) => {
    const entry = data.simulations[position];
    return entry === undefined
      ? []
      : [
          {
            label: entry.label,
            value: `${entry.incomeLabels[index] ?? ""} / ${entry.expenseLabels[index] ?? ""}`,
            spoken: fillTemplate(text.reading, {
              name: entry.label,
              income: entry.incomeLabels[index] ?? "",
              expenses: entry.expenseLabels[index] ?? "",
            }),
          },
        ];
  });
  const month = data.months[index]?.label ?? "";
  return {
    month,
    kind: text.simulated,
    rows,
    announcement: `${month}, ${text.simulated}. ${rows.map((row) => row.spoken).join(". ")}.`,
  };
}
