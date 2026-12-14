/**
 * Types and words shared by the trajectory chart (a client component) and its
 * table (rendered on the server). They live outside the client module because
 * a server component cannot call a function exported from one.
 */

import type { MonthKind } from "./trajectory-geometry";

export type TrajectoryTone = "primary" | "secondary";

/** A month: full label for the reading, short label with the year for the axis. */
export interface TrajectoryMonth {
  key: string;
  label: string;
  tickLabel: string;
}

export interface TrajectorySeries {
  id: string;
  label: string;
  /** Series are told apart by this tone and by the name drawn on each line. */
  tone: TrajectoryTone;
  /** Month-end balances in minor units, one per month. */
  values: number[];
  /** The values as the reader sees them, one per month. */
  valueLabels: string[];
}

/** Words for real, today and planned months, shared by the chart and its table. */
export interface TrajectoryKindText {
  real: string;
  realToday: string;
  planned: string;
}

export function kindLabel(kind: MonthKind, text: TrajectoryKindText): string {
  if (kind === "real") return text.real;
  return kind === "today" ? text.realToday : text.planned;
}

/* ---- Comparison of simulations (DESIGN.md section 20, diagram 1) ---- */

/** The line of a simulation is given by its position, never chosen (owner, 29 Nov 2026). */
export const SIMULATION_LINE_STYLES = ["solid", "dashed", "dotted", "dashdot"] as const;
export type SimulationLineStyle = (typeof SIMULATION_LINE_STYLES)[number];

export const SIMULATION_DASHES: Record<SimulationLineStyle, string | undefined> = {
  solid: undefined,
  dashed: "6 5",
  dotted: "0 5",
  dashdot: "8 4 0 4",
};

/** The real month ends before today, shared by every simulation and drawn once. */
export type SharedHistory = Pick<TrajectorySeries, "values" | "valueLabels">;

/** One simulation, from today's month to the last month. Its label is its name. */
export type SimulatedSeries = Omit<TrajectorySeries, "tone">;

export interface SimulationData {
  /** The real months, then today's month and the months after it. */
  months: TrajectoryMonth[];
  /** Index of today's month: the months before it are real, the simulations start on it. */
  todayIndex: number;
  real: SharedHistory;
  /** 1 to 4 simulations: the constant pace first, then the drafts in the order of the URL. */
  simulations: SimulatedSeries[];
}

/** Words for the kind of a month in a comparison, shared by the chart and its table. */
export interface SimulationKindText {
  realShared: string;
  todayShared: string;
  today: string;
  simulated: string;
  /** Row of the reading for a month every simulation shares. */
  everySimulation: string;
  /** Table cell of a shared month, with `{value}`. */
  sharedValue: string;
}

export const MAX_SIMULATED_SERIES = SIMULATION_LINE_STYLES.length;

function assertLabelled(
  name: string,
  values: readonly number[],
  labels: readonly string[],
  length: number,
) {
  if (values.length !== length || labels.length !== length) {
    throw new RangeError(
      `${name} needs ${length} values and labels, got ${values.length} values and ${labels.length} labels`,
    );
  }
}

/** Fails fast on data the comparison chart and its table cannot draw truthfully. */
export function assertSimulationData(data: SimulationData): void {
  const { months, todayIndex, real, simulations } = data;
  if (simulations.length < 1 || simulations.length > MAX_SIMULATED_SERIES) {
    throw new RangeError(
      `A comparison draws 1 to ${MAX_SIMULATED_SERIES} simulated series, got ${simulations.length}`,
    );
  }
  if (!Number.isInteger(todayIndex) || todayIndex < 0 || todayIndex >= months.length) {
    throw new RangeError(`todayIndex ${todayIndex} is not a month of the ${months.length} months`);
  }
  assertLabelled("The real history", real.values, real.valueLabels, todayIndex);
  const ids = new Set<string>();
  for (const entry of simulations) {
    if (ids.has(entry.id)) throw new RangeError(`Two simulations share the id ${entry.id}`);
    ids.add(entry.id);
    assertLabelled(
      `Simulation ${entry.id}`,
      entry.values,
      entry.valueLabels,
      months.length - todayIndex,
    );
  }
}

/**
 * A month every simulation shares: a real month, or today's month when every simulation ends it
 * on the same value (a modification dated before the end of the month can set them apart).
 */
export function isSharedMonth(data: SimulationData, index: number): boolean {
  if (index < data.todayIndex) return true;
  if (index > data.todayIndex) return false;
  const first = data.simulations[0]?.values[0];
  return data.simulations.every((entry) => entry.values[0] === first);
}

export function simulationKindLabel(
  data: SimulationData,
  index: number,
  text: SimulationKindText,
): string {
  if (index < data.todayIndex) return text.realShared;
  if (index === data.todayIndex) return isSharedMonth(data, index) ? text.todayShared : text.today;
  return text.simulated;
}

/** The value label of a month: the real one before today, the simulation's own from today on. */
export function simulationValueLabel(
  data: SimulationData,
  position: number,
  index: number,
): string {
  if (index < data.todayIndex) return data.real.valueLabels[index] ?? "";
  return data.simulations[position]?.valueLabels[index - data.todayIndex] ?? "";
}

export interface SimulationReading {
  month: string;
  kind: string;
  rows: { label: string; value: string }[];
  /** What the polite live region says. */
  announcement: TextPart[];
}

/** The reading of one month: one row for a shared month, else one row per simulation. */
export function readSimulationMonth(
  data: SimulationData,
  index: number,
  text: SimulationKindText,
): SimulationReading {
  const month = data.months[index]?.label ?? "";
  const kind = simulationKindLabel(data, index, text);
  const rows = isSharedMonth(data, index)
    ? [{ label: text.everySimulation, value: simulationValueLabel(data, 0, index) }]
    : data.simulations.map((entry, position) => ({
        label: entry.label,
        value: simulationValueLabel(data, position, index),
      }));
  const values = rows.flatMap((row, position): TextPart[] => [
    `${position === 0 ? "" : ", "}${row.label} `,
    { amount: row.value },
  ]);
  return { month, kind, rows, announcement: [`${month}, ${kind}. `, ...values, "."] };
}

/** A piece of text shown or read out; an amount stays apart, so the view wraps it in `Amount`. */
export type TextPart = string | { amount: string };

/** Like `fillTemplate`, but keeps each value a part of its own, so an amount stays apart. */
export function fillTemplateParts(template: string, values: Record<string, TextPart>): TextPart[] {
  return template
    .split(/\{(\w+)\}/)
    .map((part, position) => (position % 2 === 0 ? part : (values[part] ?? `{${part}}`)))
    .filter((part) => part !== "");
}

/** Puts values into a message read raw from the translation files (`{from} to {to}`). */
export function fillTemplate(template: string, values: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (match, name: string) => values[name] ?? match);
}
