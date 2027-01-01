import { expect, test, type Locator, type Page } from "@playwright/test";

import {
  addressOf,
  BANK_URL,
  countCalls,
  forgetBankSync,
  forgetBankSyncEverywhere,
  leaveForBank,
  saveApplication,
  setApplication,
  setSession,
} from "./enable-banking";
import { openSettled, tabTo } from "./forms";
import { expectSoundAtEveryWidth, primaryActions, requireBox, smallTargets } from "./layout";

const CONSENT = "/bank/connect/societe-generale";

const main = (page: Page) => page.getByRole("main").filter({ visible: true });
const title = (page: Page, name: string) =>
  main(page).getByRole("heading", { level: 1, name, exact: true });
const link = (page: Page, name: string | RegExp) => main(page).getByRole("link", { name });
const continueButton = (page: Page) =>
  main(page).getByRole("button", { name: "Continue to Société Générale" });

async function pressWithKeyboard(page: Page, target: Locator) {
  await tabTo(page, target);
  await page.keyboard.press("Enter");
}

/** As behind a reverse proxy: the browser then opens the return page by itself. */
const openBehindHttps = (page: Page) => page.setExtraHTTPHeaders({ "x-forwarded-proto": "https" });

test.beforeEach(async ({ context, page }) => {
  await forgetBankSyncEverywhere(page);
  // The bank never leaves the machine.
  await context.route("https://tilisy.enablebanking.com/**", (route) =>
    route.fulfill({ contentType: "text/html", body: "<title>The bank</title>" }),
  );
  saveApplication();
});
test.afterAll(forgetBankSync);

test("from Settings to the bank in 3 choices, with the keyboard only", async ({ page }) => {
  await openBehindHttps(page);
  await openSettled(page, "/settings");
  await pressWithKeyboard(page, link(page, "Bank sync"));
  await expect(title(page, "Bank sync")).toBeVisible();
  await pressWithKeyboard(page, link(page, "Connect a bank"));
  await expect(title(page, "Which bank?")).toBeVisible();
  await pressWithKeyboard(page, link(page, /Société Générale/));
  await expect(title(page, "Société Générale")).toBeVisible();
  expect(countCalls()).toBe(0);

  setApplication({ isActive: true, redirectUrls: [addressOf(page)] });
  // An empty answer keeps the page, as a bank that takes its time to open.
  await page.route(BANK_URL, (route) => route.fulfill({ status: 204 }));
  const requested = page.waitForRequest(BANK_URL);
  await pressWithKeyboard(page, continueButton(page));
  await requested;
  const leaving = main(page).getByRole("button", { name: "Opening Société Générale…" });
  await expect(leaving).toBeFocused();
  await expect(leaving).toHaveAttribute("aria-busy", "true");
  expect(countCalls()).toBe(3);

  // The Back button of the browser can bring the page back as it was left.
  await page.evaluate(() =>
    window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })),
  );
  await expect(continueButton(page)).toBeVisible();
});

test("leaving the page while the bank is asked stays in Demain", async ({ page }) => {
  await openBehindHttps(page);
  await openSettled(page, "/bank/connect");
  await link(page, /Société Générale/).click();
  setApplication({ isActive: true, redirectUrls: [addressOf(page)] });
  let answer = () => {};
  const isHeld = new Promise<void>((resolve) => (answer = resolve));
  await page.route(CONSENT, async (route) => {
    if (route.request().method() === "POST") await isHeld;
    await route.continue();
  });
  const toBank: string[] = [];
  page.on("request", (request) => {
    if (request.url() === BANK_URL) toBank.push(request.url());
  });

  const asked = page.waitForRequest((request) => request.method() === "POST");
  await continueButton(page).click();
  await asked;
  await link(page, "Which bank?").click();
  await expect(title(page, "Which bank?")).toBeVisible();

  const answered = page.waitForResponse((response) => response.request().method() === "POST");
  answer();
  await (await answered).finished();
  // The page shown again has dropped that start.
  await link(page, /Société Générale/).click();
  await expect(continueButton(page)).toBeVisible();
  expect(toBank).toEqual([]);
});

