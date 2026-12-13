import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { readMonthOverview } from "../../src/app/month-figures-data";
import { createAccount } from "../../src/ledger/accounts";
import { migrateDatabase, openDatabase } from "../../src/storage/database";

const cacheTag = vi.hoisted(() => vi.fn());
vi.mock("next/cache", () => ({
  cacheTag,
  cacheLife: () => undefined,
  updateTag: () => undefined,
}));

describe("cached read of the month overview", () => {
  let dataDir: string;

  beforeEach(() => {
    dataDir = mkdtempSync(path.join(tmpdir(), "demain-test-"));
    vi.stubEnv("DEMAIN_DATA_DIR", dataDir);
    const db = openDatabase(dataDir);
    migrateDatabase(db);
    createAccount(db, {
      name: "Checking",
      kind: "checking",
      currency: "EUR",
      openingDate: "2026-01-01",
      openingBalance: 12_345,
    });
    db.$client.close();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    rmSync(dataDir, { recursive: true, force: true });
  });

  it("reads the database behind the data tag, with today as an argument", async () => {
    const overview = await readMonthOverview("2026-03-12");

    expect(cacheTag).toHaveBeenCalledWith("data");
    expect(overview).toMatchObject({
      month: "2026-03",
      figures: { in: 0, out: 0, net: 0, saved: 0 },
      outflowsByCategory: [],
      largestOutflow: null,
      recentTransactions: [],
      upcomingToMonthEnd: [],
    });
  });
});
