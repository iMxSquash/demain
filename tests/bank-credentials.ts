import { generateKeyPairSync } from "node:crypto";

import { saveBankCredentials } from "../src/storage/bank-credentials";

/** Saves an application with a key made for the test, and returns a line found only in that key. */
export function saveTestBankCredentials(dataDir: string): string {
  const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  saveBankCredentials(dataDir, {
    applicationId: "3f2b8c1e-5d4a-4e6f-9a7b-0c1d2e3f4a5b",
    privateKey,
  });
  const line = privateKey.export({ type: "pkcs8", format: "pem" }).toString().split("\n")[2];
  if (line === undefined) throw new Error("The test key has no content");
  return line;
}
