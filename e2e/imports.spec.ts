import { readFileSync } from "node:fs";
import path from "node:path";

import { expect, test, type Page } from "@playwright/test";

import {
  addAccount,
  addCategory,
  archiveAccount,
  archiveCategory,
  chooseIn,
  chooseOption,
  csvFile,
  openFile,
  openImportReview,
  openSettled,
  undoRecentImports,
} from "./forms";
import {
  amountsOutsideMarkers,
  atLeast,
  colouredAmounts,
  expectAllAmountsBlurred,
  expectNoHorizontalScroll,
  expectSoundAtEveryWidth,
  hideButton,
  requireBox,
  showButton,
} from "./layout";

const fixture = (name: string) => path.join(process.cwd(), "tests/fixtures", name);

const main = (page: Page) => page.getByRole("main");
const region = (page: Page, name: string | RegExp) => main(page).getByRole("region", { name });
const importButton = (page: Page) => main(page).getByRole("button", { name: /^Import .*movement/ });
const fileSummary = (page: Page, name: string) =>
  main(page).locator("summary").filter({ hasText: name });
const rowsOf = (page: Page, name: string) =>
  main(page).getByRole("list", { name: `Movements of ${name}` });

const addOpenAccount = (page: Page, name: string) =>
  addAccount(page, { name, openingDate: "2020-01-01", openingBalance: "0" });

async function deleteRuleIfPresent(page: Page, label: string) {
  await openSettled(page, "/rules");
  const remove = page.getByRole("button", { name: `Delete Label equals "${label}"` });
  if (!(await remove.isVisible())) return;
  await remove.click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete rule" }).click();
  await expect(remove).toHaveCount(0);
}

test("the four statements give their movements once, imported by one button", async ({
  page,
}, testInfo) => {
  const tag = `${testInfo.workerIndex}-${Date.now()}`;
  const account = `Statements ${tag}`;
  // The OFX statement repeats movements of the CSV one: alone, it goes to its own account.
  const ofxAccount = `Ofx ${tag}`;
  const together = ["statement.csv", "statement.pdf", "statement.xls"];
  await page.goto("/accounts");
  await addOpenAccount(page, account);
  await addOpenAccount(page, ofxAccount);

  try {
    await test.step("the same movements in two files of one review count once", async () => {
      const content = readFileSync(fixture("statement.csv"));
      await openImportReview(
        page,
        account,
        ["statement.csv", "copy.csv"].map((name) => ({
          name,
          mimeType: "text/csv",
          buffer: content,
        })),
      );
      await expect(region(page, "4 movements to import")).toContainText(
        "4 duplicates will be ignored",
      );
      await expect(importButton(page)).toHaveText("Import 4 movements");
    });

    await test.step("the CSV, PDF and Excel statements give their movements and totals", async () => {
      await openImportReview(page, account, together.map(fixture));
      const summary = region(page, "14 movements to import");
      await expect(summary).toContainText("+€3,944.13");
      await expect(summary).toContainText("−€303.00");
      await expect(summary).toContainText("Feb 1, 2026 to Jul 1, 2026");
      await expect(summary).toContainText(
        "No file covers the time between Feb 5, 2026 and Jun 2, 2026.",
      );
      for (const [name, facts] of [
        ["statement.csv", "4 movements to import, Feb 1, 2026 to Feb 5, 2026"],
        ["statement.xls", "4 movements to import, Jun 2, 2026 to Jun 30, 2026"],
        ["statement.pdf", "6 movements to import, Jun 13, 2026 to Jul 1, 2026, complete statement"],
      ] as const) {
        await expect(fileSummary(page, name)).toContainText(facts);
      }
    });

    await test.step("one button imports every file and the result takes the focus", async () => {
      await importButton(page).click();
      const result = region(page, "14 movements imported");
      await expect(result.getByRole("heading", { level: 2 })).toBeFocused();
      await expect(result.getByRole("link", { name: "See the transactions" })).toBeVisible();
      await expect(result.getByRole("link", { name: "Classify 14 movements" })).toBeVisible();
      await expect(importButton(page)).toHaveCount(0);
      for (const name of together) {
        await expect(fileSummary(page, name)).toContainText("Imported");
      }
      await result.getByRole("button", { name: "Import other files" }).click();
      await expect(page).toHaveURL(/\/imports$/);
      await expect(
        region(page, "Last imports").getByRole("listitem").filter({ hasText: account }),
      ).toHaveCount(3);
    });

    await test.step("the OFX statement gives its two movements", async () => {
      await openImportReview(page, ofxAccount, fixture("statement.ofx"));
      const summary = region(page, "2 movements to import");
      await expect(summary).toContainText("+€1,143.88");
      await expect(summary).toContainText("−€12.50");
      await importButton(page).click();
      await expect(region(page, "2 movements imported")).toBeVisible();
    });

    await test.step("importing the four again says everything is already imported", async () => {
      await openImportReview(page, account, [...together, "statement.ofx"].map(fixture));
      const summary = region(page, "Everything is already imported");
      await expect(summary).toContainText("16 duplicates will be ignored");
      await expect(importButton(page)).toHaveCount(0);
      await summary.getByRole("button", { name: "Back to the import" }).click();
      await expect(page).toHaveURL(/\/imports$/);
    });
  } finally {
    await undoRecentImports(page, account);
    await undoRecentImports(page, ofxAccount);
    await archiveAccount(page, account);
    await archiveAccount(page, ofxAccount);
  }
});

