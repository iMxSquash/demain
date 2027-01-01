import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { probeBank } from "../../scripts/bank-probe";
import { type BankAccountInfo, BankSourceError } from "../../src/domain/bank-source";
import { saveBankSession } from "../../src/ledger/bank-connections";
import { migrateDatabase, openDatabase } from "../../src/storage/database";
import { fakeBankSource } from "../app/bank/fake-bank-source";
import { saveTestBankCredentials } from "../bank-credentials";

const BANK = "societe-generale";
const NOW = new Date("2027-01-31T10:00:00.000Z");
const STATEMENT = `<OFX><CURDEF>EUR<BANKTRANLIST>
<STMTTRN><DTPOSTED>20270110<TRNAMT>-987654.32<FITID>REF-55512<NAME>Zanzibar-7f3a</STMTTRN>
</BANKTRANLIST></OFX>`;

let dataDir: string;
let source: ReturnType<typeof fakeBankSource>;
let lines: string[];

beforeEach(() => {
  dataDir = mkdtempSync(path.join(tmpdir(), "demain-test-"));
  source = fakeBankSource("https://demain.example/bank/callback");
  source.fetchTransactions.mockResolvedValue([
    {
      bookingDate: "2027-01-10",
      amountText: "987654.32",
      currency: "EUR",
      direction: "debit",
      isBooked: true,
      reference: "REF-55512",
      labels: ["Zanzibar-7f3a"],
      counterparty: "Ophelia Quarles",
    },
  ]);
  lines = [];
});

afterEach(() => {
  rmSync(dataDir, { recursive: true, force: true });
});

const shared = (name: string, values: Partial<BankAccountInfo> = {}): BankAccountInfo => ({
  identificationHash: `secret-hash-${name}`,
  uid: `secret-uid-${name}`,
  iban: "FR7612345678900001112223310",
  label: `Secret label ${name}`,
  currency: "EUR",
  ...values,
});

function prepare(accounts: BankAccountInfo[] | null) {
  const db = openDatabase(dataDir);
  migrateDatabase(db);
  if (accounts !== null) {
    const session = { sessionId: "secret-session", validUntil: "2027-06-30T10:00:00Z", accounts };
    saveBankSession(db, { bank: BANK, session, now: NOW });
  }
  db.$client.close();
}

function writeStatement(text: string): string {
  const file = path.join(dataDir, "statement.ofx");
  writeFileSync(file, text);
  return file;
}

const probe = (...args: string[]) =>
  probeBank({
    dataDir,
    args,
    createSource: () => source,
    today: "2027-01-31",
    print: (line) => lines.push(line),
  });

function expectNothingAsked() {
  expect(source.findBank).not.toHaveBeenCalled();
  expect(source.fetchTransactions).not.toHaveBeenCalled();
}

describe("the stops of bank:probe", () => {
  it("names the banks when the bank is missing or unknown", async () => {
    await expect(probe()).rejects.toThrow(/Usage: .*Banks: societe-generale/);
    await expect(probe("other-bank")).rejects.toThrow(/Banks: societe-generale/);
    await expect(probe(BANK, "a.ofx", "b.ofx")).rejects.toThrow(/Usage: /);
    expectNothingAsked();
  });

  it("says to open the settings without a usable application", async () => {
    await expect(probe(BANK)).rejects.toThrow(/Open Settings, Bank sync/);
    writeFileSync(path.join(dataDir, "enable-banking.json"), "{}");
    await expect(probe(BANK)).rejects.toThrow(/Open Settings, Bank sync/);
    expectNothingAsked();
  });

  it("says to connect the bank without a connection or a shared account", async () => {
    saveTestBankCredentials(dataDir);
    await expect(probe(BANK)).rejects.toThrow(/Connect the bank first/);
    expect(readdirSync(dataDir)).not.toContain("demain.db");
    prepare(null);
    await expect(probe(BANK)).rejects.toThrow(/Connect the bank first/);
    prepare([shared("a", { uid: null })]);
    await expect(probe(BANK)).rejects.toThrow(/Connect the bank again/);
    expectNothingAsked();
  });

  it("refuses a statement it cannot use before asking the bank, without its content", async () => {
    saveTestBankCredentials(dataDir);
    prepare([shared("a")]);

    await expect(probe(BANK, path.join(dataDir, "none.ofx"))).rejects.toThrow(/Check its path/);
    await expect(probe(BANK, writeStatement("Zanzibar-7f3a"))).rejects.toThrow(
      /^The statement is not an OFX file that Demain can read\./,
    );
    const wrongDate = writeStatement(STATEMENT.replace("20270110", "Zanzibar"));
    await expect(probe(BANK, wrongDate)).rejects.toThrow(
      /^The statement is not an OFX file that Demain can read \(line 2\)\.[^Z]*$/,
    );
    const dollars = writeStatement(STATEMENT.replace("EUR", "USD"));
    await expect(probe(BANK, dollars)).rejects.toThrow(/another currency/);
    expectNothingAsked();
  });

  it("stops with the reason when the bank cannot be found", async () => {
    saveTestBankCredentials(dataDir);
    prepare([shared("a")]);

    source.findBank.mockRejectedValueOnce(new BankSourceError("credentialsRefused"));
    await expect(probe(BANK)).rejects.toThrow(/credentialsRefused.*Settings, Bank sync/);
    source.findBank.mockResolvedValueOnce(null);
    await expect(probe(BANK)).rejects.toThrow(/does not offer this bank/);
    expect(source.fetchTransactions).not.toHaveBeenCalled();
  });
});

