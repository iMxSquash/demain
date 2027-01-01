import type { BankSource } from "../../domain/bank-source";
import { createEnableBankingSource } from "../../ledger/enable-banking";
import { readBankCredentials } from "../../storage/bank-credentials";
import { parseEnv } from "../../storage/env";

/** Null when nothing was saved. A file that cannot be used throws a `BankCredentialsError`. */
export function openBankSource(): BankSource | null {
  const credentials = readBankCredentials(parseEnv(process.env).DEMAIN_DATA_DIR);
  return credentials && createEnableBankingSource({ credentials, now: () => new Date() });
}
