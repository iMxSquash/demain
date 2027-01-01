import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { inspect } from "node:util";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import en from "../../../messages/en.json";
import { finishFromAddressAction } from "../../../src/app/bank/actions";
import { GET } from "../../../src/app/bank/callback/route";
import { decodeFlash, FLASH_COOKIE } from "../../../src/app/feedback/flash-codec";
import { createSession } from "../../../src/auth/sessions";
import { type BankSource, BankSourceError } from "../../../src/domain/bank-source";
import { savePendingAuthorization } from "../../../src/ledger/bank-connections";
import { BankCredentialsError } from "../../../src/storage/bank-credentials";
import { type AppDatabase, migrateDatabase, openDatabase } from "../../../src/storage/database";
import { bankAccounts, bankConnections, settings } from "../../../src/storage/schema";
import { FAKE_SESSION, fakeBankSource } from "./fake-bank-source";

const BANK = "societe-generale";
const LOCAL_ADDRESS = "https://localhost:3000/bank/callback";

const mocks = vi.hoisted(() => ({
  cookies: new Map<string, string>(),
  headers: {} as Record<string, string>,
  openBankSource: vi.fn<() => BankSource | null>(),
  revalidateTag: vi.fn(),
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => {
      const value = mocks.cookies.get(name);
      return value === undefined ? undefined : { value };
    },
    set: (name: string, value: string) => mocks.cookies.set(name, value),
  }),
  headers: async () => new Headers(mocks.headers),
}));
vi.mock("next/server", () => ({ connection: async () => undefined }));
vi.mock("next/cache", () => ({ revalidateTag: mocks.revalidateTag }));
vi.mock("next/navigation", () => ({
  redirect: (location: string) => {
    throw new Error(`redirect:${location}`);
  },
}));
vi.mock("next-intl/server", () => ({
  getTranslations: async () => (key: keyof typeof en.feedback) => en.feedback[key],
}));
vi.mock("../../../src/app/bank/bank-source", () => ({ openBankSource: mocks.openBankSource }));

