import type { ReactNode } from "react";

import {
  assertSimulationData,
  fillTemplateParts,
  isSharedMonth,
  kindLabel,
  simulationKindLabel,
  simulationValueLabel,
  type SimulationData,
  type SimulationKindText,
  type TrajectoryKindText,
  type TrajectoryMonth,
  type TrajectorySeries,
} from "./trajectory-types";
import { Amount } from "../components/amount";
import { TextParts } from "./text-parts";
import { monthKind } from "./trajectory-geometry";

export interface TrajectoryTableText extends TrajectoryKindText {
  caption: string;
  month: string;
  kind: string;
}

export interface TrajectoryTableProps {
  months: TrajectoryMonth[];
  todayIndex: number;
  series: TrajectorySeries[];
  text: TrajectoryTableText;
}

/** A body row of a month table: the month, then the cells given. */
export function MonthRow({
  month,
  children,
}: {
  month: Pick<TrajectoryMonth, "key" | "label">;
  children: ReactNode;
}) {
  return (
    <tr className="border-b border-divider">
      <th scope="row" className="py-2 pr-4 font-medium">
        <time dateTime={month.key}>{month.label}</time>
      </th>
      {children}
    </tr>
  );
}

/** The amounts of one month, a cell per series. */
export function ValueCells({
  series,
  index,
}: {
  series: readonly Pick<TrajectorySeries, "id" | "valueLabels">[];
  index: number;
}) {
  return series.map((entry) => (
    <td key={entry.id} className="py-2 pl-4 text-right tabular-nums">
      <Amount>{entry.valueLabels[index]}</Amount>
    </td>
  ));
}

/**
 * The data table every chart needs (DOMAIN, "Every chart has an equivalent data
 * table"). It shows exactly the months the chart draws. The caller wraps it in
 * a focusable scroll region, so a phone never scrolls the page sideways.
 */
export function TrajectoryTable({ months, todayIndex, series, text }: TrajectoryTableProps) {
  return (
    <table className="w-full border-collapse text-left">
      <caption className="sr-only">{text.caption}</caption>
      <thead>
        <tr className="border-b border-border-control">
          <th scope="col" className="py-2 pr-4">
            {text.month}
          </th>
          {series.map((entry) => (
            <th key={entry.id} scope="col" className="py-2 pl-4 text-right">
              {entry.label}
            </th>
          ))}
          <th scope="col" className="py-2 pl-4">
            {text.kind}
          </th>
        </tr>
      </thead>
      <tbody>
        {months.map((month, index) => (
          <MonthRow key={month.key} month={month}>
            <ValueCells series={series} index={index} />
            <td className="py-2 pl-4">{kindLabel(monthKind(index, todayIndex), text)}</td>
          </MonthRow>
        ))}
      </tbody>
    </table>
  );
}

export interface SimulationTableText extends SimulationKindText {
  caption: string;
  month: string;
  kind: string;
}

export interface SimulationTableProps extends SimulationData {
  text: SimulationTableText;
}

/**
 * The data table of a comparison chart: every month of the range, whatever the zoom of the
 * chart, one column per simulation. A month every simulation shares is one cell across the
 * simulation columns, so the real months are written once, as the chart draws them once.
 */
export function SimulationTable({ text, ...data }: SimulationTableProps) {
  assertSimulationData(data);
  const { months, simulations } = data;
  return (
    <table className="w-full border-collapse text-left">
      <caption className="sr-only">{text.caption}</caption>
      <thead>
        <tr className="border-b border-border-control">
          <th scope="col" className="py-2 pr-4">
            {text.month}
          </th>
          {simulations.map((entry) => (
            <th key={entry.id} scope="col" className="py-2 pl-4 text-right">
              {entry.label}
            </th>
          ))}
          <th scope="col" className="py-2 pl-4">
            {text.kind}
          </th>
        </tr>
      </thead>
      <tbody>
        {months.map((month, index) => (
          <MonthRow key={month.key} month={month}>
            {isSharedMonth(data, index) ? (
              <td colSpan={simulations.length} className="py-2 pl-4 text-center tabular-nums">
                <TextParts
                  parts={fillTemplateParts(text.sharedValue, {
                    value: { amount: simulationValueLabel(data, 0, index) },
                  })}
                />
              </td>
            ) : (
              simulations.map((entry, position) => (
                <td key={entry.id} className="py-2 pl-4 text-right tabular-nums">
                  <Amount>{simulationValueLabel(data, position, index)}</Amount>
                </td>
              ))
            )}
            <td className="py-2 pl-4">{simulationKindLabel(data, index, text)}</td>
          </MonthRow>
        ))}
      </tbody>
    </table>
  );
}
