import type { ModificationRow } from "./scenario-view";

/** The label of a modification, then its type. */
export function ModificationName({ label, typeText }: Pick<ModificationRow, "label" | "typeText">) {
  return (
    <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
      <span className="min-w-0 break-words">{label}</span>{" "}
      <span className="text-text-muted">{typeText}</span>
    </p>
  );
}
