import { expect, test, type Locator, type Page, type Route } from "@playwright/test";

import { rgbaOf, tokenColor } from "./colors";
import { openSettled } from "./forms";
import {
  expectSoundAtEveryWidth,
  near,
  nestedCards,
  primaryActions,
  requireBox,
  stylesOf,
} from "./layout";
import { OWNER_PASSWORD } from "./owner";

const PAGES = ["/settings", "/security", "/backup"] as const;
const SNAPSHOT_PASSWORD = "e2e-snapshot-password";

const main = (page: Page) => page.getByRole("main");
const region = (page: Page, name: string) => main(page).getByRole("region", { name, exact: true });

async function expectFrame(
  page: Page,
  path: string,
  size: { viewport: number; card: number; gap: number; title: number },
) {
  await page.setViewportSize({ width: size.viewport, height: 900 });
  const title = page.getByRole("heading", { level: 1 });
  await expect(title).toHaveCount(1);
  await expect(title).toHaveCSS("font-size", `${size.title}px`);
  await expect(title).toHaveCSS("font-weight", "300");

  const cards = main(page).locator("[data-card]:visible");
  await expect(cards.first()).toBeVisible();
  const boxes = [];
  for (const card of await cards.all()) boxes.push(await requireBox(card));
  for (const [index, box] of boxes.entries()) {
    near(box.width, size.card, `${path} ${size.viewport}: card ${index} width`);
    const previous = boxes[index - 1];
    if (previous) {
      const gap = box.y - previous.y - previous.height;
      near(gap, size.gap, `${path} ${size.viewport}: gap above card ${index}`);
    }
  }
  expect.soft(await nestedCards(page), `${path}: nested cards`).toEqual([]);
}

async function expectPasswordField(field: Locator) {
  near((await requireBox(field)).height, 48, "password field height");
  await expect.soft(field).toHaveCSS("border-top-left-radius", "16px");
}

async function expectPill(button: Locator) {
  const { height } = await requireBox(button);
  near(height, 44, "button height");
  const [radius = ""] = await stylesOf(button, ["border-top-left-radius"]);
  expect.soft(Number.parseFloat(radius), "pill radius").toBeGreaterThanOrEqual(height / 2);
}

/** Types into a field the way a keyboard user does: the focus, then the keys. */
async function type(field: Locator, text: string) {
  await field.focus();
  await field.page().keyboard.type(text);
}

