import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createTranslator } from "next-intl";
import { describe, expect, it, vi } from "vitest";

import { AppShell } from "../../../src/app/navigation/app-shell";
import { loadMessages } from "../../../src/i18n/message-files";

const LOCALE = "en";

// The pathname the client links read; each render sets the page being shown.
let pathname = "/";

vi.mock("next/navigation", () => ({ usePathname: () => pathname }));
vi.mock("next-intl/server", () => ({
  getTranslations: async (namespace: string) =>
    createTranslator({ locale: LOCALE, messages: loadMessages(LOCALE), namespace }),
}));
vi.mock("../../../src/app/theme/actions", () => ({ setThemeAction: async () => {} }));
vi.mock("../../../src/app/amounts/actions", () => ({ setAmountsHiddenAction: async () => {} }));

// AppShell is the only async component of the tree: awaiting it leaves elements React renders.
async function renderShell(
  currentPath: string,
  { amountsHidden = false, hasUpdate = false } = {},
): Promise<string> {
  pathname = currentPath;
  return renderToStaticMarkup(
    await AppShell({ amountsHidden, hasUpdate, children: createElement("main") }),
  );
}

/** The text nodes of a fragment, in order: each one sits between a `>` and the next `<`. */
function textOf(fragment: string): string {
  return [...`${fragment}<`.matchAll(/>([^<]+)</g)].map((match) => match[1]).join("");
}

/** Every link of the markup with its target, its text, its name and whether it is current. */
function linksOf(html: string) {
  return [...html.matchAll(/<a ([^>]*)>(.*?)<\/a>/g)].map((match) => {
    const attributes = match[1] ?? "";
    const content = match[2] ?? "";
    return {
      href: /href="([^"]+)"/.exec(attributes)?.[1] ?? "",
      text: textOf(content).trim(),
      isCurrent: attributes.includes('aria-current="page"'),
      label: /aria-label="([^"]+)"/.exec(attributes)?.[1],
      imageLabel: /<svg [^>]*aria-label="([^"]+)"/.exec(content)?.[1],
    };
  });
}

const headerOf = (html: string) => /<header[^>]*>(.*?)<\/header>/.exec(html)?.[1] ?? "";
const navOf = (html: string) =>
  /<nav [^>]*aria-label="Main"[^>]*>(.*?)<\/nav>/.exec(html)?.[1] ?? "";

// Contract with the CSS module: one capsule serves every width. What only the wide capsule shows
// (961 px and more) sits in an element whose class contains `wideOnly`; what only the top bar shows
// under 961 px sits in an element whose class contains `narrowOnly`.
function narrowNavOf(html: string): string {
  return navOf(html).replace(/<(li|div) [^>]*class="[^"]*wideOnly[^"]*"[^>]*>.*?<\/\1>/g, "");
}

const current = (links: { href: string; isCurrent: boolean }[]) =>
  links.filter((link) => link.isCurrent).map((link) => link.href);

describe("app shell, capsule", () => {
  it("lists the seven wide items in order, then Settings by its name", async () => {
    const html = await renderShell("/calendar");

    expect(linksOf(navOf(html)).map(({ href, text, label }) => [href, text || label])).toEqual([
      ["/dashboard", "Overview"],
      ["/calendar", "Calendar"],
      ["/transactions", "Transactions"],
      ["/accounts", "Accounts"],
      ["/imports", "Imports"],
      ["/planned", "Planned"],
      ["/simulations", "Simulations"],
      ["/settings", "Settings"],
    ]);
  });

  it("keeps Overview, Calendar, Accounts and Simulations under 961 px", async () => {
    const html = await renderShell("/calendar");

    expect(linksOf(narrowNavOf(html)).map(({ href, text }) => [href, text])).toEqual([
      ["/dashboard", "Overview"],
      ["/calendar", "Calendar"],
      ["/accounts", "Accounts"],
      ["/simulations", "Simulations"],
    ]);
  });

  it("no longer lists To pay and To categorize, nor their counts", async () => {
    const html = await renderShell("/calendar");

    const hrefs = linksOf(html).map((link) => link.href);
    expect(hrefs).not.toContain("/planned/due");
    expect(hrefs).not.toContain("/categories");
    expect(html).not.toContain('sr-only">,');
  });

  it.each([
    ["/dashboard", ["/dashboard"]],
    ["/accounts/3/edit", ["/accounts"]],
    ["/simulations/3", ["/simulations"]],
    ["/planned/3", ["/planned"]],
    ["/planned/due", ["/calendar"]],
    ["/planned/link", ["/calendar"]],
    ["/", []],
  ])("marks the current item on %s", async (path, expected) => {
    const html = await renderShell(path);

    expect(current(linksOf(navOf(html)))).toEqual(expected);
  });
});

