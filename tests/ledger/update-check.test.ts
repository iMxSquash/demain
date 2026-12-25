import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { writeSetting } from "../../src/ledger/settings";
import {
  checkForUpdate,
  getUpdateStatus,
  isUpdateCheckDue,
  setDailyUpdateCheckEnabled,
} from "../../src/ledger/update-check";
import { type AppDatabase, migrateDatabase, openDatabase } from "../../src/storage/database";

const NOW = new Date("2026-12-25T12:00:00Z");
const LATER = new Date("2026-12-26T12:00:01Z");

describe("update check", () => {
  let dataDir: string;
  let db: AppDatabase;
  const github = vi.fn<typeof fetch>();

  beforeEach(() => {
    vi.stubGlobal("fetch", github);
    github.mockReset();
    dataDir = mkdtempSync(path.join(tmpdir(), "demain-test-"));
    db = openDatabase(dataDir);
    migrateDatabase(db);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    db.$client.close();
    rmSync(dataDir, { recursive: true, force: true });
  });

  const isDue = (now: Date) => isUpdateCheckDue(getUpdateStatus(db, "0.1.0"), now);
  const answerRelease = (body: unknown) => github.mockResolvedValueOnce(Response.json(body));

  it("is never due with the default settings", () => {
    expect(isDue(NOW)).toBe(false);
    expect(getUpdateStatus(db, "0.1.0")).toEqual({
      isDaily: false,
      checkedAt: null,
      outcome: null,
      update: null,
    });
    expect(github).not.toHaveBeenCalled();
  });

  it("is due when turned on, then again once the last check is over 24 hours old", async () => {
    setDailyUpdateCheckEnabled(db, true);
    expect(isDue(NOW)).toBe(true);

    answerRelease({ tag_name: "v0.1.0" });
    await checkForUpdate(db, NOW);

    expect(isDue(NOW)).toBe(false);
    expect(isDue(LATER)).toBe(true);
    setDailyUpdateCheckEnabled(db, false);
    expect(isDue(LATER)).toBe(false);
  });

  it("sends one request to the official repository, with a timeout and nothing else", async () => {
    answerRelease({ tag_name: "v0.2.0" });

    await checkForUpdate(db, NOW);

    expect(github).toHaveBeenCalledOnce();
    const [url, init] = github.mock.calls[0] ?? [];
    expect(url).toBe("https://api.github.com/repos/iMxSquash/demain/releases/latest");
    expect(init).toEqual({
      headers: { accept: "application/vnd.github+json", "user-agent": "demain" },
      cache: "no-store",
      signal: expect.any(AbortSignal) as AbortSignal,
    });
  });

  it("builds the link from the validated version, never from the answer", async () => {
    answerRelease({ tag_name: "v0.2.0", html_url: "https://evil.example/", body: "notes" });

    await checkForUpdate(db, NOW);

    expect(getUpdateStatus(db, "0.1.0")).toEqual({
      isDaily: false,
      checkedAt: NOW,
      outcome: "found",
      update: {
        version: "0.2.0",
        notesUrl: "https://github.com/iMxSquash/demain/releases/tag/v0.2.0",
      },
    });
  });

  it("forgets the update once that version, or a newer one, is installed", async () => {
    answerRelease({ tag_name: "v0.2.0" });
    await checkForUpdate(db, NOW);

    expect(getUpdateStatus(db, "0.2.0").update).toBeNull();
    expect(getUpdateStatus(db, "0.3.0-rc.1").update).toBeNull();
    expect(getUpdateStatus(db, "0.2.0-rc.1").update?.version).toBe("0.2.0");
  });

  it.each([
    [404, "noRelease"],
    [403, "limitReached"],
    [429, "limitReached"],
    [500, "unreachable"],
  ])("types the status %i as %s", async (status, outcome) => {
    github.mockResolvedValueOnce(new Response("{}", { status }));

    await checkForUpdate(db, NOW);

    expect(getUpdateStatus(db, "0.1.0")).toMatchObject({ checkedAt: NOW, outcome, update: null });
  });

  it.each([new TypeError("fetch failed"), new DOMException("timed out", "TimeoutError")])(
    "types a failed request as unreachable (%s)",
    async (error) => {
      github.mockRejectedValueOnce(error);

      await checkForUpdate(db, NOW);

      expect(getUpdateStatus(db, "0.1.0").outcome).toBe("unreachable");
    },
  );

  it.each([
    {},
    null,
    { tag_name: 2 },
    { tag_name: "0.2.0" },
    { tag_name: "nightly" },
    { tag_name: "v0.2.0/../../../evil" },
  ])("announces nothing for the unexpected answer %j", async (body) => {
    answerRelease(body);

    await checkForUpdate(db, NOW);

    expect(getUpdateStatus(db, "0.1.0")).toMatchObject({ outcome: "unreachable", update: null });
  });

  it("keeps a known update when a later check fails, and drops it when no release is left", async () => {
    answerRelease({ tag_name: "v0.2.0" });
    await checkForUpdate(db, NOW);

    github.mockResolvedValueOnce(new Response("", { status: 429 }));
    await checkForUpdate(db, LATER);
    expect(getUpdateStatus(db, "0.1.0")).toMatchObject({
      checkedAt: LATER,
      outcome: "limitReached",
      update: { version: "0.2.0" },
    });

    github.mockResolvedValueOnce(new Response("", { status: 404 }));
    await checkForUpdate(db, LATER);
    expect(getUpdateStatus(db, "0.1.0").update).toBeNull();
  });

  it.each(["not json", '{"checkedAt":"yesterday"}'])(
    "reads the unreadable stored result %j as no check",
    (stored) => {
      writeSetting(db, "update_check_last", stored);

      expect(getUpdateStatus(db, "0.1.0")).toMatchObject({ checkedAt: null, update: null });
    },
  );
});
