import type { MonthEndData } from "./month-end-geometry";
import { MonthRow, ValueCells } from "./trajectory-table";

export interface MonthEndTableText {
  title: string;
  month: string;
  kind: string;
  real: string;
  planned: string;
}

interface MonthEndTableProps {
  data: MonthEndData;
  text: MonthEndTableText;
}

export function monthEndKindLabel(
  index: number,
  todayIndex: number,
  text: Pick<MonthEndTableText, "real" | "planned">,
): string {
  return index <= todayIndex ? text.real : text.planned;
}

/**
 * Equivalent data table of the month-end chart (DESIGN.md section 22). Shows the exact months
 * the plot draws.
 */
export function MonthEndTable({ data, text }: MonthEndTableProps) {
  return (
    <table className="w-full border-collapse text-left">
      <caption className="sr-only">{text.title}</caption>
      <thead>
        <tr className="border-b border-border-control">
          <th scope="col" className="py-2 pr-4">
            {text.month}
          </th>
          <th scope="col" className="py-2 pl-4">
            {text.kind}
          </th>
          {data.series.map((entry) => (
            <th key={entry.id} scope="col" className="py-2 pl-4 text-right">
              {entry.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {data.months.map((month, index) => (
          <MonthRow key={month.key} month={month}>
            <td className="py-2 pl-4">{monthEndKindLabel(index, data.todayIndex, text)}</td>
            <ValueCells series={data.series} index={index} />
          </MonthRow>
        ))}
      </tbody>
    </table>
  );
}
