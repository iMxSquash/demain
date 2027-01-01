import { expect, test } from "@playwright/test";

import {
  countCalls,
  forgetBankSync,
  ignoreBankAccounts,
  leaveForBank,
  setSession,
} from "./enable-banking";

test.beforeEach(forgetBankSync);
test.afterAll(forgetBankSync);

test("coming back from the bank", async ({ page }) => {
  await test.step("an unknown state is refused, and Enable Banking is not called", async () => {
    await page.goto("/bank/callback?code=1&state=unknown");
    await expect(page).toHaveURL(/\/bank$/);
    await expect(page.getByText("This connection has expired. Start again.")).toBeVisible();
    expect(countCalls()).toBe(0);
  });

  await test.step("a refusal at the bank is told", async () => {
    leaveForBank("state-1");
    await page.goto("/bank/callback?error=access_denied&state=state-1");
    await expect(page).toHaveURL(/\/bank$/);
    await expect(page.getByText("You cancelled at the bank. Nothing changed.")).toBeVisible();
    expect(countCalls()).toBe(0);
  });

  await test.step("a first session leads to the choice of the accounts", async () => {
    leaveForBank("state-2");
    setSession("session-1");
    await page.goto("/bank/callback?code=2&state=state-2");
    await expect(page).toHaveURL(/\/bank\/accounts$/);
    expect(countCalls()).toBe(1);
  });

  await test.step("a renewal is told, and closes the previous session", async () => {
    ignoreBankAccounts();
    leaveForBank("state-3");
    setSession("session-2");
    await page.goto("/bank/callback?code=3&state=state-3");
    await expect(page).toHaveURL(/\/bank$/);
    await expect(page.getByText("The connection to your bank is renewed.")).toBeVisible();
    expect(countCalls()).toBe(3);
  });
});

test("without a session, the return leads to the sign-in page", async ({ browser, baseURL }) => {
  leaveForBank("state-1");
  const context = await browser.newContext({ baseURL, storageState: { cookies: [], origins: [] } });
  const page = await context.newPage();
  await page.goto("/bank/callback?code=1&state=state-1");
  await expect(page).toHaveURL(/\/login$/);
  expect(countCalls()).toBe(0);
  await context.close();
});