test("a movement in a CSV and an OFX file of one review is announced once", async ({
  page,
}, testInfo) => {
  const account = `Formats ${testInfo.workerIndex}-${Date.now()}`;
  await page.goto("/accounts");
  await addOpenAccount(page, account);

  try {
    await openImportReview(page, account, ["statement.csv", "statement.ofx"].map(fixture));
    await expect(importButton(page)).toHaveText("Import 4 movements");
  } finally {
    await archiveAccount(page, account);
  }
});

test("files without movements are refused with their reason, the others stay importable", async ({
  page,
}, testInfo) => {
  const account = `Refused ${testInfo.workerIndex}-${Date.now()}`;
  const unknown = csvFile("unknown.csv", ["zz1;zz2;zz3", "aa;bb;cc"]);
  const csv = {
    name: "statement.csv",
    mimeType: "text/csv",
    buffer: readFileSync(fixture("statement.csv")),
  };
  const pdf = (name: string) => ({
    name,
    mimeType: "application/pdf",
    buffer: readFileSync(fixture(name)),
  });
  await page.goto("/accounts");
  await addOpenAccount(page, account);

  try {
    await openImportReview(page, account, [
      pdf("fee-summary.pdf"),
      pdf("scanned.pdf"),
      unknown,
      csv,
    ]);
    const summary = region(page, "4 movements to import");
    for (const reason of [
      "fee-summary.pdf: This PDF holds no table of movements (date, debit, credit). Choose an account statement.",
      "scanned.pdf: This PDF is an image: it holds no text to read. Download the statement from the bank's website.",
      "unknown.csv: The columns of this file could not be guessed. Import it alone to set them.",
    ]) {
      await expect(summary.getByText(reason)).toBeVisible();
    }
    await expect(region(page, "1 file")).toBeVisible();
    await expect(importButton(page)).not.toHaveAttribute("aria-disabled");

    await openImportReview(page, account, [pdf("scanned.pdf")]);
    await expect(region(page, "Nothing to import")).toContainText("This PDF is an image");
    await expect(importButton(page)).toHaveCount(0);
  } finally {
    await archiveAccount(page, account);
  }
});

