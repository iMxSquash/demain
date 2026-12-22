import path from "node:path";

import { expect, test, type Locator, type Page } from "@playwright/test";

import { seriousViolations } from "./axe";
import { tokenColor } from "./colors";
import {
  addAccount,
  addCategory,
  addPlannedExpense,
  archiveAccount,
  archiveCategory,
  chooseIn,
  chooseOption,
  deletePlannedItem,
  deleteTransaction,
} from "./forms";
import {
  amountsOutsideMarkers,
  colouredAmounts,
  expectAllAmountsBlurred,
  expectNoHorizontalScroll,
  near,
  nestedCards,
  primaryActions,
  requireBox,
} from "./layout";

const WIDTHS = [375, 768, 1024, 1440];
const SCHEMES = ["light", "dark"] as const;

const OVERLAP_NAME = "import-overlap-march-fr.csv";
const SAVINGS_NAME = "import-savings-signed-fr.csv";
const OVERLAP_PATH = path.join(process.cwd(), "tests/fixtures", OVERLAP_NAME);
const SAVINGS_PATH = path.join(process.cwd(), "tests/fixtures", SAVINGS_NAME);

const main = (page: Page) => page.getByRole("main");
const fileCard = (page: Page, name: string) => page.getByRole("region", { name, exact: true });
const setWidth = (page: Page, width: number) => page.setViewportSize({ width, height: 900 });

