import { createPrivateKey, type KeyObject } from "node:crypto";
import { readFileSync, rmSync } from "node:fs";
import path from "node:path";

import { z } from "zod";

import { BANK_CREDENTIALS_FILE_NAME, OWNER_ONLY, partialFileOf, writeWhole } from "./data-files.ts";

export interface BankCredentials {
  applicationId: string;
  privateKey: KeyObject;
}

export type BankCredentialsProblem = "fileUnreadable" | "keyInvalid" | "idInvalid";

/** Says nothing of the path, the id or the key, and has no `cause`: it can be logged. */
export class BankCredentialsError extends Error {
  readonly problem: BankCredentialsProblem;

  constructor(problem: BankCredentialsProblem) {
    super("The Enable Banking application is not usable");
    this.name = "BankCredentialsError";
    this.problem = problem;
  }
}

const applicationIdSchema = z.guid();
const fileSchema = z.object({ applicationId: z.string(), privateKey: z.string() });

/** Checks what the user gave, and writes nothing. */
export function parseBankCredentials(input: {
  applicationId: string;
  privateKeyPem: string;
}): BankCredentials {
  // The key first: for a wrong file, its name does not matter.
  const privateKey = parseRsaKey(input.privateKeyPem);
  if (!applicationIdSchema.safeParse(input.applicationId).success) {
    throw new BankCredentialsError("idInvalid");
  }
  return { applicationId: input.applicationId, privateKey };
}

function parseRsaKey(pem: string): KeyObject {
  let key: KeyObject;
  try {
    key = createPrivateKey(pem);
  } catch {
    throw new BankCredentialsError("keyInvalid");
  }
  if (key.asymmetricKeyType !== "rsa") throw new BankCredentialsError("keyInvalid");
  return key;
}

/** Null when nothing was saved: bank sync is then not set up. */
export function readBankCredentials(dataDir: string): BankCredentials | null {
  try {
    const text = readFileSync(path.join(dataDir, BANK_CREDENTIALS_FILE_NAME), "utf8");
    const { applicationId, privateKey } = fileSchema.parse(JSON.parse(text));
    return parseBankCredentials({ applicationId, privateKeyPem: privateKey });
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") return null;
    throw new BankCredentialsError("fileUnreadable");
  }
}

/** False for a file that cannot be used: the user has to give it again. */
export function hasBankCredentials(dataDir: string): boolean {
  try {
    return readBankCredentials(dataDir) !== null;
  } catch (error) {
    if (error instanceof BankCredentialsError) return false;
    throw error;
  }
}

/** A failed write throws the error of the file system, whose message holds the path. */
export function saveBankCredentials(dataDir: string, credentials: BankCredentials): void {
  const content = {
    applicationId: credentials.applicationId,
    privateKey: credentials.privateKey.export({ type: "pkcs8", format: "pem" }),
  };
  writeWhole(path.join(dataDir, BANK_CREDENTIALS_FILE_NAME), JSON.stringify(content), OWNER_ONLY);
}

/** Does nothing when there is no file. A partial file left by a crash holds the key too. */
export function deleteBankCredentials(dataDir: string): void {
  const file = path.join(dataDir, BANK_CREDENTIALS_FILE_NAME);
  // Each on its own: one that cannot be removed must not save the other.
  try {
    rmSync(file, { recursive: true, force: true });
  } finally {
    rmSync(partialFileOf(file), { recursive: true, force: true });
  }
}