test("a CSV file with unknown columns asks for them, then opens the review", async ({
  page,
}, testInfo) => {
  test.setTimeout(120_000);
  const tag = `${testInfo.workerIndex}-${Date.now()}`;
  const account = `Mapping ${tag}`;
  const columns = Array.from({ length: 14 }, (_, index) => index + 1);
  await page.context().clearCookies({ name: "amounts" });
  await page.goto("/accounts");
  await addOpenAccount(page, account);

  try {
    await page.goto("/imports");
    const form = main(page).locator("form");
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
    await form.getByRole("button", { name: "Continue" }).click();
    const rows = main(page).getByRole("region", { name: "First rows of the file" });
    await expect(rows).toBeVisible();
    await rows.focus();
    await expect(rows).toBeFocused();
    const fieldset = form.getByRole("group", { name: "CSV columns" });

    for (const [width, beside] of [
      [1024, true],
      [375, false],
    ] as const) {
      await page.setViewportSize({ width, height: 900 });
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
    await hideButton(page).click();
    await expectAllAmountsBlurred(page, "/imports first rows");
    await showButton(page).click();

    await fieldset.getByRole("textbox", { name: "Date column" }).fill("1");
    await fieldset.getByRole("textbox", { name: "Label column" }).fill("2");
    await fieldset.getByRole("textbox", { name: "Amount column" }).fill("3");
    await chooseOption(form, "delimiter", "Semicolon (;)");
    await chooseOption(form, "dateFormat", "Day / month / year");
    await chooseOption(form, "amountKind", "One signed amount column");
    await fieldset.getByRole("checkbox", { name: /first row contains column names/ }).check();
    await form.getByRole("button", { name: "Continue" }).click();
    await expect(page).toHaveURL(/\/imports\/review$/);
    await expect(region(page, "1 movement to import")).toContainText("−€12.50");
    // Nothing was recorded: leaving drops it.
    await main(page).getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(page).toHaveURL(/\/imports$/);
    await expect(region(page, "Last imports").getByText(account)).toHaveCount(0);
  } finally {
    await page.context().clearCookies({ name: "amounts" });
    await archiveAccount(page, account);
  }
});

test("a category chosen once covers its merchant and is remembered at the next import", async ({
  page,
}, testInfo) => {
  test.setTimeout(120_000);
  const tag = `${testInfo.workerIndex}-${Date.now()}`;
  const account = `Labels ${tag}`;
  const category = `Food ${tag}`;
  const bakery = `Bakery ${tag}`;
  // Nine other merchants, the largest sums first: two of them stay folded under the first eight.
  const others = Array.from({ length: 9 }, (_, index) => `Shop${index} ${tag}`);
  const select = (label: string) =>
    main(page).getByRole("combobox", { name: `Category of the money out, ${label}` });
  await page.goto("/accounts");
  await addOpenAccount(page, account);
  await addCategory(page, category);

  try {
    await openImportReview(page, account, [
      csvFile("march.csv", [
        "Date;Description;Montant",
        `02/03/2026;${bakery};-30,00`,
        `03/03/2026;${bakery};-20,00`,
        ...others.map((label, index) => `04/03/2026;${label};-${9 - index},00`),
      ]),
    ]);
    const groups = region(page, "Classify by merchant");

    await test.step("showing the others moves the focus to the first one revealed", async () => {
      await expect(select(others[7]!)).toHaveCount(0);
      await groups.getByRole("button", { name: "Show the 2 others" }).click();
      await expect(select(others[7]!)).toBeFocused();
    });

    await test.step("one choice classifies both movements of the merchant", async () => {
      await expect(groups.getByRole("listitem").filter({ hasText: bakery })).toContainText(
        "2 movements",
      );
      await chooseIn(select(bakery), category);
      await expect(main(page).getByText("9 movements have no category")).toBeVisible();
      await expect(groups.getByRole("checkbox", { name: /^Remember these choices/ })).toBeChecked();
      await openFile(page, "march.csv");
      await expect(
        rowsOf(page, "march.csv").getByRole("listitem").filter({ hasText: category }),
      ).toHaveCount(2);
      await importButton(page).click();
      await expect(main(page).getByRole("link", { name: "Classify 9 movements" })).toBeVisible();
    });

    await test.step("the next import proposes the category", async () => {
      await openImportReview(page, account, [
        csvFile("april.csv", ["Date;Description;Montant", `02/04/2026;${bakery};-8,00`]),
      ]);
      await groups.getByText("1 merchant already classified").click();
      await expect(select(bakery)).toHaveText(category);
    });
  } finally {
    await deleteRuleIfPresent(page, bakery);
    await undoRecentImports(page, account);
    await archiveAccount(page, account);
    await archiveCategory(page, category);
  }
});

test("rows are edited by hand, columns reread and the account changed without losing the edits", async ({
  page,
}, testInfo) => {
  test.setTimeout(120_000);
  const tag = `${testInfo.workerIndex}-${Date.now()}`;
  const account = `Edit ${tag}`;
  const other = `Other ${tag}`;
  const cafe = `Cafe ${tag}`;
  const renamed = `Market ${tag}`;
  const name = `edit-${tag}.csv`;
  await page.goto("/accounts");
  await addOpenAccount(page, account);
  await addOpenAccount(page, other);

  try {
    // The other account already holds one of the movements.
    await openImportReview(page, other, [
      csvFile(`before-${tag}.csv`, ["Date;Description;Montant", `02/03/2026;${cafe};-5,00`]),
    ]);
    await importButton(page).click();
    await expect(region(page, "1 movement imported")).toBeVisible();

    await openImportReview(page, account, [
      csvFile(name, [
        "Date;Description;Montant;Zz",
        `02/03/2026;${cafe};-5,00;x`,
        `03/03/2026;Shop ${tag};-12,00;x`,
        `04/03/2026;Gym ${tag};-30,00;x`,
      ]),
    ]);
    await openFile(page, name);
    const editor = main(page).getByRole("group", { name: "Row 3" });
    const amount = editor.getByRole("textbox", { name: "Amount, row 3" });
    const edit = (label: string) =>
      main(page).getByRole("button", { name: `Edit row 3, ${label}` });

    await test.step("an empty amount blocks the import, which says why and stays focusable", async () => {
      await edit(`Shop ${tag}`).click();
      await amount.fill("");
      const button = importButton(page);
      await expect(button).toHaveAttribute("aria-disabled", "true");
      await expect(button).not.toHaveAttribute("disabled");
      await expect(button).toHaveAccessibleDescription(/fix the flagged row to import/);
      await button.focus();
      await expect(button).toBeFocused();
      await button.press("Enter");
      await expect(button).not.toHaveAttribute("aria-busy");
      await expect(editor.getByRole("button", { name: /^Date, row 3/ })).toBeVisible();
    });

    await test.step("the editor has two columns on a phone and four in a wide card", async () => {
      const label = editor.getByRole("textbox", { name: "Label, row 3" });
      for (const [width, beside] of [
        [1440, true],
        [375, false],
      ] as const) {
        await page.setViewportSize({ width, height: 900 });
        await expectNoHorizontalScroll(page, width);
        const [labelBox, amountBox] = [await requireBox(label), await requireBox(amount)];
        expect(Math.abs(labelBox.y - amountBox.y) < 2, `${width}: label beside amount`).toBe(
          beside,
        );
        atLeast(labelBox.height, 48, `${width}: label height`);
      }
      await page.setViewportSize({ width: 1440, height: 900 });
    });

    await test.step("Done closes the editor, gives the focus back and the totals follow", async () => {
      await amount.fill("15.00");
      await editor.getByRole("textbox", { name: "Label, row 3" }).fill(renamed);
      await main(page).getByRole("button", { name: "Done", exact: true }).click();
      await expect(edit(renamed)).toBeFocused();
      await expect(region(page, "3 movements to import")).toContainText("−€50.00");
      await expect(importButton(page)).not.toHaveAttribute("aria-disabled");
    });

    await test.step("reading the file again blocks the import and is announced once", async () => {
      let release = () => {};
      const held = new Promise<void>((resolve) => (release = resolve));
      await page.route("**/imports/review", async (route) => {
        if (route.request().method() === "POST") await held;
        await route.continue();
      });
      const progress = `Reading file 1 of 1: ${name}`;
      await main(page).getByText("Columns of this file").click();
      // Not `chooseIn`: the list keeps its former value until the file is read.
      await main(page)
        .getByRole("combobox", { name: "Category column" })
        .locator("..")
        .locator("select")
        .selectOption({ label: "No column" }, { force: true });
      await expect(main(page).getByRole("status").filter({ hasText: progress })).toHaveCount(1);
      await expect(importButton(page)).toHaveAttribute("aria-disabled", "true");
      release();
      await expect(main(page).getByText(progress)).toHaveCount(0);
      await page.unroute("**/imports/review");
      await expect(main(page).getByText("File read again. Changes kept: 1.")).toBeVisible();
      await expect(edit(renamed)).toBeVisible();
    });

    await test.step("another account finds its duplicate and keeps the edits and the focus", async () => {
      const receiving = main(page).getByRole("combobox", { name: "Account", exact: true });
      await chooseIn(receiving, other);
      const summary = region(page, "2 movements to import");
      await expect(summary).toContainText("1 duplicate will be ignored");
      await expect(summary).toContainText("−€45.00");
      await expect(receiving).toBeFocused();
      // The files are folded again after a new reading.
      await openFile(page, name);
      await expect(rowsOf(page, name).getByText(renamed)).toBeVisible();
    });
  } finally {
    await undoRecentImports(page, other);
    await archiveAccount(page, account);
    await archiveAccount(page, other);
  }
});

test("files are added little by little and removed one at a time", async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  const tag = `${testInfo.workerIndex}-${Date.now()}`;
  const account = `Accumulate ${tag}`;
  await page.goto("/accounts");
  await addOpenAccount(page, account);

  try {
    await openSettled(page, "/imports");
    await page.emulateMedia({ reducedMotion: "reduce" });
    const form = main(page).locator("form");
    await chooseOption(form, "accountId", account);
    const fileInput = form.locator('input[type="file"]');
    const list = form.getByRole("list", { name: "Chosen files" });
    const rows = list.getByRole("listitem");

    await test.step("picking files one by one keeps their order and shows their sizes", async () => {
      // Retried: a change fired before hydration is missed by React.
      await expect(async () => {
        await fileInput.setInputFiles([]);
        await fileInput.setInputFiles(fixture("statement.xls"));
        await expect(rows).toHaveCount(1, { timeout: 500 });
      }).toPass();
      await fileInput.setInputFiles(fixture("statement.pdf"));
      await expect(rows).toHaveCount(2);
      await expect(rows.nth(0)).toContainText("statement.xls");
      await expect(rows.nth(0)).toContainText("6 kB");
      await expect(rows.nth(1)).toContainText("statement.pdf");
      await expect(rows.nth(1)).toContainText("3 kB");
      await expect(form.getByText("Add files", { exact: true })).toBeVisible();
      await expect(form.getByText("2 files", { exact: true })).toHaveAttribute(
        "aria-live",
        "polite",
      );
    });

    await test.step("picking the same file again or cancelling leaves the list unchanged", async () => {
      await fileInput.setInputFiles(fixture("statement.xls"));
      await expect(rows).toHaveCount(2);
      await fileInput.setInputFiles([]);
      await expect(rows).toHaveCount(2);
      await expect(rows.nth(0)).toContainText("statement.xls");
      await expect(rows.nth(1)).toContainText("statement.pdf");
    });

    await test.step("dropping a third file adds it at the end", async () => {
      const content = [...readFileSync(fixture("statement.csv"))];
      const dataTransfer = await page.evaluateHandle((bytes) => {
        const transfer = new DataTransfer();
        transfer.items.add(
          new File([new Uint8Array(bytes)], "statement.csv", {
            type: "text/csv",
            lastModified: 1,
          }),
        );
        return transfer;
      }, content);
      await fileInput.locator("..").dispatchEvent("drop", { dataTransfer });
      await dataTransfer.dispose();
      await expect(rows).toHaveCount(3);
      await expect(rows.nth(2)).toContainText("statement.csv");
      await expect(rows.nth(2)).toContainText("1 kB");
      await expect(form.getByText("3 files", { exact: true })).toBeVisible();
    });

    await test.step("removal controls are at least 44 px and the page is sound at every width", async () => {
      await page.setViewportSize({ width: 1440, height: 900 });
      for (const name of [
        "Remove statement.xls",
        "Remove statement.pdf",
        "Remove statement.csv",
        "Remove all",
      ]) {
        const box = await requireBox(form.getByRole("button", { name, exact: true }));
        atLeast(box.width, 44, `${name} width`);
        atLeast(box.height, 44, `${name} height`);
      }
      await expectSoundAtEveryWidth(page, "/imports with chosen files");
      await page.setViewportSize({ width: 1440, height: 900 });
    });

    await test.step("removing by keyboard moves focus to the next row, then to the field", async () => {
      const removeFirst = list.getByRole("button", { name: "Remove statement.xls", exact: true });
      await removeFirst.focus();
      await page.keyboard.press("Enter");
      await expect(
        list.getByRole("button", { name: "Remove statement.pdf", exact: true }),
      ).toBeFocused();

      const removeLast = list.getByRole("button", { name: "Remove statement.csv", exact: true });
      await removeLast.focus();
      await page.keyboard.press("Enter");
      await expect(fileInput).toBeFocused();
      expect(await page.evaluate(() => document.activeElement === document.body)).toBe(false);

      await expect(form.getByRole("button", { name: "Remove all", exact: true })).toHaveCount(0);
      await expect(form.getByText("1 file", { exact: true })).toBeVisible();
      expect(
        await fileInput.evaluate((input: HTMLInputElement) =>
          [...(input.files ?? [])].map((file) => file.name),
        ),
      ).toEqual(["statement.pdf"]);
    });

    await test.step("the review gets only the remaining file, and going back keeps it", async () => {
      await form.getByRole("button", { name: "Continue" }).click();
      await expect(page).toHaveURL(/\/imports\/review$/);
      // The closed file disclosure hides its nested "Columns of this file" summary.
      await expect(region(page, "1 file")).toBeVisible();
      const summary = main(page).locator("summary:visible");
      await expect(summary).toHaveCount(1);
      await expect(summary).toContainText("statement.pdf");

      await main(page).locator("header").getByRole("link", { name: "Back to the import" }).click();
      await expect(page).toHaveURL(/\/imports$/);
      await expect(rows).toHaveCount(1);
      await expect(rows.nth(0)).toContainText("statement.pdf");
      await expect(form.getByText("1 file", { exact: true })).toBeVisible();
    });
  } finally {
    await archiveAccount(page, account);
  }
});

