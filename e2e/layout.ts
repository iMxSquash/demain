import { expect, type Locator, type Page } from "@playwright/test";

import { seriousViolations } from "./axe";
import { tokenColor } from "./colors";

const SOUND_WIDTHS = [375, 768, 1024, 1440] as const;
const COLOR_SCHEMES = ["light", "dark"] as const;

const banner = (page: Page) => page.getByRole("banner");
export const hideButton = (page: Page) =>
  banner(page).getByRole("button", { name: "Hide amounts" });
export const showButton = (page: Page) =>
  banner(page).getByRole("button", { name: "Show amounts" });

export async function requireBox(locator: Locator) {
  const box = await locator.boundingBox();
  expect(box).not.toBeNull();
  return box!;
}

/** Soft, so one run reports every measure that is off. */
export function near(actual: number, expected: number, label: string) {
  expect
    .soft(Math.abs(actual - expected), `${label}: ${actual} instead of ${expected}`)
    .toBeLessThanOrEqual(1);
}

export function atLeast(actual: number, expected: number, label: string) {
  expect
    .soft(actual, `${label}: ${actual} instead of ${expected} or more`)
    .toBeGreaterThanOrEqual(expected - 1);
}

export async function expectNoHorizontalScroll(page: Page, width: number) {
  const sizes = await page.evaluate(() => [
    document.documentElement.scrollWidth,
    document.documentElement.clientWidth,
  ]);
  expect.soft(sizes[0]!, `${width}: horizontal scroll`).toBeLessThanOrEqual(sizes[1]!);
}

/**
 * Checks there is no horizontal scroll and no serious axe violation at four widths in both colour
 * schemes, with reduced motion so no page fade blends colours during the audit. `atEnd` audits the page
 * scrolled to its end, where nothing is under the floating capsule.
 */
export async function expectSoundAtEveryWidth(page: Page, label: string, atEnd = false) {
  try {
    for (const scheme of COLOR_SCHEMES) {
      // No page fade: axe blends the colours of a page that is still fading in.
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
      for (const width of SOUND_WIDTHS) {
        await page.setViewportSize({ width, height: 900 });
        await expectNoHorizontalScroll(page, width);
        if (atEnd) {
          await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
        }
        // Retried: the refresh of an earlier Hide amounts click takes the title out, then streams it in
        // again, which can fall during the audit. A real violation stays and still fails.
        await expect(async () => {
          expect(await seriousViolations(page), `${label} ${scheme} ${width}`).toEqual([]);
        }).toPass({ timeout: 10_000 });
      }
    }
  } finally {
    await page.emulateMedia({ colorScheme: "light", reducedMotion: "no-preference" });
  }
}

/** Tabs from the top bar through `main`: every stop in visual order, each with a 2 px ring. */
export async function expectTabOrder(page: Page, width: number) {
  const expected = await page.getByRole("main").evaluate((root) => {
    const stops = [
      ...root.querySelectorAll<HTMLElement>("a[href], button, input, summary, select, [tabindex]"),
    ].filter(
      (node) =>
        node.tabIndex >= 0 &&
        node.checkVisibility() &&
        !(node instanceof HTMLInputElement && node.type === "radio" && !node.checked),
    );
    stops.forEach((node, index) => (node.dataset.stop = String(index)));
    return stops.length;
  });
  const stops = [];
  await page.getByRole("banner").getByRole("link", { name: "Add transaction" }).focus();
  for (let step = 0; step <= expected; step++) {
    await page.keyboard.press("Tab");
    const stop = await page.evaluate(() => {
      const node = document.activeElement as HTMLElement;
      if (node.closest("main") === null) return null;
      // A radio is visually hidden: its label is what is seen and ringed.
      const seen = node.matches('input[type="radio"]') ? node.closest("label")! : node;
      const style = getComputedStyle(seen);
      const rect = seen.getBoundingClientRect();
      return {
        index: Number(node.dataset.stop),
        name: (seen.textContent || seen.getAttribute("aria-label") || seen.tagName).trim(),
        outline: style.outlineStyle === "none" ? 0 : Number.parseFloat(style.outlineWidth),
        left: rect.left + window.scrollX,
        top: rect.top + window.scrollY,
        bottom: rect.bottom + window.scrollY,
      };
    });
    if (stop === null) break;
    stops.push(stop);
  }
  expect(stops.map((stop) => stop.index)).toEqual([...Array(expected).keys()]);
  for (const [index, stop] of stops.entries()) {
    expect.soft(stop.outline, `${width}: ring of ${stop.name}`).toBeGreaterThanOrEqual(2);
    const previous = stops[index - 1];
    if (previous) {
      const below = stop.top >= previous.bottom - 1;
      const beside = stop.top < previous.bottom && stop.left > previous.left;
      expect.soft(below || beside, `${width}: ${stop.name} after ${previous.name}`).toBe(true);
    }
  }
}

