import { rmSync } from "node:fs";
import path from "node:path";

import { inArray } from "drizzle-orm";
import {
  createElement,
  isValidElement,
  type ComponentProps,
  type ReactElement,
  type ReactNode,
} from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createTranslator, NextIntlClientProvider } from "next-intl";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { APP_VERSION } from "../../../src/app-version";
import { LocaleSwitcher } from "../../../src/app/locale/locale-switcher";
import { DefaultPaymentModeForm } from "../../../src/app/settings/default-payment-mode-form";
import { DeleteAllData } from "../../../src/app/settings/delete-all-data";
import { UpdatesPanel } from "../../../src/app/settings/updates-panel";
import { ThemeSwitcher } from "../../../src/app/theme/theme-switcher";
import { createSession } from "../../../src/auth/sessions";
import { REQUEST_FILE_NAME, STATUS_FILE_NAME } from "../../../src/domain/update-protocol";
import { loadMessages } from "../../../src/i18n/message-files";
import { setDefaultPaymentMode } from "../../../src/ledger/default-payment-mode";
import { writeSetting } from "../../../src/ledger/settings";
import { DATABASE_FILE_NAME } from "../../../src/storage/data-files";
import { migrateDatabase, openDatabase } from "../../../src/storage/database";
import { settings } from "../../../src/storage/schema";
import { writeUpdaterStatus } from "../../../src/storage/update-files";

// Synthetic data only: the directory holds an empty database made by this test.
const DATA_DIR = path.join(process.cwd(), "tests", "fixtures", "settings-data");
const LOCALE = "en";
const SESSION_COOKIE = "demain_session";

const cookieJar = new Map<string, string>();

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (cookieJar.has(name) ? { value: cookieJar.get(name) } : undefined),
  }),
}));
vi.mock("next/navigation", () => ({
  redirect: (location: string) => {
    throw new Error(`redirect:${location}`);
  },
  useRouter: () => ({ refresh: () => undefined }),
}));
vi.mock("next/cache", () => ({
  revalidatePath: () => undefined,
  cacheTag: () => undefined,
  cacheLife: () => undefined,
  updateTag: () => undefined,
}));
vi.mock("next/server", () => ({ connection: async () => undefined }));
vi.mock("next-intl/server", () => ({
  getLocale: async () => LOCALE,
  getTimeZone: async () => "Europe/Paris",
  getTranslations: async (namespace: string) =>
    createTranslator({ locale: LOCALE, messages: loadMessages(LOCALE), namespace }),
}));

type AnyComponent = (props: Record<string, unknown>) => ReactNode | Promise<ReactNode>;

// A client component with hooks cannot be called as a function by `resolve`: React renders it.
const RENDERED_BY_REACT: readonly unknown[] = [
  ThemeSwitcher,
  LocaleSwitcher,
  DefaultPaymentModeForm,
  UpdatesPanel,
  DeleteAllData,
];

/** Server components are async: resolve them down to plain elements before rendering to a string. */
async function resolve(node: ReactNode): Promise<ReactNode> {
  if (Array.isArray(node)) return Promise.all(node.map(resolve));
  if (!isValidElement(node)) return node;
  const element = node as ReactElement<{ children?: ReactNode }>;
  if (typeof element.type === "function" && !RENDERED_BY_REACT.includes(element.type)) {
    return resolve(await (element.type as AnyComponent)(element.props));
  }
  const children = element.props.children;
  if (children === undefined) return element;
  return createElement(
    element.type,
    { ...element.props, key: element.key },
    await resolve(children),
  );
}

async function renderSettings(): Promise<string> {
  const { default: SettingsPage } = await import("../../../src/app/settings/page");
  const page = (await resolve(await SettingsPage())) as ReactElement;
  return renderToStaticMarkup(
    createElement(
      NextIntlClientProvider,
      { locale: LOCALE, messages: loadMessages(LOCALE) } as ComponentProps<
        typeof NextIntlClientProvider
      >,
      page,
    ),
  );
}

