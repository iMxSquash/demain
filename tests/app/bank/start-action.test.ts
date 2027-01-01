import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import en from "../../../messages/en.json";
import { startBankConnectionAction } from "../../../src/app/bank/actions";
import { createSession } from "../../../src/auth/sessions";
import { findSupportedBank } from "../../../src/domain/bank-registry";
import { type BankSource, BankSourceError } from "../../../src/domain/bank-source";
import { takePendingAuthorization } from "../../../src/ledger/bank-connections";
import { type AppDatabase, migrateDatabase, openDatabase } from "../../../src/storage/database";
import { settings } from "../../../src/storage/schema";
import { FAKE_BANK_URL, fakeBankSource } from "./fake-bank-source";

const BANK = "societe-generale";
const ADDRESS = "https://demain.example.com/bank/callback";
const NOW = new Date("2027-01-02T10:00:00.000Z");
const DAY_SECONDS = 24 * 60 * 60;

const mocks = vi.hoisted(() => ({
  sessionToken: undefined as string | undefined,
  headers: {} as Record<string, string>,
  openBankSource: vi.fn<() => BankSource | null>(),
  updateTag: vi.fn(),
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: () => (mocks.sessionToken === undefined ? undefined : { value: mocks.sessionToken }),
  }),
  headers: async () => new Headers(mocks.headers),
}));
vi.mock("next/server", () => ({ connection: async () => undefined }));
vi.mock("next/cache", () => ({ updateTag: mocks.updateTag }));
vi.mock("next/navigation", () => ({
  redirect: (location: string) => {
    throw new Error(`redirect:${location}`);
  },
}));
vi.mock("next-intl/server", () => ({
  getLocale: async () => "fr",
  getTranslations: async () => (key: keyof typeof en.feedback) => en.feedback[key],
}));
vi.mock("../../../src/app/bank/bank-source", () => ({ openBankSource: mocks.openBankSource }));

describe("leaving for the bank", () => {
  let dataDir: string;
  let db: AppDatabase;
  let source: ReturnType<typeof fakeBankSource>;

  beforeEach(() => {
    vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
    dataDir = mkdtempSync(path.join(tmpdir(), "demain-test-"));
    vi.stubEnv("DEMAIN_DATA_DIR", dataDir);
    db = openDatabase(dataDir);
    migrateDatabase(db);
    source = fakeBankSource(ADDRESS);
    mocks.openBankSource.mockReset().mockReturnValue(source);
    mocks.updateTag.mockReset();
    mocks.headers = { host: "demain.example.com", "x-forwarded-proto": "https" };
    mocks.sessionToken = createSession(db, NOW, { mfaPending: false });
  });

  afterEach(() => {
    db.$client.close();
    vi.useRealTimers();
    vi.unstubAllEnvs();
    rmSync(dataDir, { recursive: true, force: true });
  });

  const pending = () => db.select().from(settings).all();

  it("does nothing without a complete session", async () => {
    for (const token of [undefined, createSession(db, NOW, { mfaPending: true })]) {
      mocks.sessionToken = token;
      await expect(startBankConnectionAction(BANK)).rejects.toThrow("redirect:/login");
    }
    expect(mocks.openBankSource).not.toHaveBeenCalled();
    expect(pending()).toEqual([]);
  });

  it("gives the address of the bank, and remembers the start by its hash", async () => {
    expect(await startBankConnectionAction(BANK)).toEqual({
      status: "redirect",
      url: FAKE_BANK_URL,
    });

    const request = source.startAuthorization.mock.calls[0]![0];
    expect(request).toEqual({
      bank: findSupportedBank(BANK),
      validUntil: new Date(NOW.getTime() + (180 * DAY_SECONDS - 60) * 1000),
      state: expect.stringMatching(/^[\w-]{43}$/),
      redirectUrl: ADDRESS,
      language: "fr",
    });
    expect(JSON.stringify(pending())).not.toContain(request.state);
    expect(takePendingAuthorization(db, request.state, NOW)).toEqual({ bank: BANK });
    expect(mocks.updateTag).toHaveBeenCalledWith("data");
  });

  it.each([
    [90, 90],
    [365, 180],
  ])("for a bank that allows %i days, asks for %i less a minute", async (allowed, asked) => {
    source.findBank.mockResolvedValue({
      maximumConsentSeconds: allowed * DAY_SECONDS,
      requiredHeaders: [],
      isBeta: false,
    });

    await startBankConnectionAction(BANK);

    expect(source.startAuthorization.mock.calls[0]![0].validUntil).toEqual(
      new Date(NOW.getTime() + (asked * DAY_SECONDS - 60) * 1000),
    );
  });

  it("goes to the assistant without an application", async () => {
    mocks.openBankSource.mockReturnValue(null);

    expect(await startBankConnectionAction(BANK)).toEqual({
      status: "redirect",
      url: "/bank/setup",
    });
  });

  const application = { isProduction: true, isActive: true, redirectUrls: [ADDRESS] };

  it.each<[string, () => void, object]>([
    [
      "the address is not registered exactly",
      () =>
        source.getApplication.mockResolvedValue({ ...application, redirectUrls: [`${ADDRESS}/`] }),
      { message: en.feedback.bankRedirectMissing, setupStep: 3 },
    ],
    [
      "Demain is open over http",
      () => (mocks.headers = { host: "192.168.1.20:3000" }),
      { message: en.feedback.bankRedirectMissing, setupStep: 3 },
    ],
    [
      "no account is linked",
      () => source.getApplication.mockResolvedValue({ ...application, isActive: false }),
      { message: en.feedback.bankNotActive, setupStep: 4 },
    ],
    [
      "the bank is not offered",
      () => source.findBank.mockResolvedValue(null),
      { message: en.feedback.bankNotOffered },
    ],
    [
      "Enable Banking cannot be reached",
      () => source.getApplication.mockRejectedValue(new BankSourceError("unreachable")),
      { message: en.feedback.bankUnreachable },
    ],
  ])("refuses when %s, and stores nothing", async (_name, prepare, error) => {
    prepare();

    expect(await startBankConnectionAction(BANK)).toEqual({ status: "error", ...error });

    expect(source.startAuthorization).not.toHaveBeenCalled();
    expect(pending()).toEqual([]);
  });

  it("leads to the address step when Enable Banking itself refuses the address", async () => {
    source.startAuthorization.mockRejectedValue(new BankSourceError("redirectNotAllowed"));

    expect(await startBankConnectionAction(BANK)).toEqual({
      status: "error",
      message: en.feedback.bankRedirectMissing,
      setupStep: 3,
    });
  });

  it("refuses a bank that Demain does not know, and asks nothing", async () => {
    expect(await startBankConnectionAction("other")).toEqual({
      status: "error",
      message: en.feedback.bankNotOffered,
    });
    expect(mocks.openBankSource).not.toHaveBeenCalled();
  });
});
