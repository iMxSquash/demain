import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { loginLimiter } from "../../../src/app/auth/limiters";
import { deleteAllDataAction } from "../../../src/app/settings/actions";
import { setupOwner } from "../../../src/auth/owner";
import { createSession, getSession } from "../../../src/auth/sessions";
import type { MessageRef } from "../../../src/domain/message";
import { type AppDatabase, migrateDatabase, openDatabase } from "../../../src/storage/database";
import { accounts } from "../../../src/storage/schema";

const PASSWORD = "a long enough passphrase";
const SETUP_TOKEN = "setup-token-of-at-least-thirty-two-characters";
const CLIENT = "203.0.113.7";
const MAX_FAILURES = 5;

const mocks = vi.hoisted(() => ({
  sessionToken: undefined as string | undefined,
  updateTag: vi.fn(),
  flashes: [] as [kind: string, key: string][],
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
vi.mock("../../../src/app/feedback/flash", () => ({
  flashSuccess: async (key: string) => mocks.flashes.push(["success", key]),
  flashError: async (ref: MessageRef) => mocks.flashes.push(["error", ref.key]),
}));

describe("deleting all data from the settings", () => {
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
    db.insert(accounts)
      .values({
        name: "Checking",
        kind: "checking",
        currency: "EUR",
        openingDate: "2026-01-01",
        openingBalance: 1,
      })
      .run();
    mocks.updateTag.mockClear();
    mocks.flashes.length = 0;
    loginLimiter.reset(CLIENT);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    db.$client.close();
    rmSync(dataDir, { recursive: true, force: true });
  });

  const accountCount = () => db.select().from(accounts).all().length;

  function submit(password: string) {
    const form = new FormData();
    form.set("password", password);
    return deleteAllDataAction(null, form);
  }

  it("erases everything, refreshes the cached reads and opens the home page, still signed in", async () => {
    await expect(submit(PASSWORD)).rejects.toThrow("redirect:/");

    expect(accountCount()).toBe(0);
    expect(mocks.updateTag).toHaveBeenCalledOnce();
    expect(mocks.flashes).toEqual([["success", "dataErased"]]);
    expect(getSession(db, mocks.sessionToken!, new Date())).toEqual({ mfaPending: false });
  });

  it("a wrong password erases nothing and uses up the attempts of the sign-in", async () => {
    for (let attempt = 0; attempt < MAX_FAILURES; attempt++) {
      await expect(submit("not the password")).resolves.toEqual({
        field: "password",
        message: "authPasswordWrong",
      });
    }

    expect(loginLimiter.check(CLIENT, Date.now()).allowed).toBe(false);
    // Locked out, the right password is refused too.
    await expect(submit(PASSWORD)).resolves.toEqual({
      field: "password",
      message: "authTooManyAttempts",
    });
    expect(accountCount()).toBe(1);
    expect(mocks.updateTag).not.toHaveBeenCalled();
  });

  it("refuses a visitor without a session, even with the right password", async () => {
    mocks.sessionToken = undefined;

    await expect(submit(PASSWORD)).rejects.toThrow("redirect:/login");

    expect(accountCount()).toBe(1);
  });

  it("refuses a session that still waits for the second factor", async () => {
    mocks.sessionToken = createSession(db, new Date(), { mfaPending: true });

    await expect(submit(PASSWORD)).rejects.toThrow("redirect:/login");

    expect(accountCount()).toBe(1);
  });

  it("says that nothing was erased when the deletion fails", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);
    db.$client.exec(
      "create trigger refuse before delete on accounts begin select raise(abort, 'refused'); end",
    );

    await expect(submit(PASSWORD)).resolves.toEqual({ message: "dataEraseFailed" });

    expect(accountCount()).toBe(1);
    expect(logged).toHaveBeenCalledOnce();
  });

  it("tells the user when traces of the erased data may remain", { timeout: 15_000 }, async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);
    // An open read keeps the write-ahead log from being truncated.
    db.$client.exec("begin");
    accountCount();

    await expect(submit(PASSWORD)).rejects.toThrow("redirect:/");

    db.$client.exec("commit");
    expect(accountCount()).toBe(0);
    expect(mocks.flashes).toEqual([["error", "dataTracesLeft"]]);
    expect(logged).toHaveBeenCalledOnce();
  });
});
