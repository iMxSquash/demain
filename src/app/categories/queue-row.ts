/** The id of the select of a queue row, which takes the focus when the row above it leaves. */
export function categorySelectId(idPrefix: string): string {
  return `${idPrefix}-category`;
}
