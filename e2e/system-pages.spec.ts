import path from "node:path";

import { expect, test, type Page } from "@playwright/test";
import Database from "better-sqlite3";

import { seriousViolations } from "./axe";
import { atLeast, expectNoHorizontalScroll, near, requireBox, stylesOf } from "./layout";

const WIDTHS = [375, 768, 1024, 1440] as const;
const SCHEMES = ["light", "dark"] as const;
const HEIGHT = 900;
// DESIGN.md section 25: the compact rules apply under 761 px.
const isCompact = (width: number) => width < 761;
const MAX_LINE_CHARACTERS = 60;
const MAX_CONTENT_WIDTH = 640;
const MIN_TARGET = 44;

interface SystemPage {
  kind: string;
  title: string;
  action: "link" | "button";
  actionName: string;
}

const NOT_FOUND: SystemPage = {
  kind: "404",
  title: "Page not found",
  action: "link",
  actionName: "Back to home",
};
const ERROR: SystemPage = {
  kind: "Error",
  title: "Something went wrong",
  action: "button",
  actionName: "Try again",
};

const main = (page: Page) => page.getByRole("main");
const capsule = (page: Page) => page.getByRole("navigation", { name: "Main" });
const actionOf = (page: Page, system: SystemPage) =>
  main(page).getByRole(system.action, { name: system.actionName });

/**
 * Renames a table so the pages that read it fail, and gives back the way to undo it. A table that
 * other tables point at keeps its references as they are (legacy mode); `owner` has a check on its
 * own name, which only the standard rename follows.
 */
