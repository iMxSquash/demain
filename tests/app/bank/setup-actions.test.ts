import { generateKeyPairSync } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  checkBankApplicationAction,
  saveBankApplicationAction,
} from "../../../src/app/bank/setup/actions";
import { createSession } from "../../../src/auth/sessions";
import { BANK_CREDENTIALS_FILE_NAME } from "../../../src/storage/data-files";
import { migrateDatabase, openDatabase } from "../../../src/storage/database";
import { saveTestBankCredentials } from "../../bank-credentials";

const ID = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const ADDRESS = "https://demain.example.com/bank/callback";
const KEY_PEM = generateKeyPairSync("rsa", { modulusLength: 2048 })
  .privateKey.export({ type: "pkcs8", format: "pem" })
  .toString();

const mocks = vi.hoisted(() => ({
  sessionToken: undefined as string | undefined,
  updateTag: vi.fn(),
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: () => (mocks.sessionToken === undefined ? undefined : { value: mocks.sessionToken }),
  }),
  headers: async () => new Headers({ "x-forwarded-proto": "https", host: "demain.example.com" }),
}));
vi.mock("next/server", () => ({ connection: async () => undefined }));
vi.mock("next/cache", () => ({ updateTag: mocks.updateTag }));
vi.mock("next/navigation", () => ({
  redirect: (location: string) => {
    throw new Error(`redirect:${location}`);
  },
}));

