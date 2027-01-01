import { expect, test, type Locator, type Page } from "@playwright/test";

import {
  APPLICATION_ID,
  applicationFile,
  connectBank,
  countCalls,
  forgetBankSync,
  forgetBankSyncEverywhere,
  makeUnreachable,
  setApplication,
} from "./enable-banking";
import { openSettled } from "./forms";
import { expectSoundAtEveryWidth, primaryActions, smallTargets } from "./layout";

const main = (page: Page) => page.getByRole("main").filter({ visible: true });
const heading = (page: Page, name: string) =>
  main(page).getByRole("heading", { level: 2, name, exact: true });
const fileField = (page: Page) => main(page).locator('input[type="file"]');
const status = (page: Page) => main(page).getByRole("status").filter({ hasText: /\w/ });
const check = (page: Page, name: string) =>
  main(page).getByRole("list", { name: "Checks" }).getByRole("listitem").filter({ hasText: name });
const addressOf = (page: Page) => `https://localhost:${new URL(page.url()).port}/bank/callback`;

/** Opens a step once it reacts: the focus on its heading comes after hydration. */
async function openStep(page: Page, step: number, title: string) {
  await openSettled(page, `/bank/setup?step=${step}`);
  await expect(heading(page, title)).toBeFocused();
}

async function tabTo(page: Page, target: Locator) {
  for (let presses = 0; presses < 20; presses++) {
    await page.keyboard.press("Tab");
    if (await target.evaluate((node) => node === document.activeElement)) return;
  }
  throw new Error("The control is not reached with Tab");
}

test.beforeEach(async ({ context, page }) => {
  await forgetBankSyncEverywhere(page);
  // The links that open Enable Banking never leave the machine.
  await context.route("https://enablebanking.com/**", (route) =>
    route.fulfill({ contentType: "text/html", body: "<title>Enable Banking</title>" }),
  );
});
test.afterAll(forgetBankSync);

test("the whole assistant, with the keyboard only, from Settings", async ({ page }) => {
  await openSettled(page, "/settings");

  await test.step("Settings leads to Bank sync, then to step 1", async () => {
    await main(page).getByRole("link", { name: "Bank sync" }).press("Enter");
    await main(page).getByRole("link", { name: "Set up bank sync" }).press("Enter");
    await expect(heading(page, "Create your Enable Banking account")).toBeFocused();
    await expect(main(page)).toContainText("Step 1 of 4");
  });

  await test.step("Enable Banking opens in a new tab", async () => {
    const link = main(page).getByRole("link", { name: "Open Enable Banking (new tab)" });
    await tabTo(page, link);
    const [tab] = await Promise.all([page.waitForEvent("popup"), page.keyboard.press("Enter")]);
    expect(tab.url()).toBe("https://enablebanking.com/sign-in/");
    await tab.close();
  });

  const next = main(page).getByRole("link", { name: "Done, continue" });
  await test.step("each step focuses its heading", async () => {
    await tabTo(page, next);
    await page.keyboard.press("Enter");
    await expect(heading(page, "Register Demain")).toBeFocused();
    await expect(main(page)).toContainText("Step 2 of 4");
    await tabTo(page, next);
    await page.keyboard.press("Enter");
    await expect(heading(page, "Give the file to Demain")).toBeFocused();
    await expect(next).toHaveCount(0);
  });

  await test.step("nothing was sent until here", () => expect(countCalls()).toBe(0));

  await test.step("giving the file sends it at once and leads to step 4", async () => {
    setApplication({ redirectUrls: [addressOf(page)] });
    await tabTo(page, fileField(page));
    await fileField(page).setInputFiles(applicationFile());
    await expect(heading(page, "Link your bank account")).toBeFocused();
    await expect(page).toHaveURL(/step=4$/);
    expect(countCalls()).toBe(1);
  });

  await test.step("Check says that no account is linked, then that all is ready", async () => {
    const button = main(page).getByRole("button", { name: "Check", exact: true });
    await tabTo(page, button);
    await page.keyboard.press("Enter");
    await expect(status(page)).toContainText("No account is linked yet.");
    await expect(button).toBeFocused();

    setApplication({ isActive: true, redirectUrls: [addressOf(page)] });
    await page.keyboard.press("Enter");
    await expect(heading(page, "Everything is ready")).toBeFocused();
    await expect(main(page)).toContainText("You can delete the downloaded file");
    await tabTo(page, main(page).getByRole("link", { name: "Choose my bank" }));
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/bank$/);
  });
});

