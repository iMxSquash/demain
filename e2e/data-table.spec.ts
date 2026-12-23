import { expect, test, type Page } from "@playwright/test";

import { addAccount, openAddDialog } from "./forms";
import { expectNoHorizontalScroll, near, requireBox, stylesOf } from "./layout";

const OPENING_DATE = "2026-01-01";

/** Records a rate through the dialog of the currencies page, which must be open. */
async function addRate(page: Page, quote: string) {
  const dialog = await openAddDialog(page, "Add a rate");
  await dialog.getByLabel("Quote currency", { exact: true }).fill(quote);
  await dialog.getByLabel("Rate", { exact: true }).fill("1.5");
  await dialog.getByRole("button", { name: "Save rate" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("row").filter({ hasText: quote })).toBeVisible();
}

async function deleteRate(page: Page, quote: string) {
  await page.goto("/currencies");
  const row = page.getByRole("row").filter({ hasText: quote });
  await row.getByRole("button", { name: /^Delete/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete rate" }).click();
  await expect(row).toHaveCount(0);
}

// The exchange rates table sits straight in the card of its section and never stacks.
test("a data table takes the Brume sizes and scrolls inside its card", async ({ page }) => {
  // An ISO code no other spec records, so the row is found by its pair.
  const quote = "NOK";
  await page.goto("/currencies");
  await addRate(page, quote);

  try {
    const table = page.getByRole("table").filter({ hasText: quote });
    const region = page.getByRole("region").filter({ has: table }).last();
    const card = page.locator("div:has(> [role=region])").filter({ has: table });
    const section = page.getByRole("region", { name: "Exchange rates", exact: true });

    for (const width of [375, 768, 1024, 1440]) {
      await test.step(`${width}: card, caption, headings, rows and figures`, async () => {
        await page.setViewportSize({ width, height: 900 });
        await expect(section).toHaveCSS("padding-left", width < 761 ? "20px" : "28px");
        await expect(card).toHaveCSS("padding-left", "0px");
        await expect(card).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
        const heading = table.getByRole("columnheader").first();
        expect(await stylesOf(heading, ["font-size", "font-weight", "text-transform"])).toEqual([
          "13px",
          "400",
          "none",
        ]);
        await expect(table.locator("caption")).toHaveCSS("font-size", "13px");
        near((await requireBox(heading)).height, 40, `${width}: heading`);
        const row = table.getByRole("row").filter({ hasText: quote });
        near((await requireBox(row)).height, 56, `${width}: row`);
        const figure = row.locator("td.text-right").first();
        expect(await stylesOf(figure, ["text-align", "font-variant-numeric"])).toEqual([
          "right",
          "tabular-nums",
        ]);
        await expectNoHorizontalScroll(page, width);
      });
    }

    await test.step("the region is focusable and scrolls at 375", async () => {
      await page.setViewportSize({ width: 375, height: 900 });
      await region.focus();
      await expect(region).toBeFocused();
      expect(await region.evaluate((node) => node.scrollWidth > node.clientWidth)).toBe(true);
    });
  } finally {
    await deleteRate(page, quote);
  }
});

// The accounts page puts its table in the card of a section and stacks the rows of a narrow one.
test("a table in the card of a section has no card of its own and stacks under 560 px", async ({
  page,
}) => {
  const name = `Section table ${Date.now()}`;
  await page.goto("/accounts");
  await addAccount(page, { name, openingDate: OPENING_DATE });
  const section = page.getByRole("region", { name: "Active accounts", exact: true });
  const table = page.getByRole("table").filter({ hasText: name });
  const card = page.locator("div:has(> [role=region])").filter({ has: table });

  await test.step("1440: the table has no padding or background of its own", async () => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(card).toHaveCSS("padding-left", "0px");
    await expect(card).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    await expect(section).toHaveCSS("padding-left", "28px");
    const heading = table.getByRole("columnheader").first();
    near((await requireBox(heading)).height, 40, "heading");
    // Name and detail make a row taller than the 56 px of a plain one.
    const row = table.getByRole("row").filter({ hasText: name });
    expect((await requireBox(row)).height).toBeGreaterThanOrEqual(56);
  });

  await test.step("375: the rows stack, headings stay for assistive technology, nothing scrolls", async () => {
    await page.setViewportSize({ width: 375, height: 900 });
    await expect(section).toHaveCSS("padding-left", "20px");
    await expect(table.getByRole("columnheader", { name: "Balance", exact: true })).toBeAttached();
    const region = page.getByRole("region").filter({ has: table }).last();
    expect(await region.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
    const row = table.getByRole("row").filter({ hasText: name });
    const cells = row.getByRole("cell");
    const first = await requireBox(row.getByRole("rowheader"));
    const second = await requireBox(cells.first());
    expect(second.y, "the cells sit under the name").toBeGreaterThanOrEqual(
      first.y + first.height - 1,
    );
    await expectNoHorizontalScroll(page, 375);
  });
});