function breakTable(table: string, { keepReferences }: { keepReferences: boolean }) {
  const db = new Database(path.join(process.env.DEMAIN_E2E_DATA_DIR!, "demain.db"));
  db.pragma("foreign_keys = OFF");
  db.pragma(`legacy_alter_table = ${keepReferences ? "ON" : "OFF"}`);
  // SQLite quotes a name it rewrites: only the quotes differ after the way back.
  const readSchema = () =>
    db
      .prepare("SELECT type, name, sql FROM sqlite_master ORDER BY name")
      .all()
      .map((row) => JSON.stringify(row).replaceAll(/\\"|`/g, ""));
  const before = readSchema();
  db.exec(`ALTER TABLE ${table} RENAME TO ${table}_off`);
  let isRestored = false;
  return {
    restore() {
      if (isRestored) return;
      isRestored = true;
      try {
        db.exec(`ALTER TABLE ${table}_off RENAME TO ${table}`);
        expect(readSchema(), "the schema after the rename back").toEqual(before);
      } finally {
        db.close();
      }
    },
  };
}

async function openSystemPage(page: Page, url: string, system: SystemPage) {
  await page.goto(url);
  await expect(page.getByRole("heading", { level: 1, name: system.title })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  // The page fades in over 200 ms: measure once nothing is moving.
  await expect.poll(() => page.evaluate(() => document.getAnimations().length)).toBe(0);
}

/** The longest rendered line of a paragraph, in characters, from the boxes of each character. */
function longestLine(paragraph: Element) {
  const text = paragraph.firstChild!;
  const range = document.createRange();
  const content = text.textContent ?? "";
  // Counts the spaces between the words of a line: from its first to its last letter.
  const spans = new Map<number, [number, number]>();
  for (let index = 0; index < content.length; index++) {
    if (content[index] === " ") continue;
    range.setStart(text, index);
    range.setEnd(text, index + 1);
    const top = Math.round(range.getBoundingClientRect().top);
    const span = spans.get(top) ?? [index, index];
    span[1] = index;
    spans.set(top, span);
  }
  return Math.max(...[...spans.values()].map(([first, last]) => last - first + 1));
}

async function expectSystemPage(page: Page, system: SystemPage, width: number, label: string) {
  const compact = isCompact(width);
  const edge = compact ? 16 : 32;
  const h1 = page.getByRole("heading", { level: 1 });
  const action = actionOf(page, system);

  await test.step(`${label}: one main, one h1 with the title`, async () => {
    await expect(main(page)).toHaveCount(1);
    await expect(h1).toHaveCount(1);
    await expect(h1).toHaveText(system.title);
  });

  await test.step(`${label}: title type, weight 300 at 36/40 px, 28/32 px compact`, async () => {
    const [weight, size, lineHeight] = await stylesOf(h1, [
      "font-weight",
      "font-size",
      "line-height",
    ]);
    expect.soft(weight, `${label}: h1 weight`).toBe("300");
    expect.soft(size, `${label}: h1 size`).toBe(compact ? "28px" : "36px");
    expect.soft(lineHeight, `${label}: h1 line height`).toBe(compact ? "32px" : "40px");
  });

  await test.step(`${label}: content at most 640 px, centred, with the page edge`, async () => {
    const [paddingLeft, paddingRight] = await stylesOf(main(page), [
      "padding-left",
      "padding-right",
    ]);
    expect.soft(paddingLeft, `${label}: left edge`).toBe(`${edge}px`);
    expect.soft(paddingRight, `${label}: right edge`).toBe(`${edge}px`);
    const header = await requireBox(page.locator("main > header"));
    const viewport = await page.evaluate(() => document.documentElement.clientWidth);
    expect.soft(header.width, `${label}: content width`).toBeLessThanOrEqual(MAX_CONTENT_WIDTH + 1);
    near(header.width, Math.min(MAX_CONTENT_WIDTH, viewport - 2 * edge), `${label}: content width`);
    near(header.x, viewport - (header.x + header.width), `${label}: centring`);
    if (width === 375) near((await requireBox(h1)).x, 16, `${label}: h1 left`);
  });

  await test.step(`${label}: kind line at 13 px`, async () => {
    const kind = main(page).getByText(system.kind, { exact: true });
    await expect(kind).toBeVisible();
    const [size] = await stylesOf(kind, ["font-size"]);
    expect.soft(size, `${label}: kind size`).toBe("13px");
  });

  await test.step(`${label}: body text is muted and at most 60 characters a line`, async () => {
    const body = main(page).locator("p").last();
    const [color] = await stylesOf(body, ["color"]);
    const muted = await page.evaluate(() => {
      const probe = document.createElement("span");
      probe.style.color = "var(--color-text-muted)";
      document.body.append(probe);
      const resolved = getComputedStyle(probe).color;
      probe.remove();
      return resolved;
    });
    expect.soft(color, `${label}: body colour`).toBe(muted);
    const longest = await body.evaluate(longestLine);
    expect
      .soft(longest, `${label}: longest rendered line in characters`)
      .toBeLessThanOrEqual(MAX_LINE_CHARACTERS);
  });

  await test.step(`${label}: one action of the right kind, 44 px high`, async () => {
    await expect(main(page).getByRole(system.action)).toHaveCount(1);
    await expect(action).toBeVisible();
    if (system.action === "link") await expect(action).toHaveAttribute("href", "/");
    atLeast((await requireBox(action)).height, MIN_TARGET, `${label}: action height`);
  });

  await test.step(`${label}: no scroll in either direction`, async () => {
    await expectNoHorizontalScroll(page, width);
    const [scrollHeight, clientHeight] = await page.evaluate(() => [
      document.documentElement.scrollHeight,
      document.documentElement.clientHeight,
    ]);
    expect.soft(scrollHeight, `${label}: vertical scroll`).toBeLessThanOrEqual(clientHeight);
  });

  await test.step(`${label}: no capsule`, async () => {
    await expect(capsule(page)).toBeHidden();
  });

  await test.step(`${label}: Tab reaches the action, ringed with 2 px`, async () => {
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    for (let presses = 0; presses < 20; presses++) {
      if (await action.evaluate((node) => node === document.activeElement)) break;
      await page.keyboard.press("Tab");
    }
    await expect(action).toBeFocused();
    const [style, widthOfRing] = await stylesOf(action, ["outline-style", "outline-width"]);
    expect.soft(style, `${label}: ring style`).not.toBe("none");
    expect.soft(Number.parseFloat(widthOfRing!), `${label}: ring width`).toBeGreaterThanOrEqual(2);
  });

  await test.step(`${label}: no serious accessibility violation`, async () => {
    expect(await seriousViolations(page)).toEqual([]);
  });

  if (system.action === "button") {
    await test.step(`${label}: the raw error is not shown`, async () => {
      const text = (await page.locator("body").innerText()).toLowerCase();
      for (const raw of ["no such table", "sqlite", "exchange_rates", "categories_off"]) {
        expect.soft(text, `${label}: "${raw}" in the page`).not.toContain(raw);
      }
    });
  }
}

async function eachCombination(
  page: Page,
  url: string,
  system: SystemPage,
  check: (width: number, label: string) => Promise<void> = async () => {},
) {
  for (const scheme of SCHEMES) {
    await page.emulateMedia({ colorScheme: scheme });
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: HEIGHT });
      await openSystemPage(page, url, system);
      const label = `${scheme} ${width}`;
      await expectSystemPage(page, system, width, label);
      await check(width, label);
    }
  }
}

