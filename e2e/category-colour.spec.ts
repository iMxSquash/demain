import { expect, test, type Page } from "@playwright/test";

const SETUP_TOKEN = "e2e-setup-token-not-a-secret-0123456789";
const PASSWORD = "e2e-password-0123456789";
const COLOURS = ["Peach", "Blue", "Aqua", "Rose", "Sand", "Sky", "Neutral"];
const TARGET_MIN_PX = 44;

const colourGroup = (page: Page) => page.getByRole("group", { name: /^Colour/ });
const colourRadio = (page: Page, name: string) =>
  colourGroup(page).getByRole("radio", { name, exact: true });

// The radio is visually hidden: the label around it is the target.
const colourLabel = (page: Page, name: string) =>
  colourRadio(page, name).locator("xpath=ancestor::label");

async function createOwner(page: Page) {
  await page.goto("/setup");
  await page.getByLabel("Setup token").fill(SETUP_TOKEN);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByLabel("Confirm the password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create the account" }).click();
  await expect(page).not.toHaveURL(/\/setup$/);
}

test("a category colour is chosen in the form, kept on edit and on a refused form", async ({
  page,
}) => {
  await createOwner(page);
  await page.goto("/categories");

  await test.step("the form offers seven native radios, Neutral checked, each a 44 px target", async () => {
    await expect(colourGroup(page)).toBeVisible();
    const radios = colourGroup(page).getByRole("radio");
    await expect(radios).toHaveCount(COLOURS.length);
    for (const colour of COLOURS) {
      const radio = colourRadio(page, colour);
      await expect(radio).toHaveAttribute("name", "color");
      const box = await colourLabel(page, colour).boundingBox();
      expect(box!.width).toBeGreaterThanOrEqual(TARGET_MIN_PX);
      expect(box!.height).toBeGreaterThanOrEqual(TARGET_MIN_PX);
    }
    await expect(colourRadio(page, "Neutral")).toBeChecked();
  });

  await test.step("each swatch takes its token in the light and the dark theme", async () => {
    const swatch = colourLabel(page, "Peach").locator("span[aria-hidden]");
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
    await colourLabel(page, "Sky").click();
    await expect(colourRadio(page, "Sky")).toBeChecked();
    await expect(colourRadio(page, "Sky")).toBeFocused();
    await page.keyboard.press("ArrowLeft");
    await expect(colourRadio(page, "Sand")).toBeChecked();
    await page.keyboard.press("ArrowRight");
    await expect(colourRadio(page, "Sky")).toBeChecked();
  });

  await test.step("the colour of a created category is the one on its edit page, and can change", async () => {
    await page.getByLabel("Name", { exact: true }).fill("Colour sky");
    await page.getByRole("button", { name: "Add category" }).click();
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
    await colourLabel(page, "Peach").click();
    await page.getByRole("button", { name: "Add category" }).click();
    await expect(page.getByText("The category name is required")).toBeVisible();
    await expect(colourRadio(page, "Peach")).toBeChecked();
  });
});

test("the category modal of the add-transaction flow offers the colours, Neutral checked", async ({
  page,
}) => {
  await page.goto("/login");
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).not.toHaveURL(/\/login/);
  await page.goto("/accounts");
  await page.getByLabel("Name", { exact: true }).fill("Colour account");
  await page.locator('input[name="openingDate"]').evaluate((input: HTMLInputElement) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(
      input,
      "2026-01-01",
    );
  });
  await page.getByRole("button", { name: "Add account" }).click();
  await expect(page.getByText("Colour account").first()).toBeVisible();

  await page.goto("/transactions");
  await page.getByRole("button", { name: "New category" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("group", { name: /^Colour/ })).toBeVisible();
  await expect(
    dialog.getByRole("group", { name: /^Colour/ }).getByRole("radio", { name: "Neutral" }),
  ).toBeChecked();
});
