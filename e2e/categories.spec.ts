import { expect, test, type Page } from "@playwright/test";

import { seriousViolations } from "./axe";
import {
  addAccount,
  addCategory,
  addTransaction,
  archiveCategory,
  csvFile,
  deleteRuleIfPresent,
  deleteTransaction,
  openAddDialog,
  openImportReview,
  openSettled,
  settleScroll,
  undoRecentImports,
} from "./forms";
import {
  atLeast,
  expectNoHorizontalScroll,
  near,
  nestedCards,
  requireBox,
  whilePressed,
} from "./layout";

const OPENING_DATE = "2020-01-01";
const WIDTHS = [375, 768, 1024, 1440];
const SCHEMES = ["light", "dark"] as const;
const PRESSED = "matrix(0.97, 0, 0, 0.97, 0, 0)";

const queueRegion = (page: Page) => page.getByRole("region", { name: "To categorize" });
const queueList = (page: Page) =>
  queueRegion(page).getByRole("list", { name: "Transactions waiting for a category" });
const queueRow = (page: Page, label: string) =>
  page.getByRole("listitem").filter({ hasText: label });
const rowCheckbox = (page: Page, label: string) =>
  queueRegion(page).getByRole("checkbox", { name: `Select ${label}`, exact: true });
const selectAllCheckbox = (page: Page) =>
  queueRegion(page).getByRole("checkbox", { name: "Select all", exact: true });
const selectionBar = (page: Page) => queueList(page).locator("xpath=preceding-sibling::div[1]");
const selectionCount = (page: Page) => selectionBar(page).getByRole("status");
const bulkRuleCheckbox = (page: Page) =>
  queueRegion(page).getByRole("checkbox", {
    name: "Create one rule per label for the next imports",
    exact: true,
  });
const bulkForm = (page: Page) =>
  queueRegion(page)
    .locator("form")
    .filter({
      has: page.getByRole("checkbox", {
        name: "Create one rule per label for the next imports",
        exact: true,
      }),
    });
const bulkSelect = (page: Page) =>
  queueRegion(page)
    .getByRole("combobox", { name: "Category for the selected transactions" })
    .and(page.locator("button"));
const bulkSubmit = (page: Page, count: number) =>
  queueRegion(page).getByRole("button", {
    name: `Categorize ${count} ${count === 1 ? "transaction" : "transactions"}`,
  });
// The button only: the native select of the server is hidden while the page hydrates, and a box
// read at that moment is null.
const categorySelect = (page: Page, label: string) =>
  page.getByRole("combobox", { name: `Category for ${label}` }).and(page.locator("button"));
const toast = (page: Page, text: string) => page.getByRole("status").getByText(text);

/** Picks an option of the select that has the focus, with the keyboard only. */
async function chooseByKeyboard(page: Page, name: string) {
  await page.keyboard.press("Enter");
  await page.keyboard.type(name);
  await page.keyboard.press("Enter");
}

