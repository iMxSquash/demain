import { createHash, generateKeyPairSync } from "node:crypto";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

import { expect, type Page } from "@playwright/test";
import Database from "better-sqlite3";

export const APPLICATION_ID = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";

const fileOf = (name: string) => path.join(process.env.DEMAIN_E2E_DATA_DIR!, name);
const answerFile = () => fileOf("fake-enable-banking.json");
const logFile = () => fileOf("fake-enable-banking.log");

/** Where the fake Enable Banking sends the user: a spec routes it. */
export const BANK_URL = "https://tilisy.enablebanking.com/welcome?sessionid=e2e";

/** The return address of the instance under test. */
export const addressOf = (page: Page) =>
  `https://localhost:${new URL(page.url()).port}/bank/callback`;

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
    // One answer serves every call of a start.
    aspsps: [
      {
        name: "Société Générale",
        country: "FR",
        maximum_consent_validity: 15_552_000,
        beta: true,
      },
    ],
    url: BANK_URL,
  };
  writeFileSync(answerFile(), JSON.stringify({ status, body }));
}

/** An account the bank shares, as Enable Banking writes it. */
export interface SharedAccount {
  identification_hash: string;
  uid: string;
  product?: string;
  currency?: string;
  account_id?: { iban: string };
}

/** The session it gives for a code: by default one account, always the same. */
export function setSession(sessionId: string, accounts?: SharedAccount[]) {
  const body = {
    session_id: sessionId,
    access: { valid_until: "2027-06-30T10:00:00+00:00" },
    accounts: accounts ?? [
      { identification_hash: "e2e", uid: `uid-${sessionId}`, product: "Compte" },
    ],
  };
  writeFileSync(answerFile(), JSON.stringify({ status: 200, body }));
}

export function saveApplication() {
  const applicationId = APPLICATION_ID;
  const privateKey = applicationFile().buffer.toString();
  writeFileSync(fileOf("enable-banking.json"), JSON.stringify({ applicationId, privateKey }));
}

/** As if the user had just left for the bank, with the application already given. */
export function leaveForBank(state: string) {
  saveApplication();
  const pending = {
    stateHash: createHash("sha256").update(state).digest("hex"),
    bank: "societe-generale",
    startedAt: new Date().toISOString(),
  };
  withDatabase((db) =>
    db
      .prepare("INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)")
      .run("bank_pending_authorization", JSON.stringify(pending)),
  );
}

export function ignoreBankAccounts() {
  withDatabase((db) => db.prepare("UPDATE bank_accounts SET ignored = 1").run());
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

/**
 * The same, for a spec that reads `/bank`: its cached reads only follow a write of the server. A start
 * without an application is one, and calls nobody.
 */
export async function forgetBankSyncEverywhere(page: Page) {
  forgetBankSync();
  await page.goto("/bank/connect/societe-generale");
  // Retried: a click before the page is interactive does nothing.
  await expect(async () => {
    const button = page.getByRole("button", { name: "Continue to Société Générale" });
    if (await button.isVisible()) await button.click();
    await expect(page).toHaveURL(/\/bank\/setup$/, { timeout: 2000 });
  }).toPass();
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
