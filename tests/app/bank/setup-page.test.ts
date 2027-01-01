import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { createTranslator } from "next-intl";
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createSession } from "../../../src/auth/sessions";
import { loadMessages } from "../../../src/i18n/message-files";
import { BANK_CREDENTIALS_FILE_NAME } from "../../../src/storage/data-files";
import { migrateDatabase, openDatabase } from "../../../src/storage/database";
import { bankConnections } from "../../../src/storage/schema";
import { saveTestBankCredentials } from "../../bank-credentials";
import { renderPage, textOf } from "../render-page";

const request = vi.hoisted(() => ({
  sessionToken: undefined as string | undefined,
  headers: {} as Record<string, string>,
  locale: "en" as "en" | "fr",
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: () => (request.sessionToken === undefined ? undefined : { value: request.sessionToken }),
  }),
  headers: async () => new Headers(request.headers),
}));
vi.mock("next/navigation", () => ({
  redirect: (location: string) => {
    throw new Error(`redirect:${location}`);
  },
  useRouter: () => ({ push: () => undefined }),
}));
vi.mock("next/cache", () => ({ cacheTag: () => undefined, cacheLife: () => undefined }));
vi.mock("next/server", () => ({ connection: async () => undefined }));
vi.mock("next-intl/server", () => ({
  getLocale: async () => request.locale,
  getTranslations: async (namespace: string) =>
    createTranslator({ locale: request.locale, messages: loadMessages(request.locale), namespace }),
}));
vi.mock("../../../src/app/bank/setup/actions", () => ({}));

const SIGN_IN = "https://enablebanking.com/sign-in/";
const APPLICATIONS = "https://enablebanking.com/cp/applications";
const HEADINGS = [
  "Create your Enable Banking account",
  "Register Demain",
  "Give the file to Demain",
  "Link your bank account",
] as const;

