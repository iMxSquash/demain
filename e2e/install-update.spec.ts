import { existsSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

import { expect, test, type Route } from "@playwright/test";

import { openSettled } from "./forms";
import { expectNoHorizontalScroll, expectSoundAtEveryWidth } from "./layout";
import { OWNER_PASSWORD } from "./owner";
import {
  CHECKED_AT,
  clearUpdateSettings,
  INSTALLED_VERSION,
  setLastCheck,
  UPDATE_COMMAND,
  updatesRegion,
} from "./updates-helpers";

type FakeProgress =
  | { state: "idle" }
  | { state: "downloading" | "restarting" | "rollingBack"; version: string }
  | { state: "succeeded"; version: string; finishedAt: string }
  | {
      state: "failed";
      version: string;
      finishedAt: string;
      reason: "setup" | "download" | "start" | "rollback" | "interrupted";
    };

const OFFERED_VERSION = "99.0.0";
const STATUS_FILE = () => path.join(process.env.DEMAIN_E2E_DATA_DIR!, "update-status.json");
const REQUEST_FILE = () => path.join(process.env.DEMAIN_E2E_DATA_DIR!, "update-request.json");

let activeProgress: FakeProgress | null = null;
let heartbeat: ReturnType<typeof setInterval> | null = null;

function writeStatusFile(progress: FakeProgress) {
  const target = STATUS_FILE();
  const partial = `${target}.partial`;
  writeFileSync(partial, JSON.stringify({ seenAt: new Date().toISOString(), ...progress }));
  renameSync(partial, target);
}

function setUpdaterProgress(progress: FakeProgress) {
  activeProgress = progress;
  writeStatusFile(progress);
  if (heartbeat === null) {
    heartbeat = setInterval(() => {
      if (activeProgress !== null) writeStatusFile(activeProgress);
    }, 5_000);
  }
}

function removeRequestFile() {
  rmSync(REQUEST_FILE(), { force: true });
}

function readRequestVersion(): string | null {
  if (!existsSync(REQUEST_FILE())) return null;
  const parsed = JSON.parse(readFileSync(REQUEST_FILE(), "utf8")) as { version?: string };
  return parsed.version ?? null;
}

function stopFakeUpdater() {
  if (heartbeat !== null) {
    clearInterval(heartbeat);
    heartbeat = null;
  }
  activeProgress = null;
  for (const file of [
    STATUS_FILE(),
    `${STATUS_FILE()}.partial`,
    REQUEST_FILE(),
    `${REQUEST_FILE()}.partial`,
  ]) {
    rmSync(file, { force: true });
  }
}

test.afterEach(() => {
  stopFakeUpdater();
  clearUpdateSettings();
});

test("updating Demain from Settings follows the updater lifecycle", async ({ page }) => {
  test.setTimeout(180_000);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 1440, height: 900 });

  const updates = updatesRegion(page);
  const openButton = updates.getByRole("button", { name: "Update", exact: true });
  const dialog = page.getByRole("dialog", { name: "Update to version 99.0.0?", exact: true });
  const backupLink = dialog.getByRole("link", { name: "Open Backup and export", exact: true });
  const password = dialog.getByLabel("Your current Demain password", { exact: true });
  const cancel = dialog.getByRole("button", { name: "Cancel", exact: true });
  const confirm = dialog.getByRole("button", { name: "Update", exact: true });

  await test.step("without the updater, the manual command stays and no Update button appears", async () => {
    setLastCheck({ checkedAt: CHECKED_AT, outcome: "found", latestVersion: OFFERED_VERSION });
    await openSettled(page, "/settings");

    await expect(updates.locator("code")).toHaveText(UPDATE_COMMAND);
    await expect(openButton).toHaveCount(0);
  });

  await test.step("with the updater present, the Update button replaces the command", async () => {
    setUpdaterProgress({ state: "idle" });
    await openSettled(page, "/settings");

    await expect(openButton).toBeVisible();
    await expect(updates.locator("code")).toHaveCount(0);
  });

  await test.step("keyboard opens the dialog, visits every control in order, and Escape restores focus", async () => {
    await openButton.focus();
    await page.keyboard.press("Enter");
    await expect(dialog).toBeVisible();
    await expect(backupLink).toBeFocused();
    await expect(backupLink).toHaveAttribute("href", "/backup");

    const stops = [
      backupLink,
      password,
      dialog.getByRole("button", { name: "Show password", exact: true }),
      cancel,
      confirm,
    ];
    for (const [index, stop] of stops.entries()) {
      if (index > 0) await page.keyboard.press("Tab");
      await expect(stop).toBeFocused();
      await expect(stop).not.toHaveCSS("outline-style", "none");
    }

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(openButton).toBeFocused();
  });

  await test.step("a wrong password is refused and writes no request file", async () => {
    await openButton.click();
    await expect(dialog).toBeVisible();
    await password.fill("not-the-password");
    await confirm.click();

    await expect(password).toHaveAccessibleDescription(/Incorrect password/);
    await expect(password).toBeFocused();
    await expect(dialog).toBeVisible();
    expect(existsSync(REQUEST_FILE())).toBe(false);

    await cancel.click();
    await expect(dialog).toBeHidden();
  });

  await test.step("the right password writes the request, shows waiting and moves focus to progress", async () => {
    await openButton.click();
    await password.fill(OWNER_PASSWORD);
    await confirm.click();

    await expect(dialog).toBeHidden();
    expect(readRequestVersion()).toBe(OFFERED_VERSION);

    const progress = updates.getByRole("status").filter({ hasText: "Waiting for the updater…" });
    await expect(progress).toBeVisible();
    await expect(progress).toBeFocused();
    await expect(openButton).toHaveCount(0);
    await expect(updates.getByRole("button", { name: "Check now", exact: true })).toHaveCount(0);
  });

  await test.step("downloading step updates while polling", async () => {
    removeRequestFile();
    setUpdaterProgress({ state: "downloading", version: OFFERED_VERSION });

    await expect(
      updates.getByRole("status").filter({
        hasText: "Downloading version 99.0.0. You can keep using Demain.",
      }),
    ).toBeVisible();
  });

  await test.step("restarting tolerates aborted progress requests with no error", async () => {
    setUpdaterProgress({ state: "restarting", version: OFFERED_VERSION });
    const restarting = updates
      .getByRole("status")
      .filter({ hasText: "Restarting Demain. Keep this page open." });
    await expect(restarting).toBeVisible();

    const isProgress = (url: URL) => url.pathname === "/updates/progress";
    let aborted = 0;
    const abortProgress = (route: Route) => {
      aborted += 1;
      return route.abort("failed");
    };
    await page.route(isProgress, abortProgress);
    try {
      await expect.poll(() => aborted, { timeout: 10_000 }).toBeGreaterThanOrEqual(2);
      await expect(restarting).toBeVisible();
      await expect(updates.getByRole("alert")).toHaveCount(0);
    } finally {
      await page.unroute(isProgress, abortProgress);
    }
  });

  await test.step("a start failure reports rollback and restores the Update button", async () => {
    setUpdaterProgress({
      state: "failed",
      version: OFFERED_VERSION,
      finishedAt: new Date().toISOString(),
      reason: "start",
    });

    await expect(updates.getByRole("alert")).toContainText(
      "Version 99.0.0 did not start. The previous version and its data are back. The reason is in docker compose logs updater.",
    );
    await expect(openButton).toBeVisible();
    await expect(updates.getByRole("button", { name: "Check now", exact: true })).toBeVisible();
  });

  await test.step("a new installed version in the progress answer reloads the page", async () => {
    setUpdaterProgress({ state: "restarting", version: OFFERED_VERSION });
    await openSettled(page, "/settings");
    await expect(
      updates.getByRole("status").filter({ hasText: "Restarting Demain. Keep this page open." }),
    ).toBeVisible();

    await page.evaluate(() => {
      (window as unknown as { __beforeUpdateReload?: boolean }).__beforeUpdateReload = true;
    });

    const isProgress = (url: URL) => url.pathname === "/updates/progress";
    let answered = false;
    const reportNewVersion = (route: Route) => {
      if (answered) return route.continue();
      answered = true;
      setUpdaterProgress({
        state: "succeeded",
        version: INSTALLED_VERSION,
        finishedAt: new Date().toISOString(),
      });
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          installed: OFFERED_VERSION,
          updater: {
            state: "succeeded",
            version: OFFERED_VERSION,
            finishedAt: new Date().toISOString(),
          },
        }),
      });
    };
    await page.route(isProgress, reportNewVersion);
    try {
      await expect
        .poll(
          () =>
            page.evaluate(
              () => (window as unknown as { __beforeUpdateReload?: boolean }).__beforeUpdateReload,
            ),
          { timeout: 10_000 },
        )
        .toBeUndefined();
      await expect(page.getByRole("main").locator('[aria-busy="true"]')).toHaveCount(0);
    } finally {
      await page.unroute(isProgress, reportNewVersion);
    }
  });

  await test.step("confirmation shows once succeeded matches the installed version", async () => {
    setLastCheck({ checkedAt: CHECKED_AT, outcome: "found", latestVersion: INSTALLED_VERSION });
    setUpdaterProgress({
      state: "succeeded",
      version: INSTALLED_VERSION,
      finishedAt: new Date().toISOString(),
    });
    await openSettled(page, "/settings");

    await expect(updates).toContainText(`Demain was updated to version ${INSTALLED_VERSION}.`);
    await expect(openButton).toHaveCount(0);
    await expect(updates.locator("code")).toHaveCount(0);
  });

  await test.step("axe and horizontal scroll stay clean with the button, dialog and progress", async () => {
    setLastCheck({ checkedAt: CHECKED_AT, outcome: "found", latestVersion: OFFERED_VERSION });
    setUpdaterProgress({ state: "idle" });
    await openSettled(page, "/settings");
    await expectSoundAtEveryWidth(page, "update button", true);

    await page.setViewportSize({ width: 1440, height: 900 });
    await openButton.click();
    await expect(dialog).toBeVisible();
    await expectSoundAtEveryWidth(page, "update dialog");
    await page.setViewportSize({ width: 375, height: 812 });
    await expectNoHorizontalScroll(page, 375);
    expect(await dialog.evaluate((node) => node.scrollWidth - node.clientWidth)).toBe(0);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();

    setUpdaterProgress({ state: "downloading", version: OFFERED_VERSION });
    await openSettled(page, "/settings");
    await expectSoundAtEveryWidth(page, "update progress", true);
  });
});