describe("giving the Enable Banking application to Demain", () => {
  const api = vi.fn<typeof fetch>();
  let dataDir: string;
  let file: string;

  function signIn(mfaPending = false) {
    const db = openDatabase(dataDir);
    migrateDatabase(db);
    mocks.sessionToken = createSession(db, new Date(), { mfaPending });
    db.$client.close();
  }

  beforeEach(() => {
    dataDir = mkdtempSync(path.join(tmpdir(), "demain-test-"));
    file = path.join(dataDir, BANK_CREDENTIALS_FILE_NAME);
    vi.stubEnv("DEMAIN_DATA_DIR", dataDir);
    vi.stubGlobal("fetch", api);
    api.mockReset();
    mocks.updateTag.mockReset();
    signIn();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    rmSync(dataDir, { recursive: true, force: true });
  });

  const answer = (application: object = {}) =>
    api.mockImplementation(async () =>
      Response.json({
        environment: "PRODUCTION",
        active: true,
        redirect_urls: [ADDRESS],
        ...application,
      }),
    );

  function upload(name = `${ID}.pem`, content: BlobPart = KEY_PEM, typedId?: string): FormData {
    const formData = new FormData();
    formData.append("file", new File([content], name));
    if (typedId !== undefined) formData.set("applicationId", typedId);
    return formData;
  }

  const savedId = () =>
    (JSON.parse(readFileSync(file, "utf8")) as { applicationId: string }).applicationId;

  it("reads and sends nothing without a complete session", async () => {
    saveTestBankCredentials(dataDir);
    for (const token of ["absent", "pending"]) {
      if (token === "absent") mocks.sessionToken = undefined;
      else signIn(true);
      const formData = upload();
      const read = vi.spyOn(formData, "getAll");

      await expect(saveBankApplicationAction(formData)).rejects.toThrow("redirect:/login");
      await expect(checkBankApplicationAction()).rejects.toThrow("redirect:/login");
      expect(read).not.toHaveBeenCalled();
    }
    expect(api).not.toHaveBeenCalled();
    expect(savedId()).not.toBe(ID);
  });

  it.each([`${ID}.pem`, `${ID} (1).pem`])("saves the good file named %s", async (name) => {
    answer();

    expect(await saveBankApplicationAction(upload(name))).toEqual({ status: "ready" });
    expect(savedId()).toBe(ID);
    expect(mocks.updateTag).toHaveBeenCalled();
  });

  it("asks for the id when the name has none, then takes the typed one", async () => {
    answer();

    expect(await saveBankApplicationAction(upload("key.pem"))).toEqual({
      status: "refused",
      problem: "idInvalid",
    });
    expect(api).not.toHaveBeenCalled();
    expect(existsSync(file)).toBe(false);

    expect(await saveBankApplicationAction(upload("key.pem", KEY_PEM, ` ${ID} `))).toEqual({
      status: "ready",
    });
    expect(savedId()).toBe(ID);
  });

  it.each<[string, () => void, string]>([
    [
      "refused",
      () => api.mockResolvedValue(new Response("{}", { status: 401 })),
      "credentialsRefused",
    ],
    ["a Sandbox one", () => answer({ environment: "SANDBOX" }), "sandbox"],
    [
      "sent while the service is unreachable",
      () => api.mockRejectedValue(new Error("down")),
      "unreachable",
    ],
    [
      "sent while the service fails",
      () => api.mockResolvedValue(new Response("", { status: 500 })),
      "unreachable",
    ],
  ])("keeps the previous file when the new one is %s", async (_name, prepare, problem) => {
    saveTestBankCredentials(dataDir);
    const previous = readFileSync(file, "utf8");
    prepare();

    expect(await saveBankApplicationAction(upload())).toEqual({ status: "refused", problem });
    expect(readFileSync(file, "utf8")).toBe(previous);
    expect(mocks.updateTag).not.toHaveBeenCalled();
  });

  it("tells a missing address, then no linked account, then ready", async () => {
    answer({ redirect_urls: [`${ADDRESS}/`], active: false });
    const missing = { status: "todo", problem: "redirectMissing" };
    expect(await saveBankApplicationAction(upload())).toEqual(missing);
    expect(savedId()).toBe(ID);
    expect(await checkBankApplicationAction()).toEqual(missing);

    answer({ active: false });
    expect(await checkBankApplicationAction()).toEqual({ status: "todo", problem: "inactive" });

    answer();
    expect(await checkBankApplicationAction()).toEqual({ status: "ready" });
  });

  it.each<[string, () => FormData]>([
    ["over 16 KB", () => upload(`${ID}.pem`, KEY_PEM + " ".repeat(16 * 1024))],
    ["empty", () => upload(`${ID}.pem`, "")],
    ["not a key", () => upload(`${ID}.pem`, "hello")],
    ["absent", () => new FormData()],
    [
      "given twice",
      () => {
        const formData = upload();
        formData.append("file", new File([KEY_PEM], `${ID}.pem`));
        return formData;
      },
    ],
  ])("refuses a file that is %s, and asks nothing", async (_name, form) => {
    expect(await saveBankApplicationAction(form())).toEqual({
      status: "refused",
      problem: "keyInvalid",
    });
    expect(api).not.toHaveBeenCalled();
    expect(existsSync(file)).toBe(false);
  });

  it("has nothing to check without a file, or with one that cannot be used", async () => {
    const refused = { status: "refused", problem: "keyInvalid" };
    expect(await checkBankApplicationAction()).toEqual(refused);

    writeFileSync(file, "{}");
    expect(await checkBankApplicationAction()).toEqual(refused);
    expect(api).not.toHaveBeenCalled();
  });

  it("says nothing of the data folder when the file cannot be written", async () => {
    api.mockImplementation(async () => {
      rmSync(dataDir, { recursive: true });
      return Response.json({ environment: "PRODUCTION", active: true, redirect_urls: [ADDRESS] });
    });

    const error: unknown = await saveBankApplicationAction(upload()).catch((thrown) => thrown);
    expect(error).toEqual(new Error("The Enable Banking application could not be saved"));
    expect(mocks.updateTag).not.toHaveBeenCalled();
  });

  it("answers with neither the id, the key nor the content of the file, and logs nothing", async () => {
    const logs = (["log", "info", "warn", "error", "debug"] as const).map((method) =>
      vi.spyOn(console, method).mockImplementation(() => {}),
    );
    const answers: unknown[] = [];
    answer({ redirect_urls: [] });
    answers.push(await saveBankApplicationAction(upload()), await checkBankApplicationAction());
    answer();
    answers.push(await saveBankApplicationAction(upload()), await checkBankApplicationAction());
    answers.push(await saveBankApplicationAction(upload(`${ID}.pem`, "hello")));
    answer({ environment: "SANDBOX" });
    answers.push(await saveBankApplicationAction(upload()));
    api.mockRejectedValue(new Error("down"));
    answers.push(await saveBankApplicationAction(upload()));

    for (const log of logs) {
      expect(log).not.toHaveBeenCalled();
      log.mockRestore();
    }
    for (const check of answers) {
      expect(
        Object.keys(check as object).filter((key) => !["status", "problem"].includes(key)),
      ).toEqual([]);
      expect(JSON.stringify(check)).not.toContain(ID);
    }
  });
});