describe("the setup assistant", () => {
  const api = vi.fn<typeof fetch>();
  let dataDir: string;

  beforeEach(() => {
    dataDir = mkdtempSync(path.join(tmpdir(), "demain-test-"));
    vi.stubEnv("DEMAIN_DATA_DIR", dataDir);
    vi.stubEnv("DEMAIN_SOURCE_URL", "https://git.example.org/me/demain");
    vi.stubGlobal("fetch", api);
    request.headers = { "x-forwarded-proto": "https", host: "demain.example.com" };
    request.locale = "en";
    const db = openDatabase(dataDir);
    migrateDatabase(db);
    request.sessionToken = createSession(db, new Date(), { mfaPending: false });
    db.$client.close();
  });

  afterEach(() => {
    // Opening a page sends nothing.
    expect(api).not.toHaveBeenCalled();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    rmSync(dataDir, { recursive: true, force: true });
  });

  async function renderSetup(step?: string): Promise<string> {
    const { default: SetupPage } = await import("../../../src/app/bank/setup/page");
    const { SetupAssistant } = await import("../../../src/app/bank/setup/setup-assistant");
    const searchParams = Promise.resolve(step === undefined ? {} : { step });
    return renderPage(
      (await SetupPage({ searchParams } as Parameters<typeof SetupPage>[0])) as ReactElement,
      [SetupAssistant],
      request.locale,
    );
  }

  function expectStep(html: string, step: 1 | 2 | 3 | 4) {
    expect(textOf(html)).toContain(`Step ${step} of 4`);
    for (const [index, heading] of HEADINGS.entries()) {
      if (index + 1 === step) expect(html).toContain(`${heading}</h2>`);
      else expect(html).not.toContain(`${heading}</h2>`);
    }
  }

  it("sends a visitor without a session to the login page", async () => {
    request.sessionToken = undefined;

    await expect(renderSetup()).rejects.toThrow("redirect:/login");
  });

  it("step 1 explains Enable Banking, opens it in a new tab and leads to step 2", async () => {
    const html = await renderSetup("1");

    expectStep(html, 1);
    expect(html).toMatch(/<a [^>]*href="https:\/\/enablebanking\.com\/sign-in\/"[^>]*>/);
    expect(html).toContain('target="_blank" rel="noopener noreferrer"');
    expect(textOf(html)).toContain("Open Enable Banking (new tab)");
    expect(html).toContain('href="/bank/setup?step=2"');
  });

  it("step 2 gives every value to copy, and the names of Enable Banking in English", async () => {
    request.locale = "fr";
    const html = await renderSetup("2");

    expect(html).toContain("Enregistrez Demain</h2>");
    expect(html.match(/<ol/g)).toHaveLength(1);
    const values = [...html.matchAll(/<code[^>]*>([^<]*)<\/code>/g)].map(([, value]) => value);
    expect(values).toEqual([
      "Demain",
      "https://demain.example.com/bank/callback",
      "Personal budget, for my own accounts",
      "https://git.example.org/me/demain/blob/HEAD/docs/BANK-SYNC.md",
    ]);
    const english = [...html.matchAll(/<span lang="en"[^>]*>([^<]*)<\/span>/g)].map(
      ([, name]) => name,
    );
    for (const name of [
      "Production",
      "Generate in the browser",
      "Register",
      "Application name",
      "Allowed redirect URLs",
      "Application description",
      "Data protection email",
    ]) {
      expect(english).toContain(name);
    }
    expect(html).toContain(`href="${APPLICATIONS}"`);
    expect(html).toContain('href="/bank/setup?step=3"');
  });

  it("step 3 takes one .pem file, and has no next step before it", async () => {
    const html = await renderSetup("3");

    expectStep(html, 3);
    expect(html).toMatch(
      /<input[^>]*accept="\.pem"[^>]*type="file"|<input[^>]*type="file"[^>]*accept="\.pem"/,
    );
    expect(html).not.toContain('href="/bank/setup?step=4"');

    saveTestBankCredentials(dataDir);
    expect(await renderSetup("3")).toContain('href="/bank/setup?step=4"');
  });

  it("step 3 asks first when a bank is connected with the current file", async () => {
    saveTestBankCredentials(dataDir);
    const db = openDatabase(dataDir);
    db.insert(bankConnections)
      .values({
        bank: "societe-generale",
        sessionId: "secret-session",
        validUntil: "2027-06-01T00:00:00Z",
        connectedAt: "2027-01-01T00:00:00Z",
      })
      .run();
    db.$client.close();

    const html = await renderSetup("3");

    expect(html).toContain("Change the file");
    expect(html).not.toContain('type="file"');
    expect(html).not.toContain("secret-session");
  });

  it("step 4 names the banks, both approvals and the check", async () => {
    const html = await renderSetup("4");

    expectStep(html, 4);
    const text = textOf(html);
    expect(text).toContain("Société Générale");
    expect(text).toContain("twice");
    expect(text).toContain("Check");
    expect(html).toContain(`href="${APPLICATIONS}"`);
  });

  it.each([undefined, "0", "5", "abc"])("gives the first step to do for ?step=%s", async (step) => {
    expectStep(await renderSetup(step), 1);

    const keyLine = saveTestBankCredentials(dataDir);
    const html = await renderSetup(step);
    expectStep(html, 4);
    expect(html).not.toContain(keyLine);
    expect(html).not.toContain("3f2b8c1e");

    writeFileSync(path.join(dataDir, BANK_CREDENTIALS_FILE_NAME), "{}");
    expectStep(await renderSetup(step), 1);
  });

  it.each([undefined, "1", "2", "3", "4"])(
    "only asks for an https address on a blocked one, for ?step=%s",
    async (step) => {
      request.headers = { host: "192.168.1.20:3000" };
      const html = await renderSetup(step);

      expect(textOf(html)).toContain("Open Demain through an https address first.");
      expect(html).toContain(
        'href="https://git.example.org/me/demain/blob/HEAD/docs/INSTALLATION.md#reverse-proxy"',
      );
      expect(html).not.toContain(SIGN_IN);
      expect(html).not.toContain(APPLICATIONS);
      expect(html).not.toContain("?step=");
      for (const heading of HEADINGS) expect(html).not.toContain(heading);
    },
  );
});
