import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { detailsFromSign } from "../../src/domain/import-draft";
import { archiveAccount, createAccount, updateAccount } from "../../src/ledger/accounts";
import {
  listAccountsWithImports,
  listKnownStatementAccounts,
  listRecentImports,
  listSavingsLabels,
} from "../../src/ledger/import-history";
import { undoImportBatch } from "../../src/ledger/import-undo";
import { commitImport, type ImportRow } from "../../src/ledger/imports";
import { type AppDatabase, migrateDatabase, openDatabase } from "../../src/storage/database";

const NOW = new Date("2026-04-01T10:00:00Z");
const TODAY = "2026-04-01";
const ACCOUNT = { currency: "EUR", openingDate: "2026-01-01", openingBalance: 100_000 };

describe("the history of the imports", () => {
  let dataDir: string;
  let db: AppDatabase;
  let checking: number;
  let capped: number;
  let other: number;

  beforeEach(() => {
    dataDir = mkdtempSync(path.join(tmpdir(), "demain-test-"));
    db = openDatabase(dataDir);
    migrateDatabase(db);
    checking = createAccount(db, { ...ACCOUNT, name: "Checking", kind: "checking" }).id;
    other = createAccount(db, { ...ACCOUNT, name: "B", kind: "savings", openingBalance: 0 }).id;
    capped = createAccount(db, {
      ...ACCOUNT,
      name: "A",
      kind: "savings",
      openingBalance: 0,
      depositCeiling: 1_000,
      overflowAccountId: other,
    }).id;
  });

  afterEach(() => {
    db.$client.close();
    rmSync(dataDir, { recursive: true, force: true });
  });

  function expense(label: string, date: string): ImportRow {
    return { date, label, amount: -500, externalId: null, details: detailsFromSign(-500) };
  }

  function savings(label: string, date: string, amount: number, accountId: number): ImportRow {
    return {
      date,
      label,
      amount,
      externalId: null,
      details: { ...detailsFromSign(amount), type: "savings", savingsAccountId: accountId },
    };
  }

  function record(
    fileName: string,
    rows: ImportRow[],
    { accountId = checking, accountFingerprint = null as string | null } = {},
  ): number {
    const { batchId } = commitImport(db, {
      accountId,
      accountFingerprint,
      rows,
      format: "csv",
      fileName,
      mapping: null,
      now: NOW,
      today: TODAY,
    });
    return batchId!;
  }

  it("remembers the savings account a label was last sent to, not where its surplus went", () => {
    record("a.csv", [
      savings("VIR Livret", "2026-02-01", -5_000, capped),
      savings("BACK", "2026-02-02", 100, capped),
      expense("SHOP", "2026-02-03"),
    ]);

    expect(listSavingsLabels(db, checking)).toEqual(
      new Map([
        ["vir livret", capped],
        // Taken from the overflow account, which holds the surplus.
        ["back", capped],
      ]),
    );
    expect(listSavingsLabels(db, other)).toEqual(new Map());
  });

  it("forgets a label recorded as something else since, and an archived account", () => {
    record("a.csv", [
      savings("LIVRET", "2026-02-01", -100, capped),
      // Before the overflow account holds anything: a withdrawal would be taken from it.
      savings("EMPTIED", "2026-02-02", 100, capped),
      savings("JANE", "2026-02-03", -100, other),
    ]);
    record("b.csv", [expense("jane", "2026-03-01")]);
    updateAccount(db, capped, { ...ACCOUNT, name: "A", kind: "savings", openingBalance: 0 });
    archiveAccount(db, capped, TODAY);

    expect(listSavingsLabels(db, checking)).toEqual(new Map());
  });

  it("never proposes the account of the file, nor one that is not savings, for a withdrawal", () => {
    const back = () => listSavingsLabels(db, checking);
    record("a.csv", [savings("BACK", "2026-02-02", 100, other)]);

    expect(back()).toEqual(new Map([["back", capped]]));
    db.$client.exec(`update accounts set kind = 'other' where id = ${capped}`);
    expect(back()).toEqual(new Map([["back", other]]));
    db.$client.exec(`update accounts set overflow_account_id = null where id = ${capped}`);
    db.$client.exec(
      `update accounts set kind = 'savings', overflow_account_id = ${other} where id = ${checking}`,
    );
    expect(back()).toEqual(new Map([["back", other]]));
  });

  it("knows each statement number by its last import on an active account, until it is undone", () => {
    const [first, second] = ["a".repeat(64), "b".repeat(64)];
    expect(listKnownStatementAccounts(db)).toEqual([]);

    record("a.csv", [expense("ONE", "2026-02-01")], { accountFingerprint: first });
    record("b.csv", [expense("TWO", "2026-02-02")], { accountFingerprint: second });
    record("none.csv", [expense("THREE", "2026-02-03")]);
    const corrected = record("c.csv", [expense("ONE", "2026-03-01")], {
      accountId: other,
      accountFingerprint: first,
    });

    expect(listKnownStatementAccounts(db)).toEqual([
      { fingerprint: first, accountId: other },
      { fingerprint: second, accountId: checking },
    ]);

    undoImportBatch(db, corrected);
    expect(listKnownStatementAccounts(db)).toContainEqual({
      fingerprint: first,
      accountId: checking,
    });
  });

  it("leaves out the statement number of an archived account", () => {
    const accountFingerprint = "a".repeat(64);
    record("a.csv", [expense("ONE", "2026-02-01")], { accountFingerprint });
    db.$client.exec(`update accounts set archived = 1 where id = ${checking}`);

    expect(listKnownStatementAccounts(db)).toEqual([]);
  });

  it("lists once each account that has imports, until they are undone", () => {
    expect(listAccountsWithImports(db)).toEqual([]);
    const first = record("a.csv", [savings("LIVRET", "2026-02-01", -5_000, capped)]);
    const second = record("b.csv", [expense("SHOP", "2026-02-03")]);

    // The savings accounts only hold the other side of the transfers.
    expect(listAccountsWithImports(db)).toEqual([checking]);
    undoImportBatch(db, second);
    undoImportBatch(db, first);
    expect(listAccountsWithImports(db)).toEqual([]);
  });

  it("lists the files recorded last, with their movements counted once and their dates", () => {
    record("a.csv", [expense("SHOP", "2026-02-03")]);
    const last = record("b.csv", [
      savings("LIVRET", "2026-03-01", -5_000, capped),
      expense("SHOP", "2026-03-20"),
    ]);

    expect(listRecentImports(db, 1)).toEqual([
      {
        batchId: last,
        fileName: "b.csv",
        accountId: checking,
        accountName: "Checking",
        movementCount: 2,
        firstDate: "2026-03-01",
        lastDate: "2026-03-20",
      },
    ]);
    expect(listRecentImports(db, 5).map(({ fileName }) => fileName)).toEqual(["b.csv", "a.csv"]);
  });
});
