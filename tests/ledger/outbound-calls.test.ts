import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { setEcbFetchEnabled } from "../../src/ledger/exchange-rates";
import { listOutboundCalls } from "../../src/ledger/outbound-calls";
import { type AppDatabase, migrateDatabase, openDatabase } from "../../src/storage/database";

describe("listOutboundCalls", () => {
  let dataDir: string;
  let db: AppDatabase;

  beforeEach(() => {
    dataDir = mkdtempSync(path.join(tmpdir(), "demain-test-"));
    db = openDatabase(dataDir);
    migrateDatabase(db);
  });

  afterEach(() => {
    db.$client.close();
    rmSync(dataDir, { recursive: true, force: true });
  });

  it("has only the ECB rates, off by default", () => {
    expect(listOutboundCalls(db)).toEqual([{ key: "ecbRates", isEnabled: false }]);
  });

  it("follows the ECB setting", () => {
    setEcbFetchEnabled(db, true);
    expect(listOutboundCalls(db)).toEqual([{ key: "ecbRates", isEnabled: true }]);
  });
});
