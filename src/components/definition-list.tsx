import type { ReactNode } from "react";

interface DefinitionRow {
  term: string;
  value: ReactNode;
}

/** Term muted on the left, value on the right, separated by hairlines. */
export function DefinitionList({
  rows,
  isStacked = false,
}: {
  rows: readonly DefinitionRow[];
  /** The term above its value, for a value that is a sentence. */
  isStacked?: boolean;
}) {
  return (
    <dl className="divide-y divide-divider">
      {rows.map(({ term, value }) => (
        <div
          key={term}
          className={`flex py-4 first:pt-0 last:pb-0 ${isStacked ? "flex-col gap-1" : "justify-between gap-4"}`}
        >
          <dt className="text-text-muted">{term}</dt>
          <dd className={`${isStacked ? "max-w-[60ch] text-text" : "text-right"} wrap-anywhere`}>
            {value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