test("settings, security and backup follow the Brume inner page", async ({ page }) => {
  test.setTimeout(180_000);
  await page.emulateMedia({ reducedMotion: "reduce" });

  await test.step("each page has one h1 and separate cards of the narrow column, at 1440 and 375 px", async () => {
    for (const path of PAGES) {
      await openSettled(page, path);
      await expectFrame(page, path, { viewport: 1440, card: 640, gap: 24, title: 36 });
      await expectFrame(page, path, { viewport: 375, card: 343, gap: 16, title: 28 });
    }
  });

  await page.setViewportSize({ width: 1440, height: 900 });

  await test.step("the Other pages rows are 64 px, plus the divider", async () => {
    await openSettled(page, "/settings");
    const rows = page.getByRole("navigation", { name: "Other pages" }).getByRole("listitem");
    const count = await rows.count();
    expect(count).toBeGreaterThan(1);
    for (const [index, row] of (await rows.all()).entries()) {
      near((await requireBox(row.getByRole("link"))).height, 64, `link ${index}`);
      near((await requireBox(row)).height, index === count - 1 ? 64 : 65, `row ${index}`);
    }
    await expectPill(main(page).getByRole("button", { name: "Sign out" }));
  });

  await test.step("the fields, buttons and notice of /security and /backup have the Brume measures", async () => {
    await openSettled(page, "/security");
    await expectPasswordField(main(page).getByLabel("Password", { exact: true }));
    await expectPill(main(page).getByRole("button", { name: "Turn on" }));

    await openSettled(page, "/backup");
    await expectPasswordField(main(page).getByLabel("Your current Demain password"));
    for (const name of ["Download the snapshot", "Download the export", /^Restore/]) {
      await expectPill(main(page).getByRole("button", { name }));
    }
    expect(await primaryActions(page)).toEqual(["Download the snapshot"]);

    const word = main(page).getByText("Warning:", { exact: true }).first();
    await expect(word).toHaveCSS("font-weight", "500");
    await expect(word).toHaveCSS("color", await tokenColor(page, "--color-warning"));
    const notice = word.locator("xpath=../..");
    await expect(notice).toHaveCSS("border-top-left-radius", "16px");
    await expect(notice).toHaveCSS("padding", "14px 16px");
  });

  await test.step("the TOTP key and link sit on an opaque card, and a wrong code enrolls nothing", async () => {
    await openSettled(page, "/security");
    const card = region(page, "Two-factor authentication");
    await expect(card.locator("code")).toHaveText(/^[A-Z2-7]{32}$/);
    await expect(
      card.getByRole("link", { name: "Open in the authenticator app on this device" }),
    ).toHaveAttribute("href", /^otpauth:\/\//);
    await expect(main(page).locator("img, canvas")).toHaveCount(0);

    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      const surface = await tokenColor(page, "--color-surface");
      await expect(card).toHaveCSS("background-color", surface);
      await expect(card).toHaveCSS("backdrop-filter", "none");
      expect((await rgbaOf(page, surface)).a, colorScheme).toBe(1);
    }
    await page.emulateMedia({ colorScheme: "light" });

    await card.getByLabel("Password", { exact: true }).fill(OWNER_PASSWORD);
    await card.getByLabel("Code from the app").fill("000000");
    await card.getByRole("button", { name: "Turn on" }).click();
    await expect(page.getByText("Invalid code")).toBeVisible();
    await openSettled(page, "/security");
    await expect(card.getByText("Two-factor authentication is off.")).toBeVisible();
  });

  await test.step("the default payment mode is saved by the arrow keys, without a button", async () => {
    await openSettled(page, "/settings");
    const card = region(page, "Default payment mode");
    const checked = card.getByRole("radio", { checked: true });
    const status = card.getByRole("status");
    const initial = await checked.getAttribute("value");
    const isSettings = (url: URL) => url.pathname === "/settings";
    const abortPost = (route: Route) =>
      route.request().method() === "POST" ? route.abort("failed") : route.continue();
    await expect(card.getByRole("button")).toHaveCount(0);

    await checked.focus();
    await page.keyboard.press("ArrowRight");
    try {
      await expect(status).toHaveText("Saved.");
      await expect(checked).not.toHaveValue(initial!);
      await expect(checked).toBeFocused();
      const chosen = await checked.getAttribute("value");
      await openSettled(page, "/settings");
      await expect(checked).toHaveValue(chosen!);

      // A refused save puts the stored choice back and says so.
      await page.route(isSettings, abortPost);
      await checked.focus();
      await page.keyboard.press("ArrowRight");
      await expect(card.getByRole("alert")).toHaveText(
        "Error: the choice was not saved. The previous one is back. Try again.",
      );
      await expect(checked).toHaveValue(chosen!);

      // The page is kept while another one is open: its error does not wait for the way back.
      await page
        .getByRole("navigation", { name: "Main" })
        .getByRole("link", { name: "Accounts" })
        .click();
      await expect(page).toHaveURL(/\/accounts$/);
      await page.goBack();
      await expect(checked).toHaveValue(chosen!);
      await expect(card.getByRole("alert")).toHaveCount(0);
    } finally {
      await page.unroute(isSettings, abortPost);
      await checked.focus();
      await page.keyboard.press("ArrowLeft");
      await expect(status).toHaveText("Saved.");
      await openSettled(page, "/settings");
      await expect(checked).toHaveValue(initial!);
    }
  });

  await test.step("the appearance applies as soon as it is chosen, and keeps the focus", async () => {
    await openSettled(page, "/settings");
    const card = region(page, "Appearance");
    const html = page.locator("html");
    await expect(card.getByRole("button")).toHaveCount(0);
    await expect(card.getByRole("radio", { name: "System" })).toBeChecked();

    await card.getByText("Dark", { exact: true }).click();
    await expect(html).toHaveAttribute("data-theme", "dark");
    await expect(card.getByRole("status")).toHaveText("Saved.");
    await expect(card.getByRole("radio", { name: "Dark" })).toBeFocused();

    // Two quick choices: the last one wins.
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("ArrowLeft");
    await expect(html).not.toHaveAttribute("data-theme");
    await expect(card.getByRole("radio", { name: "System" })).toBeFocused();
    await openSettled(page, "/settings");
    await expect(card.getByRole("radio", { name: "System" })).toBeChecked();
  });

  await test.step("a reload shows the stored choice, never the one the browser remembers", async () => {
    await openSettled(page, "/settings");
    const card = region(page, "Appearance");
    await card.getByText("Dark", { exact: true }).click();
    await expect(card.getByRole("status")).toHaveText("Saved.");
    const other = await page.context().newPage();
    try {
      await openSettled(other, "/settings");
      await region(other, "Appearance").getByText("Light", { exact: true }).click();
      await expect(region(other, "Appearance").getByRole("status")).toHaveText("Saved.");

      await page.reload({ waitUntil: "networkidle" });
      await expect(card.getByRole("radio", { name: "Light" })).toBeChecked();
      await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    } finally {
      await other.close();
      await page.context().clearCookies({ name: "theme" });
    }
  });

  await test.step("a language chosen before the scripts arrive is saved once they are there", async () => {
    let releaseScripts = () => {};
    const scriptsHeld = new Promise<void>((resolve) => (releaseScripts = resolve));
    const isScript = (url: URL) => url.pathname.endsWith(".js");
    const holdScript = async (route: Route) => {
      await scriptsHeld;
      await route.continue();
    };
    await page.route(isScript, holdScript);
    try {
      await page.goto("/settings", { waitUntil: "commit" });
      await main(page).locator("select[name=locale]").selectOption("fr");
      releaseScripts();
      await expect(page.locator("html")).toHaveAttribute("lang", "fr");
      await expect(main(page).getByRole("combobox")).toHaveText("français");
    } finally {
      releaseScripts();
      await page.unroute(isScript, holdScript);
      await page.context().clearCookies({ name: "locale" });
    }
  });

  await test.step("the language changes when an option is committed, not while the list is browsed", async () => {
    await openSettled(page, "/settings");
    const html = page.locator("html");
    const select = main(page).getByRole("combobox");
    await expect(html).toHaveAttribute("lang", "en");
    // As wide as its content, not as the card.
    expect((await requireBox(select)).width).toBeLessThan(240);
    try {
      await select.focus();
      await page.keyboard.press("Enter");
      await page.keyboard.press("ArrowDown");
      await expect(select).toHaveAttribute("aria-expanded", "true");
      await expect(html).toHaveAttribute("lang", "en");
      await page.keyboard.press("Enter");

      await expect(html).toHaveAttribute("lang", "fr");
      await expect(region(page, "Langue").getByRole("status")).toHaveText("Enregistré.");
      await expect(select).toBeFocused();
      await expect(select).toHaveText("français");
    } finally {
      await page.context().clearCookies({ name: "locale" });
    }
  });

  await test.step("the snapshot downloads by keyboard, and a restore with a wrong password changes nothing", async () => {
    await openSettled(page, "/backup");
    const snapshot = region(page, "Encrypted snapshot");
    await type(snapshot.getByLabel("Password", { exact: true }), SNAPSHOT_PASSWORD);
    await type(snapshot.getByLabel("Repeat the password"), SNAPSHOT_PASSWORD);
    const download = page.waitForEvent("download");
    await page.keyboard.press("Enter");
    const file = await (await download).path();
    await expect(page.getByText("Snapshot downloaded.")).toBeVisible();
    await expect(page).toHaveURL(/\/backup$/);

    const restore = region(page, "Restore a snapshot");
    const chooser = page.waitForEvent("filechooser");
    await restore.getByLabel("Snapshot file").focus();
    await page.keyboard.press("Enter");
    await (await chooser).setFiles(file);
    await type(restore.getByLabel("Password of the snapshot"), "not-the-snapshot-password");
    await type(restore.getByLabel("Your current Demain password"), OWNER_PASSWORD);
    await restore.getByRole("button", { name: /^Restore/ }).focus();
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(dialog.getByRole("button", { name: "Replace everything" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.getByText("Wrong password, or the file is damaged")).toBeVisible();
    await expect(page).toHaveURL(/\/backup$/);
    await openSettled(page, "/backup");
    await expect(page).toHaveURL(/\/backup$/);
  });

  await test.step("no horizontal scroll and no serious axe violation on the three pages", async () => {
    for (const path of PAGES) {
      await openSettled(page, path);
      await expectSoundAtEveryWidth(page, path, true);
    }
  });
});
