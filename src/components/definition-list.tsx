import type { ReactNode } from "react";

interface DefinitionRow {
  term: string;
  value: ReactNode;
}

/** Term muted on the left, value on the right, separated by hairlines. */
export function DefinitionList({ rows }: { rows: readonly DefinitionRow[] }) {
  return (
    <dl className="divide-y divide-divider">
      {rows.map(({ term, value }) => (
        <div key={term} className="flex justify-between gap-4 py-4 first:pt-0 last:pb-0">
          <dt className="text-text-muted">{term}</dt>
          <dd className="text-right wrap-anywhere">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
