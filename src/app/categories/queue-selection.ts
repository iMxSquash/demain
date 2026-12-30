export interface QueueSelection {
  /** The selected rows still in the queue, in the order of the queue. */
  ids: number[];
  /** State of "Select all". */
  checked: boolean | "mixed";
}

export function readSelection(
  selected: ReadonlySet<number>,
  queueIds: readonly number[],
): QueueSelection {
  const ids = queueIds.filter((id) => selected.has(id));
  if (ids.length === 0) return { ids, checked: false };
  return { ids, checked: ids.length === queueIds.length ? true : "mixed" };
}

export function toggleRow(selected: ReadonlySet<number>, id: number): ReadonlySet<number> {
  const next = new Set(selected);
  if (!next.delete(id)) next.add(id);
  return next;
}

/** Everything when something is missing, nothing when everything was selected. */
export function toggleAll(
  selected: ReadonlySet<number>,
  queueIds: readonly number[],
): ReadonlySet<number> {
  return new Set(readSelection(selected, queueIds).checked === true ? [] : queueIds);
}