test("the queue is categorized by keyboard, with its errors, its rule fields and its focus", async ({
  page,
}) => {
  test.setTimeout(180_000);
  const tag = Date.now().toString(36).slice(-5);
  const account = `Q${tag}`;
  const category = `Food ${tag}`;
  const [first, second] = [`First ${tag}`, `Second ${tag}`] as const;
  const left: string[] = [];

  await page.goto("/accounts");
  await addAccount(page, { name: account, openingDate: OPENING_DATE, openingBalance: "100" });
  await addCategory(page, category);
  // The queue lists the oldest first: the first row is the one entered for yesterday.
  await addTransaction(page, { account, label: first, amount: "4", when: "Yesterday" });
  await addTransaction(page, { account, label: second, amount: "6" });
  left.push(first, second);

  try {
    await page.goto("/categories");
    const firstRow = queueRow(page, first);
    const rule = firstRow.getByRole("checkbox", { name: "Create a rule for the next imports" });
    const condition = firstRow.getByRole("combobox", { name: "Condition" });
    const text = firstRow.getByRole("textbox", { name: "Text to match" });

    await test.step("the rule checkbox reveals Condition and Text to match, and hides them again", async () => {
      await expect(condition).toBeHidden();
      await expect(text).toBeHidden();
      await rule.focus();
      await page.keyboard.press("Space");
      await expect(rule).toBeChecked();
      await expect(condition).toBeVisible();
      await expect(text).toBeVisible();
      await expect(text).toHaveValue(first);
    });

    await test.step("no category: the error shows, the select takes the focus and the rule stays as typed", async () => {
      await text.fill(`rule ${tag}`);
      await firstRow.getByRole("button", { name: `Categorize ${first}` }).focus();
      await page.keyboard.press("Enter");
      await expect(firstRow.getByRole("alert")).toHaveText("Error: Choose a category");
      await expect(categorySelect(page, first)).toBeFocused();
      await expect(rule).toBeChecked();
      await expect(text).toHaveValue(`rule ${tag}`);
    });

    await test.step("unchecked, the rule fields are hidden again", async () => {
      await rule.focus();
      await page.keyboard.press("Space");
      await expect(rule).not.toBeChecked();
      await expect(condition).toBeHidden();
      await expect(text).toBeHidden();
    });

    await test.step("after the first row the focus is on the select of the next one", async () => {
      await categorySelect(page, first).focus();
      await chooseByKeyboard(page, category);
      await page.keyboard.press("Tab");
      await page.keyboard.press("Enter");
      await expect(toast(page, "Transaction categorized.")).toBeVisible();
      await expect(queueRow(page, first)).toHaveCount(0);
      await expect(categorySelect(page, second)).toBeFocused();
    });

    await test.step("after the last row the focus is on the heading and the queue says it is empty", async () => {
      await chooseByKeyboard(page, category);
      await page.keyboard.press("Tab");
      await page.keyboard.press("Enter");
      await expect(
        page.getByText("Nothing to categorize: every transaction has a category."),
      ).toBeVisible();
      await expect(page.locator("#queue-heading")).toBeFocused();
    });
  } finally {
    for (const label of left) await deleteTransaction(page, label);
    await archiveCategory(page, category);
  }
});

