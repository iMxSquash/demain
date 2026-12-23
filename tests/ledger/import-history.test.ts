import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { detailsFromSign } from "../../src/domain/import-draft";
import { archiveAccount, createAccount, updateAccount } from "../../src/ledger/accounts";
import { listRecentImports, listSavingsLabels } from "../../src/ledger/import-history";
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

  function record(fileName: string, rows: ImportRow[]): number {
    const { batchId } = commitImport(db, {
      accountId: checking,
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
      savings("BACK", "2026-02-02", 100, other),
      expense("SHOP", "2026-02-03"),
    ]);

    expect(listSavingsLabels(db, checking)).toEqual(
      new Map([
        ["vir livret", capped],
        ["back", other],
      ]),
    );
    expect(listSavingsLabels(db, other)).toEqual(new Map());
  });

  it("forgets a label recorded as something else since, and an archived account", () => {
    record("a.csv", [
      savings("JANE", "2026-02-01", -100, other),
      savings("LIVRET", "2026-02-01", -100, capped),
    ]);
    record("b.csv", [expense("jane", "2026-03-01"), savings("EMPTIED", "2026-03-02", 100, capped)]);
    updateAccount(db, capped, { ...ACCOUNT, name: "A", kind: "savings", openingBalance: 0 });
    archiveAccount(db, capped, TODAY);

    expect(listSavingsLabels(db, checking)).toEqual(new Map());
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
        importedAt: NOW.toISOString(),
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
