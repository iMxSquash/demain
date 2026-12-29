import { expect, test, type Page } from "@playwright/test";

import { seriousViolations } from "./axe";
import {
  addAccount,
  addCategory,
  addTransaction,
  archiveCategory,
  deleteTransaction,
  openAddDialog,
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

const queueRow = (page: Page, label: string) =>
  page.getByRole("listitem").filter({ hasText: label });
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

    await test.step("from a 720 px card the label, amount, select and button share one line", async () => {
      // 784 px of viewport leave the card 720 px wide: the narrowest one-line row.
      for (const width of [784, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto("/categories");
        const row = queueRow(page, label);
        await expect(categorySelect(page, label)).toBeVisible();
        if (width === 784) {
          near(
            (await requireBox(page.getByRole("region", { name: "To categorize" }))).width,
            720,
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

    await test.step("under 720 px the select and the button share a line under the label and the amount", async () => {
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