export const stylesOf = (locator: Locator, properties: string[]) =>
  locator.evaluate((node, names) => {
    const style = getComputedStyle(node);
    return names.map((name) => style.getPropertyValue(name));
  }, properties);

/** The text of `main` that sits outside every `[data-amount]` and reads as an amount. */
export const amountsOutsideMarkers = (page: Page) =>
  page.evaluate(() => {
    // With its decimals or its currency sign.
    const money = /\d[\d,]*\.\d{2}(?!\d)|[€$]\s?\d/;
    const leaks: string[] = [];
    // The visible one: Next keeps the previous page in the document, hidden.
    const main = [...document.querySelectorAll("main")].find((node) => node.checkVisibility())!;
    const walker = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const parent = node.parentElement!;
      // A hidden copy that only keeps the width of a column is never read or seen.
      if (getComputedStyle(parent).visibility === "hidden") continue;
      if (money.test(node.textContent ?? "") && !parent.closest("[data-amount]")) {
        leaks.push((node.textContent ?? "").trim());
      }
    }
    return leaks;
  });

export async function expectAllAmountsBlurred(page: Page, label: string) {
  // The visible ones: a list keeps its other layout in the page, hidden.
  const amounts = page.locator("main [data-amount]:visible");
  await expect(amounts.first(), `${label}: has amounts`).toBeVisible();
  for (const amount of await amounts.all()) {
    await expect(amount, label).toHaveCSS("filter", "blur(7px)");
  }
  expect(await amountsOutsideMarkers(page), `${label}: amounts outside [data-amount]`).toEqual([]);
}

/** Holds the mouse on the element, reads it, then releases away from it so nothing is clicked. */
export async function whilePressed(page: Page, target: Locator, check: () => Promise<void>) {
  await target.hover();
  await page.mouse.down();
  try {
    expect(await target.evaluate((node) => node.matches(":active"))).toBe(true);
    await check();
  } finally {
    await page.mouse.move(0, 0);
    await page.mouse.up();
  }
}

/**
 * The cards of `main` that sit inside another card: the radius and the `surface` fill of a card
 * (DESIGN.md section 25). Empty when every card stands on the page.
 */
export function nestedCards(page: Page) {
  return page.evaluate(() => {
    const probe = document.createElement("span");
    probe.style.backgroundColor = "var(--color-surface)";
    document.body.append(probe);
    const surface = getComputedStyle(probe).backgroundColor;
    probe.remove();
    const isCard = (node: Element) => {
      const style = getComputedStyle(node);
      return (
        style.backgroundColor === surface &&
        ["28px", "24px"].includes(style.borderTopLeftRadius) &&
        (node as HTMLElement).checkVisibility()
      );
    };
    return [...document.querySelectorAll("main *")]
      .filter((node) => isCard(node) && [...parentsOf(node)].some(isCard))
      .map((node) => `${node.tagName.toLowerCase()}.${node.className}`);

    function* parentsOf(node: Element) {
      for (let parent = node.parentElement; parent; parent = parent.parentElement) yield parent;
    }
  });
}

/** The text of every button and link of `main` painted as the primary action. */
export async function primaryActions(page: Page) {
  await page.mouse.move(0, 0);
  const primary = await tokenColor(page, "--color-primary");
  return page
    .getByRole("main")
    .locator("button:visible, a:visible")
    .evaluateAll(
      (nodes, color) =>
        nodes
          .filter((node) => getComputedStyle(node).backgroundColor === color)
          .map((node) => node.textContent?.trim()),
      primary,
    );
}

/** Amounts painted in another colour than the text around them. */
export const colouredAmounts = (page: Page) =>
  page
    .getByRole("main")
    .locator("[data-amount]:visible")
    .evaluateAll((nodes) =>
      nodes
        .filter(
          (node) => getComputedStyle(node).color !== getComputedStyle(node.parentElement!).color,
        )
        .map((node) => node.textContent),
    );
