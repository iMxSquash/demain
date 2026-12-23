import type { ReactNode } from "react";

import { Amount } from "../components/amount";
import { DataTable } from "../components/data-display";
import { TextParts } from "./text-parts";
import {
  assertSimulationData,
  fillTemplateParts,
  isSharedMonth,
  simulationKindLabel,
  simulationValueLabel,
  type SimulationData,
  type SimulationKindText,
  type TrajectoryMonth,
  type TrajectorySeries,
} from "./trajectory-types";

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

export interface SimulationTableText extends SimulationKindText {
  /** Above the table. It also names its scroll region without a `regionLabel`. */
  caption: string;
  regionLabel?: string;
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
    <DataTable caption={text.caption} regionLabel={text.regionLabel}>
      <thead>
        <tr>
          <th scope="col">{text.month}</th>
          {simulations.map((entry) => (
            <th key={entry.id} scope="col" className="text-right">
              {entry.label}
            </th>
          ))}
          <th scope="col">{text.kind}</th>
        </tr>
      </thead>
      <tbody>
        {months.map((month, index) => (
          <tr key={month.key}>
            <th scope="row">
              <time dateTime={month.key}>{month.label}</time>
            </th>
            {isSharedMonth(data, index) ? (
              <td colSpan={simulations.length} className="text-center tabular-nums">
                <TextParts
                  parts={fillTemplateParts(text.sharedValue, {
                    value: { amount: simulationValueLabel(data, 0, index) },
                  })}
                />
              </td>
            ) : (
              simulations.map((entry, position) => (
                <td key={entry.id} className="text-right tabular-nums">
                  <Amount>{simulationValueLabel(data, position, index)}</Amount>
                </td>
              ))
            )}
            <td>{simulationKindLabel(data, index, text)}</td>
          </tr>
        ))}
      </tbody>
    </DataTable>
  );
}