test("several queue rows are categorized together by keyboard with rules", async ({ page }) => {
  test.setTimeout(180_000);
  const tag = Date.now().toString(36).slice(-5);
  const account = `B${tag}`;
  const category = `Bulk ${tag}`;
  const [first, second, third] = [`FirstB ${tag}`, `SecondB ${tag}`, `ThirdB ${tag}`] as const;
  const left = [first, second, third];

  await page.goto("/accounts");
  await addAccount(page, { name: account, openingDate: OPENING_DATE, openingBalance: "100" });
  await addCategory(page, category);
  // Same date and creation order: the queue is oldest first, so third sits right after the first two.
  await addTransaction(page, { account, label: first, amount: "4", date: "2020-01-02" });
  await addTransaction(page, { account, label: second, amount: "6", date: "2020-01-02" });
  await addTransaction(page, { account, label: third, amount: "8", date: "2020-01-02" });

  try {
    await openSettled(page, "/categories");

    await test.step("Space checks two rows and Tab goes from a row checkbox to its select", async () => {
      await rowCheckbox(page, first).focus();
      await page.keyboard.press("Space");
      await expect(rowCheckbox(page, first)).toBeChecked();
      await page.keyboard.press("Tab");
      await expect(categorySelect(page, first)).toBeFocused();

      await rowCheckbox(page, second).focus();
      await page.keyboard.press("Space");
      await expect(rowCheckbox(page, second)).toBeChecked();
      await expect(rowCheckbox(page, third)).not.toBeChecked();
      await expect(selectionCount(page)).toHaveText("2 transactions selected");
    });

    await test.step("submitting without a category shows the error, focuses the bar select and keeps both rows checked", async () => {
      await bulkSubmit(page, 2).focus();
      await page.keyboard.press("Enter");
      await expect(bulkForm(page).getByRole("alert")).toHaveText("Error: Choose a category");
      await expect(bulkSelect(page)).toBeFocused();
      await expect(rowCheckbox(page, first)).toBeChecked();
      await expect(rowCheckbox(page, second)).toBeChecked();
      await expect(selectionCount(page)).toHaveText("2 transactions selected");
    });

    await test.step("checking rules, picking a category and submitting removes both rows and focuses the next row", async () => {
      await page.keyboard.press("Tab");
      await expect(bulkRuleCheckbox(page)).toBeFocused();
      await page.keyboard.press("Space");
      await expect(bulkRuleCheckbox(page)).toBeChecked();

      await page.keyboard.press("Shift+Tab");
      await expect(bulkSelect(page)).toBeFocused();
      await chooseByKeyboard(page, category);

      await page.keyboard.press("Tab");
      await expect(bulkRuleCheckbox(page)).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(bulkSubmit(page, 2)).toBeFocused();
      await page.keyboard.press("Enter");

      const notices = page.getByRole("region", { name: "Notifications" }).getByRole("status");
      await expect(toast(page, "2 transactions categorized.")).toHaveCount(1);
      await expect(notices.getByRole("button", { name: "Dismiss the notification" })).toHaveCount(
        1,
      );
      await expect(queueRow(page, first)).toHaveCount(0);
      await expect(queueRow(page, second)).toHaveCount(0);
      await expect(bulkForm(page)).toHaveCount(0);
      await expect(selectionCount(page)).toHaveText("No transaction selected");
      await expect(categorySelect(page, third)).toBeFocused();
    });

    await test.step("the remaining row's own form still categorizes it", async () => {
      await chooseByKeyboard(page, category);
      await page.keyboard.press("Tab");
      await page.keyboard.press("Enter");
      await expect(toast(page, "Transaction categorized.")).toBeVisible();
      await expect(queueRow(page, third)).toHaveCount(0);
      await expect(bulkForm(page)).toHaveCount(0);
    });

    await test.step("the created equals rules appear on /rules for the selected labels only", async () => {
      await openSettled(page, "/rules");
      const table = page.getByRole("table", { name: "Categorization rules, in order" });
      for (const label of [first, second]) {
        const row = table.getByRole("row").filter({
          has: page.getByRole("rowheader", { name: `Label equals "${label}"` }),
        });
        await expect(row).toHaveCount(1);
        await expect(row).toContainText(account);
        await expect(row).toContainText(category);
      }
      await expect(table.getByRole("rowheader", { name: `Label equals "${third}"` })).toHaveCount(
        0,
      );
    });
  } finally {
    for (const label of [first, second]) await deleteRuleIfPresent(page, label);
    for (const label of left) await deleteTransaction(page, label);
    await archiveCategory(page, category);
  }
});

