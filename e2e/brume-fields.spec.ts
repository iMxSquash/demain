import { expect, test, type Locator, type Page } from "@playwright/test";

const CONTROL_HEIGHT = 48;
const MIN_BORDER_CONTRAST = 3;
const POPOVER_GAP = 6;
// The panel is placed from the field's fractional position: a pixel of slack, not more.
const GAP_TOLERANCE = 1;

const styleOf = (locator: Locator, property: string, pseudo?: string) =>
  locator.evaluate(
    (node, [name, pseudoElement]) =>
      getComputedStyle(node, pseudoElement).getPropertyValue(name as string),
    [property, pseudo] as const,
  );

const px = async (locator: Locator, property: string, pseudo?: string) =>
  Number.parseFloat(await styleOf(locator, property, pseudo));

/**
 * Any CSS colour (oklch, lab, light-dark results) read back as sRGB: painted on a 1 x 1 canvas,
 * which parses every colour syntax the page can compute.
 */
async function rgbaOf(page: Page, color: string) {
  return page.evaluate((value) => {
    const context = document
      .createElement("canvas")
      .getContext("2d", { willReadFrequently: true })!;
    context.canvas.width = 1;
    context.canvas.height = 1;
    context.fillStyle = value;
    context.fillRect(0, 0, 1, 1);
    const [r = 0, g = 0, b = 0, a = 0] = context.getImageData(0, 0, 1, 1).data;
    return { r, g, b, a: a / 255 };
  }, color);
}

