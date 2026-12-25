import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { createTranslator } from "next-intl";
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createSession } from "../../../src/auth/sessions";
import { loadMessages } from "../../../src/i18n/message-files";
import { setEcbFetchEnabled } from "../../../src/ledger/exchange-rates";
import { migrateDatabase, openDatabase, type AppDatabase } from "../../../src/storage/database";
import { renderPage, textOf } from "../render-page";

const cookieJar = new Map<string, string>();
let locale: "en" | "fr" = "en";

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (cookieJar.has(name) ? { value: cookieJar.get(name) } : undefined),
  }),
}));
vi.mock("next/navigation", () => ({
  redirect: (location: string) => {
    throw new Error(`redirect:${location}`);
  },
}));
vi.mock("next/cache", () => ({ cacheTag: () => undefined, cacheLife: () => undefined }));
vi.mock("next/server", () => ({ connection: async () => undefined }));
vi.mock("next-intl/server", () => ({
  getLocale: async () => locale,
  getTranslations: async (namespace: string) =>
    createTranslator({ locale, messages: loadMessages(locale), namespace }),
}));

let dataDir: string;

function withTestDatabase(action: (db: AppDatabase) => void): void {
  const db = openDatabase(dataDir);
  try {
    migrateDatabase(db);
    action(db);
  } finally {
    db.$client.close();
  }
}

function openSession(mfaPending = false): void {
  withTestDatabase((db) =>
    cookieJar.set("demain_session", createSession(db, new Date(), { mfaPending })),
  );
}

async function renderAbout(): Promise<string> {
  const { default: AboutPage } = await import("../../../src/app/about/page");
  return renderPage((await AboutPage()) as ReactElement, [], locale);
}

const hrefs = (html: string) =>
  [...html.matchAll(/<a [^>]*href="([^"]+)"/g)].map((match) => match[1]);

// Intl separates a number from its unit with a space that is not always U+0020.
const plainText = (html: string) => textOf(html).replace(/\s/g, " ");

describe("about page", () => {
  beforeEach(() => {
    dataDir = mkdtempSync(path.join(tmpdir(), "demain-test-"));
    vi.stubEnv("DEMAIN_DATA_DIR", dataDir);
    vi.stubEnv("DEMAIN_SOURCE_URL", "");
    cookieJar.clear();
    locale = "en";
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    rmSync(dataDir, { recursive: true, force: true });
  });

  it("sends a visitor without a session to the login page", async () => {
    withTestDatabase(() => undefined);

    await expect(renderAbout()).rejects.toThrow("redirect:/login");
  });

  it("refuses a session that still waits for the second factor", async () => {
    openSession(true);

    await expect(renderAbout()).rejects.toThrow("redirect:/login");
  });

  it("links the source, licence and third-party notices of the official repository by default", async () => {
    openSession();

    const html = await renderAbout();

    expect(hrefs(html)).toEqual(
      expect.arrayContaining([
        "https://github.com/iMxSquash/demain",
        "https://github.com/iMxSquash/demain/blob/HEAD/LICENSE",
        "https://github.com/iMxSquash/demain/blob/HEAD/THIRD_PARTY_NOTICES",
      ]),
    );
  });

  it("links the source, licence and third-party notices of DEMAIN_SOURCE_URL", async () => {
    vi.stubEnv("DEMAIN_SOURCE_URL", "https://git.example.org/me/demain/");
    openSession();

    const html = await renderAbout();

    expect(hrefs(html)).toEqual(
      expect.arrayContaining([
        "https://git.example.org/me/demain",
        "https://git.example.org/me/demain/blob/HEAD/LICENSE",
        "https://git.example.org/me/demain/blob/HEAD/THIRD_PARTY_NOTICES",
      ]),
    );
    expect(html).not.toContain("https://github.com");
  });

  it("says the European Central Bank call is Off by default", async () => {
    openSession();

    const text = textOf(await renderAbout());

    expect(text).toContain("European Central Bank ratesOff");
  });

  it("says the European Central Bank call is On once enabled", async () => {
    openSession();
    withTestDatabase((db) => setEcbFetchEnabled(db, true));

    const text = textOf(await renderAbout());

    expect(text).toContain("European Central Bank ratesOn");
  });

  it("lists every cookie with its name and how long it lasts", async () => {
    openSession();

    const text = plainText(await renderAbout());

    const year = "1 year";
    for (const row of [
      "Sessiondemain_sessionKeeps you signed in.30 days, or 7 days without use. 5 minutes while the second factor is awaited.",
      `LanguagelocaleRemembers the language you chose.${year}`,
      `ThemethemeRemembers the light or dark theme you chose.${year}`,
      `Hidden amountsamountsRemembers that amounts are hidden.${year}`,
      "Messagedemain_flashCarries the result of an action to the next page. Removed once shown.1 minute",
    ]) {
      expect(text).toContain(row);
    }
  });

  it("renders in French", async () => {
    locale = "fr";
    openSession();

    const text = plainText(await renderAbout());

    for (const part of [
      "À propos et confidentialité",
      "Retour aux réglages",
      "30 jours, ou 7 jours sans utilisation. 5 minutes dans l&#x27;attente du second facteur.",
      "Taux de la Banque centrale européenneDésactivé",
    ]) {
      expect(text).toContain(part);
    }
  });
});
