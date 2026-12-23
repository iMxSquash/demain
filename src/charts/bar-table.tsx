import { Amount } from "../components/amount";
import { DataTable } from "../components/data-display";
import { assertBarData, type BarChartData } from "./bar-chart-types";

export interface BarTableText {
  /** Above the table. It also names its scroll region without a `regionLabel`. */
  caption: string;
  regionLabel?: string;
  month: string;
  income: string;
  expenses: string;
}

export interface BarTableProps extends BarChartData {
  /** After the first month, which starts today: "from 29 Nov". */
  firstMonthNote?: string;
  text: BarTableText;
}

/**
 * The data table of diagram 2: every month of the range whatever the zoom, and every simulation
 * whichever the chart shows, each a column group of Income and Expenses. Figures stay ink: their
 * sign says income or expense (DESIGN.md section 29).
 */
export function BarTable({ firstMonthNote, text, ...data }: BarTableProps) {
  assertBarData(data);
  const { months, simulations } = data;
  return (
    <DataTable caption={text.caption} regionLabel={text.regionLabel}>
      <colgroup />
      {simulations.map((entry) => (
        <colgroup key={entry.id} span={2} />
      ))}
      <thead>
        <tr>
          <th scope="col" rowSpan={2}>
            {text.month}
          </th>
          {simulations.map((entry) => (
            <th key={entry.id} scope="colgroup" colSpan={2} className="text-right">
              {entry.label}
            </th>
          ))}
        </tr>
        <tr>
          {simulations.flatMap((entry) => [
            <th key={`${entry.id}-income`} scope="col" className="text-right">
              {text.income}
            </th>,
            <th key={`${entry.id}-expenses`} scope="col" className="text-right">
              {text.expenses}
            </th>,
          ])}
        </tr>
      </thead>
      <tbody>
        {months.map((month, index) => (
          <tr key={month.key}>
            <th scope="row">
              <time dateTime={month.key}>{month.label}</time>
              {index === 0 && firstMonthNote !== undefined ? (
                <span className="text-text-muted"> {firstMonthNote}</span>
              ) : null}
            </th>
            {simulations.flatMap((entry) => [
              <td key={`${entry.id}-income`} className="text-right tabular-nums">
                <Amount>{entry.incomeLabels[index]}</Amount>
              </td>,
              <td key={`${entry.id}-expenses`} className="text-right tabular-nums">
                <Amount>{entry.expenseLabels[index]}</Amount>
              </td>,
            ])}
          </tr>
        ))}
      </tbody>
    </DataTable>
  );
}
