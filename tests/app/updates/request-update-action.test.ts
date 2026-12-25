import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { APP_VERSION } from "../../../src/app-version";
import { loginLimiter } from "../../../src/app/auth/limiters";
import { requestUpdateAction } from "../../../src/app/updates/actions";
import { GET } from "../../../src/app/updates/progress/route";
import { describeLastUpdate } from "../../../src/app/updates/update-status";
import { setupOwner } from "../../../src/auth/owner";
import { createSession } from "../../../src/auth/sessions";
import { saveReleaseAnswer } from "../../../src/ledger/update-check";
import { type AppDatabase, migrateDatabase, openDatabase } from "../../../src/storage/database";
import { readPendingRequest, writeUpdaterStatus } from "../../../src/storage/update-files";

const PASSWORD = "a long enough passphrase";
const SETUP_TOKEN = "setup-token-of-at-least-thirty-two-characters";
const CLIENT = "203.0.113.9";
const OFFERED = "99.0.0";

const mocks = vi.hoisted(() => ({
  sessionToken: undefined as string | undefined,
  updateTag: vi.fn(),
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: () => (mocks.sessionToken === undefined ? undefined : { value: mocks.sessionToken }),
  }),
  headers: async () => new Headers({ "x-forwarded-for": CLIENT }),
}));
vi.mock("next/server", () => ({ connection: async () => undefined }));
vi.mock("next/cache", () => ({ updateTag: mocks.updateTag }));
vi.mock("next/navigation", () => ({
  redirect: (location: string) => {
    throw new Error(`redirect:${location}`);
  },
}));
vi.mock("next-intl/server", () => ({ getTranslations: async () => (key: string) => key }));

describe("asking for an update", () => {
  let dataDir: string;
  let db: AppDatabase;

  beforeEach(async () => {
    dataDir = mkdtempSync(path.join(tmpdir(), "demain-test-"));
    vi.stubEnv("DEMAIN_DATA_DIR", dataDir);
    vi.stubEnv("DEMAIN_SETUP_TOKEN", "");
    db = openDatabase(dataDir);
    migrateDatabase(db);
    const now = new Date();
    await setupOwner(db, {
      providedToken: SETUP_TOKEN,
      expectedToken: SETUP_TOKEN,
      password: PASSWORD,
      now,
    });
    mocks.sessionToken = createSession(db, now, { mfaPending: false });
    mocks.updateTag.mockClear();
    saveReleaseAnswer(db, { outcome: "found", version: OFFERED }, now);
    writeUpdaterStatus(dataDir, { seenAt: now, progress: { state: "idle" } });
    loginLimiter.reset(CLIENT);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    db.$client.close();
    rmSync(dataDir, { recursive: true, force: true });
  });

  const requested = () => readPendingRequest(dataDir, new Date())?.version ?? null;
  function submit(password = PASSWORD, version = OFFERED) {
    const form = new FormData();
    form.set("password", password);
    form.set("version", version);
    return requestUpdateAction(null, form);
  }

  it("leaves a request for the version shown, and refreshes the page", async () => {
    await expect(submit()).resolves.toBeNull();

    expect(requested()).toBe(OFFERED);
    expect(mocks.updateTag).toHaveBeenCalledOnce();
  });

  it("asks for nothing with a wrong password", async () => {
    await expect(submit("not the password")).resolves.toEqual({
      field: "password",
      message: "authPasswordWrong",
    });

    expect(requested()).toBeNull();
  });

  it("refuses a visitor without a session, or without the second factor", async () => {
    mocks.sessionToken = undefined;
    await expect(submit()).rejects.toThrow("redirect:/login");
    mocks.sessionToken = createSession(db, new Date(), { mfaPending: true });
    await expect(submit()).rejects.toThrow("redirect:/login");

    expect(requested()).toBeNull();
  });

  it("refuses another version than the one on offer", async () => {
    await expect(submit(PASSWORD, "98.0.0")).resolves.toEqual({ message: "updateNotOffered" });
    saveReleaseAnswer(db, { outcome: "found", version: APP_VERSION }, new Date());
    await expect(submit(PASSWORD, APP_VERSION)).resolves.toEqual({ message: "updateNotOffered" });

    expect(requested()).toBeNull();
  });

  it("refuses a second request, and a request nobody would read", async () => {
    await submit();
    await expect(submit()).resolves.toEqual({ message: "updateRunning" });

    rmSync(path.join(dataDir, "update-request.json"));
    rmSync(path.join(dataDir, "update-status.json"));
    await expect(submit()).resolves.toEqual({ message: "updaterMissing" });
    expect(existsSync(path.join(dataDir, "update-request.json"))).toBe(false);
  });

  it("says so when the request cannot be made", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);
    db.$client.exec("DROP TABLE settings");

    await expect(submit()).resolves.toEqual({ message: "updateRequestFailed" });

    expect(logged).toHaveBeenCalledOnce();
  });

  it("answers the progress to a complete session only", async () => {
    await submit();
    const response = await GET();
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).toEqual({
      installed: APP_VERSION,
      updater: { state: "waiting", version: OFFERED },
    });

    mocks.sessionToken = createSession(db, new Date(), { mfaPending: true });
    expect((await GET()).status).toBe(401);
    mocks.sessionToken = undefined;
    expect((await GET()).status).toBe(401);
  });
});

describe("the last update", () => {
  const now = new Date("2026-12-25T12:00:00Z");
  const hoursAgo = (hours: number) => new Date(now.getTime() - hours * 3_600_000);
  const context = { installed: "0.2.0", offered: "0.3.0", now };

  it("is confirmed for a day, by the version it installed", () => {
    const succeeded = (version: string, hours: number) =>
      ({ state: "succeeded", version, finishedAt: hoursAgo(hours) }) as const;

    expect(describeLastUpdate(succeeded("0.2.0", 1), context)).toEqual({
      version: "0.2.0",
      failure: null,
    });
    expect(describeLastUpdate(succeeded("0.2.0", 24), context)).toBeNull();
    expect(describeLastUpdate(succeeded("0.1.0", 1), context)).toBeNull();
  });

  it("is reported as failed while its version is still the one on offer", () => {
    const failed = (version: string) =>
      ({ state: "failed", version, finishedAt: hoursAgo(48), reason: "start" }) as const;

    expect(describeLastUpdate(failed("0.3.0"), context)).toEqual({
      version: "0.3.0",
      failure: "start",
    });
    expect(describeLastUpdate(failed("0.2.0"), context)).toBeNull();
    expect(describeLastUpdate({ state: "idle" }, context)).toBeNull();
    expect(describeLastUpdate(null, context)).toBeNull();
  });
});
