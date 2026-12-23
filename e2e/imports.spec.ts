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
  // Known defect: the review compares bank identifiers or content keys, never one with the other
  // (review-state.ts, withRepeatsFlagged), while the ledger does (imports.ts, isKnown): it
  // announces 6 movements and records 4. Remove this line once the review agrees.
  test.fail();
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
