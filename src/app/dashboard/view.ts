import type { CategoryColor } from "../../domain/category";
import type { OutflowRow, RecentTransaction } from "../../domain/month-figures";

export interface BarSegment {
  /** Percentages of the bar, as SVG lengths. */
  x: string;
  width: string;
  colorKey: CategoryColor;
}

/** One segment per row, from the amounts: the written shares are rounded and can be 0. */
export function barSegments(rows: readonly OutflowRow[]): BarSegment[] {
  const total = rows.reduce((sum, row) => sum + row.amount, 0);
  let before = 0;
  return rows.map((row) => {
    const segment = {
      x: percentOf(before, total),
      width: percentOf(row.amount, total),
      colorKey: row.kind === "category" ? row.colorKey : ("neutral" as const),
    };
    before += row.amount;
    return segment;
  });
}

const percentOf = (part: number, total: number) => `${Number(((part * 100) / total).toFixed(3))}%`;

/** The rule of the to-categorize queue: a transfer has no category without waiting for one. */
export function isToCategorize({
  category,
  isTransfer,
}: Pick<RecentTransaction, "category" | "isTransfer">): boolean {
  return category === null && !isTransfer;
}
