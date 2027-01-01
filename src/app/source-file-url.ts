import { parseEnv } from "../storage/env";

/** The address of a file of the repository, in the source of this instance. */
export function sourceFileUrl(file: string): string {
  return `${parseEnv(process.env).DEMAIN_SOURCE_URL}/blob/HEAD/${file}`;
}
