export const BYTES_PER_KILOBYTE = 1024;
export const BYTES_PER_MEGABYTE = 1024 * BYTES_PER_KILOBYTE;

/** The size of a file: whole kilobytes, 1 at least, then megabytes with one decimal at most. */
export function formatFileSize(bytes: number, locale: string): string {
  const kilobytes = Math.max(1, Math.round(bytes / BYTES_PER_KILOBYTE));
  // Compared once rounded, so that a size just under 1 MB is not "1,024 kB".
  const isMegabytes = kilobytes >= 1024;
  return new Intl.NumberFormat(locale, {
    style: "unit",
    unit: isMegabytes ? "megabyte" : "kilobyte",
    maximumFractionDigits: 1,
  }).format(isMegabytes ? bytes / BYTES_PER_MEGABYTE : kilobytes);
}
