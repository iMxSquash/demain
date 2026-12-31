/**
 * The categories or the accounts a stored record may be given. Archived ones are not offered, except
 * the one the record has already: it stays in the list, worded as archived, so that saving does not
 * drop it without a word.
 */
export function categoryOptionsOf(
  entities: readonly { id: number; name: string; archived: boolean }[],
  currentId: number | null,
  archivedName: (name: string) => string,
): { id: number; name: string }[] {
  return entities
    .filter((entity) => !entity.archived || entity.id === currentId)
    .map((entity) => ({
      id: entity.id,
      name: entity.archived ? archivedName(entity.name) : entity.name,
    }));
}
