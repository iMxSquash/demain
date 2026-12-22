import type { ReactNode } from "react";

import { Pill } from "../../components/data-display";
import type { OpenOccurrence } from "../../ledger/planned-matching";

/** What an occurrence is, in its card on To pay and Link: its name, its status tag, then a detail line. */
export function OccurrenceSummary({
  name,
  status,
  statusLabel,
  children,
}: Pick<OpenOccurrence, "name" | "status"> & { statusLabel: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <span className="min-w-0 wrap-anywhere">{name}</span>
        <Pill tone={status === "overdue" ? "warning" : "neutral"}>{statusLabel}</Pill>
      </div>
      <p className="text-caption text-text-muted">{children}</p>
    </div>
  );
}
