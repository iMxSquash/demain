import { expect, test, type Locator, type Page } from "@playwright/test";

import { seriousViolations } from "./axe";
import { tokenColor } from "./colors";
import {
  addAccount,
  addCategory,
  archiveAccount,
  archiveCategory,
  chooseIn,
  chooseOption,
} from "./forms";
import {
  amountsOutsideMarkers,
  atLeast,
  expectAllAmountsBlurred,
  expectNoHorizontalScroll,
  near,
  nestedCards,
  requireBox,
  stylesOf,
} from "./layout";

const WIDTHS = [375, 768, 1024, 1440];
const SCHEMES = ["light", "dark"] as const;

const main = (page: Page) => page.getByRole("main");
const fileCard = (page: Page, name: string) => page.getByRole("region", { name, exact: true });
const csvFile = (name: string, lines: string[]) => ({
  name,
  mimeType: "text/csv",
  buffer: Buffer.from(lines.join("\n")),
});

const setWidth = (page: Page, width: number) => page.setViewportSize({ width, height: 900 });

/** The text of every button and link of `main` painted as the primary action. */
async function primaryActions(page: Page) {
  await page.mouse.move(0, 0);
  const primary = await tokenColor(page, "--color-primary");
  return main(page)
    .locator("button:visible, a:visible")
    .evaluateAll(
      (nodes, color) =>
        nodes
          .filter((node) => getComputedStyle(node).backgroundColor === color)
          .map((node) => node.textContent?.trim()),
      primary,
    );
}

/** Amounts painted in another colour than the text around them. */
const colouredAmounts = (page: Page) =>
  main(page)
    .locator("[data-amount]:visible")
    .evaluateAll((nodes) =>
      nodes
        .filter(
          (node) => getComputedStyle(node).color !== getComputedStyle(node.parentElement!).color,
        )
        .map((node) => node.textContent),
    );

async function expectSoundAtEveryWidth(page: Page, label: string) {
  for (const scheme of SCHEMES) {
    // No page fade: axe blends the colours of a page that is still fading in.
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
    for (const width of WIDTHS) {
      await setWidth(page, width);
      await expectNoHorizontalScroll(page, width);
      // The refresh of an earlier Hide amounts click streams the title in again.
      await expect(page).toHaveTitle(/Demain/);
      expect(await seriousViolations(page), `${label} ${scheme} ${width}`).toEqual([]);
    }
  }
  await page.emulateMedia({ colorScheme: "light", reducedMotion: "no-preference" });
}

async function undoImport(card: Locator, name: string) {
  await card.getByRole("button", { name: `Undo this import of the file ${name}` }).click();
  await card
    .page()
    .getByRole("dialog", { name: `Undo the import of ${name}?` })
    .getByRole("button", { name: "Remove the movements of this file" })
    .click();
  await expect(card.getByText(/^Import undone\. Movements removed: \d+\.$/)).toBeVisible();
}

