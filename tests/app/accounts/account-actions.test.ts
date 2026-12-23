import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  createAccountAction,
  createQuietAccountAction,
  updateAccountAction,
} from "../../../src/app/accounts/actions";
import { FLASH_COOKIE } from "../../../src/app/feedback/flash-codec";
import { listAccounts } from "../../../src/ledger/accounts";
import { type AppDatabase, migrateDatabase, openDatabase } from "../../../src/storage/database";
import { translateKey } from "../translate-key";

const holder = vi.hoisted(() => ({ db: null as unknown, jar: new Map<string, string>() }));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    set: (name: string, value: string) => holder.jar.set(name, value),
    get: (name: string) => {
      const value = holder.jar.get(name);
      return value === undefined ? undefined : { value };
    },
  }),
}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`redirect ${url}`);
  },
}));
vi.mock("../../../src/app/data-cache", () => ({ refreshData: vi.fn() }));
vi.mock("../../../src/app/auth/session", () => ({ requireSession: async () => undefined }));
vi.mock("../../../src/app/translator", () => ({ getTranslator: async () => translateKey }));
vi.mock("../../../src/storage/with-database", () => ({
  withDatabase: <T>(work: (db: AppDatabase) => T): T => work(holder.db as AppDatabase),
}));

/** A valid submission of the account form. */
function newAccount(changes: Record<string, string> = {}): FormData {
  const formData = new FormData();
  const fields = {
    name: "Current",
    kind: "checking",
    currency: "EUR",
    openingDate: "2026-01-01",
    openingBalance: "0",
    openingBalanceSide: "credit",
    ...changes,
  };
  for (const [key, value] of Object.entries(fields)) formData.set(key, value);
  return formData;
}

describe("the actions of the account form", () => {
  let dataDir: string;
  let db: AppDatabase;

  beforeEach(() => {
    holder.jar.clear();
    dataDir = mkdtempSync(path.join(tmpdir(), "demain-test-"));
    db = openDatabase(dataDir);
    migrateDatabase(db);
    holder.db = db;
  });

  afterEach(() => {
    db.$client.close();
    rmSync(dataDir, { recursive: true, force: true });
  });

  it.each([
    ["tells it in a toast from a page", createAccountAction, true],
    ["stays silent in the add-transaction flow", createQuietAccountAction, false],
  ])("%s", async (_name, action, hasToast) => {
    expect(await action(null, newAccount())).toBeNull();

    expect(listAccounts(db)).toEqual([expect.objectContaining({ name: "Current" })]);
    expect(holder.jar.has(FLASH_COOKIE)).toBe(hasToast);
  });

  it("saves a changed account, says so and goes back to the list", async () => {
    await createQuietAccountAction(null, newAccount());
    const { id } = listAccounts(db)[0]!;

    await expect(updateAccountAction(id, null, newAccount({ name: "Joint" }))).rejects.toThrow(
      "redirect /accounts",
    );

    expect(listAccounts(db)).toEqual([expect.objectContaining({ id, name: "Joint" })]);
    expect(holder.jar.has(FLASH_COOKIE)).toBe(true);
  });

  it("stays on the edit form with the typed values when a change is refused", async () => {
    await createQuietAccountAction(null, newAccount());
    const { id } = listAccounts(db)[0]!;

    const state = await updateAccountAction(id, null, newAccount({ name: "" }));

    expect(state).toMatchObject({ field: "name", values: { name: "" } });
    expect(listAccounts(db)).toEqual([expect.objectContaining({ name: "Current" })]);
    expect(holder.jar.has(FLASH_COOKIE)).toBe(false);
  });
});
