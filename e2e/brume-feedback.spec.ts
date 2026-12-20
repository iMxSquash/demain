import { expect, test, type Locator, type Page } from "@playwright/test";

import { seriousViolations } from "./axe";
import { contrast, rgbaOf } from "./colors";
import { addAccount } from "./forms";
import { requireBox } from "./layout";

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

/** A duration token as the page computes it, whatever unit the stylesheet was minified to. */
const tokenDuration = (page: Page, token: string) =>
  page.evaluate((name) => {
    const probe = document.createElement("div");
    probe.style.transitionDuration = `var(${name})`;
    document.body.append(probe);
    const duration = getComputedStyle(probe).transitionDuration;
    probe.remove();
    return duration;
  }, token);

const tokenColor = (page: Page, token: string) =>
  page.evaluate((name) => {
    const probe = document.createElement("div");
    probe.style.backgroundColor = `var(${name})`;
    document.body.append(probe);
    const color = getComputedStyle(probe).backgroundColor;
    probe.remove();
    return color;
  }, token);

/** The page fades in: measured half way, its text would blend with the ground. */
const settleMotion = (page: Page) =>
  page.evaluate(() => Promise.all(document.getAnimations().map((animation) => animation.finished)));

async function expectNoRunningMotion(target: Locator) {
  const runningDurations = await target.evaluate((node) =>
    node
      .getAnimations()
      .map((animation) => Number(animation.effect?.getComputedTiming().duration ?? 0))
      .filter((duration) => duration > 0),
  );
  expect(runningDurations).toEqual([]);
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
  const [toastBox, navBox] = await Promise.all([requireBox(toast), requireBox(nav)]);

  expect(toastBox.height).toBeGreaterThanOrEqual(MIN_TOAST_HEIGHT);
  expect(toastBox.width).toBeLessThanOrEqual(MAX_OVERLAY_WIDTH);

  const toastCenter = toastBox.x + toastBox.width / 2;
  expect(Math.abs(toastCenter - viewportWidth / 2)).toBeLessThanOrEqual(CENTER_TOLERANCE);
  expect(toastBox.y + toastBox.height).toBeLessThan(navBox.y);
}

test("the Brume feedback components have their geometry, contrast, focus, reduced motion and shimmer tokens", async ({
  page,
}, testInfo) => {
  test.setTimeout(120_000);
  const accountName = `Feedback ${testInfo.workerIndex} ${Date.now()}`;

  await page.emulateMedia({ colorScheme: "light", reducedMotion: "no-preference" });
  await page.setViewportSize({ width: 1440, height: 900 });

  await test.step("the toast is centered above the capsule at 375 and 1440 px, flat, sized and dismissible", async () => {
    await page.goto("/accounts");
    const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
    await addAccount(page, { name: accountName, openingDate: yesterday });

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
    expect((await requireBox(panel)).width).toBeLessThanOrEqual(MAX_OVERLAY_WIDTH);

    await page.setViewportSize({ width: 375, height: 800 });
    await expect(panel).toHaveCSS("border-top-left-radius", "24px");
    await expect(panel).toHaveCSS("padding", "28px");
    expect((await requireBox(panel)).width).toBeLessThanOrEqual(MAX_OVERLAY_WIDTH);

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(archiveTrigger).toBeFocused();
  });

  await test.step("the /backup notice keeps 4.5:1 contrast and passes axe in light and dark themes", async () => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/backup");
    await settleMotion(page);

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
      expect(await seriousViolations(page), `${scheme} /backup axe violations`).toEqual([]);
    }

    await page.emulateMedia({ colorScheme: "light" });
  });

  await test.step("the disclosure opens by keyboard, has a 48 px summary and rotates its chevron", async () => {
    await page.goto("/transactions/new");
    const summary = page.getByText("More details", { exact: true });
    await expect(summary).toBeVisible();
    const details = summary.locator("xpath=..");
    const chevron = summary.locator("xpath=./span[@aria-hidden='true']");

    expect(Math.round((await requireBox(summary)).height)).toBeGreaterThanOrEqual(
      MIN_SUMMARY_HEIGHT,
    );
    await expect(details).not.toHaveAttribute("open", "");
    await expect(chevron).toHaveCSS("rotate", "none");

    await summary.focus();
    await expect(summary).toBeFocused();
    await page.keyboard.press("Enter");

    await expect(details).toHaveAttribute("open", "");
    await expect(chevron).toHaveCSS("rotate", "180deg");
  });

  await test.step("the empty /categories queue shows the message and an icon in a 48 px circle", async () => {
    const message = page.getByText("Nothing to categorize: every transaction has a category.");
    // The Home spec, which runs beside this one, fills the queue for a moment.
    await expect(async () => {
      await page.goto("/categories");
      await expect(message).toBeVisible({ timeout: 1_000 });
    }).toPass({ timeout: 90_000 });

    const circle = message.locator("xpath=preceding-sibling::span[1]");
    await expect(circle).toBeVisible();
    const circleBox = await requireBox(circle);
    expect(Math.round(circleBox.width)).toBe(EMPTY_ICON_CIRCLE);
    expect(Math.round(circleBox.height)).toBe(EMPTY_ICON_CIRCLE);
    expect(
      Number.parseFloat(await styleOf(circle, "border-top-left-radius")),
    ).toBeGreaterThanOrEqual(EMPTY_ICON_CIRCLE / 2);

    const icon = circle.locator("xpath=.//*[local-name()='svg']");
    await expect(icon).toBeVisible();
  });

  await test.step("under reduced motion the chevron duration is 0s and the dialog and toast appear without animation", async () => {
    await page.emulateMedia({ reducedMotion: "reduce" });

    await page.goto("/transactions/new");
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

    // The dialog leaves at once, yet its form was sent.
    await expect(archiveTrigger).toBeHidden();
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
    expect(await tokenDuration(page, "--motion-duration-shimmer")).toBe("0s");

    await page.emulateMedia({ reducedMotion: "no-preference" });
    expect(await tokenDuration(page, "--motion-duration-shimmer")).toBe("1.5s");
  });
});
