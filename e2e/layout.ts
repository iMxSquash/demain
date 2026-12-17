import { expect, type Locator, type Page } from "@playwright/test";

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
