import { BYTES_PER_KILOBYTE } from "../../../i18n/file-size";

/** A private key is about 2 KB. */
export const MAX_APPLICATION_FILE_BYTES = 16 * BYTES_PER_KILOBYTE;

const UUID = /[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}/i;

/** The application id held by the name of the downloaded file, or by what the user typed. */
export function findApplicationId(text: string): string | null {
  return UUID.exec(text)?.[0] ?? null;
}
