import { Amount } from "../components/amount";
import { DataTable } from "../components/data-display";
import { ESTIMATE_FRAME_CLASS } from "../components/estimate-block";
import { formatDisplayAmount } from "../domain/money";
import {
  buildCategoryRows,
  type CategoryRow,
  type CategorySimulation,
} from "./category-bars-geometry";
import { LineSample, seriesClass } from "./line-sample";
import { fillTemplate } from "./trajectory-types";

export interface CategoryBarsText {
  /** Name of the null category. */
  uncategorized: string;
  /** Name of the Other row. */
  other: string;
  /** Accessible name of a block, with `{name}`: "{name}, expenses by category, estimate". */
  group: string;
  /** Above the table. It also names its scroll region without a `regionLabel`. */
  caption: string;
  regionLabel?: string;
  /** First column heading of the table. */
  category: string;
}

export interface CategoryBarsProps {
  /** 1 to 4 simulations, the constant pace first. */
  simulations: CategorySimulation[];
  categoryNames: Readonly<Record<number, string>>;
  currency: string;
  locale: string;
  text: CategoryBarsText;
}

// Fully rounded ends (owner, 29 Nov 2026).
const BAR_HEIGHT = 10;

interface LabelledCategoryRow extends CategoryRow {
  label: string;
  /** Grouped category names for the Other row, joined by ", ". */
  otherNames: string | null;
}

function resolveCategoryName(
  id: number | null,
  categoryNames: Readonly<Record<number, string>>,
  uncategorized: string,
): string {
  if (id === null) return uncategorized;
  const name = Object.hasOwn(categoryNames, id) ? categoryNames[id] : undefined;
  if (name === undefined) {
    throw new RangeError(`Category ${id} has no name`);
  }
  return name;
}

/** Shared by the small multiples and the table so both fail fast on an unnamed category. */
function buildLabelledRows(
  simulations: readonly CategorySimulation[],
  categoryNames: Readonly<Record<number, string>>,
  text: Pick<CategoryBarsText, "uncategorized" | "other">,
): LabelledCategoryRow[] {
  return buildCategoryRows(simulations).map((row) => {
    const names = row.categoryIds.map((id) =>
      resolveCategoryName(id, categoryNames, text.uncategorized),
    );
    if (row.isOther) {
      return { ...row, label: text.other, otherNames: names.join(", ") };
    }
    return { ...row, label: names[0] ?? text.uncategorized, otherNames: null };
  });
}

/** Expenses read negative, while zero stays unsigned (avoiding -0). */
function formatExpense(amount: number, currency: string, locale: string): string {
  return formatDisplayAmount(amount === 0 ? 0 : -amount, currency, locale);
}

/**
 * Diagram 3 of the comparison (DESIGN.md sections 20 and 29): small multiples, one dashed
 * block per simulation in the colour of its position, sharing one category order and one bar scale.
 */
export function CategoryBars({
  simulations,
  categoryNames,
  currency,
  locale,
  text,
}: CategoryBarsProps) {
  const rows = buildLabelledRows(simulations, categoryNames, text);
  // Digits are tabular, so the longest label is the widest.
  const widest = rows
    .flatMap((row) => row.amounts.map((amount) => formatExpense(amount, currency, locale)))
    .reduce((a, b) => (b.length > a.length ? b : a), "");

  return (
    <div className="@container">
      <div className="grid grid-cols-1 gap-4 @min-[640px]:grid-cols-2">
        {simulations.map((simulation, simulationIndex) => (
          <div
            key={simulation.id}
            role="group"
            aria-label={fillTemplate(text.group, { name: simulation.label })}
            data-estimate=""
            className={ESTIMATE_FRAME_CLASS}
          >
            <p className="mb-3 flex items-center gap-3">
              <LineSample position={simulationIndex} />
              <span className="min-w-0 wrap-anywhere">{simulation.label}</span>
            </p>
            {/* The rows share the columns of the list, so a short amount never widens a bar track. */}
            <ul className="grid grid-cols-[7.5em_minmax(0,1fr)_auto] gap-2 text-caption">
              {rows.map((row) => (
                <li key={row.key} className="col-span-3 grid grid-cols-subgrid items-center">
                  <span data-category-name="" className="break-words">
                    {row.label}
                  </span>
                  {/* An SVG width, since the content security policy refuses style attributes. */}
                  <svg
                    aria-hidden="true"
                    focusable="false"
                    width="100%"
                    height={BAR_HEIGHT}
                    className={`block ${seriesClass(simulationIndex)}`}
                  >
                    <rect
                      width={`${row.widths[simulationIndex] ?? 0}%`}
                      height={BAR_HEIGHT}
                      rx={BAR_HEIGHT / 2}
                      fill="currentColor"
                    />
                  </svg>
                  {/* The widest amount, hidden in the same cell, gives every block the same
                      amount column and so the same bar track: one scale across blocks. */}
                  <span className="grid justify-items-end whitespace-nowrap tabular-nums">
                    <span className="col-start-1 row-start-1">
                      <Amount>
                        {formatExpense(row.amounts[simulationIndex] ?? 0, currency, locale)}
                      </Amount>
                    </span>
                    <span aria-hidden="true" className="invisible col-start-1 row-start-1">
                      {widest}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * The data table of diagram 3: the same rows as `CategoryBars`, with the grouped category names
 * listed under Other. Figures stay ink (DESIGN.md section 29).
 */
export function CategoryTable({
  simulations,
  categoryNames,
  currency,
  locale,
  text,
}: CategoryBarsProps) {
  const rows = buildLabelledRows(simulations, categoryNames, text);

  return (
    <DataTable caption={text.caption} regionLabel={text.regionLabel}>
      <thead>
        <tr>
          <th scope="col">{text.category}</th>
          {simulations.map((entry) => (
            <th key={entry.id} scope="col" className="text-right">
              {entry.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.key}>
            <th scope="row">
              {row.label}
              {row.otherNames !== null ? (
                <>
                  {/* Read as "Other: Utilities, Telecom" rather than one run of words. */}
                  <span className="sr-only">: </span>
                  <span className="block text-caption whitespace-normal text-text-muted">
                    {row.otherNames}
                  </span>
                </>
              ) : null}
            </th>
            {simulations.map((entry, index) => (
              <td key={entry.id} className="text-right tabular-nums">
                <Amount>{formatExpense(row.amounts[index] ?? 0, currency, locale)}</Amount>
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </DataTable>
  );
}
