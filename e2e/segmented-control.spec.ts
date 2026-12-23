import { expect, test, type Locator } from "@playwright/test";

import { openAddDialog } from "./forms";

const thumb = (control: Locator, property: string) =>
  control.evaluate(
    (node, name) => getComputedStyle(node, "::before").getPropertyValue(name),
    property,
  );

/** Horizontal centres of the pill and of the chosen segment. */
const centres = (control: Locator) =>
  control.evaluate((node) => {
    const style = getComputedStyle(node, "::before");
    const box = node.getBoundingClientRect();
    const offset = new DOMMatrix(style.transform).m41;
    const chosen = node.querySelector("label:has(input:checked)")!.getBoundingClientRect();
    return {
      pill:
        box.left +
        node.clientLeft +
        Number.parseFloat(style.left) +
        offset +
        Number.parseFloat(style.width) / 2,
      segment: chosen.left + chosen.width / 2,
    };
  });

async function expectPillOnChoice(control: Locator) {
  await expect
    .poll(async () => {
      const { pill, segment } = await centres(control);
      return Math.abs(pill - segment);
    })
    .toBeLessThan(1);
}

test("the segmented control slides its pill to the chosen segment", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/settings");
  const light = page.getByRole("radio", { name: "Light", exact: true });
  const theme = page.locator(".segmented").filter({ has: light });

  await test.step("the pill slides on transform, in 200 ms", async () => {
    await expect(light).toBeAttached();
    expect(await thumb(theme, "transition-property")).toBe("transform");
    expect(await thumb(theme, "transition-duration")).toBe("0.2s");
    await expect(theme).toHaveCSS("box-shadow", "none");
  });

  await test.step("the pill sits on each segment in turn, by keyboard", async () => {
    await page.getByRole("radio", { name: "System", exact: true }).focus();
    for (let step = 0; step < 3; step += 1) {
      await page.keyboard.press("ArrowRight");
      await expectPillOnChoice(theme);
    }
  });

  await test.step("a segment is 36 px high with a 44 px hit area, 44 px on a phone", async () => {
    const segment = theme.locator("label").first();
    await expect(segment).toHaveCSS("height", "36px");
    const hitHeight = await segment.evaluate((node) =>
      Number.parseFloat(getComputedStyle(node, "::after").height),
    );
    expect(hitHeight).toBe(44);
    await page.setViewportSize({ width: 375, height: 800 });
    await expect(segment).toHaveCSS("height", "44px");
  });

  await test.step("the slide is immediate under reduced motion", async () => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    expect(await thumb(theme, "transition-duration")).toBe("0s");
  });
});

test("the balance side keeps its choice in the segmented control", async ({ page }) => {
  await page.goto("/accounts");
  const dialog = await openAddDialog(page, "Add an account");
  const side = dialog.locator(".segmented").first();
  // The segments show + and −; the words Credit and Debit are only the names of the radios.
  await side.locator("label").filter({ hasText: "−" }).click();
  await expect(side.getByRole("radio", { name: "Debit", exact: true })).toBeChecked();
  await expectPillOnChoice(side);
});
