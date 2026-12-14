import { Amount } from "../components/amount";
import { assertBarData, type BarChartData } from "./bar-chart-types";

export interface BarTableText {
  /** Names the table and its scroll region. */
  caption: string;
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
 * sign says income or expense (DESIGN.md section 20). It scrolls inside its own region.
 */
export function BarTable({ firstMonthNote, text, ...data }: BarTableProps) {
  assertBarData(data);
  const { months, simulations } = data;
  return (
    <div role="region" aria-label={text.caption} tabIndex={0} className="relative overflow-x-auto">
      <table className="w-full border-collapse text-left">
        <caption className="sr-only">{text.caption}</caption>
        <colgroup />
        {simulations.map((entry) => (
          <colgroup key={entry.id} span={2} />
        ))}
        <thead>
          <tr>
            <th scope="col" rowSpan={2} className="py-2 pr-4 align-bottom">
              {text.month}
            </th>
            {simulations.map((entry) => (
              <th key={entry.id} scope="colgroup" colSpan={2} className="pt-2 pl-4 text-right">
                {entry.label}
              </th>
            ))}
          </tr>
          <tr className="border-b border-border-control">
            {simulations.flatMap((entry) => [
              <th
                key={`${entry.id}-income`}
                scope="col"
                className="py-2 pl-4 text-right font-regular text-text-muted"
              >
                {text.income}
              </th>,
              <th
                key={`${entry.id}-expenses`}
                scope="col"
                className="py-2 pl-4 text-right font-regular text-text-muted"
              >
                {text.expenses}
              </th>,
            ])}
          </tr>
        </thead>
        <tbody>
          {months.map((month, index) => (
            <tr key={month.key} className="border-b border-divider">
              <th scope="row" className="py-2 pr-4 font-medium whitespace-nowrap">
                <time dateTime={month.key}>{month.label}</time>
                {index === 0 && firstMonthNote !== undefined ? (
                  <span className="font-regular text-text-muted"> {firstMonthNote}</span>
                ) : null}
              </th>
              {simulations.flatMap((entry) => [
                <td
                  key={`${entry.id}-income`}
                  className="py-2 pl-4 text-right whitespace-nowrap tabular-nums"
                >
                  <Amount>{entry.incomeLabels[index]}</Amount>
                </td>,
                <td
                  key={`${entry.id}-expenses`}
                  className="py-2 pl-4 text-right whitespace-nowrap tabular-nums"
                >
                  <Amount>{entry.expenseLabels[index]}</Amount>
                </td>,
              ])}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
