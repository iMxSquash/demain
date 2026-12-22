import type { Icon as PhosphorIcon } from "@phosphor-icons/react";
import { Warning } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import type { ReactNode } from "react";

import { buttonClass } from "./button-class";
import { SURFACE_CARD_CLASS } from "./card-class";
import styles from "./data-table.module.css";
import { Icon } from "./icon";

// The wide table, the pill, the count badge and the empty state of DESIGN.md section 25. No hooks and no client code: server and client components can both use it.

// The cells are styled from the table so that a screen writes plain `th` and `td`. Alignment
// stays on the cell (`text-right` for figures): a descendant selector here would win over it.
const TABLE_CLASS = [
  "w-full border-collapse text-left",
  "[&_caption]:pb-3 [&_caption]:text-left [&_caption]:text-caption [&_caption]:text-text-muted",
  "[&_thead_th]:h-10 [&_thead_th]:px-3 [&_thead_th]:align-middle [&_thead_th]:text-caption [&_thead_th]:font-regular [&_thead_th]:whitespace-nowrap [&_thead_th]:text-text-muted",
  "[&_tbody_tr]:border-t [&_tbody_tr]:border-divider [&_tbody_tr]:hover-fine:bg-control-hover",
  "[&_tbody_td]:h-14 [&_tbody_td]:px-3 [&_tbody_td]:whitespace-nowrap",
  "[&_tbody_th]:h-14 [&_tbody_th]:px-3 [&_tbody_th]:font-regular [&_tbody_th]:whitespace-nowrap",
  "[&_tr>:first-child]:pl-0 [&_tr>:last-child]:pr-0",
].join(" ");

interface DataTableProps {
  /** Visible, in 13 px above the table. It also names the scroll region unless `regionLabel` says otherwise. */
  caption: string;
  /** A shorter name for the scroll region, for a caption that reads as a full sentence. */
  regionLabel?: string;
  /** Keeps the caption for assistive technology only, when a heading above already says it. */
  hideCaption?: boolean;
  /**
   * Stacks each row when the table has 560 px or less: the first cell and the one marked
   * `data-cell="figure"` on top, then a label and value line per cell with a `data-label` (its column
   * heading), then `data-cell="actions"`. `display: block` removes the roles of a table, so the page
   * writes `role="row"`, `"columnheader"`, `"rowheader"` and `"cell"` on its rows and cells.
   */
  stacks?: boolean;
  /** The fill of a hovered row runs to rounded ends. */
  roundsRows?: boolean;
  children: ReactNode;
  /** Shown in the card under the table, such as the empty state of a list that keeps a fixed row. */
  after?: ReactNode;
}

/**
 * A table in its card, or straight in the card of a `PageSection`. It scrolls sideways inside its
 * card, so the page never does. The region is focusable and named: keyboard users must reach it.
 */
export function DataTable({
  caption,
  regionLabel = caption,
  hideCaption = false,
  stacks = false,
  roundsRows = false,
  children,
  after,
}: DataTableProps) {
  return (
    <div className={`${SURFACE_CARD_CLASS} ${styles.card} ${stacks ? styles.stackable : ""}`}>
      {/* `relative`: the sr-only text of the cells is absolutely positioned and must be clipped here. */}
      {/* The 4 px on each side leave room for the focus ring of the first and last cells. */}
      <div
        role="region"
        aria-label={regionLabel}
        tabIndex={0}
        className={`relative -mx-1 overflow-x-auto px-1 ${styles.region}`}
      >
        <table
          role={stacks ? "table" : undefined}
          className={`${TABLE_CLASS} ${stacks ? styles.stacks : ""} ${roundsRows ? styles.roundsRows : ""}`}
        >
          <caption className={hideCaption ? "sr-only" : undefined}>{caption}</caption>
          {children}
        </table>
      </div>
      {after}
    </div>
  );
}

const PILL_TONE_CLASS = {
  neutral: "border-border-glass text-text",
  muted: "border-border-glass text-text-muted",
  warning: "border-border-glass text-warning",
  estimate: "border-dashed border-border-control text-text",
} as const;

/**
 * A status tag (DESIGN.md section 25, "Status tags"): always a word, never a button. Cancelled and
 * Archived are `muted`; Overdue is `warning` and always carries its icon, so colour is never alone;
 * Estimate is dashed.
 */
export function Pill({
  tone = "neutral",
  icon = tone === "warning" ? Warning : undefined,
  children,
}: {
  tone?: keyof typeof PILL_TONE_CLASS;
  /** Drawn at 15 px before the word. */
  icon?: PhosphorIcon | undefined;
  children: ReactNode;
}) {
  return (
    <span
      className={`inline-flex h-6.5 items-center gap-1.5 rounded-pill border px-2.5 text-caption whitespace-nowrap ${PILL_TONE_CLASS[tone]}`}
    >
      {icon ? <Icon icon={icon} size={15} /> : null}
      {children}
    </span>
  );
}

/**
 * The to-categorize count. Layout classes only in `className` (for example `ml-auto`).
 * `decorative` hides the digits from assistive technology, for a place that says the count in words.
 */
export function CountBadge({
  count,
  className = "",
  decorative = false,
}: {
  count: number;
  className?: string;
  decorative?: boolean;
}) {
  return (
    <span
      aria-hidden={decorative ? true : undefined}
      className={`inline-grid h-6 min-w-6 place-items-center rounded-pill bg-control px-1.75 text-caption leading-none text-text ${className}`}
    >
      {count}
    </span>
  );
}

interface EmptyStateProps {
  children: ReactNode;
  /** The icon of the page, in a circle above the text. */
  icon?: PhosphorIcon;
  /** The one secondary action. Absent when there is nothing to do about it. */
  action?: { href: string; label: string };
}

/** Nothing to show (DESIGN section 25, "Empty state"): no fill of its own, it sits in a card. */
export function EmptyState({ children, icon, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center gap-4 px-4 py-8 text-center text-text-muted">
      {icon === undefined ? null : (
        <span className="grid size-12 place-items-center rounded-full border border-border-glass">
          <Icon icon={icon} size={22} />
        </span>
      )}
      <p className="max-w-[36ch]">{children}</p>
      {action === undefined ? null : (
        <Link href={action.href} className={buttonClass("secondary")}>
          {action.label}
        </Link>
      )}
    </div>
  );
}
