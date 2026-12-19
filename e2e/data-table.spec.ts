import { expect, test } from "@playwright/test";

import { addAccount } from "./forms";
import { expectNoHorizontalScroll, near, requireBox, stylesOf } from "./layout";

test("a data table takes the Brume sizes and scrolls inside its card", async ({ page }) => {
  await page.goto("/accounts");
  await addAccount(page, { name: "Table check", openingDate: "2026-01-01" });
  const table = page.getByRole("table").filter({ hasText: "Table check" });
  const region = page.getByRole("region").filter({ has: table }).last();
  const card = page.locator("div:has(> [role=region])").filter({ has: table });

  for (const width of [375, 768, 1024, 1440]) {
    await test.step(`${width}: card, caption, headings, rows and figures`, async () => {
      await page.setViewportSize({ width, height: 900 });
      await expect(card).toHaveCSS("padding-left", width < 761 ? "20px" : "28px");
      const heading = table.getByRole("columnheader").first();
      expect(await stylesOf(heading, ["font-size", "font-weight", "text-transform"])).toEqual([
        "13px",
        "400",
        "none",
      ]);
      await expect(table.locator("caption")).toHaveCSS("font-size", "13px");
      near((await requireBox(heading)).height, 40, `${width}: heading`);
      const row = table.getByRole("row").filter({ hasText: "Table check" });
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

  await test.step("in the card of a section, the table has no card of its own", async () => {
    await card.evaluate((node) => node.closest("section")!.setAttribute("data-card", ""));
    await expect(card).toHaveCSS("padding-left", "0px");
    await expect(card).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  });
});
