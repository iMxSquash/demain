import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { refreshData } from "../../../src/app/data-cache";
import { saveDefaultPaymentModeAction } from "../../../src/app/settings/actions";
import { getDefaultPaymentMode } from "../../../src/ledger/default-payment-mode";
import { type AppDatabase, migrateDatabase, openDatabase } from "../../../src/storage/database";

const holder = vi.hoisted(() => ({
  db: null as unknown,
  requireSession: vi.fn(async () => undefined),
}));

vi.mock("../../../src/app/data-cache", () => ({ refreshData: vi.fn() }));
vi.mock("../../../src/app/auth/session", () => ({ requireSession: holder.requireSession }));
vi.mock("../../../src/storage/with-database", () => ({
  withDatabase: <T>(work: (db: AppDatabase) => T): T => work(holder.db as AppDatabase),
}));

describe("saving the default payment mode from the settings", () => {
  let dataDir: string;
  let db: AppDatabase;

  beforeEach(() => {
    holder.requireSession.mockClear();
    vi.mocked(refreshData).mockClear();
    dataDir = mkdtempSync(path.join(tmpdir(), "demain-test-"));
    db = openDatabase(dataDir);
    migrateDatabase(db);
    holder.db = db;
  });

  afterEach(() => {
    db.$client.close();
    rmSync(dataDir, { recursive: true, force: true });
  });

  it("stores the chosen mode, refreshes the cached reads and says it is saved", async () => {
    await expect(saveDefaultPaymentModeAction("direct_debit")).resolves.toEqual({ saved: true });

    expect(holder.requireSession).toHaveBeenCalledOnce();
    expect(getDefaultPaymentMode(db)).toBe("direct_debit");
    expect(refreshData).toHaveBeenCalledOnce();
  });

  // Only a tampered post can send one of these.
  it.each(["cheque", "", undefined, null])(
    "stores nothing for the unknown mode %j",
    async (mode) => {
      await expect(saveDefaultPaymentModeAction(mode)).resolves.toEqual({ saved: false });

      expect(getDefaultPaymentMode(db)).toBe("card");
      expect(refreshData).not.toHaveBeenCalled();
    },
  );

  it("logs an unexpected failure and says nothing is saved", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);
    holder.db = null;

    await expect(saveDefaultPaymentModeAction("transfer")).resolves.toEqual({ saved: false });

    expect(logged).toHaveBeenCalledOnce();
    logged.mockRestore();
  });

  it("checks the session before reading the choice", async () => {
    holder.requireSession.mockRejectedValueOnce(new Error("redirect:/login"));

    await expect(saveDefaultPaymentModeAction("transfer")).rejects.toThrow("redirect:/login");
    expect(getDefaultPaymentMode(db)).toBe("card");
  });
});