test("imports: form, column mapping, review cards and rows, blocked import, undo, themes and accessibility", async ({
  page,
}, testInfo) => {
  test.setTimeout(240_000);
  const tag = `${testInfo.workerIndex}-${Date.now()}`;
  const account = `Import ${tag}`;
  const reserve = `Stash ${tag}`;
  const category = `Food ${tag}`;
  const first = `march-${tag}.csv`;
  const second = `april-${tag}.csv`;
  const third = `may-${tag}.csv`;
  const form = main(page).locator("form");
  const card = fileCard(page, first);
  const importButton = (name: string) =>
    fileCard(page, name).getByRole("button", { name: "Import this file" });
  const cell = (name: string) => card.getByRole("textbox", { name, exact: true });

  await page.context().clearCookies({ name: "amounts" });
  await page.goto("/accounts");
  await addAccount(page, { name: account, openingDate: "2020-01-01", openingBalance: "0" });
  await addAccount(page, {
    name: reserve,
    openingDate: "2020-01-01",
    openingBalance: "0",
    depositCeiling: "100000",
  });
  await addCategory(page, category);

  try {
    await test.step("the page has the default width, its title, no home link and unique field ids", async () => {
      await setWidth(page, 1440);
      await page.goto("/imports");
      await expect(
        page.getByRole("heading", { level: 1, name: "Import a bank statement" }),
      ).toBeVisible();
      await expect(page.locator("#accountId")).toHaveCount(1);
      await expect(page.locator("#file")).toHaveCount(1);
      await expect(main(page).getByRole("link", { name: "Back to home" })).toHaveCount(0);
      near((await requireBox(main(page))).width, 1024, "default page width, edges included");
    });

    await test.step("the form is one card, with account and files side by side at 1024 and stacked at 375", async () => {
      const surface = await tokenColor(page, "--color-surface");
      const formCard = form.locator("..");
      for (const [width, radius, beside] of [
        [1024, "28px", true],
        [375, "24px", false],
      ] as const) {
        await setWidth(page, width);
        await expect(formCard).toHaveCSS("background-color", surface);
        await expect(formCard).toHaveCSS("border-top-left-radius", radius);
        expect(await nestedCards(page)).toEqual([]);
        const accountBox = await requireBox(page.locator("#accountId"));
        const fileBox = await requireBox(form.getByText("Choose a file"));
        expect(fileBox.x > accountBox.x + accountBox.width, `${width}: side by side`).toBe(beside);
        expect(fileBox.y > accountBox.y + accountBox.height, `${width}: stacked`).toBe(!beside);
      }
      await setWidth(page, 1440);
    });

    await test.step("Preview is the only primary button of /imports", async () => {
      expect(await primaryActions(page)).toEqual(["Preview"]);
    });

    await test.step("the mapping form scrolls its first rows inside itself and opens the review once filled", async () => {
      const columns = Array.from({ length: 14 }, (_, index) => index + 1);
      await chooseOption(form, "accountId", account);
      await form
        .locator('input[type="file"]')
        .setInputFiles(
          csvFile(`unknown-${tag}.csv`, [
            columns.map((column) => `zz${column}`).join(";"),
            ["01/03/2026", `Rent ${tag}`, "-12,50"]
              .concat(columns.slice(3).map((column) => `unrecognised-value-${column}`))
              .join(";"),
          ]),
        );
      await form.getByRole("button", { name: "Preview" }).click();
      const rows = page.getByRole("region", { name: "First rows of the file" });
      await expect(rows).toBeVisible();
      await rows.focus();
      await expect(rows).toBeFocused();
      const fieldset = form.getByRole("group", { name: "CSV columns" });
      const legend = fieldset.locator("legend");
      await expect(legend).toHaveCSS("font-size", "20px");
      await expect(legend).toHaveCSS("line-height", "28px");

      for (const [width, beside] of [
        [1024, true],
        [375, false],
      ] as const) {
        await setWidth(page, width);
        await expectNoHorizontalScroll(page, width);
        const date = await requireBox(fieldset.getByRole("textbox", { name: "Date column" }));
        const format = await requireBox(fieldset.getByRole("combobox", { name: "Date format" }));
        expect(Math.abs(date.y - format.y) < 2, `${width}: two columns`).toBe(beside);
        for (const control of await fieldset.locator('[role="combobox"], [inputmode]').all()) {
          atLeast((await requireBox(control)).height, 48, `${width}: control height`);
        }
      }
      const overflow = await rows.evaluate((node) => node.scrollWidth - node.clientWidth);
      expect(overflow, "the first rows scroll inside their region at 375").toBeGreaterThan(0);

      expect(await amountsOutsideMarkers(page)).toEqual([]);
      expect(await colouredAmounts(page)).toEqual([]);
      await expectSoundAtEveryWidth(page, "/imports with the mapping form");
      await page.getByRole("button", { name: "Hide amounts" }).click();
      await expectAllAmountsBlurred(page, "/imports first rows");
      await page.getByRole("button", { name: "Show amounts" }).click();

      await fieldset.getByRole("textbox", { name: "Date column" }).fill("1");
      await fieldset.getByRole("textbox", { name: "Label column" }).fill("2");
      await fieldset.getByRole("textbox", { name: "Amount column" }).fill("3");
      await chooseOption(form, "delimiter", "Semicolon (;)");
      await chooseOption(form, "dateFormat", "Day / month / year");
      await chooseOption(form, "amountKind", "One signed amount column");
      await fieldset.getByRole("checkbox", { name: /first row contains column names/ }).check();
      await form.getByRole("button", { name: "Preview" }).click();
      await expect(page).toHaveURL(/\/imports\/review$/);
      await expect(fileCard(page, `unknown-${tag}.csv`)).toBeVisible();
      // Nothing was recorded: leaving drops it.
      await main(page).getByRole("button", { name: "Cancel", exact: true }).click();
      await expect(page).toHaveURL(/\/imports$/);
    });

    await test.step("on the review only the import button of the next file is primary", async () => {
      await setWidth(page, 1440);
      await page.goto("/imports");
      await chooseOption(form, "accountId", account);
      await form
        .locator('input[type="file"]')
        .setInputFiles([
          csvFile(third, ["Date;Description;Montant;Zz", `04/05/2026;Cinema ${tag};-9,00;x`]),
          csvFile(first, [
            "Date;Description;Montant;Catégorie",
            `02/03/2026;Virement vers livret ${tag};-80,00;Épargne`,
            `18/03/2026;Carrefour ${tag};-30,00;Courses`,
          ]),
          csvFile(second, ["Date;Description;Montant", `05/04/2026;Bakery ${tag};-4,80`]),
        ]);
      await form.getByRole("button", { name: "Preview" }).click();
      await expect(importButton(third)).toBeVisible();
      await chooseIn(
        main(page).getByRole("combobox", { name: "Savings account" }).first(),
        reserve,
      );
      await chooseIn(card.getByRole("combobox", { name: "Category, row 3" }), category);
      expect(await primaryActions(page)).toEqual(["Import this file"]);
      const primary = await tokenColor(page, "--color-primary");
      await expect(importButton(first)).toHaveCSS("background-color", primary);
      expect(await nestedCards(page)).toEqual([]);
    });

    await test.step("a file card has its head, a closed columns disclosure and zones split by a rule", async () => {
      const heading = card.getByRole("heading", { level: 2, name: first });
      await expect(heading).toHaveCSS("font-size", "20px");
      await expect(heading).toHaveCSS("line-height", "28px");
      const disc = await requireBox(heading.locator("xpath=preceding-sibling::span[1]"));
      near(disc.width, 32, "head disc width");
      near(disc.height, 32, "head disc height");
      await expect(card.locator("details")).toHaveJSProperty("open", false);

      const zones = await card.locator("details").evaluate((details) =>
        [...details.parentElement!.children].map((zone) => {
          const style = getComputedStyle(zone);
          return {
            text: zone.textContent ?? "",
            rule: style.borderTopWidth,
            padding: style.paddingTop,
          };
        }),
      );
      expect(zones.map(({ text }) => text)).toEqual([
        expect.stringMatching(/^Columns of this file/),
        expect.stringMatching(/^Show only the rows to confirm/),
        expect.stringMatching(/Select all shown rows/),
        expect.stringMatching(/^Balance assertions within the dates/),
        expect.stringMatching(/Import this file/),
      ]);
      for (const zone of zones.slice(1)) {
        expect.soft([zone.rule, zone.padding], zone.text.slice(0, 30)).toEqual(["1px", "24px"]);
      }
      for (const [width, padding] of [
        [375, "20px"],
        [1440, "24px"],
      ] as const) {
        await setWidth(page, width);
        await expect(card).toHaveCSS("padding", padding);
      }
      for (const fieldset of await card.locator("fieldset").all()) {
        await expect.soft(fieldset).toHaveCSS("border-top-width", "0px");
      }
    });

    await test.step("rows stack at 375 and 1024 and line up as a table from a wide row area", async () => {
      const rows = card.getByRole("region", { name: `Rows of ${first}` });
      const row = rows.getByRole("row").nth(1);
      const label = cell("Label, row 2");
      const amount = cell("Amount, row 2");
      const date = rows.getByRole("button", { name: /^Date, row 2/ });
      const notApplicable = rows.getByText("Not applicable", { exact: true });
      const selectAll = rows.getByRole("checkbox", {
        name: `Select all the rows shown of ${first}`,
      });

      await setWidth(page, 375);
      await expect(row.getByRole("rowheader")).toHaveText("Row 2", { useInnerText: true });
      const labelBox = await requireBox(label);
      const dateBox = await requireBox(date);
      const amountBox = await requireBox(amount);
      near(labelBox.width, (await requireBox(row)).width, "375: label takes the full width");
      near(dateBox.y, amountBox.y, "375: date and amount on one line");
      expect(dateBox.y).toBeGreaterThan(labelBox.y + labelBox.height);
      for (const hidden of await notApplicable.all()) await expect(hidden).toBeHidden();

      await setWidth(page, 1024);
      const [columns] = await stylesOf(row, ["grid-template-columns"]);
      expect(columns!.split(" "), "1024: five columns").toHaveLength(5);
      near((await requireBox(date)).y, (await requireBox(label)).y, "1024: label and date");
      near((await requireBox(amount)).y, (await requireBox(label)).y, "1024: label and amount");
      for (const hidden of await notApplicable.all()) await expect(hidden).toBeHidden();
      await expect(rows.getByText("Select all shown rows")).toBeVisible();
      await selectAll.check();
      await expect(card.getByText("Rows selected: 2")).toBeVisible();
      for (const line of [2, 3]) {
        await expect(rows.getByRole("checkbox", { name: `Select row ${line}` })).toBeChecked();
      }
      await selectAll.uncheck();
      await expect(card.getByText("Rows selected: 0")).toBeVisible();

      // The review frame stays too narrow for the table until issue #326: widen it here.
      await setWidth(page, 1440);
      await main(page).evaluate((node) => {
        node.style.maxWidth = "none";
        node.style.padding = "32px";
      });
      const headers = rows.getByRole("columnheader");
      await expect(headers).toHaveCount(10);
      const centres = [];
      for (const [index, header] of (await headers.all()).entries()) {
        const box = await requireBox(header);
        centres.push(box.y + box.height / 2);
        // One line of 18 px; the first header holds the 44 px checkbox.
        if (index > 0) expect.soft(box.height, `header ${index} on one line`).toBeLessThan(30);
      }
      for (const centre of centres) near(centre, centres[0]!, "headers on one line");
      for (const line of (await rows.getByRole("row").all()).slice(1)) {
        atLeast((await requireBox(line)).height, 56, "table row height");
      }
      await expect(notApplicable.first()).toBeVisible();
      await main(page).evaluate((node) => node.removeAttribute("style"));
    });

    await test.step("amounts stay in [data-amount], uncoloured, with coloured sign pills and Hide amounts", async () => {
      expect(await amountsOutsideMarkers(page)).toEqual([]);
      expect(await colouredAmounts(page)).toEqual([]);
      const [labelColour] = await stylesOf(cell("Label, row 2"), ["color"]);
      await expect(cell("Amount, row 2")).toHaveCSS("color", labelColour!);

      const side = card.getByRole("group", { name: "Side of the amount, row 2" });
      const pill = () =>
        side
          .locator(".segmented")
          .evaluate((node) => getComputedStyle(node, "::before").backgroundColor);
      for (const width of [375, 1440]) {
        await setWidth(page, width);
        for (const segment of await side.locator("label").all()) {
          const box = await requireBox(segment);
          near(box.width, 44, `${width}: segment width`);
          near(box.height, 32, `${width}: segment height`);
        }
      }
      const negative = await tokenColor(page, "--color-negative");
      const positive = await tokenColor(page, "--color-positive");
      expect(negative).not.toBe(positive);
      await expect.poll(pill).toBe(negative);
      await side.locator("label").filter({ hasText: "Credit" }).click();
      await expect.poll(pill).toBe(positive);
      await side.locator("label").filter({ hasText: "Debit" }).click();
      await expect.poll(pill).toBe(negative);

      await page.getByRole("button", { name: "Hide amounts" }).click();
      await expectAllAmountsBlurred(page, "/imports/review");
      await page.getByRole("button", { name: "Show amounts" }).click();
    });

    await test.step("reading a file again blocks its import and is announced once", async () => {
      const again = fileCard(page, third);
      let release = () => {};
      const held = new Promise<void>((resolve) => (release = resolve));
      await page.route("**/imports/review", async (route) => {
        if (route.request().method() === "POST") await held;
        await route.continue();
      });
      const progress = new RegExp(`^Reading file 3 of 3: ${third}`);
      await again.getByText("Columns of this file").click();
      // Not `chooseIn`: the list keeps its former value until the file is read.
      await again
        .getByRole("combobox", { name: "Payment mode column" })
        .locator("..")
        .locator("select")
        .selectOption({ label: "Column 4: Zz" }, { force: true });
      await expect(again.getByText(progress)).toBeVisible();
      await expect(importButton(third)).toHaveAttribute("aria-disabled", "true");
      await expect(
        main(page).locator('[role="status"], [aria-live]').filter({ hasText: progress }),
      ).toHaveCount(1);
      release();
      await expect(again.getByText(progress)).toHaveCount(0);
      await page.unroute("**/imports/review");
    });

    await test.step("a blocked import stays focusable, says why and imports nothing", async () => {
      const amount = cell("Amount, row 3");
      await amount.fill("");
      const button = importButton(first);
      await expect(button).toHaveAttribute("aria-disabled", "true");
      await expect(button).not.toHaveAttribute("disabled");
      const describedBy = await button.getAttribute("aria-describedby");
      // The id comes from useId: it is only reachable as an attribute.
      const reasons = card.locator(`[id="${describedBy}"]`);
      await expect(reasons).toHaveAttribute("aria-live", "polite");
      await expect(reasons).toContainText("Warning: Fix the rows marked as problems");
      await expect(importButton(second)).toHaveAttribute("aria-disabled", "true");
      await expect(fileCard(page, second)).toContainText(
        `Warning: Import or cancel ${first} first`,
      );

      const posts: string[] = [];
      const record = (request: { method(): string; url(): string }) => {
        if (request.method() === "POST") posts.push(request.url());
      };
      page.on("request", record);
      await button.focus();
      await expect(button).toBeFocused();
      // Playwright holds a plain click back on aria-disabled; a user's click does land.
      await button.click({ force: true });
      await button.press("Enter");
      await importButton(second).press("Enter");
      await expect(button).toHaveText("Import this file");
      await expect(button).not.toHaveAttribute("aria-busy");
      page.off("request", record);
      expect(posts).toEqual([]);

      await amount.fill("30.00");
      await amount.blur();
      await expect(button).not.toHaveAttribute("aria-disabled");
      await expect(reasons).toBeEmpty();
    });

    await test.step("the review has no horizontal scroll and no serious violation at four widths in both themes", async () => {
      await expectSoundAtEveryWidth(page, "/imports/review");
      await setWidth(page, 1440);
    });

    await test.step("edits a cell and imports with the keyboard only, the focus going to the card title", async () => {
      const label = cell("Label, row 3");
      await label.focus();
      await page.keyboard.press("ControlOrMeta+a");
      await page.keyboard.type(`Market ${tag}`);
      await expect(label).toHaveValue(`Market ${tag}`);
      const button = importButton(first);
      for (let step = 0; step < 30; step++) {
        if (await button.evaluate((node) => node === document.activeElement)) break;
        await page.keyboard.press("Tab");
      }
      await expect(button).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(card.getByText(/^Transactions imported: 2\./)).toBeVisible();
      await expect(card.getByRole("heading", { level: 2, name: first })).toBeFocused();
    });

    await test.step("after an import the zones follow in order, with secondary buttons only", async () => {
      await expect(card.getByRole("heading", { level: 3 })).toHaveText([
        "Balance at the end of the file",
        "Planned items",
        "Rules to create from this file",
        "Undo this import",
      ]);
      await expect(card.getByRole("button", { name: "Create the selected rules" })).toBeVisible();
      await expect(card.getByRole("button", { name: "Show the gap" })).toBeVisible();
      expect(await primaryActions(page)).toEqual(["Import this file"]);
      const primary = await tokenColor(page, "--color-primary");
      await expect(importButton(second)).toHaveCSS("background-color", primary);
      await expect(importButton(second)).not.toHaveAttribute("aria-disabled");
      expect(await nestedCards(page)).toEqual([]);
    });

    await test.step("cancelling a file makes the next one primary", async () => {
      await expect(importButton(third)).toHaveAttribute("aria-disabled", "true");
      await fileCard(page, second).getByRole("button", { name: "Cancel this file" }).click();
      await expect(
        fileCard(page, second).getByRole("heading", { level: 2, name: second }),
      ).toBeFocused();
      const primary = await tokenColor(page, "--color-primary");
      await expect(importButton(third)).toHaveCSS("background-color", primary);
      expect(await primaryActions(page)).toEqual(["Import this file"]);
    });

    await test.step("the balance hint ends with the two signs", async () => {
      await expect(card.getByText(/then choose \+ or −\.$/)).toBeVisible();
    });

    await test.step("undoes an import after a dialog, the focus returning to its button and then to the zone", async () => {
      const open = card.getByRole("button", { name: `Undo this import of the file ${first}` });
      await open.click();
      const dialog = page.getByRole("dialog", { name: `Undo the import of ${first}?` });
      await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
      await expect(open).toBeFocused();
      await undoImport(card, first);
      await expect(card.getByRole("heading", { name: "Undo this import" })).toBeFocused();
    });
  } finally {
    await page.context().clearCookies({ name: "amounts" });
    // After a failure the movements may still be there: undo them while the review is open.
    const pending = card.getByRole("button", { name: `Undo this import of the file ${first}` });
    if (await pending.isVisible()) {
      await page.keyboard.press("Escape");
      await undoImport(card, first);
    }
    await archiveAccount(page, account);
    await archiveAccount(page, reserve);
    await archiveCategory(page, category);
  }
});