test("Select all checks, unchecks, and handles partial selection without submitting", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const tag = Date.now().toString(36).slice(-5);
  const account = `A${tag}`;
  const [first, second] = [`AllA ${tag}`, `AllB ${tag}`] as const;
  const left = [first, second];

  await page.goto("/accounts");
  await addAccount(page, { name: account, openingDate: OPENING_DATE, openingBalance: "100" });
  await addTransaction(page, { account, label: first, amount: "4", date: "2020-01-02" });
  await addTransaction(page, { account, label: second, amount: "6", date: "2020-01-02" });

  try {
    await openSettled(page, "/categories");
    const selectAll = selectAllCheckbox(page);
    const rowBoxes = queueList(page).getByRole("checkbox", { name: /^Select / });
    const total = await queueList(page).getByRole("listitem").count();
    expect(total).toBeGreaterThanOrEqual(2);
    await expect(rowBoxes).toHaveCount(total);

    await test.step("with nothing selected, Select all is unchecked and the bar form is absent", async () => {
      await expect(selectAll).not.toBeChecked();
      await expect(selectAll).toHaveJSProperty("indeterminate", false);
      await expect(selectionCount(page)).toHaveText("No transaction selected");
      await expect(bulkForm(page)).toHaveCount(0);
    });

    await test.step("Select all checks every row, then unchecks every row", async () => {
      await selectAll.click();
      await expect(selectAll).toBeChecked();
      await expect(selectAll).toHaveJSProperty("indeterminate", false);
      await expect(selectionCount(page)).toHaveText(`${total} transactions selected`);
      await expect(bulkSubmit(page, total)).toBeVisible();
      for (let index = 0; index < total; index++) {
        await expect(rowBoxes.nth(index)).toBeChecked();
      }

      await selectAll.click();
      await expect(selectAll).not.toBeChecked();
      await expect(selectAll).toHaveJSProperty("indeterminate", false);
      await expect(selectionCount(page)).toHaveText("No transaction selected");
      await expect(bulkForm(page)).toHaveCount(0);
      for (let index = 0; index < total; index++) {
        await expect(rowBoxes.nth(index)).not.toBeChecked();
      }
    });

    await test.step("one checked row makes Select all indeterminate, and clicking it selects everything", async () => {
      await rowCheckbox(page, first).check();
      await expect(selectAll).toBeChecked({ indeterminate: true });
      await expect(selectAll).toHaveJSProperty("indeterminate", true);
      await expect(selectionCount(page)).toHaveText("1 transaction selected");
      await expect(bulkSubmit(page, 1)).toBeVisible();

      await selectAll.click();
      await expect(selectAll).toBeChecked();
      await expect(selectAll).toHaveJSProperty("indeterminate", false);
      await expect(selectionCount(page)).toHaveText(`${total} transactions selected`);
      for (let index = 0; index < total; index++) {
        await expect(rowBoxes.nth(index)).toBeChecked();
      }

      // Leave the shared queue unchecked without submitting.
      await selectAll.click();
      await expect(selectAll).not.toBeChecked();
      await expect(selectAll).toHaveJSProperty("indeterminate", false);
      await expect(bulkForm(page)).toHaveCount(0);
    });
  } finally {
    for (const label of left) await deleteTransaction(page, label);
  }
});

test("the selection bar sticks when scrolled, turns static under 480 px, and leaves focused controls clear", async ({
  page,
}) => {
  test.setTimeout(180_000);
  const tag = Date.now().toString(36).slice(-5);
  const account = `S${tag}`;
  const labels = Array.from({ length: 12 }, (_, index) => {
    const number = String(index + 1).padStart(2, "0");
    return `Sticky ${number} ${tag}`;
  });
  const statement = csvFile(`sticky-${tag}.csv`, [
    "Date de l'opération;Libellé;Débit;Crédit",
    ...labels.map(
      (label, index) => `${String(index + 1).padStart(2, "0")}/02/2020;${label};10,00;`,
    ),
  ]);

  await page.goto("/accounts");
  await addAccount(page, { name: account, openingDate: OPENING_DATE, openingBalance: "1000" });
  await openImportReview(page, account, statement);
  await page.getByRole("button", { name: "Import 12 movements" }).click();
  await expect(page.getByRole("region", { name: "12 movements imported" })).toBeVisible();

  try {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await openSettled(page, "/categories");
    const firstLabel = labels[0]!;
    await rowCheckbox(page, firstLabel).check();
    await expect(bulkForm(page)).toBeVisible();
    const bar = selectionBar(page);

    await test.step("with a row checked and the page scrolled down, the bar sits at the top of the viewport", async () => {
      for (const size of [
        { width: 1440, height: 900 },
        { width: 375, height: 812 },
      ]) {
        await page.setViewportSize(size);
        await page.evaluate(() => window.scrollTo(0, 0));
        await settleScroll(page);
        await expect(bar).toHaveCSS("position", "sticky");
        const barDocTop = await bar.evaluate(
          (node) => node.getBoundingClientRect().top + window.scrollY,
        );
        await page.evaluate((top) => window.scrollTo(0, top + 300), barDocTop);
        await settleScroll(page);
        const scrollY = await page.evaluate(() => window.scrollY);
        expect(scrollY, `${size.width}x${size.height}: scrolled past the bar`).toBeGreaterThan(
          barDocTop + 100,
        );
        near((await requireBox(bar)).y, 0, `${size.width}x${size.height}: bar top`);
      }
    });

    await test.step("a row control reached by keyboard focus is not covered by the sticky bar", async () => {
      // Show the error so the bar is at its tallest height when checking clearance.
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.evaluate(() => window.scrollTo(0, 0));
      await settleScroll(page);
      await bulkSubmit(page, 1).click();
      await expect(bulkForm(page).getByRole("alert")).toHaveText("Error: Choose a category");

      for (const size of [
        { width: 1440, height: 900 },
        { width: 375, height: 812 },
      ]) {
        await page.setViewportSize(size);
        await page.evaluate(() => window.scrollTo(0, 0));
        await settleScroll(page);
        const barDocTop = await bar.evaluate(
          (node) => node.getBoundingClientRect().top + window.scrollY,
        );
        await page.evaluate((top) => window.scrollTo(0, top + 300), barDocTop);
        await settleScroll(page);
        await bulkSubmit(page, 1).focus();
        await page.keyboard.press("Tab");
        await expect(rowCheckbox(page, firstLabel)).toBeFocused();
        await settleScroll(page);
        const barBox = await requireBox(bar);
        const checkboxBox = await requireBox(rowCheckbox(page, firstLabel));
        atLeast(
          checkboxBox.y,
          barBox.y + barBox.height,
          `${size.width}x${size.height}: focused checkbox below bar`,
        );

        await page.keyboard.press("Tab");
        await expect(categorySelect(page, firstLabel)).toBeFocused();
        await settleScroll(page);
        const afterBarBox = await requireBox(bar);
        const selectBox = await requireBox(categorySelect(page, firstLabel));
        atLeast(
          selectBox.y,
          afterBarBox.y + afterBarBox.height,
          `${size.width}x${size.height}: focused select below bar`,
        );
      }
    });

    await test.step("under 480 px viewport height the bar position is static", async () => {
      for (const width of [844, 1440]) {
        await page.setViewportSize({ width, height: 479 });
        await expect(bar, `${width}x479`).toHaveCSS("position", "static");
      }
    });
  } finally {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await undoRecentImports(page, account);
  }
});