test.describe("signed in", () => {
  // Next.js keeps the page left behind in the document, hidden: it must not hide the capsule.
  test("the capsule and its room come back after Back to home", async ({ page }) => {
    await openSystemPage(page, "/does-not-exist", NOT_FOUND);
    await expect(capsule(page)).toBeHidden();
    await actionOf(page, NOT_FOUND).click();
    await expect(page).toHaveURL("/");
    await expect(capsule(page)).toBeVisible();
    const content = page.locator("div:has(> #content)");
    await expect(content).toHaveCSS("padding-bottom", "120px");
  });

  test("Not found page: layout, action, keyboard, accessibility and the capsule elsewhere", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await eachCombination(page, "/does-not-exist", NOT_FOUND, async (width, label) => {
      await test.step(`${label}: the capsule is still there on /accounts`, async () => {
        await page.goto("/accounts");
        await expect(capsule(page)).toBeVisible();
        await page.goBack();
      });
    });
  });

  test("Error page: layout, retry, hidden detail, keyboard and accessibility", async ({ page }) => {
    test.setTimeout(180_000);
    // A read that is not cached, so the failure is real on every request.
    const broken = breakTable("categories", { keepReferences: true });
    try {
      await eachCombination(page, "/categories/1/edit", ERROR);
      await test.step("Try again recovers the page once the table is back", async () => {
        broken.restore();
        await actionOf(page, ERROR).click();
        await expect(page.getByRole("heading", { level: 1, name: ERROR.title })).toBeHidden();
        await expect(actionOf(page, ERROR)).toBeHidden();
      });
    } finally {
      broken.restore();
    }
  });
});

test.describe("signed out", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("Not found page: layout, action, keyboard and accessibility", async ({ page }) => {
    test.setTimeout(120_000);
    // The proxy skips the icons, and Next answers an unknown one with the not-found page.
    const response = await page.goto("/icons/does-not-exist.png");
    expect(response?.status()).toBe(404);
    await eachCombination(page, "/icons/does-not-exist.png", NOT_FOUND);
  });

  test("Error page on the sign-in page: layout, retry, hidden detail, keyboard and accessibility", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const broken = breakTable("owner", { keepReferences: false });
    try {
      await eachCombination(page, "/login", ERROR);
      await test.step("Try again recovers the page once the table is back", async () => {
        broken.restore();
        await actionOf(page, ERROR).click();
        await expect(page.getByRole("heading", { level: 1, name: "Sign in" })).toBeVisible();
      });
    } finally {
      broken.restore();
    }
  });
});
