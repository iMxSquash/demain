import { expect, test } from "@playwright/test";

import { expectSignInCard } from "./layout";

test("a fresh instance sends every page to the setup form", async ({ page }) => {
  await page.goto("/");

  await expect(page).toHaveURL(/\/setup$/);
  await expect(page.getByRole("heading", { level: 1, name: "Create your account" })).toBeVisible();
  await expect(page.getByLabel("Setup token")).toBeVisible();
});

test("the setup form is one card in the middle of the screen, at every width", async ({ page }) => {
  await page.goto("/setup");
  await expectSignInCard(page, {
    title: "Create your account",
    fields: ["Setup token", "Password", "Confirm the password"],
    submit: "Create the account",
  });
});
