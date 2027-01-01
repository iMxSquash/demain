import type { BankSource } from "../../domain/bank-source";
import { createEnableBankingSource } from "../../ledger/enable-banking";
import {
  type BankCredentials,
  BankCredentialsError,
  readBankCredentials,
} from "../../storage/bank-credentials";
import { parseEnv } from "../../storage/env";

export function bankSourceOf(credentials: BankCredentials): BankSource {
  return createEnableBankingSource({ credentials, now: () => new Date() });
}

/** Null when nothing was saved. A file that cannot be used throws a `BankCredentialsError`. */
export function openBankSource(): BankSource | null {
  const credentials = readBankCredentials(parseEnv(process.env).DEMAIN_DATA_DIR);
  return credentials && bankSourceOf(credentials);
}

/** What a page says of the application, without calling it. Never call this in a cached function. */
export function readApplicationState(): "missing" | "unusable" | "ready" {
  try {
    return openBankSource() === null ? "missing" : "ready";
  } catch (error) {
    if (error instanceof BankCredentialsError) return "unusable";
    throw error;
  }
}
