import { expect, test, type Locator, type Page } from "@playwright/test";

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
  // Read in one call: the synthesis has a figure per account and per month, archived ones included.
  await expect
    .poll(
      () =>
        amounts.evaluateAll((nodes) => [
          ...new Set(nodes.map((node) => getComputedStyle(node).filter)),
        ]),
      { message: label },
    )
    .toEqual(["blur(7px)"]);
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

const SIGN_IN_WIDTHS = [375, 768, 1440] as const;

/**
 * The frame of sign in, second factor and setup: the logo over one card, in the middle of the screen,
 * at three widths in both colour schemes. The page must already be open.
 */
export async function expectSignInCard(
  page: Page,
  { title, fields, submit }: { title: string; fields: string[]; submit: string },
) {
  const h1 = page.getByRole("heading", { level: 1 });
  const logo = page.getByRole("img", { name: "Demain" });
  // A card has no role: it is the box around the title.
  const card = h1.locator("..");
  const button = page.getByRole("button", { name: submit, exact: true });

  for (const scheme of COLOR_SCHEMES) {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
    for (const width of SIGN_IN_WIDTHS) {
      await page.setViewportSize({ width, height: 900 });
      const label = `${title} ${scheme} ${width}`;
      // DESIGN.md section 25: the compact rules apply under 761 px.
      const padding = width < 761 ? 20 : 32;
      const radius = width < 761 ? "24px" : "28px";

      await test.step(`${label}: one h1, 20 px on 28 px`, async () => {
        await expect(h1).toHaveCount(1);
        await expect(h1).toHaveText(title);
        await expect(h1).toHaveCSS("font-size", "20px");
        await expect(h1).toHaveCSS("line-height", "28px");
      });

      await test.step(`${label}: logo 28 px high, centred, 24 px above the card`, async () => {
        const [logoBox, cardBox] = [await requireBox(logo), await requireBox(card)];
        near(logoBox.height, 28, `${label}: logo height`);
        near(logoBox.x + logoBox.width / 2, cardBox.x + cardBox.width / 2, `${label}: logo centre`);
        near(cardBox.y - (logoBox.y + logoBox.height), 24, `${label}: logo to card`);
      });

      await test.step(`${label}: surface card, its width, padding and radius`, async () => {
        const viewport = await page.evaluate(() => document.documentElement.clientWidth);
        near((await requireBox(card)).width, Math.min(400, viewport - 32), `${label}: card width`);
        await expect(card).toHaveCSS("background-color", await tokenColor(page, "--color-surface"));
        await expect(card).toHaveCSS("padding", `${padding}px`);
        await expect(card).toHaveCSS("border-radius", radius);
      });

      await test.step(`${label}: fields 48 px, submit 44 px across the card`, async () => {
        for (const field of fields) {
          const box = await requireBox(page.getByLabel(field, { exact: true }));
          near(box.height, 48, `${label}: ${field} height`);
        }
        const [buttonBox, cardBox] = [await requireBox(button), await requireBox(card)];
        near(buttonBox.height, 44, `${label}: submit height`);
        near(buttonBox.x, cardBox.x + padding, `${label}: submit left`);
        near(buttonBox.width, cardBox.width - 2 * padding, `${label}: submit width`);
      });

      await test.step(`${label}: logo and card in the middle of the screen`, async () => {
        const [logoBox, cardBox] = [await requireBox(logo), await requireBox(card)];
        const [viewportWidth, viewportHeight] = await page.evaluate(() => [
          document.documentElement.clientWidth,
          document.documentElement.clientHeight,
        ]);
        near(cardBox.x, viewportWidth! - (cardBox.x + cardBox.width), `${label}: centred across`);
        near(logoBox.y, viewportHeight! - (cardBox.y + cardBox.height), `${label}: centred down`);
      });

      await test.step(`${label}: no navigation, no horizontal scroll, sound for axe`, async () => {
        await expect(page.getByRole("navigation", { name: "Main" })).toHaveCount(0);
        await expectNoHorizontalScroll(page, width);
        expect(await seriousViolations(page), label).toEqual([]);
      });
    }
  }
}

/**
 * The controls of `main` under 44 by 44 px. A radio or a checkbox is measured by its label, and the
 * sign of a savings row is the one documented exception (44 by 32 px).
 */
export function smallTargets(page: Page) {
  return page.getByRole("main").evaluate((root) =>
    [...root.querySelectorAll<HTMLElement>("a[href], button, input, summary, [role=combobox]")]
      .map((node) =>
        node.matches('input[type="radio"], input[type="checkbox"], input[type="file"]')
          ? // A file field has two labels, its name and its button: the tallest is the target.
            ([...((node as HTMLInputElement).labels ?? [])].sort(
              (a, b) => b.offsetHeight - a.offsetHeight,
            )[0] ?? node)
          : node,
      )
      .filter(
        (node) =>
          node.checkVisibility({ visibilityProperty: true }) &&
          node.closest('[aria-hidden="true"], .segmented') === null,
      )
      .map((node) => ({ node, box: node.getBoundingClientRect() }))
      // Visually hidden controls, such as the native select behind a combobox, are not targets.
      .filter(({ box }) => box.width > 1 && box.height > 1)
      .filter(({ box }) => box.width < 43.5 || box.height < 43.5)
      .map(
        ({ node, box }) =>
          `${node.tagName.toLowerCase()} "${node.textContent?.trim()}" ${box.width}x${box.height}`,
      ),
  );
}