test("a refusal is told above the button, with the step that fixes it", async ({ page }) => {
  await openSettled(page, CONSENT);
  const alert = main(page).getByRole("alert");

  setApplication({ isActive: true, redirectUrls: [] });
  await continueButton(page).press("Enter");
  await expect(alert).toContainText("The address of Demain changed.");
  await expect(continueButton(page)).toBeFocused();
  const [alertBox, buttonBox] = [await requireBox(alert), await requireBox(continueButton(page))];
  expect(alertBox.y + alertBox.height).toBeLessThan(buttonBox.y);
  await expect(link(page, "Go to step 3 of the setup")).toHaveAttribute(
    "href",
    "/bank/setup?step=3",
  );
  expect(await smallTargets(page)).toEqual([]);
  await expectSoundAtEveryWidth(page, "refusal");

  setApplication({ isActive: false, redirectUrls: [addressOf(page)] });
  await continueButton(page).press("Enter");
  await expect(link(page, "Go to step 4 of the setup")).toHaveAttribute(
    "href",
    "/bank/setup?step=4",
  );

  await page.route(CONSENT, (route) =>
    route.request().method() === "POST" ? route.abort() : route.fallback(),
  );
  await continueButton(page).press("Enter");
  await expect(alert).toContainText("Demain did not answer.");
  await expect(continueButton(page)).toBeFocused();
});

test("on localhost, the address of the return is pasted", async ({ page }) => {
  await openSettled(page, CONSENT);
  const field = main(page).getByLabel("Address of the page that does not open");
  await expect(field).toHaveCount(0);

  setApplication({ isActive: true, redirectUrls: [addressOf(page)] });
  await continueButton(page).press("Enter");
  const bank = link(page, "Continue to Société Générale (new tab)");
  await expect(bank).toBeFocused();
  await expect(continueButton(page)).toHaveCount(0);
  const [tab] = await Promise.all([page.waitForEvent("popup"), page.keyboard.press("Enter")]);
  await expect(tab).toHaveURL(BANK_URL);
  await tab.close();

  expect(await primaryActions(page)).toHaveLength(1);
  expect(await smallTargets(page)).toEqual([]);
  await expectSoundAtEveryWidth(page, "paste");

  const finish = main(page).getByRole("button", { name: "Finish the connection" });
  await field.fill("https://example.com/");
  await finish.press("Enter");
  await expect(field).toBeFocused();
  await expect(field).toHaveAccessibleDescription(/This is not the address of the page/);
  await expect(field).toHaveValue("https://example.com/");

  let isOffline = true;
  await page.route(CONSENT, (route) =>
    isOffline && route.request().method() === "POST" ? route.abort() : route.fallback(),
  );
  await finish.press("Enter");
  await expect(field).toHaveAccessibleDescription(/Demain did not answer/);
  isOffline = false;

  await field.fill(`${addressOf(page)}?error=access_denied&state=unknown`);
  await finish.press("Enter");
  await expect(page).toHaveURL(/\/bank$/);
  await expect(page.getByText("This connection has expired. Start again.")).toBeVisible();

  // The start was used: the page shown again offers another one.
  await page.goBack();
  await expect(continueButton(page)).toBeVisible();
  await expect(field).toHaveCount(0);
});

test("each state of the page, and an unknown bank", async ({ page }) => {
  await openSettled(page, "/bank");
  await expect(main(page)).toContainText("No bank is connected.");
  await expect(link(page, "Change the Enable Banking file")).toBeVisible();

  leaveForBank("connect-spec");
  setSession("connect-spec");
  await page.goto("/bank/callback?code=1&state=connect-spec");
  await expect(page).toHaveURL(/\/bank\/accounts$/);
  await openSettled(page, "/bank");
  await expect(main(page).getByRole("heading", { level: 2 })).toHaveText("Société Générale");
  await expect(main(page)).toContainText("Connected until Jun 30, 2027");
  await expect(main(page).getByRole("listitem")).toContainText("No destination yet");
  expect(await smallTargets(page)).toEqual([]);
  await expectSoundAtEveryWidth(page, "connected");

  await page.goto("/bank/connect/unknown");
  await expect(page.getByText("Page not found").first()).toBeVisible();
});

test("the whole row of a bank opens it", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 900 });
  await openSettled(page, "/bank/connect");
  const box = await requireBox(link(page, /Société Générale/));
  expect(box.height).toBeGreaterThanOrEqual(44);
  await page.mouse.click(box.x + box.width - 4, box.y + box.height - 4);
  await expect(title(page, "Société Générale")).toBeVisible();
});

for (const locale of ["en", "fr"] as const) {
  test(`the screens are sound in both themes, at every width (${locale})`, async ({
    page,
    context,
    baseURL,
  }) => {
    test.slow();
    await context.addCookies([{ name: "locale", value: locale, url: baseURL! }]);
    for (const path of ["/bank", "/bank/connect", CONSENT]) {
      await openSettled(page, path);
      await expect(page.locator("html")).toHaveAttribute("lang", locale);
      await expectSoundAtEveryWidth(page, `${path} ${locale}`);
      await page.setViewportSize({ width: 375, height: 900 });
      expect(await smallTargets(page), path).toEqual([]);
      expect((await primaryActions(page)).length, path).toBeLessThanOrEqual(1);
    }
    expect(countCalls()).toBe(0);
  });
}