describe("app shell, top bar", () => {
  it("links the logo to Home by the name Demain, home, current on / only", async () => {
    const onHome = linksOf(headerOf(await renderShell("/")));
    const onOverview = linksOf(headerOf(await renderShell("/dashboard")));

    expect(onHome[0]).toMatchObject({ href: "/", imageLabel: "Demain, home", isCurrent: true });
    expect(onOverview[0]).toMatchObject({ href: "/", isCurrent: false });
  });

  it("holds the theme button, Settings under 961 px, then the add link", async () => {
    const header = headerOf(await renderShell("/calendar"));

    expect(header).toMatch(/<button [^>]*aria-label="Dark theme"/);
    expect(header).toMatch(/<div [^>]*class="[^"]*narrowOnly[^"]*"[^>]*><a [^>]*href="\/settings"/);
    expect(
      linksOf(header).map(({ href, text, label, imageLabel }) => [
        href,
        text || label || imageLabel,
      ]),
    ).toEqual([
      ["/", "Demain, home"],
      ["/settings", "Settings"],
      ["/transactions/new", "Add transaction"],
    ]);
  });

  it.each([
    [false, "false", "Hide amounts", "true"],
    [true, "true", "Show amounts", "false"],
  ])(
    "puts the Hide amounts button first among the round buttons (hidden: %s)",
    async (hidden, pressed, name, posted) => {
      const header = headerOf(await renderShell("/calendar", { amountsHidden: hidden }));
      const buttons = [...header.matchAll(/<button ([^>]*)>/g)].map((match) => match[1] ?? "");
      const first = buttons[0] ?? "";

      expect(first).toContain(`aria-label="${name}"`);
      expect(first).toContain(`aria-pressed="${pressed}"`);
      expect(first).toContain('name="hidden"');
      expect(first).toContain(`value="${posted}"`);
      // Every other round button of the top bar comes after it.
      expect(header.indexOf(first)).toBeLessThan(header.indexOf('aria-label="Dark theme"'));
      expect(header.indexOf(first)).toBeLessThan(header.indexOf("narrowOnly"));
      expect(header.match(/name="hidden"/g)).toHaveLength(1);
    },
  );

  it("marks both Settings links, top bar and capsule, on the settings page", async () => {
    const html = await renderShell("/settings");

    expect(current(linksOf(html))).toEqual(["/settings", "/settings"]);
  });
});

describe("app shell, update dot", () => {
  const settingsNames = (html: string) =>
    linksOf(html)
      .filter(({ href }) => href === "/settings")
      .map(({ label }) => label);

  it("shows a dot on both Settings links, and says it in their names, with an update only", async () => {
    const without = await renderShell("/calendar");
    expect(without).not.toContain("updateDot");
    expect(settingsNames(without)).toEqual(["Settings", "Settings"]);

    const withUpdate = await renderShell("/calendar", { hasUpdate: true });
    expect(withUpdate.match(/updateDot/g)).toHaveLength(2);
    expect(settingsNames(withUpdate)).toEqual([
      "Settings, update available",
      "Settings, update available",
    ]);
  });
});

describe("app shell, reading order", () => {
  it("puts the top bar, then the content, then the capsule", async () => {
    const html = await renderShell("/calendar");

    expect(html.indexOf("<header")).toBeLessThan(html.indexOf("<main"));
    expect(html.indexOf("<main")).toBeLessThan(html.indexOf("<nav"));
  });
});