function luminance({ r, g, b }: { r: number; g: number; b: number }) {
  const [lr = 0, lg = 0, lb = 0] = [r, g, b].map((channel) => {
    const value = channel / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb;
}

function contrast(a: { r: number; g: number; b: number }, b: { r: number; g: number; b: number }) {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

/** A design token resolved to the colour it has now, in the current theme. */
const tokenColor = (page: Page, token: string) =>
  page.evaluate((name) => {
    const probe = document.createElement("div");
    probe.style.backgroundColor = `var(${name})`;
    document.body.append(probe);
    const color = getComputedStyle(probe).backgroundColor;
    probe.remove();
    return color;
  }, token);

async function expectFocusRing(target: Locator) {
  await expect(target).toHaveCSS("outline-style", "solid");
  await expect(target).toHaveCSS("outline-width", "2px");
  await expect(target).toHaveCSS("outline-offset", "2px");
}

/** The panel is the solid layer around the listbox or the dialog: no shadow, no transparency. */
async function expectSolidPanel(page: Page, panel: Locator) {
  await expect(panel).toHaveCSS("box-shadow", "none");
  const background = await rgbaOf(page, await styleOf(panel, "background-color"));
  expect(background.a).toBe(1);
}

/** Vertical distance between the field and its open panel, below or above it. */
async function gapBetween(field: Locator, panel: Locator) {
  const [fieldBox, panelBox] = await Promise.all([field.boundingBox(), panel.boundingBox()]);
  expect(fieldBox).not.toBeNull();
  expect(panelBox).not.toBeNull();
  const below = panelBox!.y - (fieldBox!.y + fieldBox!.height);
  const above = fieldBox!.y - (panelBox!.y + panelBox!.height);
  return Math.abs(below) < Math.abs(above) ? below : above;
}

async function gapError(field: Locator, panel: Locator) {
  return Math.abs(Math.abs(await gapBetween(field, panel)) - POPOVER_GAP);
}

/**
 * The list and the calendar close on any scroll, and a focus may scroll the page: the scroll event
 * comes with a later frame, so it must be over before a key opens the panel.
 */
const settleScroll = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );

test("the Brume fields have their shape, focus, error, select list and calendar", async ({
  page,
}) => {
  const policyMessages: string[] = [];
  page.on("console", (message) => {
    if (message.text().includes("Content Security Policy")) policyMessages.push(message.text());
  });
  page.on("pageerror", (error) => {
    if (error.message.includes("Content Security Policy")) policyMessages.push(error.message);
  });

  await page.emulateMedia({ colorScheme: "light", reducedMotion: "no-preference" });
  await page.goto("/accounts");
  const name = page.getByLabel("Name", { exact: true });
  const kind = page.getByRole("combobox", { name: "Kind" });
  const openingDate = page.getByRole("button", { name: /^Opening date/ });
  const openingBalance = page.getByLabel("Opening balance", { exact: true });
  await expect(name).toBeVisible();
  await expect(kind).toBeVisible();

  await test.step("a text field is 48 px high with a 16 px radius, 16 px sides, 15 px text and a 1 px border", async () => {
    await expect(name).toHaveCSS("height", `${CONTROL_HEIGHT}px`);
    await expect(name).toHaveCSS("border-top-left-radius", "16px");
    await expect(name).toHaveCSS("padding-top", "0px");
    await expect(name).toHaveCSS("padding-bottom", "0px");
    await expect(name).toHaveCSS("padding-left", "16px");
    await expect(name).toHaveCSS("padding-right", "16px");
    await expect(name).toHaveCSS("font-size", "15px");
    await expect(name).toHaveCSS("border-top-width", "1px");
    await expect(name.locator("xpath=ancestor::div[1]//label").first()).toHaveCSS(
      "font-size",
      "14px",
    );
  });

  await test.step("the border keeps 3:1 against the page, the surface and the control, in both themes", async () => {
    for (const scheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      const border = await rgbaOf(page, await styleOf(name, "border-top-color"));
      for (const token of ["--color-bg", "--color-surface", "--color-control"]) {
        const ground = await rgbaOf(page, await tokenColor(page, token));
        expect(
          contrast(border, ground),
          `${scheme} border against ${token}`,
        ).toBeGreaterThanOrEqual(MIN_BORDER_CONTRAST);
      }
    }
    await page.emulateMedia({ colorScheme: "light" });
  });

  await test.step("the fields are 20 px apart and an amount lines up on the right", async () => {
    const wrapperOf = (control: Locator) => control.locator("xpath=ancestor::div[label][1]");
    const [first, second] = await Promise.all([
      wrapperOf(name).boundingBox(),
      wrapperOf(openingBalance).boundingBox(),
    ]);
    expect(first).not.toBeNull();
    expect(second).not.toBeNull();
    // Name and Kind are neighbours: the gap between their wrappers is the form rhythm.
    const kindBox = await wrapperOf(kind).boundingBox();
    expect(kindBox).not.toBeNull();
    // Fractional line heights leave a hundredth of a pixel on the box.
    expect(kindBox!.y - (first!.y + first!.height)).toBeCloseTo(20, 0);
    await expect(openingBalance).toHaveCSS("text-align", "right");
  });

  await test.step("the keyboard focus is a 2 px solid ring, 2 px away, with an ink border", async () => {
    await kind.focus();
    await page.keyboard.press("Shift+Tab");
    await expect(name).toBeFocused();
    await expectFocusRing(name);
    expect(await styleOf(name, "border-top-color")).toBe(await styleOf(name, "color"));
  });

  await test.step("a refused form marks the field invalid with a thicker border, an Error: line and the same text position", async () => {
    const before = (await px(name, "border-left-width")) + (await px(name, "padding-left"));
    await expect(name).toHaveCSS("padding-left", "16px");
    await page.getByRole("button", { name: "Add account" }).click();

    await expect(name).toHaveAttribute("aria-invalid", "true");
    await expect(name).toHaveCSS("border-top-width", "2px");
    await expect(name).toHaveCSS("padding-left", "15px");
    await expect(name).toHaveCSS("padding-right", "15px");
    const after = (await px(name, "border-left-width")) + (await px(name, "padding-left"));
    expect(after).toBe(before);

    const describedBy = await name.getAttribute("aria-describedby");
    expect(describedBy).toBeTruthy();
    const error = page.locator(`[id="${describedBy!.split(" ").pop()!}"]`);
    await expect(error).toHaveText(/^Error: /);
    expect(describedBy!.split(" ")).toContain((await error.getAttribute("id"))!);
  });

  await test.step("the select list opens from the keyboard, 6 px from the field, solid, with 44 px options", async () => {
    await kind.focus();
    await settleScroll(page);
    await kind.press("Enter");
    const listbox = page.getByRole("listbox");
    await expect(listbox).toBeVisible();
    await expect(kind).toHaveAttribute("aria-expanded", "true");
    const panel = listbox.locator("xpath=..");

    // The panel slides in: wait for it to rest.
    await expect.poll(() => gapError(kind, panel)).toBeLessThanOrEqual(GAP_TOLERANCE);
    await expect(panel).toHaveCSS("border-top-left-radius", "16px");
    await expect(panel).toHaveCSS("padding", "6px");
    await expectSolidPanel(page, panel);

    const options = listbox.getByRole("option");
    await expect(options).toHaveText(["Checking", "Savings", "Other"]);
    for (const option of await options.all()) {
      expect(Math.round((await option.boundingBox())!.height)).toBeGreaterThanOrEqual(44);
      await expect(option).toHaveCSS("border-top-left-radius", "10px");
    }

    const active = async () =>
      (await page
        .locator(`[id="${(await kind.getAttribute("aria-activedescendant"))!}"]`)
        .textContent()) ?? "";

    await test.step("End, Home and the arrows move the active option", async () => {
      await page.keyboard.press("End");
      expect(await active()).toBe("Other");
      await page.keyboard.press("Home");
      expect(await active()).toBe("Checking");
      await page.keyboard.press("ArrowDown");
      expect(await active()).toBe("Savings");
      await page.keyboard.press("ArrowUp");
      expect(await active()).toBe("Checking");
    });

    await test.step("a typed prefix jumps to the matching option", async () => {
      await page.keyboard.type("o");
      expect(await active()).toBe("Other");
    });

    await test.step("Escape closes the list, keeps the value and the focus", async () => {
      await page.keyboard.press("Escape");
      await expect(listbox).toBeHidden();
      await expect(kind).toBeFocused();
      await expect(kind).toContainText("Checking");
    });

    await test.step("Enter commits the active option", async () => {
      await kind.press("Enter");
      await page.keyboard.press("ArrowDown");
      await page.keyboard.press("Enter");
      await expect(listbox).toBeHidden();
      await expect(kind).toContainText("Savings");
    });
  });

  await test.step("the calendar is a 332 px solid panel with 12 px padding and 44 px days", async () => {
    await openingDate.focus();
    await settleScroll(page);
    await openingDate.press("Enter");
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();

    expect(Math.round((await dialog.boundingBox())!.width)).toBe(332);
    await expect(dialog).toHaveCSS("padding", "12px");
    await expectSolidPanel(page, dialog);
    await expect.poll(() => gapError(openingDate, dialog)).toBeLessThanOrEqual(GAP_TOLERANCE);

    const day = dialog.getByRole("gridcell").getByRole("button").first();
    const box = (await day.boundingBox())!;
    expect(Math.round(box.width)).toBe(44);
    expect(Math.round(box.height)).toBe(44);

    await test.step("today carries a 14 x 2 px bar, 7 px from the bottom, in the colour of its figure", async () => {
      const today = dialog.locator('[aria-current="date"]');
      await expect(today).toHaveCount(1);
      expect(await styleOf(today, "width", "::after")).toBe("14px");
      expect(await styleOf(today, "height", "::after")).toBe("2px");
      expect(await styleOf(today, "bottom", "::after")).toBe("7px");
      await expect
        .poll(async () => (await styleOf(today, "background-color", "::after")) || "none")
        .toBe(await styleOf(today, "color"));
    });

    await test.step("Escape closes the calendar and gives the focus back to the field", async () => {
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
      await expect(openingDate).toBeFocused();
    });

    await test.step("the chosen day is filled with the primary colour", async () => {
      await openingDate.click();
      await expect(dialog).toBeVisible();
      await dialog.getByRole("gridcell").getByRole("button").nth(9).click();
      await expect(dialog).toBeHidden();
      await openingDate.click();
      const chosen = dialog.locator('[aria-selected="true"] button');
      await expect(chosen).toHaveCount(1);
      await expect
        .poll(() => styleOf(chosen, "background-color"))
        .toBe(await tokenColor(page, "--color-primary"));
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
    });
  });

  await test.step("on a phone the calendar stays inside the screen when neither side of the field holds it", async () => {
    const viewport = { width: 375, height: 800 };
    const fieldTop = 370;
    await page.setViewportSize(viewport);
    await openingDate.evaluate(
      (node, top) => window.scrollBy(0, node.getBoundingClientRect().top - top),
      fieldTop,
    );
    await openingDate.focus();
    await settleScroll(page);
    expect((await openingDate.boundingBox())!.y).toBeCloseTo(fieldTop, -1);
    await openingDate.press("Enter");
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect(dialog).toBeInViewport({ ratio: 1 });
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
  });

  await test.step("opening the list and the calendar raised no Content Security Policy error", async () => {
    expect(policyMessages).toEqual([]);
  });
});
