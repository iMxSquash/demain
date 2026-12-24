import { existsSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import path from "node:path";

import { expect, test } from "@playwright/test";

import { openSettled } from "./forms";
import { expectSoundAtEveryWidth, nestedCards, primaryActions } from "./layout";

test("the copy made before the last restore is shown and deleted from the backup page", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await page.emulateMedia({ reducedMotion: "reduce" });
  // The directory of the instance under test, set by playwright.config.ts.
  const file = path.join(process.env.DEMAIN_E2E_DATA_DIR!, "before-restore.db");
  const card = page.getByRole("region", { name: "Copy made before the last restore", exact: true });
  const open = card.getByRole("button", { name: /^Delete the copy/ });
  const dialog = page.getByRole("dialog", {
    name: "Delete the copy made before the last restore?",
  });

  // A retry finds the directory as the failed run left it.
  rmSync(file, { force: true });

  await test.step("nothing is shown without a copy", async () => {
    await openSettled(page, "/backup");
    await expect(page.getByRole("region", { name: "Restore a snapshot" })).toBeVisible();
    await expect(card).toHaveCount(0);
  });

  await test.step("the copy is shown with its date, in a sound layout", async () => {
    writeFileSync(file, "synthetic content");
    const madeAt = new Date(2026, 11, 11, 12);
    utimesSync(file, madeAt, madeAt);
    await openSettled(page, "/backup");
    await expect(card).toContainText("Made on Dec 11, 2026.");
    expect(await nestedCards(page)).toEqual([]);
    expect(await primaryActions(page)).toEqual(["Download the snapshot"]);
    await expectSoundAtEveryWidth(page, "/backup with a copy", true);
  });

  await test.step("cancelling keeps the file", async () => {
    await open.focus();
    await page.keyboard.press("Enter");
    await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(dialog).toBeHidden();
    await expect(open).toBeFocused();
    expect(existsSync(file)).toBe(true);
  });

  await test.step("confirming deletes it, and the focus moves to the section above", async () => {
    await page.keyboard.press("Enter");
    await dialog.getByRole("button", { name: "Delete the copy" }).focus();
    await page.keyboard.press("Enter");
    await expect(page.getByText("The copy made before the last restore is deleted.")).toBeVisible();
    await expect(card).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Restore a snapshot" })).toBeFocused();
    expect(existsSync(file)).toBe(false);
  });

  await test.step("a page left open says the copy is already gone", async () => {
    writeFileSync(file, "synthetic content");
    await openSettled(page, "/backup");
    await open.click();
    const other = await page.context().newPage();
    await openSettled(other, "/backup");
    await other.getByRole("button", { name: /^Delete the copy/ }).click();
    await other.getByRole("dialog").getByRole("button", { name: "Delete the copy" }).click();
    await expect(
      other.getByText("The copy made before the last restore is deleted."),
    ).toBeVisible();
    await other.close();

    await dialog.getByRole("button", { name: "Delete the copy" }).click();
    await expect(page.getByText("There is no copy to delete: it is already gone")).toBeVisible();
    await expect(card).toHaveCount(0);
  });
});