function openSession(mfaPending: boolean): void {
  const db = openDatabase(DATA_DIR);
  try {
    migrateDatabase(db);
    cookieJar.set(SESSION_COOKIE, createSession(db, new Date(), { mfaPending }));
  } finally {
    db.$client.close();
  }
}

function removeUpdaterFiles(): void {
  for (const name of [REQUEST_FILE_NAME, STATUS_FILE_NAME]) {
    rmSync(path.join(DATA_DIR, name), { force: true });
  }
}

function removeDatabase(): void {
  for (const suffix of ["", "-wal", "-shm"]) {
    rmSync(path.join(DATA_DIR, DATABASE_FILE_NAME + suffix), { force: true });
  }
  removeUpdaterFiles();
}

function storeUpdateCheck(value: {
  checkedAt: string;
  outcome: "found" | "noRelease" | "unreachable" | "limitReached";
  latestVersion: string | null;
}): void {
  const db = openDatabase(DATA_DIR);
  try {
    writeSetting(db, "update_check_last", JSON.stringify(value));
  } finally {
    db.$client.close();
  }
}

function clearUpdateSettings(): void {
  const db = openDatabase(DATA_DIR);
  try {
    migrateDatabase(db);
    db.delete(settings)
      .where(inArray(settings.key, ["update_check_last", "update_check_daily"]))
      .run();
  } finally {
    db.$client.close();
  }
  removeUpdaterFiles();
}