test("a category is created, renamed, archived and reactivated", async ({ page }) => {
  test.setTimeout(120_000);
  const tag = Date.now().toString(36).slice(-5);
  const name = `Cat ${tag}`;
  const renamed = `Renamed ${tag}`;
  const archivedSummary = page.getByText(/^Archived categories \(\d+\)$/);
  const activeList = page.getByRole("region", { name: "Active categories" });

  try {
    await test.step("creates a category that shows in the active list", async () => {
      await addCategory(page, name);
      await expect(toast(page, "Category created.")).toBeVisible();
      await expect(activeList.getByText(name, { exact: true })).toBeVisible();
    });

    await test.step("renames it from its edit page", async () => {
      await page.getByRole("link", { name: `Edit ${name}`, exact: true }).click();
      await expect(page.getByRole("heading", { level: 1, name: `Edit ${name}` })).toBeVisible();
      await page.getByLabel("Name", { exact: true }).filter({ visible: true }).fill(renamed);
      await page.getByRole("button", { name: "Save changes" }).click();
      await expect(page).toHaveURL(/\/categories$/);
      await expect(toast(page, "Category saved.")).toBeVisible();
      await expect(activeList.getByText(renamed, { exact: true })).toBeVisible();
      await expect(activeList.getByText(name, { exact: true })).toHaveCount(0);
    });

    await test.step("archives it into the closed disclosure, then reactivates it", async () => {
      // A full load: the archived section streams in, and its count is read once it is all there.
      await page.goto("/categories");
      const before = await archivedCount(page);
      await page.getByRole("button", { name: `Archive ${renamed}`, exact: true }).click();
      await expect(page.getByRole("dialog", { name: `Archive ${renamed}?` })).toBeVisible();
      await page.getByRole("dialog").getByRole("button", { name: "Archive category" }).click();
      await expect(toast(page, "Category archived.")).toBeVisible();
      await expect(activeList.getByText(renamed, { exact: true })).toHaveCount(0);
      await expect(page.getByText(`Archived categories (${before + 1})`)).toBeVisible();
      const disclosure = page.locator("details").filter({ has: archivedSummary });
      await expect(disclosure).not.toHaveAttribute("open", "");
      await archivedSummary.click();
      await expect(disclosure).toHaveAttribute("open", "");
      await expect(disclosure.getByText(renamed, { exact: true })).toBeVisible();

      await page.getByRole("button", { name: `Reactivate ${renamed}`, exact: true }).click();
      await expect(toast(page, "Category reactivated.")).toBeVisible();
      await expect(activeList.getByText(renamed, { exact: true })).toBeVisible();
    });
  } finally {
    await archiveCategory(page, renamed);
  }
});