test("Back, Refresh and closing the tab lose nothing", async ({ page, context }) => {
  await openStep(page, 2, "Register Demain");
  await main(page).getByRole("link", { name: "Done, continue" }).click();
  await expect(heading(page, "Give the file to Demain")).toBeFocused();
  await page.goBack();
  await expect(heading(page, "Register Demain")).toBeVisible();
  await page.reload();
  await expect(heading(page, "Register Demain")).toBeVisible();

  await openStep(page, 3, "Give the file to Demain");
  setApplication({ redirectUrls: [addressOf(page)] });
  await fileField(page).setInputFiles(applicationFile());
  await expect(heading(page, "Link your bank account")).toBeVisible();
  const calls = countCalls();
  await page.close();

  const later = await context.newPage();
  await openSettled(later, "/bank/setup");
  await expect(heading(later, "Link your bank account")).toBeVisible();
  await openSettled(later, "/bank/setup?step=3");
  await expect(main(later)).toContainText("Demain already has a file.");
  // Opening a page sends nothing.
  expect(countCalls()).toBe(calls);
});

test("step 3 says what is wrong and how to fix it", async ({ page }) => {
  await openStep(page, 3, "Give the file to Demain");

  await test.step("a wrong file, then a Sandbox application", async () => {
    await fileField(page).setInputFiles({
      name: `${APPLICATION_ID}.pem`,
      mimeType: "application/x-pem-file",
      buffer: Buffer.from("not a key"),
    });
    await expect(check(page, "The file is accepted")).toContainText("No");
    await expect(check(page, "The application is in Production")).toContainText("Not checked");
    await expect(status(page)).toContainText("This is not the right file.");

    setApplication({ isProduction: false, redirectUrls: [] });
    await fileField(page).setInputFiles(applicationFile());
    await expect(check(page, "The file is accepted")).toContainText("Yes");
    await expect(check(page, "The application is in Production")).toContainText("No");
    await expect(status(page)).toContainText("This application is a Sandbox one");
  });

  await test.step("an unreachable service can be tried again with the same file", async () => {
    makeUnreachable();
    await fileField(page).setInputFiles(applicationFile());
    await expect(status(page)).toContainText("Enable Banking cannot be reached.");
    setApplication({ redirectUrls: [] }, 401);
    await main(page).getByRole("button", { name: "Check again" }).click();
    await expect(status(page)).toContainText("Enable Banking does not recognise this file.");
  });

  await test.step("a name without the id asks for it", async () => {
    setApplication({ redirectUrls: ["https://other.example.com/bank/callback"] });
    await fileField(page).setInputFiles(applicationFile("key.pem"));
    const id = main(page).getByLabel("Application id");
    await expect(id).toBeFocused();
    await id.fill(APPLICATION_ID.slice(1));
    await id.press("Enter");
    await expect(id).toHaveAccessibleDescription(/This is not an application id\./);
    await id.fill(APPLICATION_ID);
    await id.press("Enter");
    await expect(check(page, "The return address is registered")).toContainText("No");
  });

  await test.step("a missing address is given to copy, then checked again", async () => {
    await expect(main(page).locator("code")).toHaveText(addressOf(page));
    await expect(status(page)).toContainText("The return address is missing.");
    expect(await smallTargets(page)).toEqual([]);
    await expectSoundAtEveryWidth(page, "address missing");

    setApplication({ redirectUrls: [addressOf(page)] });
    await main(page).getByRole("button", { name: "Check again" }).click();
    await expect(heading(page, "Link your bank account")).toBeFocused();
  });
});