describe("settings page", () => {
  beforeAll(() => {
    process.env.DEMAIN_DATA_DIR = DATA_DIR;
    removeDatabase();
  });
  afterAll(removeDatabase);
  beforeEach(() => cookieJar.clear());

  it("renders for a signed-in session", async () => {
    openSession(false);

    const html = await renderSettings();

    expect(html).toContain("<main");
  });

  it("sends a visitor without a session to the login page", async () => {
    await expect(renderSettings()).rejects.toThrow("redirect:/login");
  });

  it("refuses a session that still waits for the second factor", async () => {
    openSession(true);

    await expect(renderSettings()).rejects.toThrow("redirect:/login");
  });

  it("has one h1 and the headings Appearance, Language, Default payment mode, Updates, More and Danger zone in order", async () => {
    openSession(false);

    const html = await renderSettings();

    expect(html.match(/<h1[ >]/g)).toHaveLength(1);
    const headings = [...html.matchAll(/<h([1-6])[^>]*>(.*?)<\/h\1>/g)].map((match) => [
      match[1],
      match[2],
    ]);
    expect(headings).toEqual([
      ["1", "Settings"],
      ["2", "Appearance"],
      ["2", "Language"],
      ["2", "Default payment mode"],
      ["2", "Updates"],
      ["2", "More"],
      ["2", "Danger zone"],
    ]);
  });

  it("the More list starts with Imports, then links to the nine other pages, each with a name and an icon", async () => {
    openSession(false);

    const html = await renderSettings();

    const links = [...html.matchAll(/<a [^>]*href="([^"]+)"[^>]*>(.*?)<\/a>/g)].map((match) => ({
      href: match[1],
      // Joins the text nodes instead of stripping tags with a regex, which CodeQL flags as incomplete sanitization.
      text: [...`>${match[2] ?? ""}<`.matchAll(/>([^<]+)</g)].map((node) => node[1]).join(""),
      hasIcon: (match[2] ?? "").includes("<svg"),
    }));
    expect(links).toEqual([
      { href: "/imports", text: "Imports", hasIcon: true },
      { href: "/bank", text: "Bank sync", hasIcon: true },
      { href: "/transactions", text: "Transactions", hasIcon: true },
      {
        href: "/planned/due",
        // The badge digit, then its words for assistive technology.
        text: "To pay0, 0 due",
        hasIcon: true,
      },
      { href: "/balances", text: "Balances", hasIcon: true },
      { href: "/categories", text: "Categories", hasIcon: true },
      { href: "/rules", text: "Rules", hasIcon: true },
      { href: "/currencies", text: "Currencies", hasIcon: true },
      { href: "/backup", text: "Backup", hasIcon: true },
      { href: "/security", text: "Security", hasIcon: true },
      { href: "/about", text: "About and privacy", hasIcon: true },
    ]);
  });

  it("shows the stored theme and the current language as the choices made", async () => {
    openSession(false);
    cookieJar.set("theme", "dark");

    const html = await renderSettings();

    const checked = [...html.matchAll(/<input[^>]*name="theme"[^>]*>/g)]
      .map(([tag]) => tag)
      .filter((tag) => tag.includes('checked=""'));
    expect(checked).toHaveLength(1);
    expect(checked[0]).toContain('value="dark"');
    expect(html).toMatch(/<select[^>]*name="locale"/);
    expect(html).toMatch(/<option[^>]*value="en"[^>]*selected=""[^>]*>English</);
  });

  it("saves its choices without a button: only Check now, Delete all data and Sign out are ones", async () => {
    openSession(false);

    const html = await renderSettings();

    const buttons = [...html.matchAll(/<button[^>]*>([^<]*)<\/button>/g)].map(([, text]) => text);
    expect(html.match(/<button/g)).toHaveLength(3);
    expect(buttons).toEqual(["Check now", "Delete all data", "Sign out"]);
    expect(html.match(/role="status"/g)).toHaveLength(5);
  });

  it("shows the stored default payment mode as the chosen chip", async () => {
    openSession(false);
    const db = openDatabase(DATA_DIR);
    try {
      setDefaultPaymentMode(db, "direct_debit");
    } finally {
      db.$client.close();
    }

    const html = await renderSettings();

    const radios = [...html.matchAll(/<input[^>]*name="paymentMode"[^>]*>/g)].map(([tag]) => ({
      value: /value="([^"]+)"/.exec(tag)?.[1],
      checked: tag.includes('checked=""'),
    }));
    expect(radios).toEqual([
      { value: "card", checked: false },
      { value: "transfer", checked: false },
      { value: "direct_debit", checked: true },
    ]);
    expect(html).toContain("Direct debit");
  });

  it("shows the installed version, Never, an unchecked daily option and no available block by default", async () => {
    openSession(false);

    const html = await renderSettings();

    expect(html).toContain(`<dd class="text-right wrap-anywhere">${APP_VERSION}</dd>`);
    expect(html).toContain('<dd class="text-right wrap-anywhere">Never</dd>');
    const dailyInput = /<input[^>]*name="dailyUpdateCheck"[^>]*>/.exec(html)?.[0] ?? "";
    expect(dailyInput).toContain('type="checkbox"');
    expect(dailyInput).not.toContain('checked=""');
    expect(html).not.toContain("docker compose pull");
    expect(html).not.toContain("Release notes for version");
  });

  it("shows the new version, release notes link, update command and formatted date when an update is stored", async () => {
    openSession(false);
    storeUpdateCheck({
      checkedAt: "2026-12-24T09:30:00.000Z",
      outcome: "found",
      latestVersion: "99.0.0",
    });

    try {
      const html = await renderSettings();

      expect(html).toContain(
        '<time dateTime="2026-12-24T09:30:00.000Z">Dec 24, 2026, 10:30 AM</time>',
      );
      expect(html).toContain("Version 99.0.0 is available");
      expect(html).toContain("A new version is available.");
      expect(html).toContain(
        'href="https://github.com/iMxSquash/demain/releases/tag/v99.0.0" rel="noreferrer"',
      );
      expect(html).toContain("Release notes for version 99.0.0");
      expect(html).toContain("docker compose pull &amp;&amp; docker compose up -d");
      expect(html).not.toMatch(/<button[^>]*>Update<\/button>/);
    } finally {
      clearUpdateSettings();
    }
  });

  it.each([
    ["systemd", "sudo /opt/demain/current/deploy/systemd/install.sh 99.0.0"],
    ["source", "git fetch --tags &amp;&amp; git checkout v99.0.0 &amp;&amp; npm ci"],
  ])("shows the command of an installation without Docker: %s", async (install, command) => {
    openSession(false);
    vi.stubEnv("DEMAIN_INSTALL", install);
    storeUpdateCheck({
      checkedAt: "2026-12-24T09:30:00.000Z",
      outcome: "found",
      latestVersion: "99.0.0",
    });

    try {
      const html = await renderSettings();

      expect(html).toContain(command);
      expect(html).not.toContain("docker compose");
      expect(html).not.toContain("compose.yaml");
    } finally {
      clearUpdateSettings();
      vi.unstubAllEnvs();
    }
  });

  it("shows the Update button instead of the command when an update is stored and the updater is present", async () => {
    openSession(false);
    storeUpdateCheck({
      checkedAt: "2026-12-24T09:30:00.000Z",
      outcome: "found",
      latestVersion: "99.0.0",
    });
    writeUpdaterStatus(DATA_DIR, { seenAt: new Date(), progress: { state: "idle" } });

    try {
      const html = await renderSettings();

      expect(html).toContain("Version 99.0.0 is available");
      expect(html).toMatch(/<button[^>]*aria-haspopup="dialog"[^>]*>Update<\/button>/);
      expect(html).not.toContain("docker compose pull");
    } finally {
      clearUpdateSettings();
    }
  });

  it("shows no Update button when the updater is present without a newer version", async () => {
    openSession(false);
    storeUpdateCheck({
      checkedAt: "2026-12-24T09:30:00.000Z",
      outcome: "found",
      latestVersion: APP_VERSION,
    });
    writeUpdaterStatus(DATA_DIR, { seenAt: new Date(), progress: { state: "idle" } });

    try {
      const html = await renderSettings();

      expect(html).not.toMatch(/<button[^>]*>Update<\/button>/);
      expect(html).not.toContain("docker compose pull");
    } finally {
      clearUpdateSettings();
    }
  });

  it("shows both the Update button and the command after a setup failure", async () => {
    openSession(false);
    storeUpdateCheck({
      checkedAt: "2026-12-24T09:30:00.000Z",
      outcome: "found",
      latestVersion: "99.0.0",
    });
    writeUpdaterStatus(DATA_DIR, {
      seenAt: new Date(),
      progress: {
        state: "failed",
        version: "99.0.0",
        finishedAt: new Date(),
        reason: "setup",
      },
    });

    try {
      const html = await renderSettings();

      expect(html).toContain("This installation cannot be updated from here.");
      expect(html).toMatch(/<button[^>]*aria-haspopup="dialog"[^>]*>Update<\/button>/);
      expect(html).toContain("docker compose pull &amp;&amp; docker compose up -d");
    } finally {
      clearUpdateSettings();
    }
  });

  it("says Demain is up to date when the stored latest version matches the installed one", async () => {
    openSession(false);
    storeUpdateCheck({
      checkedAt: "2026-12-24T09:30:00.000Z",
      outcome: "found",
      latestVersion: APP_VERSION,
    });

    try {
      const html = await renderSettings();

      expect(html).toContain("Demain is up to date.");
      expect(html).not.toContain("docker compose pull");
      expect(html).not.toContain("Release notes for version");
    } finally {
      clearUpdateSettings();
    }
  });

  it.each([
    ["noRelease", "No version is published on GitHub.", "Aucune version n'est publiée sur GitHub."],
    [
      "unreachable",
      "GitHub could not be reached, or its answer could not be read. Try again later.",
      "GitHub est injoignable, ou sa réponse est illisible. Réessayez plus tard.",
    ],
    [
      "limitReached",
      "GitHub has reached its request limit for this server. Try again in an hour.",
      "GitHub a atteint sa limite de requêtes pour ce serveur. Réessayez dans une heure.",
    ],
  ] as const)(
    "shows the warning sentence for the %s outcome in English and keeps its French text",
    async (outcome, expectedEn, expectedFr) => {
      openSession(false);
      storeUpdateCheck({
        checkedAt: "2026-12-24T09:30:00.000Z",
        outcome,
        latestVersion: null,
      });

      try {
        const html = await renderSettings();

        expect(html).toContain("Warning:");
        expect(html).toContain(expectedEn);
        const fr = loadMessages("fr") as {
          settings: { updates: { outcomes: Record<string, string> } };
        };
        expect(fr.settings.updates.outcomes[outcome]).toBe(expectedFr);
      } finally {
        clearUpdateSettings();
      }
    },
  );
});
