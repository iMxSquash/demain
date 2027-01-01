import { generateKeyPairSync } from "node:crypto";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

import Database from "better-sqlite3";

export const APPLICATION_ID = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";

const fileOf = (name: string) => path.join(process.env.DEMAIN_E2E_DATA_DIR!, name);
const answerFile = () => fileOf("fake-enable-banking.json");
const logFile = () => fileOf("fake-enable-banking.log");

/** What the fake Enable Banking says of the application, until the next call. */
export function setApplication(
  application: { isProduction?: boolean; isActive?: boolean; redirectUrls: string[] },
  status = 200,
) {
  const { isProduction = true, isActive = false, redirectUrls } = application;
  const body = {
    environment: isProduction ? "PRODUCTION" : "SANDBOX",
    active: isActive,
    redirect_urls: redirectUrls,
  };
  writeFileSync(answerFile(), JSON.stringify({ status, body }));
}

/** The server then fails to answer, as when Enable Banking cannot be reached. */
export function makeUnreachable() {
  rmSync(answerFile(), { force: true });
}

export function countCalls(): number {
  return existsSync(logFile()) ? readFileSync(logFile(), "utf8").split("\n").length - 1 : 0;
}

/** Back to an instance that never heard of bank sync. */
export function forgetBankSync() {
  for (const file of [answerFile(), logFile(), fileOf("enable-banking.json")]) {
    rmSync(file, { force: true });
  }
  withDatabase((db) => db.prepare("DELETE FROM bank_connections").run());
}

export function connectBank() {
  withDatabase((db) =>
    db
      .prepare(
        "INSERT INTO bank_connections (bank, session_id, valid_until, connected_at) VALUES (?, ?, ?, ?)",
      )
      .run("societe-generale", "e2e", "2027-06-01T00:00:00.000Z", "2027-01-01T00:00:00.000Z"),
  );
}

function withDatabase(action: (db: Database.Database) => void) {
  const db = new Database(fileOf("demain.db"));
  try {
    action(db);
  } finally {
    db.close();
  }
}

/** A `.pem` for `setInputFiles`, with a key made for the run. */
export function applicationFile(name = `${APPLICATION_ID}.pem`) {
  const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  return {
    name,
    mimeType: "application/x-pem-file",
    buffer: Buffer.from(privateKey.export({ type: "pkcs8", format: "pem" })),
  };
}
