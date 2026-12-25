import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { refreshData } from "../../../src/app/data-cache";
import { checkForUpdateAction, saveDailyUpdateCheckAction } from "../../../src/app/updates/actions";
import { scheduleDailyUpdateCheck } from "../../../src/app/updates/daily-check";
import {
  getUpdateStatus,
  isDailyUpdateCheckEnabled,
  saveReleaseAnswer,
  setDailyUpdateCheckEnabled,
} from "../../../src/ledger/update-check";
import { type AppDatabase, migrateDatabase, openDatabase } from "../../../src/storage/database";

const NOW = new Date("2026-12-25T12:00:00Z");

const holder = vi.hoisted(() => ({
  requireSession: vi.fn(async () => undefined),
  scheduled: [] as (() => Promise<void>)[],
}));

vi.mock("../../../src/app/data-cache", () => ({ refreshData: vi.fn() }));
vi.mock("../../../src/app/auth/session", () => ({ requireSession: holder.requireSession }));
vi.mock("next/server", () => ({
  after: (work: () => Promise<void>) => void holder.scheduled.push(work),
}));

describe("update check from the app", () => {
  let dataDir: string;
  let db: AppDatabase;
  const github = vi.fn<typeof fetch>();
  const logged = vi.spyOn(console, "error");

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"], now: NOW });
    vi.stubGlobal("fetch", github);
    github.mockReset().mockImplementation(async () => Response.json({ tag_name: "v0.2.0" }));
    logged.mockReset().mockImplementation(() => undefined);
    vi.mocked(refreshData).mockClear();
    holder.scheduled = [];
    dataDir = mkdtempSync(path.join(tmpdir(), "demain-test-"));
    vi.stubEnv("DEMAIN_DATA_DIR", dataDir);
    db = openDatabase(dataDir);
    migrateDatabase(db);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    db.$client.close();
    rmSync(dataDir, { recursive: true, force: true });
  });

  it("makes no outbound call with the default settings", () => {
    scheduleDailyUpdateCheck(NOW);

    expect(holder.scheduled).toHaveLength(0);
    expect(github).not.toHaveBeenCalled();
  });

  it("runs the due daily check after the response, once for several pages", async () => {
    setDailyUpdateCheckEnabled(db, true);
    scheduleDailyUpdateCheck(NOW);
    scheduleDailyUpdateCheck(NOW);
    expect(holder.scheduled).toHaveLength(2);
    // The pages are rendered: nothing was sent yet.
    expect(github).not.toHaveBeenCalled();

    for (const work of holder.scheduled) await work();

    expect(github).toHaveBeenCalledOnce();
    expect(getUpdateStatus(db, "0.1.0").update?.version).toBe("0.2.0");
    scheduleDailyUpdateCheck(new Date("2026-12-26T12:00:00Z"));
    expect(holder.scheduled).toHaveLength(2);
    scheduleDailyUpdateCheck(new Date("2026-12-26T12:00:01Z"));
    expect(holder.scheduled).toHaveLength(3);
  });

  it.each([
    ["the data was erased", (db: AppDatabase) => db.$client.exec("DELETE FROM settings"), null],
    ["the option was turned off", (db: AppDatabase) => setDailyUpdateCheckEnabled(db, false), null],
    [
      "the owner checked",
      (db: AppDatabase) => saveReleaseAnswer(db, { outcome: "noRelease" }, new Date()),
      "noRelease",
    ],
  ])("stores nothing when %s while GitHub answered", async (_, change, outcome) => {
    setDailyUpdateCheckEnabled(db, true);
    scheduleDailyUpdateCheck(NOW);
    github.mockImplementationOnce(async () => {
      change(db);
      return Response.json({ tag_name: "v0.2.0" });
    });

    await holder.scheduled[0]?.();

    expect(github).toHaveBeenCalledOnce();
    expect(getUpdateStatus(db, "0.1.0").outcome).toBe(outcome);
  });

  it("logs a daily check that cannot be stored instead of throwing", async () => {
    setDailyUpdateCheckEnabled(db, true);
    scheduleDailyUpdateCheck(NOW);
    db.$client.exec("DROP TABLE settings");

    await expect(holder.scheduled[0]?.()).resolves.toBeUndefined();

    expect(logged).toHaveBeenCalledOnce();
  });

  it("checks now without the daily check", async () => {
    await expect(checkForUpdateAction()).resolves.toEqual({ checked: true });

    expect(isDailyUpdateCheckEnabled(db)).toBe(false);
    expect(getUpdateStatus(db, "0.1.0").update?.version).toBe("0.2.0");
    expect(refreshData).toHaveBeenCalledOnce();
  });

  it("turns the daily check on and off, and refuses anything else", async () => {
    await expect(saveDailyUpdateCheckAction("true")).resolves.toEqual({ saved: true });
    expect(isDailyUpdateCheckEnabled(db)).toBe(true);
    await expect(saveDailyUpdateCheckAction("yes")).resolves.toEqual({ saved: false });
    await expect(saveDailyUpdateCheckAction(true)).resolves.toEqual({ saved: false });
    expect(isDailyUpdateCheckEnabled(db)).toBe(true);
    await expect(saveDailyUpdateCheckAction("false")).resolves.toEqual({ saved: true });
    expect(isDailyUpdateCheckEnabled(db)).toBe(false);
    expect(github).not.toHaveBeenCalled();
  });

  it("answers a storage failure without throwing", async () => {
    db.$client.exec("DROP TABLE settings");

    await expect(checkForUpdateAction()).resolves.toEqual({ checked: false });
    await expect(saveDailyUpdateCheckAction("true")).resolves.toEqual({ saved: false });

    expect(logged).toHaveBeenCalledTimes(2);
    expect(refreshData).not.toHaveBeenCalled();
  });

  it("refuses both actions without a session, with no call and nothing stored", async () => {
    const refusal = new Error("redirect:/login");
    holder.requireSession.mockRejectedValueOnce(refusal).mockRejectedValueOnce(refusal);

    await expect(checkForUpdateAction()).rejects.toThrow(refusal);
    await expect(saveDailyUpdateCheckAction("true")).rejects.toThrow(refusal);

    expect(github).not.toHaveBeenCalled();
    expect(isDailyUpdateCheckEnabled(db)).toBe(false);
  });
});