async function expectSoundAtEveryWidth(page: Page, label: string) {
  for (const scheme of SCHEMES) {
    // No page fade: axe blends the colours of a page that is still fading in.
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
    for (const width of WIDTHS) {
      await setWidth(page, width);
      await expectNoHorizontalScroll(page, width);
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

async function deleteRuleIfPresent(page: Page, label: string) {
  await page.goto("/rules");
  const remove = page.getByRole("button", { name: `Delete Label equals "${label}"`, exact: true });
  if (!(await remove.isVisible())) return;
  await remove.click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete rule" }).click();
  await expect(remove).toHaveCount(0);
}

test("import review: empty state, wide frame, overflow, entered payments, post-import panels, accessibility", async ({
  page,
}, testInfo) => {
  test.setTimeout(240_000);
  const tag = `${testInfo.workerIndex}-${Date.now()}`;
  const account = `Review ${tag}`;
  const cappedSavings = `Capped ${tag}`;
  const overflowSavings = `Overflow ${tag}`;
  const category = `Groceries ${tag}`;
  const plannedA = `Shop A ${tag}`;
  // No space to break at, like a bank reference.
  const plannedB = `ShopB/REF0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ/${tag}`;
  const enteredPlanned = `Market ${tag}`;
  const editedLabel = `Carrefour ${tag}`;

  const firstCard = fileCard(page, OVERLAP_NAME);
  const secondCard = fileCard(page, SAVINGS_NAME);
  const importButton = (name: string) =>
    fileCard(page, name).getByRole("button", { name: "Import this file" });

  await page.context().clearCookies({ name: "amounts" });
  await setWidth(page, 1440);

  await page.goto("/accounts");
  await addAccount(page, { name: account, openingDate: "2020-01-01", openingBalance: "0" });
  await addAccount(page, {
    name: cappedSavings,
    openingDate: "2020-01-01",
    openingBalance: "0",
    depositCeiling: "100",
  });
  await addAccount(page, {
    name: overflowSavings,
    openingDate: "2020-01-01",
    openingBalance: "0",
    depositCeiling: "100000",
  });
  await addCategory(page, category);

  // Two competing planned expenses for the same date and amount trigger an ambiguous match group.
  await addPlannedExpense(page, {
    name: plannedA,
    account,
    date: "2026-03-18",
    amount: "30",
  });
  await addPlannedExpense(page, {
    name: plannedB,
    account,
    date: "2026-03-18",
    amount: "30",
  });
  // Marked as paid before import so the review offers Replace / Keep both for row 3 of the second file.
  await addPlannedExpense(page, {
    name: enteredPlanned,
    account,
    date: "2026-03-15",
    amount: "45.20",
  });
  await page.goto("/planned/due");
  const markPaid = page.getByRole("button", {
    name: `Mark as paid, ${enteredPlanned},`,
  });
  await markPaid.click();
  await expect(markPaid).toHaveCount(0);

  try {
    await test.step("empty state of /imports/review shows a card, text, and a secondary Back to the import link", async () => {
      await setWidth(page, 1440);
      await page.goto("/imports/review");
      const heading = page.getByRole("heading", {
        level: 1,
        name: "Review the files before importing",
      });
      await expect(heading).toBeVisible();
      await expect(heading).toHaveAttribute("tabindex", "-1");
      await expect(heading).toBeFocused();
      await expect(
        main(page).locator("header").getByRole("link", { name: "Back to the import" }),
      ).toHaveAttribute("href", "/imports");

      const emptyText = main(page).getByText(
        "There is no file to review. Choose the files on the import page.",
      );
      await expect(emptyText).toBeVisible();
      const emptyCard = emptyText.locator("../..");
      await expect(emptyCard).toHaveCSS(
        "background-color",
        await tokenColor(page, "--color-surface"),
      );
      await expect(emptyCard).toHaveCSS("border-top-left-radius", "28px");
      const actionLink = emptyCard.getByRole("link", { name: "Back to the import" });
      await expect(actionLink).toHaveAttribute("href", "/imports");
      await expect(actionLink).toHaveCSS(
        "background-color",
        await tokenColor(page, "--color-control"),
      );
      expect(await primaryActions(page)).toEqual([]);
      expect(await nestedCards(page)).toEqual([]);

      await actionLink.click();
      await expect(page).toHaveURL(/\/imports$/);
    });

    await test.step("review uses the 1440 px wide frame, focuses h1 on arrival, shows BackLink, and adapts account selects", async () => {
      const form = main(page).locator("form");
      await chooseOption(form, "accountId", account);
      await form.locator('input[type="file"]').setInputFiles([SAVINGS_PATH, OVERLAP_PATH]);
      await form.getByRole("button", { name: "Preview" }).click();
      await expect(page).toHaveURL(/\/imports\/review$/);

      const heading = page.getByRole("heading", {
        level: 1,
        name: "Review the files before importing",
      });
      await expect(heading).toBeVisible();
      await expect(heading).toHaveAttribute("tabindex", "-1");
      await expect(heading).toBeFocused();
      await expect(
        main(page).locator("header").getByRole("link", { name: "Back to the import" }),
      ).toHaveAttribute("href", "/imports");

      await setWidth(page, 1440);
      near((await requireBox(main(page))).width, 1440, "wide page width, edges included");

      const receiving = main(page).getByRole("combobox", {
        name: "Account that receives the files",
      });
      const savings = main(page).getByRole("combobox", { name: "Savings account" }).first();
      const selectsGrid = receiving.locator("../../..");
      const gridBox = await requireBox(selectsGrid);
      expect(gridBox.width, "selects wrapper max width").toBeLessThanOrEqual(960);

      const receivingWide = await requireBox(receiving);
      const savingsWide = await requireBox(savings);
      expect(savingsWide.x > receivingWide.x + receivingWide.width, "1440: two columns").toBe(true);
      near(receivingWide.y, savingsWide.y, "1440: selects aligned on one row");

      await setWidth(page, 375);
      const receivingNarrow = await requireBox(receiving);
      const savingsNarrow = await requireBox(savings);
      expect(
        savingsNarrow.y > receivingNarrow.y + receivingNarrow.height,
        "375: selects stacked in one column",
      ).toBe(true);
      await setWidth(page, 1440);
    });

    await test.step("overflow prompt sits beside order at 1440, stacks at 1024, validates empty choice, and focuses status after choice", async () => {
      await chooseIn(
        main(page).getByRole("combobox", { name: "Savings account" }).first(),
        cappedSavings,
      );

      const orderCard = page.getByRole("region", { name: "Order of processing", exact: true });
      const overflowCard = page.getByRole("region", {
        name: `Overflow account for ${cappedSavings}`,
        exact: true,
      });
      await expect(orderCard).toBeVisible();
      await expect(overflowCard).toBeVisible();

      await setWidth(page, 1440);
      const orderWide = await requireBox(orderCard);
      const overflowWide = await requireBox(overflowCard);
      expect(
        overflowWide.x > orderWide.x + orderWide.width,
        "1440: order and overflow side by side",
      ).toBe(true);
      near(orderWide.y, overflowWide.y, "1440: order and overflow aligned at top");

      await setWidth(page, 1024);
      const orderMid = await requireBox(orderCard);
      const overflowMid = await requireBox(overflowCard);
      expect(overflowMid.y > orderMid.y + orderMid.height, "1024: order and overflow stacked").toBe(
        true,
      );

      await setWidth(page, 1440);
      const useOverflow = overflowCard.getByRole("button", {
        name: "Use as overflow account",
        exact: true,
      });
      await useOverflow.click();
      await expect(overflowCard.getByText("Choose an account first.")).toBeVisible();
      await expect(
        overflowCard.getByRole("combobox", { name: `Overflow account of ${cappedSavings}` }),
      ).toHaveAttribute("aria-invalid", "true");

      await chooseIn(
        overflowCard.getByRole("combobox", { name: `Overflow account of ${cappedSavings}` }),
        overflowSavings,
      );
      await useOverflow.click();

      await expect(overflowCard).toHaveCount(0);
      const statusText = `${overflowSavings} will be the overflow account of ${cappedSavings} when a file is imported.`;
      const statusRegion = main(page).getByRole("status").filter({ hasText: statusText });
      await expect(statusRegion).toBeVisible();
      await expect(statusRegion).toBeFocused();

      const fullColumnWidth = (await requireBox(firstCard)).width;
      near(
        (await requireBox(orderCard)).width,
        fullColumnWidth,
        "order card spans full width alone",
      );
    });

    await test.step("entered payment panel offers Replace and Keep both radios for an entry already marked as paid", async () => {
      const enteredPanel = secondCard.getByRole("region", {
        name: "Entries already marked as paid",
      });
      await expect(enteredPanel).toBeVisible();
      const replaceRadio = enteredPanel.getByRole("radio", {
        name: "Replace my entry with this bank row",
      });
      const keepBothRadio = enteredPanel.getByRole("radio", { name: "Keep both" });
      await expect(replaceRadio).toBeChecked();
      await expect(
        enteredPanel.getByText(/If you undo this file later, a replaced entry does not come back/),
      ).toBeVisible();

      await keepBothRadio.check();
      await expect(keepBothRadio).toBeChecked();
      await expect(
        enteredPanel.getByText(/If you undo this file later, a replaced entry does not come back/),
      ).toHaveCount(0);

      await replaceRadio.check();
      await expect(replaceRadio).toBeChecked();
    });

    await test.step("no nested cards, one primary button before import, and amounts stay uncoloured in markers and blur when hidden", async () => {
      expect(await nestedCards(page)).toEqual([]);
      expect(await primaryActions(page)).toEqual(["Import this file"]);
      const primary = await tokenColor(page, "--color-primary");
      await expect(importButton(OVERLAP_NAME)).toHaveCSS("background-color", primary);
      const blockedButton = importButton(SAVINGS_NAME);
      await expect(blockedButton).toHaveAttribute("aria-disabled", "true");
      const describedBy = await blockedButton.getAttribute("aria-describedby");
      expect(describedBy).toBeTruthy();
      await expect(secondCard.locator(`[id="${describedBy!.split(" ")[0]}"]`)).toContainText(
        `Warning: Import or cancel ${OVERLAP_NAME} first`,
      );

      expect(await amountsOutsideMarkers(page)).toEqual([]);
      expect(await colouredAmounts(page)).toEqual([]);
      await page.getByRole("button", { name: "Hide amounts" }).click();
      await expectAllAmountsBlurred(page, "/imports/review before import");
      await page.getByRole("button", { name: "Show amounts" }).click();
    });

    await test.step("no serious axe violation or horizontal scroll at four widths in both themes before import", async () => {
      await expectSoundAtEveryWidth(page, "/imports/review before import");
      await setWidth(page, 1440);
    });

    await test.step("importing the first file leaves one primary button on the next file and no nested cards", async () => {
      const labelCell = firstCard.getByRole("textbox", { name: "Label, row 3", exact: true });
      await labelCell.fill(editedLabel);
      await chooseIn(firstCard.getByRole("combobox", { name: "Category, row 3" }), category);
      await importButton(OVERLAP_NAME).click();
      await expect(firstCard.getByText(/^Transactions imported: 2\./)).toBeVisible();

      expect(await nestedCards(page)).toEqual([]);
      expect(await primaryActions(page)).toEqual(["Import this file"]);
      const primary = await tokenColor(page, "--color-primary");
      await expect(importButton(SAVINGS_NAME)).toHaveCSS("background-color", primary);
    });

    await test.step("balance check prefix follows the sign control and announces the gap in a status region", async () => {
      const balancePanel = firstCard.getByRole("region", {
        name: "Balance at the end of the file",
      });
      await expect(balancePanel).toBeVisible();
      const input = balancePanel.getByRole("textbox", { name: /^Balance at the end of the file/ });
      const fieldWrapper = input.locator("..");
      const plusPrefix = fieldWrapper.getByText("+", { exact: true });
      const minusPrefix = fieldWrapper.getByText("\u2212", { exact: true });
      const sideGroup = balancePanel.getByRole("group", { name: "Side of the balance" });

      await expect(plusPrefix).toBeVisible();
      await expect(minusPrefix).toBeHidden();
      await sideGroup.locator("label").filter({ hasText: "Debit" }).click();
      await expect(minusPrefix).toBeVisible();
      await expect(plusPrefix).toBeHidden();

      await input.fill("100");
      await balancePanel.getByRole("button", { name: "Show the gap" }).click();
      const status = balancePanel.getByRole("status");
      await expect(status).toContainText(/Demain holds .+ less than the bank\./);
      await expect(status.locator("[data-amount]")).toBeVisible();

      // The hint carries a static format example ("for example 1,143.88"), not a real figure.
      expect(await amountsOutsideMarkers(page)).toEqual([
        "Enter the balance your bank shows after the last movement of this file, without a sign, for example 1,143.88, then choose + or \u2212.",
      ]);
      expect(await colouredAmounts(page)).toEqual([]);
    });

    await test.step("confirming an ambiguous planned match with the keyboard focuses the Planned items heading", async () => {
      const plannedPanel = firstCard.getByRole("region", { name: "Planned items" });
      const group = plannedPanel.getByRole("group", { name: "Possible matches, group 1" });
      await expect(group).toBeVisible();
      await setWidth(page, 375);
      await expectNoHorizontalScroll(page, 375);
      await setWidth(page, 1440);

      const leaveRadio = group.getByRole("radio", { name: "Leave unmatched" });
      await expect(leaveRadio).toBeChecked();
      await leaveRadio.focus();
      await page.keyboard.press("ArrowUp");

      const chosenRadio = group.getByRole("radio", { name: `${plannedB},` });
      await expect(chosenRadio).toBeChecked();

      const confirmButton = plannedPanel.getByRole("button", { name: "Confirm this match" });
      await page.keyboard.press("Tab");
      await expect(confirmButton).toBeFocused();
      await page.keyboard.press("Enter");

      await expect(plannedPanel.getByRole("status")).toHaveText("Match confirmed.");
      await expect(
        plannedPanel.getByRole("heading", { level: 3, name: "Planned items" }),
      ).toBeFocused();
    });

    await test.step("proposed rule can be checked and created with the keyboard", async () => {
      const rulesPanel = firstCard.getByRole("region", { name: "Rules to create from this file" });
      const ruleCheckbox = rulesPanel.getByRole("checkbox", {
        name: `Label "${editedLabel}" gives the category ${category}`,
      });
      await expect(ruleCheckbox).toBeVisible();
      await expect(ruleCheckbox).not.toBeChecked();

      await ruleCheckbox.focus();
      await page.keyboard.press("Space");
      await expect(ruleCheckbox).toBeChecked();

      const createButton = rulesPanel.getByRole("button", { name: "Create the selected rules" });
      await page.keyboard.press("Tab");
      await expect(createButton).toBeFocused();
      await page.keyboard.press("Enter");

      await expect(rulesPanel.getByRole("status")).toHaveText("Rules created: 1.");
    });

    await test.step("post-import panels blur amounts and pass axe and horizontal scroll at four widths in both themes", async () => {
      await page.getByRole("button", { name: "Hide amounts" }).click();
      const postImportAmounts = firstCard.locator("[data-amount]:visible");
      await expect(postImportAmounts.first()).toBeVisible();
      for (const amount of await postImportAmounts.all()) {
        await expect(amount).toHaveCSS("filter", "blur(7px)");
      }
      await page.getByRole("button", { name: "Show amounts" }).click();

      await expectSoundAtEveryWidth(page, "/imports/review after import");
      await setWidth(page, 1440);
    });

    await test.step("undo dialog returns focus to its button on Escape and focuses Undo this import after confirmation", async () => {
      const openUndo = firstCard.getByRole("button", {
        name: `Undo this import of the file ${OVERLAP_NAME}`,
      });
      await openUndo.click();
      const dialog = page.getByRole("dialog", { name: `Undo the import of ${OVERLAP_NAME}?` });
      await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
      await expect(openUndo).toBeFocused();

      await undoImport(firstCard, OVERLAP_NAME);
      await expect(
        firstCard.getByRole("heading", { level: 3, name: "Undo this import" }),
      ).toBeFocused();
    });
  } finally {
    await page.context().clearCookies({ name: "amounts" });
    await page.emulateMedia({ colorScheme: "light", reducedMotion: "no-preference" });
    await setWidth(page, 1440);

    const pendingUndo = firstCard.getByRole("button", {
      name: `Undo this import of the file ${OVERLAP_NAME}`,
    });
    if (await pendingUndo.isVisible()) {
      await page.keyboard.press("Escape");
      await undoImport(firstCard, OVERLAP_NAME);
    }

    await deleteRuleIfPresent(page, editedLabel);
    await deleteTransaction(page, enteredPlanned);
    await deletePlannedItem(page, plannedA);
    await deletePlannedItem(page, plannedB);
    await deletePlannedItem(page, enteredPlanned);

    // Archive the capped savings account first in case it references the overflow account.
    await archiveAccount(page, cappedSavings);
    await archiveAccount(page, overflowSavings);
    await archiveAccount(page, account);
    await archiveCategory(page, category);
  }
});