describe("coming back from the bank", () => {
  let dataDir: string;
  let db: AppDatabase;
  let source: ReturnType<typeof fakeBankSource>;
  let logged: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    dataDir = mkdtempSync(path.join(tmpdir(), "demain-test-"));
    vi.stubEnv("DEMAIN_DATA_DIR", dataDir);
    db = openDatabase(dataDir);
    migrateDatabase(db);
    source = fakeBankSource(LOCAL_ADDRESS);
    mocks.openBankSource.mockReset().mockReturnValue(source);
    mocks.revalidateTag.mockReset();
    mocks.headers = { host: "localhost:3000" };
    signIn();
    logged = vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    logged.mockRestore();
    db.$client.close();
    vi.unstubAllEnvs();
    rmSync(dataDir, { recursive: true, force: true });
  });

  function signIn(mfaPending = false) {
    mocks.cookies.clear();
    mocks.cookies.set("demain_session", createSession(db, new Date(), { mfaPending }));
  }

  const start = (state = "secret-state", now = new Date()) =>
    savePendingAuthorization(db, { state, bank: BANK, now });

  const comeBack = (query: string) =>
    GET(new Request(`https://demain.example.com/bank/callback?${query}`));

  const toast = () => {
    const flash = decodeFlash(mocks.cookies.get(FLASH_COOKIE));
    return flash && `${flash.kind}:${flash.ref.key}`;
  };
  const connections = () => db.select().from(bankConnections).all();

  it("does nothing without a complete session", async () => {
    start();
    for (const isPending of [false, true]) {
      if (isPending) signIn(true);
      else mocks.cookies.clear();

      await expect(comeBack("code=secret-code&state=secret-state")).rejects.toThrow(
        "redirect:/login",
      );
      await expect(
        finishFromAddressAction(`${LOCAL_ADDRESS}?code=secret-code&state=secret-state`),
      ).rejects.toThrow("redirect:/login");
    }

    expect(mocks.openBankSource).not.toHaveBeenCalled();
    expect(db.select().from(settings).all()).toHaveLength(1);
  });

  it("stores a first session, then asks where the accounts go", async () => {
    start();

    await expect(comeBack("code=secret-code&state=secret-state")).rejects.toThrow(
      /^redirect:\/bank\/accounts$/,
    );

    expect(source.openSession).toHaveBeenCalledExactlyOnceWith("secret-code");
    expect(source.closeSession).not.toHaveBeenCalled();
    expect(connections()).toHaveLength(1);
    expect(mocks.revalidateTag).toHaveBeenCalledWith("data", { expire: 0 });
    expect(toast()).toBeNull();
  });

  describe("with a bank already connected", () => {
    beforeEach(async () => {
      start();
      await expect(comeBack("code=1&state=secret-state")).rejects.toThrow("redirect:");
      db.update(bankAccounts).set({ ignored: true }).run();
      start();
    });

    it("renews it and closes the previous session", async () => {
      source.openSession.mockResolvedValue({ ...FAKE_SESSION, sessionId: "session-2" });

      await expect(comeBack("code=2&state=secret-state")).rejects.toThrow(/^redirect:\/bank$/);

      expect(toast()).toBe("success:bankRenewed");
      expect(source.closeSession).toHaveBeenCalledExactlyOnceWith("secret-session");
      expect(connections()).toMatchObject([{ sessionId: "session-2" }]);
    });

    it("renews it even when the previous session cannot be closed", async () => {
      source.openSession.mockResolvedValue({ ...FAKE_SESSION, sessionId: "session-2" });
      source.closeSession.mockRejectedValue(new BankSourceError("unreachable"));

      await expect(comeBack("code=2&state=secret-state")).rejects.toThrow(/^redirect:\/bank$/);

      expect(toast()).toBe("success:bankRenewed");
      expect(logged).toHaveBeenCalledOnce();
      expect(String(logged.mock.calls)).not.toContain("secret");
    });

    it("does not close the session it has just been given again", async () => {
      await expect(comeBack("code=2&state=secret-state")).rejects.toThrow(/^redirect:\/bank$/);

      expect(source.closeSession).not.toHaveBeenCalled();
    });
  });

  it.each([
    ["an unknown state", "code=1&state=other"],
    ["no state", "code=1"],
    ["a state that is too long", `code=1&state=${"s".repeat(2049)}`],
    ["an unknown state and an error", "error=access_denied&state=other"],
  ])("refuses %s, and asks the bank nothing", async (_name, query) => {
    start();

    await expect(comeBack(query)).rejects.toThrow(/^redirect:\/bank$/);

    expect(toast()).toBe("error:bankReturnExpired");
    expect(mocks.openBankSource).not.toHaveBeenCalled();
    expect(connections()).toEqual([]);
  });

  it("refuses a return after 30 minutes, and a second one", async () => {
    start("secret-state", new Date(Date.now() - 31 * 60_000));
    await expect(comeBack("code=1&state=secret-state")).rejects.toThrow("redirect:");
    expect(toast()).toBe("error:bankReturnExpired");

    start();
    await expect(comeBack("code=1&state=secret-state")).rejects.toThrow("redirect:/bank/accounts");
    await expect(comeBack("code=1&state=secret-state")).rejects.toThrow(/^redirect:\/bank$/);
    expect(toast()).toBe("error:bankReturnExpired");
    expect(source.openSession).toHaveBeenCalledOnce();
  });

  it.each([
    ["error=access_denied", "bankCancelled"],
    ["error=server_error&error_description=secret-detail", "bankConnectionFailed"],
    ["error=server_error&code=1", "bankConnectionFailed"],
    ["error=", "bankConnectionFailed"],
    ["", "bankConnectionFailed"],
    [`code=${"c".repeat(2049)}`, "bankConnectionFailed"],
  ])("ends on the bank page for the answer '%.60s'", async (query, key) => {
    start();

    await expect(comeBack(`state=secret-state&${query}`)).rejects.toThrow(/^redirect:\/bank$/);

    expect(toast()).toBe(`error:${key}`);
    expect(source.openSession).not.toHaveBeenCalled();
    expect(connections()).toEqual([]);
    expect(logged).not.toHaveBeenCalled();
  });

  it.each<[string, () => void, string]>([
    [
      "the code is refused",
      () => source.openSession.mockRejectedValue(new BankSourceError("codeRefused")),
      "bankConnectionFailed",
    ],
    [
      "no account is shared",
      () => source.openSession.mockResolvedValue({ ...FAKE_SESSION, accounts: [] }),
      "bankNoAccount",
    ],
    [
      "no account can be read",
      () =>
        source.openSession.mockResolvedValue({
          ...FAKE_SESSION,
          accounts: FAKE_SESSION.accounts.map((account) => ({ ...account, uid: null })),
        }),
      "bankNoAccount",
    ],
    [
      "the application was removed",
      () => mocks.openBankSource.mockReturnValue(null),
      "bankCredentialsRefused",
    ],
    [
      "its file cannot be read",
      () =>
        mocks.openBankSource.mockImplementation(() => {
          throw new BankCredentialsError("fileUnreadable");
        }),
      "bankCredentialsRefused",
    ],
  ])("stores nothing when %s", async (_name, prepare, key) => {
    start();
    prepare();

    await expect(comeBack("code=1&state=secret-state")).rejects.toThrow(/^redirect:\/bank$/);

    expect(toast()).toBe(`error:${key}`);
    expect(connections()).toEqual([]);
    expect(mocks.revalidateTag).not.toHaveBeenCalled();
  });

  it("logs a write that fails without what the bank sent", async () => {
    start();
    db.$client.exec(
      "create trigger refuse before insert on bank_accounts begin select raise(abort, 'refused'); end",
    );

    await expect(comeBack("code=secret-code&state=secret-state")).rejects.toThrow(
      /^redirect:\/bank$/,
    );

    expect(toast()).toBe("error:bankConnectionFailed");
    expect(connections()).toEqual([]);
    expect(logged).toHaveBeenCalledOnce();
    const log = inspect(logged.mock.calls, { depth: null });
    expect(log).toContain("refused");
    expect(log).not.toMatch(/secret|FR76|hash-a/);
  });

  describe("by pasting the address of the page that did not open", () => {
    const address = `${LOCAL_ADDRESS}?code=secret-code&state=secret-state`;

    it("works once", async () => {
      start();

      await expect(finishFromAddressAction(` ${address}\n`)).rejects.toThrow(
        "redirect:/bank/accounts",
      );
      expect(connections()).toHaveLength(1);

      await expect(finishFromAddressAction(address)).rejects.toThrow(/^redirect:\/bank$/);
      expect(toast()).toBe("error:bankReturnExpired");
      expect(source.openSession).toHaveBeenCalledOnce();
    });

    it("is refused when Demain is not open on localhost", async () => {
      start();
      const closed: Record<string, string>[] = [
        { host: "demain.example.com", "x-forwarded-proto": "https" },
        { host: "192.168.1.20:3000" },
      ];
      for (const headers of closed) {
        mocks.headers = headers;
        expect(await finishFromAddressAction(address)).toEqual({
          status: "error",
          message: en.feedback.bankAddressUnreadable,
        });
      }
      expect(mocks.openBankSource).not.toHaveBeenCalled();
    });

    it.each([
      ["a text", "secret-code"],
      ["nothing", ""],
      ["another site", "https://example.com/bank/callback?code=1&state=secret-state"],
      ["another page", "https://localhost:3000/bank?code=1&state=secret-state"],
      ["no state", `${LOCAL_ADDRESS}?code=1`],
      ["something endless", `${address}${"a".repeat(20_000)}`],
      ["something else than a text", { href: address } as unknown as string],
    ])("refuses %s, and keeps the start for another try", async (_name, pasted) => {
      start();

      expect(await finishFromAddressAction(pasted)).toEqual({
        status: "error",
        message: en.feedback.bankAddressUnreadable,
      });

      expect(mocks.openBankSource).not.toHaveBeenCalled();
      expect(db.select().from(settings).all()).toHaveLength(1);
    });
  });
});
