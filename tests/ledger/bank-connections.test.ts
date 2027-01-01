import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { hasBankConnection } from "../../src/ledger/bank-connections";
import { type AppDatabase, migrateDatabase, openDatabase } from "../../src/storage/database";
import { bankConnections } from "../../src/storage/schema";

describe("hasBankConnection", () => {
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

  it("is true once a bank is connected, even when its consent ended", () => {
    expect(hasBankConnection(db)).toBe(false);

    db.insert(bankConnections)
      .values({
        bank: "societe-generale",
        sessionId: "session",
        validUntil: "2027-01-01T00:00:00Z",
        status: "ended",
        connectedAt: "2026-07-01T00:00:00Z",
      })
      .run();

    expect(hasBankConnection(db)).toBe(true);
  });
});