describe("the report of bank:probe", () => {
  beforeEach(() => {
    saveTestBankCredentials(dataDir);
  });

  it("warns first, then describes the bank and each shared account, without a value", async () => {
    prepare([shared("a"), shared("gone", { uid: null }), shared("dollars", { currency: "USD" })]);
    source.findBank.mockImplementation(async () => {
      expect(lines.join("\n")).toMatch(/one of the about 4 fetches a day/);
      return {
        maximumConsentSeconds: 180 * 24 * 60 * 60,
        requiredHeaders: ["Psu-Ip-Address", "Psu-User-Agent"],
        isBeta: true,
      };
    });

    await probe(BANK, writeStatement(STATEMENT));

    expect(source.fetchTransactions.mock.calls).toEqual([
      ["secret-uid-a", { from: "2026-11-02", isOld: true }],
      ["secret-uid-dollars", { from: "2026-11-02", isOld: true }],
    ]);
    expect(lines).toEqual(
      expect.arrayContaining([
        "Consent length: 180 days",
        "Beta: yes",
        "Required headers: Psu-Ip-Address, Psu-User-Agent",
        "Account 1",
        "  Same label: 1 of 1",
        "  FITID equal to the reference: 1 of 1",
        "Account 2",
      ]),
    );
    // The statement is in euros: the account in dollars is not compared with it.
    expect(lines.filter((line) => line.includes("Statement:"))).toHaveLength(1);
    expect(lines.join("\n")).not.toMatch(
      /secret|Zanzibar|987654|Ophelia|55512|2027-01-10|FR76|12223310|[0-9a-f]{32}/i,
    );
  });

  it("goes on with the next account after a failure, and keeps what did arrive", async () => {
    prepare([shared("a"), shared("b")]);
    source.fetchTransactions.mockRejectedValueOnce(new BankSourceError("bankUnavailable"));
    source.fetchBookedBalance.mockResolvedValueOnce(null);
    source.fetchBookedBalance.mockRejectedValueOnce(new BankSourceError("rateLimited"));

    await probe(BANK);

    expect(lines).toContain("  Transactions: failed (bankUnavailable)");
    expect(lines.slice(lines.indexOf("Account 2"))).toEqual(
      expect.arrayContaining([
        "  Transactions: 1 booked, 0 not booked",
        "  Balance: failed (rateLimited)",
      ]),
    );
  });

  it("leaves the database as it was, closed during the calls", async () => {
    prepare([shared("a")]);
    const files = () =>
      readdirSync(dataDir).map((name) => [
        name,
        readFileSync(path.join(dataDir, name)).toString("base64"),
      ]);
    const before = files();
    source.findBank.mockImplementationOnce(async () => {
      // SQLite removes this file when the last connection closes.
      expect(readdirSync(dataDir)).not.toContain("demain.db-wal");
      return { maximumConsentSeconds: 86_400, requiredHeaders: [], isBeta: false };
    });

    await probe(BANK);

    expect(lines).toContain("Required headers: none");
    expect(files()).toEqual(before);
  });
});

// The tests above run through Vite: only Node itself refuses an import without its extension.
describe("node scripts/bank-probe.ts", () => {
  const launch = (...args: string[]) =>
    spawnSync(process.execPath, ["scripts/bank-probe.ts", ...args], {
      env: { ...process.env, DEMAIN_DATA_DIR: dataDir },
      encoding: "utf8",
    });

  it("runs, and exits with an error that says what to do", () => {
    const { status, stderr } = launch(BANK);

    expect(stderr).toContain("Open Settings, Bank sync");
    expect(stderr).not.toContain("    at ");
    expect(status).toBe(1);
  });

  it("keeps the details of an unexpected error for itself", () => {
    saveTestBankCredentials(dataDir);
    prepare([shared("a")]);
    const db = openDatabase(dataDir);
    db.$client.exec("ALTER TABLE bank_accounts RENAME TO secret_table");
    db.$client.close();

    const { status, stderr } = launch(BANK);

    expect(stderr).toMatch(/^Unexpected failure/);
    expect(stderr).not.toMatch(/bank_accounts|select/i);
    expect(status).toBe(1);
  });
});
