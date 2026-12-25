import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { setEcbFetchEnabled } from "../../src/ledger/exchange-rates";
import { listOutboundCalls } from "../../src/ledger/outbound-calls";
import { setDailyUpdateCheckEnabled } from "../../src/ledger/update-check";
import { type AppDatabase, migrateDatabase, openDatabase } from "../../src/storage/database";
import { writeUpdaterStatus } from "../../src/storage/update-files";

const NOW = new Date("2026-12-25T12:00:00Z");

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

  it("has the ECB rates, the update check and the update download, all off by default", () => {
    expect(listOutboundCalls(db, NOW, "docker")).toEqual([
      { key: "ecbRates", isEnabled: false },
      { key: "updateCheck", isEnabled: false },
      { key: "updateDownload", isEnabled: false },
    ]);
  });

  it("follows each setting", () => {
    setEcbFetchEnabled(db, true);
    expect(listOutboundCalls(db, NOW, "docker")).toEqual([
      { key: "ecbRates", isEnabled: true },
      { key: "updateCheck", isEnabled: false },
      { key: "updateDownload", isEnabled: false },
    ]);
    setEcbFetchEnabled(db, false);
    setDailyUpdateCheckEnabled(db, true);
    expect(listOutboundCalls(db, NOW, "docker")).toEqual([
      { key: "ecbRates", isEnabled: false },
      { key: "updateCheck", isEnabled: true },
      { key: "updateDownload", isEnabled: false },
    ]);
  });

  it("says that updates are downloaded once the updater is there", () => {
    writeUpdaterStatus(dataDir, { seenAt: NOW, progress: { state: "idle" } });

    expect(listOutboundCalls(db, NOW, "docker").at(-1)).toEqual({
      key: "updateDownload",
      isEnabled: true,
    });
    expect(listOutboundCalls(db, NOW, "systemd").at(-1)).toEqual({
      key: "updateBuild",
      isEnabled: true,
    });
  });
});
