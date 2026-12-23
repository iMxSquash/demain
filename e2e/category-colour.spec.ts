import { expect, test, type Locator, type Page } from "@playwright/test";

import { addAccount, openAddDialog } from "./forms";

const COLOURS = ["Peach", "Blue", "Aqua", "Rose", "Sand", "Sky", "Neutral"];
const TARGET_MIN_PX = 44;

const colourGroup = (scope: Page | Locator) => scope.getByRole("group", { name: /^Colour/ });
const colourRadio = (scope: Page | Locator, name: string) =>
  colourGroup(scope).getByRole("radio", { name, exact: true });

// The radio is visually hidden: the label around it is the target.
const colourLabel = (scope: Page | Locator, name: string) =>
  colourRadio(scope, name).locator("xpath=ancestor::label");

test("a category colour is chosen in the form, kept on edit and on a refused form", async ({
  page,
}) => {
  await page.goto("/categories");
  const dialog = await openAddDialog(page, "Add a category");

  await test.step("the form offers seven native radios, Neutral checked, each a 44 px target", async () => {
    await expect(colourGroup(dialog)).toBeVisible();
    const radios = colourGroup(dialog).getByRole("radio");
    await expect(radios).toHaveCount(COLOURS.length);
    for (const colour of COLOURS) {
      const radio = colourRadio(dialog, colour);
      await expect(radio).toHaveAttribute("name", "color");
      const box = await colourLabel(dialog, colour).boundingBox();
      // The dialog still moves in: its transform leaves a float error on the box (43.99994).
      expect(Number(box!.width.toFixed(2))).toBeGreaterThanOrEqual(TARGET_MIN_PX);
      expect(Number(box!.height.toFixed(2))).toBeGreaterThanOrEqual(TARGET_MIN_PX);
    }
    await expect(colourRadio(dialog, "Neutral")).toBeChecked();
  });

  await test.step("each swatch takes its token in the light and the dark theme", async () => {
    const swatch = colourLabel(dialog, "Peach").locator("span[aria-hidden]");
    const fill = () => swatch.evaluate((node) => getComputedStyle(node).backgroundColor);
    // The build turns light-dark() into lab() values: compare the themes with each other.
    await page.emulateMedia({ colorScheme: "light" });
    const light = await fill();
    await page.emulateMedia({ colorScheme: "dark" });
    const dark = await fill();
    expect(dark).not.toBe(light);
    // The choice of the settings wins over the system, both ways.
    await page.evaluate(() => (document.documentElement.dataset.theme = "light"));
    expect(await fill()).toBe(light);
    await page.emulateMedia({ colorScheme: "light" });
    await page.evaluate(() => (document.documentElement.dataset.theme = "dark"));
    expect(await fill()).toBe(dark);
    await page.evaluate(() => delete document.documentElement.dataset.theme);
  });

  await test.step("a colour is chosen by click and by the arrow keys", async () => {
    await colourLabel(dialog, "Sky").click();
    await expect(colourRadio(dialog, "Sky")).toBeChecked();
    await expect(colourRadio(dialog, "Sky")).toBeFocused();
    await page.keyboard.press("ArrowLeft");
    await expect(colourRadio(dialog, "Sand")).toBeChecked();
    await page.keyboard.press("ArrowRight");
    await expect(colourRadio(dialog, "Sky")).toBeChecked();
  });

  await test.step("the colour of a created category is the one on its edit page, and can change", async () => {
    await dialog.getByLabel("Name", { exact: true }).fill("Colour sky");
    await dialog.getByRole("button", { name: "Add category" }).click();
    await expect(dialog).toBeHidden();
    const edit = page.getByRole("link", { name: "Edit Colour sky" });
    await edit.click();
    await expect(page).toHaveURL(/\/categories\/\d+\/edit$/);
    await expect(colourRadio(page, "Sky")).toBeChecked();
    const editUrl = page.url();

    await colourLabel(page, "Rose").click();
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page).toHaveURL(/\/categories$/);
    // A full load: the client router cache would show the page as it was 30 seconds ago.
    await page.goto(editUrl);
    await expect(colourRadio(page, "Rose")).toBeChecked();
  });

  await test.step("the choice survives a refused form", async () => {
    await page.goto("/categories");
    const retryDialog = await openAddDialog(page, "Add a category");
    await colourLabel(retryDialog, "Peach").click();
    await retryDialog.getByRole("button", { name: "Add category" }).click();
    await expect(retryDialog.getByText("The category name is required")).toBeVisible();
    await expect(colourRadio(retryDialog, "Peach")).toBeChecked();
  });
});

test("the category modal of the add-transaction flow offers the colours, Neutral checked", async ({
  page,
}) => {
  await page.goto("/accounts");
  await addAccount(page, { name: "Colour account", openingDate: "2026-01-01" });

  await page.goto("/transactions/new");
  await page.getByRole("button", { name: "New category" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("group", { name: /^Colour/ })).toBeVisible();
  await expect(
    dialog.getByRole("group", { name: /^Colour/ }).getByRole("radio", { name: "Neutral" }),
  ).toBeChecked();
});