test("step 4 checks by itself when the user comes back, at most once every 5 seconds", async ({
  page,
}) => {
  await openStep(page, 3, "Give the file to Demain");
  setApplication({ redirectUrls: [addressOf(page)] });
  await fileField(page).setInputFiles(applicationFile());
  await expect(heading(page, "Link your bank account")).toBeFocused();
  await openStep(page, 4, "Link your bank account");
  const before = countCalls();
  const comeBack = () => page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));

  await comeBack();
  await comeBack();
  await expect(status(page)).toContainText("No account is linked yet.");
  await comeBack();
  expect(countCalls()).toBe(before + 1);

  setApplication({ isActive: true, redirectUrls: [addressOf(page)] });
  await expect(async () => {
    await comeBack();
    await expect(heading(page, "Everything is ready")).toBeFocused({ timeout: 300 });
  }).toPass({ timeout: 15_000 });
  expect(countCalls()).toBe(before + 2);
});

test("changing the file asks first when a bank is connected", async ({ page }) => {
  await openStep(page, 3, "Give the file to Demain");
  setApplication({ redirectUrls: [addressOf(page)] });
  await fileField(page).setInputFiles(applicationFile());
  await expect(heading(page, "Link your bank account")).toBeVisible();
  connectBank();
  // Any write refreshes the cached reads: this one saves the same application again.
  await openStep(page, 3, "Give the file to Demain");
  await fileField(page).setInputFiles(applicationFile());
  await expect(heading(page, "Link your bank account")).toBeVisible();

  await openStep(page, 3, "Give the file to Demain");
  await expect(fileField(page)).toHaveCount(0);
  await main(page).getByRole("button", { name: "Change the file" }).click();
  const dialog = page.getByRole("dialog", { name: "Change the Enable Banking file?" });
  await expect(dialog).toContainText("the connection will have to be made again");
  await dialog.getByRole("button", { name: "Change the file" }).click();
  await expect(fileField(page)).toBeFocused();
});

test("a value is copied, and said", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await openStep(page, 2, "Register Demain");
  const copy = main(page).getByRole("button", { name: /Allowed redirect URLs/ });
  await expect(copy).toHaveAccessibleName("Copy Allowed redirect URLs");

  await copy.click();
  await expect(copy).toContainText("Copied");
  await expect(status(page)).toHaveText("Copied");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(addressOf(page));
  await expect(status(page)).toHaveCount(0);

  await page.evaluate(() => {
    navigator.clipboard.writeText = () => Promise.reject(new Error("refused"));
  });
  await copy.click();
  await expect(status(page)).toHaveText("Press Ctrl+C");
  expect(await page.evaluate(() => getSelection()?.toString().trim())).toBe(addressOf(page));
});

for (const locale of ["en", "fr"] as const) {
  test(`every step is sound in both themes, at every width (${locale})`, async ({
    page,
    context,
    baseURL,
  }) => {
    test.slow();
    await context.addCookies([{ name: "locale", value: locale, url: baseURL! }]);
    for (const path of ["/bank", ...[1, 2, 3, 4].map((step) => `/bank/setup?step=${step}`)]) {
      await openSettled(page, path);
      await expect(page.locator("html")).toHaveAttribute("lang", locale);
      await expect(main(page).getByRole("heading", { level: 2 })).toBeVisible();
      await expectSoundAtEveryWidth(page, `${path} ${locale}`);
      await page.setViewportSize({ width: 375, height: 900 });
      expect(await smallTargets(page), path).toEqual([]);
      expect((await primaryActions(page)).length, path).toBeLessThanOrEqual(1);
    }
    expect(countCalls()).toBe(0);
  });
}