test("Remove all empties the field and changing files discards the column mapping", async ({
  page,
}, testInfo) => {
  test.setTimeout(120_000);
  const tag = `${testInfo.workerIndex}-${Date.now()}`;
  const account = `Clear ${tag}`;
  const unknownRows = ["zz1;zz2;zz3", "aa;bb;cc"];
  await page.goto("/accounts");
  await addOpenAccount(page, account);

  try {
    await openSettled(page, "/imports");
    const form = main(page).locator("form");
    await chooseOption(form, "accountId", account);
    const fileInput = form.locator('input[type="file"]');
    const list = form.getByRole("list", { name: "Chosen files" });
    const rows = list.getByRole("listitem");
    const mapping = form.getByRole("group", { name: "CSV columns" });

    await test.step("Remove all by keyboard clears the list and returns focus to the field", async () => {
      await expect(async () => {
        await fileInput.setInputFiles([]);
        await fileInput.setInputFiles(fixture("statement.csv"));
        await expect(rows).toHaveCount(1, { timeout: 500 });
      }).toPass();
      await fileInput.setInputFiles(fixture("statement.pdf"));
      await expect(rows).toHaveCount(2);

      const removeAll = form.getByRole("button", { name: "Remove all", exact: true });
      await removeAll.focus();
      await page.keyboard.press("Enter");
      await expect(list).toHaveCount(0);
      await expect(fileInput).toBeFocused();
      expect(await page.evaluate(() => document.activeElement === document.body)).toBe(false);
      expect(await fileInput.evaluate((input: HTMLInputElement) => input.files?.length ?? -1)).toBe(
        0,
      );
      await expect(form.getByText("Choose files", { exact: true })).toBeVisible();
    });

    await test.step("Continue without a file asks for one", async () => {
      await form.getByRole("button", { name: "Continue" }).click();
      await expect(form).toContainText("Choose a file to import.");
    });

    await test.step("previewing the unknown CSV keeps the column mapping as it is", async () => {
      const name = `unknown-a-${tag}.csv`;
      await fileInput.setInputFiles(csvFile(name, unknownRows));
      await form.getByRole("button", { name: "Continue" }).click();
      await expect(mapping).toBeVisible();
      const dateColumn = mapping.getByRole("textbox", { name: "Date column" });
      await dateColumn.fill("2");

      const see = list.getByRole("button", { name: `See ${name}`, exact: true });
      await see.click();
      const dialog = page.getByRole("dialog", { name, exact: true });
      await expect(dialog).toBeVisible();
      await expect(dialog.getByRole("alert")).toContainText(
        "The columns of this file could not be guessed.",
      );
      await expect(dialog.getByRole("table")).toHaveCount(0);
      await dialog.getByRole("button", { name: "Close", exact: true }).click();
      await expect(dialog).toBeHidden();
      await expect(see).toBeFocused();
      await expect(mapping).toBeVisible();
      await expect(dateColumn).toHaveValue("2");
    });

    await test.step("adding a file discards the column mapping", async () => {
      await fileInput.setInputFiles([]);
      await expect(mapping).toBeVisible();
      await fileInput.setInputFiles(fixture("statement.csv"));
      await expect(rows).toHaveCount(2);
      await expect(mapping).toHaveCount(0);
    });

    await test.step("removing the lone file discards the column mapping", async () => {
      await form.getByRole("button", { name: "Remove all", exact: true }).click();
      await expect(list).toHaveCount(0);
      const name = `unknown-b-${tag}.csv`;
      await fileInput.setInputFiles(csvFile(name, unknownRows));
      await form.getByRole("button", { name: "Continue" }).click();
      await expect(mapping).toBeVisible();

      await list.getByRole("button", { name: `Remove ${name}`, exact: true }).click();
      await expect(list).toHaveCount(0);
      await expect(mapping).toHaveCount(0);
    });
  } finally {
    await archiveAccount(page, account);
  }
});