/** The n of "Archived categories (n)", 0 when the page shows no such disclosure. */
async function archivedCount(page: Page) {
  const summary = page.getByText(/^Archived categories \(\d+\)$/);
  if ((await summary.count()) === 0) return 0;
  return Number(/\((\d+)\)/.exec((await summary.textContent())!)![1]);
}

test("the queue row, the pages and their cards hold at every width, in both themes", async ({
  page,
}) => {
  test.setTimeout(240_000);
  const tag = Date.now().toString(36).slice(-5);
  const account = `G${tag}`;
  const category = `Geo ${tag}`;
  const label = `Row ${tag}`;
  let categoryPath = "";
  let transactionPath = "";

  await page.goto("/accounts");
  await addAccount(page, { name: account, openingDate: OPENING_DATE, openingBalance: "100" });
  await addCategory(page, category);
  await addTransaction(page, { account, label, amount: "12.50" });
  categoryPath = (await page
    .goto("/categories")
    .then(() =>
      page.getByRole("link", { name: `Edit ${category}`, exact: true }).getAttribute("href"),
    ))!;
  transactionPath = (await page.goto("/transactions").then(() =>
    page
      .getByRole("row")
      .filter({ hasText: label })
      .getByRole("link", { name: `Edit ${label}` })
      .getAttribute("href"),
  ))!;

  try {
    const pages = ["/transactions", transactionPath, "/categories", categoryPath];

    // The page rises as it comes in: boxes read one after the other would be of two positions.
    await page.emulateMedia({ reducedMotion: "reduce" });

    await test.step("from a 760 px card the label, amount, select and button share one line", async () => {
      // 824 px of viewport leave the card 760 px wide: the narrowest one-line row.
      for (const width of [824, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto("/categories");
        const row = queueRow(page, label);
        await expect(categorySelect(page, label)).toBeVisible();
        if (width === 824) {
          near(
            (await requireBox(page.getByRole("region", { name: "To categorize" }))).width,
            760,
            "card",
          );
        }
        const [what, amount, select, button] = await Promise.all([
          requireBox(row.getByText(label, { exact: true })),
          requireBox(row.locator("[data-amount]")),
          requireBox(categorySelect(page, label)),
          requireBox(row.getByRole("button", { name: `Categorize ${label}` })),
        ]);
        near(select.height, 48, `${width}: select height`);
        near(button.width, 44, `${width}: button width`);
        near(button.height, 44, `${width}: button height`);
        for (const [name, box] of Object.entries({ what, amount, button })) {
          expect
            .soft(
              box.y < select.y + select.height && box.y + box.height > select.y,
              `${width}: ${name} on the line of the select`,
            )
            .toBe(true);
        }
      }
    });

    await test.step("under 760 px the select and the button share a line under the label and the amount", async () => {
      for (const width of [375, 768]) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto("/categories");
        const row = queueRow(page, label);
        await expect(categorySelect(page, label)).toBeVisible();
        const what = await requireBox(row.getByText(label, { exact: true }));
        const amount = await requireBox(row.locator("[data-amount]"));
        const select = await requireBox(categorySelect(page, label));
        const button = await requireBox(row.getByRole("button", { name: `Categorize ${label}` }));
        atLeast(select.y, what.y + what.height, `${width}: select under the label`);
        atLeast(select.y, amount.y + amount.height, `${width}: select under the amount`);
        near(
          button.y + button.height / 2,
          select.y + select.height / 2,
          `${width}: button on the line of the select`,
        );
        near(button.width, 44, `${width}: button width`);
        near(button.height, 44, `${width}: button height`);
      }
    });

    await test.step("no page scrolls sideways at 375, 768, 1024 and 1440 px, in both themes", async () => {
      for (const scheme of SCHEMES) {
        await page.emulateMedia({ colorScheme: scheme });
        for (const path of pages) {
          await page.goto(path);
          await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
          for (const width of WIDTHS) {
            await page.setViewportSize({ width, height: 900 });
            await expectNoHorizontalScroll(page, width);
          }
        }
      }
    });

    await test.step("no serious accessibility violation at 375 and 1440 px, in both themes", async () => {
      for (const scheme of SCHEMES) {
        // No page fade: axe blends the colours of a page that is still fading in.
        await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
        for (const path of pages) {
          await page.goto(path);
          await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
          for (const width of [375, 1440]) {
            await page.setViewportSize({ width, height: 900 });
            expect(await seriousViolations(page), `${scheme} ${path} ${width}`).toEqual([]);
            if (path === "/categories") {
              const dialog = await openAddDialog(page, "Add a category");
              expect(
                await seriousViolations(page),
                `${scheme} /categories add dialog ${width}`,
              ).toEqual([]);
              await page.keyboard.press("Escape");
              await expect(dialog).toBeHidden();
            }
          }
        }
      }
      await page.emulateMedia({ colorScheme: "light", reducedMotion: "no-preference" });
    });

    await test.step("with a row checked, the bar has no horizontal scroll at 320 px and no serious axe violation", async () => {
      await openSettled(page, "/categories");
      await rowCheckbox(page, label).check();
      await expect(bulkForm(page)).toBeVisible();
      for (const scheme of SCHEMES) {
        // No page fade: axe blends the colours of a page that is still fading in.
        await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
        await page.setViewportSize({ width: 320, height: 900 });
        // At 320 px the AppShell top bar (outside main) overflows by under a pixel, as noted in
        // home.spec.ts; assert that main and the selection bar themselves fit without overflow.
        const mainFits = await page
          .getByRole("main")
          .evaluate((root) => root.scrollWidth <= root.clientWidth);
        expect.soft(mainFits, `${scheme} /categories 320: main horizontal scroll`).toBe(true);
        const barFits = await selectionBar(page).evaluate(
          (node) => node.scrollWidth <= node.clientWidth,
        );
        expect
          .soft(barFits, `${scheme} /categories 320: selection bar horizontal scroll`)
          .toBe(true);
        for (const width of [375, 1440]) {
          await page.setViewportSize({ width, height: 900 });
          await expectNoHorizontalScroll(page, width);
          expect(
            await seriousViolations(page),
            `${scheme} /categories selection bar ${width}`,
          ).toEqual([]);
        }
      }
      await rowCheckbox(page, label).uncheck();
      await expect(bulkForm(page)).toHaveCount(0);
      await page.emulateMedia({ colorScheme: "light", reducedMotion: "no-preference" });
    });

    await test.step("no card sits inside another on the four pages", async () => {
      await page.setViewportSize({ width: 1440, height: 900 });
      for (const path of pages) {
        await page.goto(path);
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        expect(await nestedCards(page), path).toEqual([]);
      }
    });

    await test.step("under reduced motion a held press does not scale the key controls", async () => {
      await page.goto("/categories");
      const controls = [
        queueRow(page, label).getByRole("button", { name: `Categorize ${label}` }),
        page.getByRole("link", { name: `Edit ${category}`, exact: true }),
        page.getByRole("button", { name: "Add a category", exact: true }).first(),
      ];
      for (const [mode, expected] of [
        ["no-preference", PRESSED],
        ["reduce", "none"],
      ] as const) {
        await page.emulateMedia({ reducedMotion: mode });
        for (const control of controls) {
          await whilePressed(page, control, () => expect(control).toHaveCSS("transform", expected));
        }
      }
      await page.emulateMedia({ reducedMotion: "no-preference" });
    });
  } finally {
    await deleteTransaction(page, label);
    await archiveCategory(page, category);
  }
});
