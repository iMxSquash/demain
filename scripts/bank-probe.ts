// What a bank really returns, before its movements are imported: reads the connection made in the
// app, asks the bank once, and prints a report without personal data. Writes nothing.
//   node scripts/bank-probe.ts societe-generale [statement.ofx]
// Node runs this file directly, which is why the modules it reaches import
// each other with their .ts extension.
import { existsSync, readFileSync, realpathSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { and, asc, eq, isNotNull } from "drizzle-orm";

import {
  describeBankAnswer,
  describeBankDetails,
  type ProbedAccount,
} from "../src/domain/bank-probe-report.ts";
import { findSupportedBank, SUPPORTED_BANKS } from "../src/domain/bank-registry.ts";
import {
  type BankDetails,
  type BankSource,
  BankSourceError,
  type BankSourceReason,
} from "../src/domain/bank-source.ts";
import { addDays } from "../src/domain/calendar-date.ts";
import { decodeImportFile } from "../src/domain/decode-import-file.ts";
import { parseOfx } from "../src/domain/import-ofx.ts";
import { type ImportedRow, ImportParseError } from "../src/domain/import-row.ts";
import { todayIn } from "../src/i18n/dates.ts";
import { createEnableBankingSource } from "../src/ledger/enable-banking.ts";
import {
  type BankCredentials,
  BankCredentialsError,
  readBankCredentials,
} from "../src/storage/bank-credentials.ts";
import { DATABASE_FILE_NAME } from "../src/storage/data-files.ts";
import { openDatabase } from "../src/storage/database.ts";
import { EnvError, parseEnv } from "../src/storage/env.ts";
import { bankAccounts, bankConnections } from "../src/storage/schema.ts";

const HISTORY_DAYS = 90;
/** To read a statement for an account whose currency the bank does not give. */
const FALLBACK_CURRENCY = "EUR";

/** A refusal the operator can act on. Its message holds nothing that comes from the bank. */
class Failure extends Error {}

interface ProbeOptions {
  dataDir: string;
  args: readonly string[];
  createSource: (credentials: BankCredentials) => BankSource;
  /** YYYY-MM-DD */
  today: string;
  print: (line: string) => void;
}

export async function probeBank(options: ProbeOptions): Promise<void> {
  const { dataDir, args, createSource, today, print } = options;
  const [key = "", statementFile, ...others] = args;
  const bank = findSupportedBank(key);
  if (bank === null || others.length > 0) {
    const keys = SUPPORTED_BANKS.map((supported) => supported.key).join(", ");
    throw new Failure(`Usage: node scripts/bank-probe.ts <bank> [statement.ofx]. Banks: ${keys}.`);
  }
  const source = createSource(requireCredentials(dataDir));
  const accounts = readSharedAccounts(dataDir, bank.key);
  const statements = readStatements(
    statementFile,
    accounts.map(({ currency }) => currency ?? FALLBACK_CURRENCY),
  );

  print("This counts as one of the about 4 fetches a day the bank allows.");
  const details = await requireBankDetails(() => source.findBank(bank));
  for (const line of describeBankDetails(details)) print(line);

  const from = addDays(today, -HISTORY_DAYS);
  const probed: ProbedAccount[] = [];
  for (const [index, { uid, accountFingerprint, currency, label }] of accounts.entries()) {
    probed.push({
      hasFingerprint: accountFingerprint !== null,
      currency,
      label,
      transactions: await orReason(() => source.fetchTransactions(uid, { from, isOld: true })),
      balance: await orReason(() => source.fetchBookedBalance(uid)),
      statement: statements[index] ?? null,
    });
  }
  for (const line of describeBankAnswer(probed, today)) print(line);
}

async function orReason<T>(fetchIt: () => Promise<T>): Promise<T | BankSourceReason> {
  try {
    return await fetchIt();
  } catch (error) {
    if (error instanceof BankSourceError) return error.reason;
    throw error;
  }
}

function requireCredentials(dataDir: string): BankCredentials {
  try {
    const credentials = readBankCredentials(dataDir);
    if (credentials !== null) return credentials;
  } catch (error) {
    if (!(error instanceof BankCredentialsError)) throw error;
    throw new Failure(
      "The file of Enable Banking cannot be used. Open Settings, Bank sync, and give it again.",
    );
  }
  throw new Failure("Bank sync is not set up. Open Settings, Bank sync, and follow the assistant.");
}

/** The database is closed before the bank is called. */
function readSharedAccounts(dataDir: string, bank: string) {
  const notConnected = new Failure(
    "This bank is not connected. Connect the bank first: Settings, Bank sync.",
  );
  // `openDatabase` would create the missing file.
  if (!existsSync(path.join(dataDir, DATABASE_FILE_NAME))) throw notConnected;
  const db = openDatabase(dataDir);
  try {
    const ofBank = eq(bankConnections.bank, bank);
    const connection = db
      .select({ id: bankConnections.id })
      .from(bankConnections)
      .where(ofBank)
      .get();
    if (connection === undefined) throw notConnected;
    const accounts = db
      .select()
      .from(bankAccounts)
      .where(and(eq(bankAccounts.connectionId, connection.id), isNotNull(bankAccounts.uid)))
      .orderBy(asc(bankAccounts.id))
      .all()
      .flatMap(({ uid, ...account }) => (uid === null ? [] : [{ ...account, uid }]));
    if (accounts.length === 0) {
      throw new Failure(
        "The bank shares no account any more. Connect the bank again: Settings, Bank sync.",
      );
    }
    return accounts;
  } finally {
    db.$client.close();
  }
}

/** The movements of the file for each currency; null where the file is in another one. */
function readStatements(
  file: string | undefined,
  currencies: readonly string[],
): (ImportedRow[] | null)[] {
  if (file === undefined) return [];
  let text: string;
  try {
    text = decodeImportFile(readFileSync(file));
  } catch {
    throw new Failure("The statement cannot be opened. Check its path.");
  }
  const statements = currencies.map((currency) => parseStatement(text, currency));
  if (statements.every((rows) => rows === null)) {
    throw new Failure(
      "The statement is in another currency than the accounts of this bank. Choose another file.",
    );
  }
  return statements;
}

function parseStatement(text: string, currency: string): ImportedRow[] | null {
  try {
    return parseOfx(text, currency);
  } catch (error) {
    if (!(error instanceof ImportParseError)) throw error;
    if (error.ref.key === "importOfxCurrencyMismatch") return null;
    // Its message can hold a value of the file.
    const line = error.line === null ? "" : ` (line ${error.line})`;
    throw new Failure(
      `The statement is not an OFX file that Demain can read${line}. Download it again from the bank.`,
    );
  }
}

async function requireBankDetails(find: () => Promise<BankDetails | null>): Promise<BankDetails> {
  const details = await orReason(find);
  if (details === null) {
    throw new Failure("Enable Banking does not offer this bank any more. Nothing was fetched.");
  }
  if (typeof details === "string") {
    throw new Failure(
      `Enable Banking failed (${details}). Check the application in Settings, Bank sync, then try again.`,
    );
  }
  return details;
}

// Not import.meta.main: Node 22 does not have it.
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error: unknown) => {
    // Any other message could hold a path, a query or a value: only its kind is printed.
    const isKnown = error instanceof Failure || error instanceof EnvError;
    console.error(
      isKnown
        ? error.message
        : `Unexpected failure: ${error instanceof Error ? error.name : "unknown error"}`,
    );
    process.exitCode = 1;
  });
}

async function main(): Promise<void> {
  const now = () => new Date();
  await probeBank({
    dataDir: parseEnv(process.env).DEMAIN_DATA_DIR,
    args: process.argv.slice(2),
    createSource: (credentials) => createEnableBankingSource({ credentials, now }),
    today: todayIn(Intl.DateTimeFormat().resolvedOptions().timeZone, now()),
    print: (line) => console.log(line),
  });
}
