/**
 * Where the focus goes once a row has left a list: the first row after it that is still there, or
 * nothing when it was the last one. Null when no row left.
 */
export function removalTarget(
  previous: readonly string[],
  current: readonly string[],
): { next: string | null } | null {
  const kept = new Set(current);
  const removedAt = previous.findIndex((id) => !kept.has(id));
  if (removedAt === -1) return null;
  return { next: previous.slice(removedAt + 1).find((id) => kept.has(id)) ?? null };
}
