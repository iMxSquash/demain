import { expect, test } from "@playwright/test";

test("a fresh instance sends every page to the setup form", async ({ page }) => {
  await page.goto("/");

  await expect(page).toHaveURL(/\/setup$/);
  await expect(page.getByRole("heading", { level: 1, name: "Create your account" })).toBeVisible();
  await expect(page.getByLabel("Setup token")).toBeVisible();
});
