import { readFileSync } from "node:fs";

import { expect, test } from "@playwright/test";

import { openSettled } from "./forms";
import { expectSoundAtEveryWidth, hideButton } from "./layout";

const { version } = JSON.parse(readFileSync("package.json", "utf8")) as { version: string };
const SOURCE = "https://github.com/iMxSquash/demain";

test("the About and privacy page states what the app is, stores, sets and calls", async ({
  page,
  browser,
  context,
}) => {
  test.setTimeout(120_000);
  await page.emulateMedia({ reducedMotion: "reduce" });
  const main = page.getByRole("main");
  const region = (name: string) => main.getByRole("region", { name, exact: true });

  await test.step("the row of Settings opens the page", async () => {
    await openSettled(page, "/settings");
    await page
      .getByRole("navigation", { name: "Other pages" })
      .getByRole("link", { name: "About and privacy" })
      .click();
    await expect(page).toHaveURL(/\/about$/);
    await expect(page).toHaveTitle("About and privacy | Demain");
  });

  await test.step("one h1 and five headings", async () => {
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("About and privacy");
    await expect(main.getByRole("heading", { level: 2 })).toHaveText([
      "About",
      "Your data",
      "Cookies",
      "Outbound calls",
      "Your controls",
    ]);
  });

  await test.step("version, licence, warranty and source links", async () => {
    const about = region("About");
    await expect(about.getByRole("definition")).toHaveText([version, "AGPL-3.0-only"]);
    await expect(about).toContainText("It comes without any warranty");
    for (const [name, href] of [
      ["Source code", SOURCE],
      ["Licence text", `${SOURCE}/blob/HEAD/LICENSE`],
      ["Third-party licences", `${SOURCE}/blob/HEAD/THIRD_PARTY_NOTICES`],
    ] as const) {
      await expect(about.getByRole("link", { name })).toHaveAttribute("href", href);
    }
  });

  await test.step("where the data is and what is stored", async () => {
    const data = region("Your data");
    await expect(data).toContainText("SQLite database that Demain does not encrypt");
    await expect(data.getByRole("listitem")).toHaveCount(7);
    await expect(data).toContainText("The author of Demain receives nothing.");
  });

  await test.step("every cookie the browser holds is listed", async () => {
    const cookies = region("Cookies");
    await expect(cookies.getByRole("listitem")).toHaveCount(5);
    await expect(cookies.locator("code")).toContainText([
      "__Host-demain_session",
      "locale",
      "theme",
      "amounts",
      "demain_flash",
    ]);
    // Sets the two preference cookies a visitor gets from the controls of the shell.
    await hideButton(page).click();
    await openSettled(page, "/settings");
    await main
      .getByRole("region", { name: "Appearance" })
      .getByText("Dark", { exact: true })
      .click();
    await expect(main.getByRole("region", { name: "Appearance" }).getByRole("status")).toHaveText(
      "Saved.",
    );
    await openSettled(page, "/about");
    const listed = await cookies.locator("code").allTextContents();
    await expect
      .poll(async () => (await context.cookies()).map((cookie) => cookie.name))
      .toEqual(expect.arrayContaining(["__Host-demain_session", "theme", "amounts"]));
    for (const { name } of await context.cookies()) expect(listed).toContain(name);
    await context.clearCookies({ name: "theme" });
    await context.clearCookies({ name: "amounts" });
  });

  await test.step("the outbound calls are off", async () => {
    const outbound = region("Outbound calls");
    const items = outbound.getByRole("listitem");
    await expect(items).toHaveCount(3);
    await expect(items.nth(0)).toContainText("European Central Bank rates");
    await expect(items.nth(0).getByText("Off", { exact: true })).toBeVisible();
    await expect(items.nth(1)).toContainText("New versions of Demain");
    await expect(items.nth(1).getByText("Off", { exact: true })).toBeVisible();
    await expect(items.nth(2)).toContainText("Updates from Settings");
    await expect(items.nth(2).getByText("Off", { exact: true })).toBeVisible();
    await expect(outbound.getByRole("link", { name: "Change it in Currencies" })).toHaveAttribute(
      "href",
      "/currencies",
    );
    await expect(
      outbound.getByRole("link", { name: "Change the update check in Settings" }),
    ).toHaveAttribute("href", "/settings#updates-heading");
  });

  await test.step("no horizontal scroll and no serious axe violation", async () => {
    await openSettled(page, "/about");
    await expectSoundAtEveryWidth(page, "/about", true);
  });

  await test.step("the two controls lead to the backup page", async () => {
    for (const [name, url] of [
      ["Export as JSON", /\/backup#json-heading$/],
      ["Back up and restore", /\/backup$/],
    ] as const) {
      await openSettled(page, "/about");
      await main
        .getByRole("navigation", { name: "Your data actions" })
        .getByRole("link", { name })
        .click();
      await expect(page).toHaveURL(url);
      await expect(page.getByRole("heading", { level: 2, name: "JSON export" })).toBeVisible();
    }
  });

  await test.step("a visitor without a session is sent to sign in", async () => {
    const anonymous = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    try {
      const other = await anonymous.newPage();
      await other.goto("/about");
      await expect(other).toHaveURL(/\/login$/);
    } finally {
      await anonymous.close();
    }
  });
});
