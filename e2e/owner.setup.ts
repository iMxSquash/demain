import { expect, test as setup } from "@playwright/test";

import { OWNER_PASSWORD, ownerState } from "./owner";

const SETUP_TOKEN = "e2e-setup-token-not-a-secret-0123456789";

// Runs once, after the specs that need a fresh instance: the signed-in specs reuse its session.
setup("create the owner", async ({ page }) => {
  await page.goto("/setup");
  // On a retry the owner exists and /setup sends to the sign-in form.
  if (page.url().endsWith("/login")) {
    await page.getByLabel("Password", { exact: true }).fill(OWNER_PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();
  } else {
    await page.getByLabel("Setup token").fill(SETUP_TOKEN);
    await page.getByLabel("Password", { exact: true }).fill(OWNER_PASSWORD);
    await page.getByLabel("Confirm the password").fill(OWNER_PASSWORD);
    await page.getByRole("button", { name: "Create the account" }).click();
  }
  await expect(page).not.toHaveURL(/\/(setup|login)$/);
  await page.context().storageState({ path: ownerState() });
});
