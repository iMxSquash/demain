import { readFileSync } from "node:fs";
import path from "node:path";

import { expect, test, type Page } from "@playwright/test";
import Database from "better-sqlite3";

import { openSettled } from "./forms";
import { expectSoundAtEveryWidth, requireBox } from "./layout";

const { version: INSTALLED_VERSION } = JSON.parse(readFileSync("package.json", "utf8")) as {
  version: string;
};
const CHECKED_AT = "2026-12-24T09:30:00.000Z";
const UPDATE_COMMAND = "docker compose pull && docker compose up -d";

function withDatabase(action: (db: Database.Database) => void) {
  const db = new Database(path.join(process.env.DEMAIN_E2E_DATA_DIR!, "demain.db"));
  try {
    action(db);
  } finally {
    db.close();
  }
}

function setLastCheck(value: {
  checkedAt: string;
  outcome: "found" | "noRelease" | "unreachable" | "limitReached";
  latestVersion: string | null;
}) {
  withDatabase((db) => {
    db.prepare(
      "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    ).run("update_check_last", JSON.stringify(value));
  });
}

function clearUpdateSettings() {
  withDatabase((db) => {
    db.prepare(
      "DELETE FROM settings WHERE key IN ('update_check_last', 'update_check_daily')",
    ).run();
  });
}

const updatesRegion = (page: Page) =>
  page.getByRole("main").getByRole("region", { name: "Updates", exact: true });

test.afterEach(clearUpdateSettings);

test("the Updates section and the navigation dot reflect the stored check and daily option", async ({
  page,
}) => {
  test.setTimeout(180_000);
  await page.emulateMedia({ reducedMotion: "reduce" });

  try {
    await test.step("default: no dot, Settings links keep their plain name, section says Never and daily check is off", async () => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await openSettled(page, "/settings");
      const capsuleLink = page
        .getByRole("navigation", { name: "Main" })
        .getByRole("link", { name: "Settings", exact: true });
      await expect(capsuleLink).toBeVisible();
      await expect(capsuleLink.locator('[class*="updateDot"]')).toHaveCount(0);

      const updates = updatesRegion(page);
      await expect(updates.getByRole("definition")).toHaveText([INSTALLED_VERSION, "Never"]);
      await expect(updates.getByRole("checkbox", { name: "Check every day" })).not.toBeChecked();
      await expect(updates.getByRole("link")).toHaveCount(0);

      await page.setViewportSize({ width: 375, height: 900 });
      const barLink = page.getByRole("banner").getByRole("link", { name: "Settings", exact: true });
      await expect(barLink).toBeVisible();
      await expect(barLink.locator('[class*="updateDot"]')).toHaveCount(0);
    });

    await test.step("with 99.0.0 stored: both navigation links announce the update with a visible dot and Settings shows the update details", async () => {
      setLastCheck({ checkedAt: CHECKED_AT, outcome: "found", latestVersion: "99.0.0" });

      for (const route of ["/dashboard", "/settings"] as const) {
        await page.setViewportSize({ width: 1440, height: 900 });
        await openSettled(page, route);
        const capsuleLink = page
          .getByRole("navigation", { name: "Main" })
          .getByRole("link", { name: "Settings, update available", exact: true });
        await expect(capsuleLink).toBeVisible();
        const capsuleDot = capsuleLink.locator('[class*="updateDot"]');
        await expect(capsuleDot).toBeVisible();
        const capsuleDotBox = await requireBox(capsuleDot);
        expect(capsuleDotBox.width).toBeGreaterThan(0);
        expect(capsuleDotBox.height).toBeGreaterThan(0);

        await page.setViewportSize({ width: 375, height: 900 });
        const barLink = page
          .getByRole("banner")
          .getByRole("link", { name: "Settings, update available", exact: true });
        await expect(barLink).toBeVisible();
        const barDot = barLink.locator('[class*="updateDot"]');
        await expect(barDot).toBeVisible();
        const barDotBox = await requireBox(barDot);
        expect(barDotBox.width).toBeGreaterThan(0);
        expect(barDotBox.height).toBeGreaterThan(0);
      }

      const updates = updatesRegion(page);
      await expect(updates.getByText("Version 99.0.0 is available")).toBeVisible();
      await expect(
        updates.getByRole("link", { name: "Release notes for version 99.0.0" }),
      ).toHaveAttribute("href", "https://github.com/iMxSquash/demain/releases/tag/v99.0.0");
      await expect(updates.locator("code")).toHaveText(UPDATE_COMMAND);
      await expect(updates.getByText("A new version is available.")).toBeVisible();
    });

    await test.step("with the installed version stored as latest: no dot and Demain is up to date", async () => {
      setLastCheck({
        checkedAt: CHECKED_AT,
        outcome: "found",
        latestVersion: INSTALLED_VERSION,
      });

      await page.setViewportSize({ width: 1440, height: 900 });
      await openSettled(page, "/settings");
      const capsuleLink = page
        .getByRole("navigation", { name: "Main" })
        .getByRole("link", { name: "Settings", exact: true });
      await expect(capsuleLink).toBeVisible();
      await expect(capsuleLink.locator('[class*="updateDot"]')).toHaveCount(0);

      const updates = updatesRegion(page);
      await expect(updates.getByText("Demain is up to date.")).toBeVisible();
      await expect(updates.getByRole("link")).toHaveCount(0);
    });

    await test.step("with limitReached and no latest version: warning sentence and no dot", async () => {
      setLastCheck({ checkedAt: CHECKED_AT, outcome: "limitReached", latestVersion: null });

      await page.setViewportSize({ width: 1440, height: 900 });
      await openSettled(page, "/settings");
      const capsuleLink = page
        .getByRole("navigation", { name: "Main" })
        .getByRole("link", { name: "Settings", exact: true });
      await expect(capsuleLink).toBeVisible();
      await expect(capsuleLink.locator('[class*="updateDot"]')).toHaveCount(0);

      const updates = updatesRegion(page);
      await expect(
        updates.getByText(
          "GitHub has reached its request limit for this server. Try again in an hour.",
        ),
      ).toBeVisible();
    });

    await test.step("the daily option saves by keyboard, persists across a reload and turns off cleanly", async () => {
      // A fresh timestamp keeps the daily check from being due when the page reloads.
      setLastCheck({
        checkedAt: new Date().toISOString(),
        outcome: "found",
        latestVersion: INSTALLED_VERSION,
      });

      await page.setViewportSize({ width: 1440, height: 900 });
      await openSettled(page, "/settings");
      const updates = updatesRegion(page);
      const checkbox = updates.getByRole("checkbox", { name: "Check every day" });
      const choiceStatus = updates.getByRole("status").nth(1);

      await expect(checkbox).not.toBeChecked();
      await checkbox.focus();
      await page.keyboard.press("Space");
      await expect(choiceStatus).toHaveText("Saved.");
      await expect(checkbox).toBeChecked();

      await openSettled(page, "/settings");
      await expect(checkbox).toBeChecked();
      await checkbox.focus();
      await page.keyboard.press("Space");
      await expect(choiceStatus).toHaveText("Saved.");
      await expect(checkbox).not.toBeChecked();
    });

    await test.step("no horizontal scroll and no serious axe violation with 99.0.0 stored", async () => {
      setLastCheck({ checkedAt: CHECKED_AT, outcome: "found", latestVersion: "99.0.0" });
      await openSettled(page, "/settings");
      await expectSoundAtEveryWidth(page, "/settings", true);
    });
  } finally {
    clearUpdateSettings();
  }
});