test("the file field is empty once every file is imported", async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  const tag = `${testInfo.workerIndex}-${Date.now()}`;
  const account = `Fresh ${tag}`;
  await page.goto("/accounts");
  await addOpenAccount(page, account);

  try {
    await openImportReview(page, account, fixture("statement.csv"));
    await importButton(page).click();
    await expect(region(page, "4 movements imported")).toBeVisible();
    await main(page).locator("header").getByRole("link", { name: "Back to the import" }).click();
    await expect(page).toHaveURL(/\/imports$/);

    const form = main(page).locator("form");
    await expect(form.getByRole("list", { name: "Chosen files" })).toHaveCount(0);
    await expect(form.getByText("Choose files", { exact: true })).toBeVisible();
    expect(
      await form
        .locator('input[type="file"]')
        .evaluate((input: HTMLInputElement) => input.files?.length ?? -1),
    ).toBe(0);
  } finally {
    await undoRecentImports(page, account);
    await archiveAccount(page, account);
  }
});

test("a chosen file is previewed from its row and nothing is recorded", async ({
  page,
}, testInfo) => {
  test.setTimeout(120_000);
  const tag = `${testInfo.workerIndex}-${Date.now()}`;
  const account = `Preview ${tag}`;
  await page.goto("/accounts");
  await addOpenAccount(page, account);

  try {
    await openSettled(page, "/imports");
    await page.emulateMedia({ reducedMotion: "reduce" });
    const form = main(page).locator("form");
    await chooseOption(form, "accountId", account);
    const fileInput = form.locator('input[type="file"]');
    const list = form.getByRole("list", { name: "Chosen files" });
    const rows = list.getByRole("listitem");
    const seeStatement = rows
      .nth(0)
      .getByRole("button", { name: "See statement.pdf", exact: true });
    const dialog = page.getByRole("dialog", { name: "statement.pdf", exact: true });

    await test.step("See sits before Remove in the row and is at least 44 px", async () => {
      // Retried: a change fired before hydration is missed by React.
      await expect(async () => {
        await fileInput.setInputFiles([]);
        await fileInput.setInputFiles(fixture("statement.pdf"));
        await expect(rows).toHaveCount(1, { timeout: 500 });
      }).toPass();
      await fileInput.setInputFiles(fixture("fee-summary.pdf"));
      await expect(rows).toHaveCount(2);

      const firstButtons = rows.nth(0).getByRole("button");
      await expect(firstButtons).toHaveCount(2);
      await expect(firstButtons.nth(0)).toHaveAccessibleName("See statement.pdf");
      await expect(firstButtons.nth(1)).toHaveAccessibleName("Remove statement.pdf");
      const box = await requireBox(seeStatement);
      atLeast(box.width, 44, "See statement.pdf width");
      atLeast(box.height, 44, "See statement.pdf height");
    });

    await test.step("keyboard opens the preview with summary, balances and 6 movements", async () => {
      await seeStatement.focus();
      await page.keyboard.press("Enter");
      await expect(dialog).toBeVisible();

      const table = dialog.getByRole("table", { name: "Movements read in the file" });
      await expect(table).toBeVisible();
      await expect(dialog.getByRole("term")).toHaveText([
        "Period",
        "Movements",
        "Starting balance on Jun 11, 2026",
        "Ending balance on Jul 10, 2026",
      ]);
      await expect(dialog.getByRole("definition")).toHaveText([
        "Jun 13, 2026 to Jul 1, 2026",
        "6",
        "€512.35",
        "€1,572.85",
      ]);
      await expect(
        dialog.getByText("The movements explain the ending balance to the cent.", { exact: true }),
      ).toBeVisible();

      const movementRows = table.getByRole("rowgroup").nth(1).getByRole("row");
      await expect(movementRows).toHaveCount(6);

      // Values read by hand from tests/fixtures/statement.pdf (labels cleaned by readBankLabel).
      const firstRow = movementRows.nth(0);
      await expect(firstRow.getByRole("cell").nth(0)).toHaveText("Jun 13, 2026");
      await expect(firstRow.getByRole("rowheader")).toHaveText("GREEN GROCER");
      await expect(firstRow.getByRole("cell").nth(1)).toHaveText("−€18.40");

      const salaryRow = movementRows.nth(4);
      await expect(salaryRow.getByRole("cell").nth(0)).toHaveText("Jun 26, 2026");
      await expect(salaryRow.getByRole("rowheader")).toHaveText("ACME CORP");
      await expect(salaryRow.getByRole("cell").nth(1)).toHaveText("+€1,300.00");
    });

    await test.step("dialog sits outside the form and amounts stay uncoloured in markers", async () => {
      await expect(main(page).locator("form dialog")).toHaveCount(0);
      await expect(dialog.locator("[data-amount]:visible")).toHaveCount(8);
      expect(await colouredAmounts(page)).toEqual([]);
      expect(await amountsOutsideMarkers(page)).toEqual([]);
    });

    await test.step("open dialog is sound in light and dark with no sideways scroll", async () => {
      const panel = dialog.locator("xpath=./div[1]");
      const tableRegion = dialog.getByRole("region", { name: "Movements read in the file" });
      await expect(panel).toHaveCSS("opacity", "1");
      await expect(panel).toHaveCSS("transform", "none");
      for (const width of [375, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        await expectNoHorizontalScroll(page, width);
        for (const [label, element] of [
          ["dialog panel", panel],
          ["preview table region", tableRegion],
        ] as const) {
          const [scrollWidth, clientWidth] = await element.evaluate((node) => [
            node.scrollWidth,
            node.clientWidth,
          ]);
          expect
            .soft(scrollWidth, `${width}: ${label} horizontal scroll`)
            .toBeLessThanOrEqual(clientWidth);
        }
      }
      await expectSoundAtEveryWidth(page, "/imports with the file preview dialog");
      await page.setViewportSize({ width: 1440, height: 900 });
    });

    await test.step("Escape and Close dismiss the dialog and return focus to See", async () => {
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
      await expect(seeStatement).toBeFocused();

      await page.keyboard.press("Enter");
      await expect(dialog).toBeVisible();
      await dialog.getByRole("button", { name: "Close", exact: true }).click();
      await expect(dialog).toBeHidden();
      await expect(seeStatement).toBeFocused();
    });

    await test.step("a PDF without a table shows an alert and no table", async () => {
      const seeFee = rows.nth(1).getByRole("button", { name: "See fee-summary.pdf", exact: true });
      await seeFee.click();
      const feeDialog = page.getByRole("dialog", { name: "fee-summary.pdf", exact: true });
      await expect(feeDialog).toBeVisible();
      await expect(feeDialog.getByRole("alert")).toContainText(
        "This PDF holds no table of movements (date, debit, credit). Choose an account statement.",
      );
      await expect(feeDialog.getByRole("table")).toHaveCount(0);
      await feeDialog.getByRole("button", { name: "Close", exact: true }).click();
      await expect(feeDialog).toBeHidden();
      await expect(seeFee).toBeFocused();
    });

    await test.step("the long texts of an unreadable row wrap in the dialog", async () => {
      const name = "unreadable.csv";
      const long = "UNREADABLE".repeat(12);
      await fileInput.setInputFiles(
        csvFile(name, ["Date;Libellé;Montant", "03/02/2026;SHOP;-5,00", `${long};${long};${long}`]),
      );
      await rows
        .nth(2)
        .getByRole("button", { name: `See ${name}`, exact: true })
        .click();
      const unreadable = page.getByRole("dialog", { name, exact: true });
      await expect(unreadable.getByRole("rowheader").filter({ hasText: "To check" })).toBeVisible();
      for (const width of [375, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        for (const element of [
          unreadable.locator("xpath=./div[1]"),
          unreadable.getByRole("region", { name: "Movements read in the file" }),
        ]) {
          const overflow = await element.evaluate((node) => node.scrollWidth - node.clientWidth);
          expect(overflow, `${width}: sideways scroll`).toBeLessThanOrEqual(0);
        }
      }
      await page.keyboard.press("Escape");
      await list.getByRole("button", { name: `Remove ${name}`, exact: true }).click();
      await expect(rows).toHaveCount(2);
    });

    await test.step("previews leave the chosen files as they were and record nothing", async () => {
      await expect(page).toHaveURL(/\/imports$/);
      await expect(rows).toHaveCount(2);
      await expect(rows.nth(0)).toContainText("statement.pdf");
      await expect(rows.nth(1)).toContainText("fee-summary.pdf");
      await expect(form.getByRole("group", { name: "CSV columns" })).toHaveCount(0);
      await expect(
        region(page, "Last imports").getByRole("listitem").filter({ hasText: account }),
      ).toHaveCount(0);

      await openSettled(page, "/transactions");
      await expect(main(page).getByText(account)).toHaveCount(0);
    });
  } finally {
    await archiveAccount(page, account);
  }
});
