import { readFileSync } from "node:fs";
import path from "node:path";

import { expect, test, type Locator, type Page } from "@playwright/test";

const AXE_SOURCE = readFileSync(
  path.join(process.cwd(), "node_modules/axe-core/axe.min.js"),
  "utf8",
);

const MIN_TEXT_CONTRAST = 4.5;
const MIN_TOAST_HEIGHT = 60;
const MAX_OVERLAY_WIDTH = 420;
const CENTER_TOLERANCE = 1;
const MIN_SUMMARY_HEIGHT = 48;
const EMPTY_ICON_CIRCLE = 48;

const styleOf = (locator: Locator, property: string, pseudo?: string) =>
  locator.evaluate(
    (node, [name, pseudoElement]) =>
      getComputedStyle(node, pseudoElement).getPropertyValue(name as string),
    [property, pseudo] as const,
  );

const tokenValue = (page: Page, token: string) =>
  page.evaluate(
    (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim(),
    token,
  );

const tokenColor = (page: Page, token: string) =>
  page.evaluate((name) => {
    const probe = document.createElement("div");
    probe.style.backgroundColor = `var(${name})`;
    document.body.append(probe);
    const color = getComputedStyle(probe).backgroundColor;
    probe.remove();
    return color;
  }, token);

/**
 * Any CSS colour (oklch, lab, light-dark results) read back as sRGB: painted on a 1 x 1 canvas,
 * which parses every colour syntax the page can compute.
 */
async function rgbaOf(page: Page, color: string) {
  return page.evaluate((value) => {
    const context = document
      .createElement("canvas")
      .getContext("2d", { willReadFrequently: true })!;
    context.canvas.width = 1;
    context.canvas.height = 1;
    context.fillStyle = value;
    context.fillRect(0, 0, 1, 1);
    const [r = 0, g = 0, b = 0, a = 0] = context.getImageData(0, 0, 1, 1).data;
    return { r, g, b, a: a / 255 };
  }, color);
}

function luminance({ r, g, b }: { r: number; g: number; b: number }) {
  const [lr = 0, lg = 0, lb = 0] = [r, g, b].map((channel) => {
    const value = channel / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb;
}

function contrast(a: { r: number; g: number; b: number }, b: { r: number; g: number; b: number }) {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

const settleScroll = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );

async function expectNoRunningMotion(target: Locator) {
  const runningDurations = await target.evaluate((node) =>
    node
      .getAnimations()
      .map((animation) => Number(animation.effect?.getComputedTiming().duration ?? 0))
      .filter((duration) => duration > 0),
  );
  expect(runningDurations).toEqual([]);
}

async function runAxe(page: Page) {
  // The page fades in: measured half way, its text would blend with the ground.
  await page.evaluate(() =>
    Promise.all(document.getAnimations().map((animation) => animation.finished)),
  );
  return page.evaluate(async (source) => {
    if (!("axe" in window)) {
      // Copy the request nonce from Next.js scripts so the strict CSP allows the inline script.
      const nonce = Array.from(document.scripts, (script) => script.nonce).find(Boolean);
      const script = document.createElement("script");
      if (nonce) script.nonce = nonce;
      script.textContent = source;
      document.head.append(script);
    }
    const axe = (
      window as unknown as {
        axe: {
          run: () => Promise<{
            violations: Array<{
              id: string;
              impact?: string | null;
              help: string;
              nodes: Array<{ target: string[] }>;
            }>;
          }>;
        };
      }
    ).axe;
    const results = await axe.run();
    return results.violations
      .filter((violation) => violation.impact === "serious" || violation.impact === "critical")
      .map((violation) => ({
        id: violation.id,
        impact: violation.impact,
        help: violation.help,
        targets: violation.nodes.map((node) => node.target),
      }));
  }, AXE_SOURCE);
}

async function expectToastGeometry(page: Page, toast: Locator, viewportWidth: number) {
  await page.setViewportSize({ width: viewportWidth, height: 800 });
  await expect(toast).toHaveCSS("opacity", "1");
  await expect(toast).toHaveCSS("transform", "none");
  await expect(toast).toHaveCSS("box-shadow", "none");
  await expect(toast).toHaveCSS("border-top-left-radius", "16px");
  await expect(toast).toHaveCSS("border-top-width", "1px");
  await expect(toast).toHaveCSS("padding", "8px 8px 8px 16px");
  expect(await styleOf(toast, "background-color")).toBe(
    await tokenColor(page, "--color-surface-float"),
  );

  const nav = page.getByRole("navigation", { name: "Main" });
  const [toastBox, navBox] = await Promise.all([toast.boundingBox(), nav.boundingBox()]);
  expect(toastBox).not.toBeNull();
  expect(navBox).not.toBeNull();

  expect(toastBox!.height).toBeGreaterThanOrEqual(MIN_TOAST_HEIGHT);
  expect(toastBox!.width).toBeLessThanOrEqual(MAX_OVERLAY_WIDTH);

  const toastCenter = toastBox!.x + toastBox!.width / 2;
  expect(Math.abs(toastCenter - viewportWidth / 2)).toBeLessThanOrEqual(CENTER_TOLERANCE);
  expect(toastBox!.y + toastBox!.height).toBeLessThan(navBox!.y);
}

test("the Brume feedback components have their geometry, contrast, focus, reduced motion and shimmer tokens", async ({
  page,
}, testInfo) => {
  const accountName = `Feedback ${testInfo.workerIndex} ${Date.now()}`;

  await page.emulateMedia({ colorScheme: "light", reducedMotion: "no-preference" });
  await page.setViewportSize({ width: 1440, height: 900 });

  await test.step("the toast is centered above the capsule at 375 and 1440 px, flat, sized and dismissible", async () => {
    await page.goto("/accounts");
    await page.getByLabel("Name", { exact: true }).fill(accountName);
    const openingDate = page.getByRole("button", { name: /^Opening date/ });
    await openingDate.focus();
    await settleScroll(page);
    await openingDate.press("Enter");
    const dateDialog = page.getByRole("dialog", { name: "Choose a date" });
    await expect(dateDialog).toBeVisible();
    await dateDialog.getByRole("button", { name: "Today" }).click();
    await expect(dateDialog).toBeHidden();
    await page.getByRole("button", { name: "Add account" }).click();

    const status = page.locator("[data-toast-region]").getByRole("status");
    const dismiss = status.getByRole("button", { name: "Dismiss the notification" }).first();
    await expect(dismiss).toBeVisible();
    // Focusing the close button pauses the 8 s auto-dismiss timer while both viewports are measured.
    await dismiss.focus();
    const toast = dismiss.locator("xpath=..");

    await expectToastGeometry(page, toast, 1440);
    await expectToastGeometry(page, toast, 375);

    await dismiss.click();
    await expect(toast).toBeHidden();
  });

  await test.step("the dialog adapts its radius at 1440 and 375 px, has no shadow, focuses Cancel and restores focus on Escape", async () => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const archiveTrigger = page.getByRole("button", { name: `Archive ${accountName}` });
    await expect(archiveTrigger).toBeVisible();
    await archiveTrigger.click();

    const dialog = page.getByRole("dialog", { name: `Archive ${accountName}?` });
    await expect(dialog).toBeVisible();
    const panel = dialog.locator("xpath=./div[1]");
    await expect(panel).toHaveCSS("opacity", "1");
    await expect(panel).toHaveCSS("transform", "none");

    const cancelButton = dialog.getByRole("button", { name: "Cancel" });
    await expect(cancelButton).toBeFocused();
    await expect(dialog).toHaveCSS("box-shadow", "none");
    await expect(panel).toHaveCSS("box-shadow", "none");
    await expect(panel).toHaveCSS("padding", "28px");
    await expect(panel).toHaveCSS("border-top-left-radius", "28px");
    expect((await panel.boundingBox())!.width).toBeLessThanOrEqual(MAX_OVERLAY_WIDTH);

    await page.setViewportSize({ width: 375, height: 800 });
    await expect(panel).toHaveCSS("border-top-left-radius", "24px");
    await expect(panel).toHaveCSS("padding", "28px");
    expect((await panel.boundingBox())!.width).toBeLessThanOrEqual(MAX_OVERLAY_WIDTH);

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(archiveTrigger).toBeFocused();
  });

  await test.step("the /backup notice keeps 4.5:1 contrast and passes axe in light and dark themes", async () => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/backup");

    const word = page.getByText("Warning:", { exact: true }).first();
    await expect(word).toBeVisible();
    const paragraph = word.locator("xpath=..");
    const notice = paragraph.locator("xpath=..");

    for (const scheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      const background = await rgbaOf(page, await styleOf(notice, "background-color"));
      const wordColor = await rgbaOf(page, await styleOf(word, "color"));
      const textColor = await rgbaOf(page, await styleOf(paragraph, "color"));

      expect(
        contrast(wordColor, background),
        `${scheme} warning word contrast`,
      ).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
      expect(
        contrast(textColor, background),
        `${scheme} notice text contrast`,
      ).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
      expect(await runAxe(page), `${scheme} /backup axe violations`).toEqual([]);
    }

    await page.emulateMedia({ colorScheme: "light" });
  });

  await test.step("the disclosure opens by keyboard, has a 48 px summary and rotates its chevron", async () => {
    await page.goto("/transactions");
    const summary = page.getByText("More details", { exact: true });
    await expect(summary).toBeVisible();
    const details = summary.locator("xpath=..");
    const chevron = summary.locator("xpath=./span[@aria-hidden='true']");

    expect((await summary.boundingBox())!.height).toBeGreaterThanOrEqual(MIN_SUMMARY_HEIGHT);
    await expect(details).not.toHaveAttribute("open", "");
    await expect(chevron).toHaveCSS("rotate", "none");

    await summary.focus();
    await expect(summary).toBeFocused();
    await page.keyboard.press("Enter");

    await expect(details).toHaveAttribute("open", "");
    await expect(chevron).toHaveCSS("rotate", "180deg");
  });

  await test.step("the empty /categories queue shows the message and an icon in a 48 px circle", async () => {
    await page.goto("/categories");
    const message = page.getByText("Nothing to categorize: every transaction has a category.");
    await expect(message).toBeVisible();

    const circle = message.locator("xpath=preceding-sibling::span[1]");
    await expect(circle).toBeVisible();
    const circleBox = await circle.boundingBox();
    expect(circleBox).not.toBeNull();
    expect(Math.round(circleBox!.width)).toBe(EMPTY_ICON_CIRCLE);
    expect(Math.round(circleBox!.height)).toBe(EMPTY_ICON_CIRCLE);
    expect(
      Number.parseFloat(await styleOf(circle, "border-top-left-radius")),
    ).toBeGreaterThanOrEqual(EMPTY_ICON_CIRCLE / 2);

    const icon = circle.locator("xpath=.//*[local-name()='svg']");
    await expect(icon).toBeVisible();
  });

  await test.step("under reduced motion the chevron duration is 0s and the dialog and toast appear without animation", async () => {
    await page.emulateMedia({ reducedMotion: "reduce" });

    await page.goto("/transactions");
    const summary = page.getByText("More details", { exact: true });
    await expect(summary).toBeVisible();
    const chevron = summary.locator("xpath=./span[@aria-hidden='true']");
    await expect(chevron).toHaveCSS("transition-duration", "0s");

    await page.goto("/accounts");
    const archiveTrigger = page.getByRole("button", { name: `Archive ${accountName}` });
    await expect(archiveTrigger).toBeVisible();
    await archiveTrigger.click();

    const dialog = page.getByRole("dialog", { name: `Archive ${accountName}?` });
    await expect(dialog).toBeVisible();
    const panel = dialog.locator("xpath=./div[1]");
    expect(await styleOf(dialog, "animation-duration", "::backdrop")).toBe("0s");
    await expect(panel).toHaveCSS("opacity", "1");
    await expect(panel).toHaveCSS("transform", "none");
    await expectNoRunningMotion(panel);

    await dialog.getByRole("button", { name: "Archive account" }).click();
    await expect(dialog).toBeHidden();

    const status = page.locator("[data-toast-region]").getByRole("status");
    const dismiss = status.getByRole("button", { name: "Dismiss the notification" }).first();
    await expect(dismiss).toBeVisible();
    const toast = dismiss.locator("xpath=..");
    await expect(toast).toHaveCSS("animation-duration", "0s");
    await expect(toast).toHaveCSS("opacity", "1");
    await expect(toast).toHaveCSS("transform", "none");
    await expectNoRunningMotion(toast);

    await dismiss.click();
    await expect(toast).toBeHidden();
  });

  await test.step("the skeleton shimmer token is 0ms under reduced motion and 1500ms otherwise", async () => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    expect(await tokenValue(page, "--motion-duration-shimmer")).toBe("0ms");

    await page.emulateMedia({ reducedMotion: "no-preference" });
    expect(await tokenValue(page, "--motion-duration-shimmer")).toBe("1500ms");
  });
});
