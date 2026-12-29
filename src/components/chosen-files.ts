/** Two choices of one file give the same key. */
export function fileKey({ name, size, lastModified }: File): string {
  return JSON.stringify([name, size, lastModified]);
}

/** The files already chosen, then the new ones that are not among them, in the order they were given. */
export function addFiles(current: readonly File[], added: readonly File[]): File[] {
  const byKey = new Map<string, File>();
  for (const file of [...current, ...added]) {
    const key = fileKey(file);
    if (!byKey.has(key)) byKey.set(key, file);
  }
  return [...byKey.values()];
}
