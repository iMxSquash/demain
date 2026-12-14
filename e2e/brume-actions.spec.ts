import { expect, test, type Locator, type Page } from "@playwright/test";

const TARGET_PX = 44;
const PRESSED = "matrix(0.97, 0, 0, 0.97, 0, 0)";

const styleOf = (locator: Locator, property: string, pseudo?: string) =>
  locator.evaluate(
    (node, [name, pseudoElement]) =>
      getComputedStyle(node, pseudoElement).getPropertyValue(name as string),
    [property, pseudo] as const,
  );

async function expectFocusRing(target: Locator) {
  await expect(target).toHaveCSS("outline-style", "solid");
  await expect(target).toHaveCSS("outline-width", "2px");
  await expect(target).toHaveCSS("outline-offset", "2px");
}

/** Holds the mouse on the element, reads it, then releases away from it so nothing is clicked. */
async function whilePressed(page: Page, target: Locator, check: () => Promise<void>) {
  await target.hover();
  await page.mouse.down();
  try {
    expect(await target.evaluate((node) => node.matches(":active"))).toBe(true);
    await check();
  } finally {
    await page.mouse.move(0, 0);
    await page.mouse.up();
  }
}

test("the Brume actions have their shape, press, focus ring and today mark", async ({
  page,
  browser,
}) => {
  await page.goto("/accounts");
  const addAccount = page.getByRole("button", { name: "Add account" });

  await test.step("a primary button is a 44 px pill", async () => {
    await expect(addAccount).toHaveCSS("height", `${TARGET_PX}px`);
    await expect(addAccount).toHaveCSS("padding-left", "20px");
    const radius = Number.parseFloat(await styleOf(addAccount, "border-top-left-radius"));
    expect(radius).toBeGreaterThanOrEqual(TARGET_PX / 2);
  });

  await test.step("a held press scales the button to 0.97", async () => {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await whilePressed(page, addAccount, () => expect(addAccount).toHaveCSS("transform", PRESSED));
  });

  await test.step("a held press does not scale under reduced motion", async () => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await whilePressed(page, addAccount, () => expect(addAccount).toHaveCSS("transform", "none"));
    await page.emulateMedia({ reducedMotion: "no-preference" });
  });

  await test.step("the keyboard focus of a button is a 2 px ring, 2 px away", async () => {
    await page.getByRole("combobox", { name: /^Overflow account/ }).focus();
    await page.keyboard.press("Tab");
    await expect(addAccount).toBeFocused();
    await expectFocusRing(addAccount);
  });

  // An account, so that the add flow shows its chips.
  await page.getByLabel("Name", { exact: true }).fill("Actions account");
  // Scoped to the add form: another openingDate input can be in the page while it streams.
  await page
    .getByRole("region", { name: "Add an account" })
    .locator('input[name="openingDate"]')
    .evaluate((input: HTMLInputElement) => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(
        input,
        "2026-01-01",
      );
    });
  await addAccount.click();
  await expect(page.getByText("Actions account").first()).toBeVisible();

  await page.goto("/transactions");
  const today = page.getByRole("radio", { name: "Today", exact: true });
  const todayChip = today.locator("xpath=ancestor::label");

  await test.step("the Today chip carries a 14 x 2 px bar in its text colour, 7 px above the bottom", async () => {
    await expect(todayChip).toBeVisible();
    expect(await styleOf(todayChip, "width", "::after")).toBe("14px");
    expect(await styleOf(todayChip, "height", "::after")).toBe("2px");
    expect(await styleOf(todayChip, "bottom", "::after")).toBe("7px");
    expect(await styleOf(todayChip, "background-color", "::after")).toBe(
      await styleOf(todayChip, "color"),
    );
    const yesterdayChip = page
      .getByRole("radio", { name: "Yesterday", exact: true })
      .locator("xpath=ancestor::label");
    expect(await styleOf(yesterdayChip, "content", "::after")).toBe("none");
  });

  await test.step("the keyboard focus of a chip is drawn on the chip", async () => {
    await today.focus();
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowLeft");
    await expect(today).toBeFocused();
    await expectFocusRing(todayChip);
  });

  await test.step("buttons, chips and round buttons cast no shadow", async () => {
    await expect(todayChip).toHaveCSS("box-shadow", "none");
    await expect(page.getByRole("button", { name: /^Add expense/ })).toHaveCSS(
      "box-shadow",
      "none",
    );
    await expect(page.getByRole("banner").getByRole("button", { name: "Dark theme" })).toHaveCSS(
      "box-shadow",
      "none",
    );
  });

  await test.step("the show password button is a plain 44 x 44 round button", async () => {
    // Signed out: a signed-in visitor of /login is sent away.
    const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    try {
      const login = await context.newPage();
      await login.goto("/login");
      const show = login.getByRole("button", { name: "Show password" });
      await expect(show).toHaveCSS("width", `${TARGET_PX}px`);
      await expect(show).toHaveCSS("height", `${TARGET_PX}px`);
      await expect(show).toHaveCSS("box-shadow", "none");
      await expect(show).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
      await login.getByLabel("Password", { exact: true }).focus();
      await login.keyboard.press("Tab");
      await expect(show).toBeFocused();
      await expectFocusRing(show);
    } finally {
      await context.close();
    }
  });
});
