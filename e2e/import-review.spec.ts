import path from "node:path";

import { expect, test, type Locator, type Page } from "@playwright/test";

import { tokenColor } from "./colors";
import {
  addAccount,
  addPlannedExpense,
  archiveAccount,
  chooseIn,
  csvFile,
  deletePlannedItem,
  deleteTransaction,
  openFile,
  openImportReview,
  undoRecentImports,
} from "./forms";
import {
  amountsOutsideMarkers,
  colouredAmounts,
  expectAllAmountsBlurred,
  expectSoundAtEveryWidth,
  hideButton,
  near,
  nestedCards,
  primaryActions,
  requireBox,
  showButton,
  smallTargets,
} from "./layout";

const fixture = (name: string) => path.join(process.cwd(), "tests/fixtures", name);

const main = (page: Page) => page.getByRole("main");
const region = (page: Page, name: string) => main(page).getByRole("region", { name });
const importButton = (page: Page) => main(page).getByRole("button", { name: /^Import .*movement/ });
const dialogOf = (page: Page, file: string) =>
  page.getByRole("dialog", { name: `Undo the import of ${file}?` });

const addOpenAccount = (page: Page, name: string, depositCeiling?: string) =>
  addAccount(page, {
    name,
    openingDate: "2020-01-01",
    openingBalance: "0",
    ...(depositCeiling === undefined ? {} : { depositCeiling }),
  });

/** Presses Tab from the top bar until the element has the focus. */
async function tabTo(page: Page, target: Locator) {
  await page.getByRole("banner").getByRole("link", { name: "Add transaction" }).focus();
  for (let step = 0; step < 60; step++) {
    await page.keyboard.press("Tab");
    if (await target.evaluate((node) => node === document.activeElement)) return;
  }
  await expect(target).toBeFocused();
}

test("the empty review offers the way back to the import", async ({ page }) => {
  await page.goto("/imports/review");
  const heading = page.getByRole("heading", { level: 1, name: "Check and import" });
  await expect(heading).toBeFocused();
  await expect(heading).toHaveAttribute("tabindex", "-1");
  await expect(
    main(page).locator("header").getByRole("link", { name: "Back to the import" }),
  ).toHaveAttribute("href", "/imports");

  const text = main(page).getByText("No file to check. Choose the files on the import page.");
  await expect(text).toBeVisible();
  const card = text.locator("../..");
  await expect(card).toHaveCSS("background-color", await tokenColor(page, "--color-surface"));
  await expect(card).toHaveCSS("border-top-left-radius", "28px");
  const action = card.getByRole("link", { name: "Back to the import" });
  await expect(action).toHaveCSS("background-color", await tokenColor(page, "--color-control"));
  expect(await primaryActions(page)).toEqual([]);
  expect(await nestedCards(page)).toEqual([]);
  await action.click();
  await expect(page).toHaveURL(/\/imports$/);
});

test("a savings ceiling asks for an overflow account before the file can be recorded", async ({
  page,
}, testInfo) => {
  test.setTimeout(120_000);
  const tag = `${testInfo.workerIndex}-${Date.now()}`;
  const account = `Main ${tag}`;
  const capped = `Capped ${tag}`;
  const spill = `Spill ${tag}`;
  const name = "import-savings-signed-fr.csv";
  await page.goto("/accounts");
  await addOpenAccount(page, account);
  await addOpenAccount(page, capped, "100");
  await addOpenAccount(page, spill, "100000");

  try {
    await openImportReview(page, account, fixture(name));
    await chooseIn(
      main(page).getByRole("combobox", { name: "Savings account of the transfers" }),
      capped,
    );
    const prompt = region(page, `Overflow account for ${capped}`);
    await expect(prompt).toBeVisible();

    await test.step("without a choice the file is refused with its reason and nothing is recorded", async () => {
      await importButton(page).click();
      const summary = region(page, "4 movements to import");
      await expect(summary).toContainText(`${name}: This file cannot be imported as it is`);
      await expect(summary).toContainText("fits in no account of the overflow chain");
    });

    await test.step("the sign of a savings row is a coloured 44 by 32 px segment", async () => {
      // Rows without a savings account were rows to fix: their editors opened and stay open.
      await openFile(page, name);
      const side = main(page).getByRole("group", { name: "Side of the amount, row 2" });
      const pill = () =>
        side
          .locator(".segmented")
          .evaluate((node) => getComputedStyle(node, "::before").backgroundColor);
      for (const segment of await side.locator("label").all()) {
        const box = await requireBox(segment);
        near(box.width, 44, "segment width");
        near(box.height, 32, "segment height");
      }
      await expect.poll(pill).toBe(await tokenColor(page, "--color-negative"));
      await side.locator("label").filter({ hasText: "Credit" }).click();
      await expect.poll(pill).toBe(await tokenColor(page, "--color-positive"));
      await side.locator("label").filter({ hasText: "Debit" }).click();
    });

    await test.step("an empty choice is refused, a choice unblocks the import", async () => {
      const use = prompt.getByRole("button", { name: "Use as overflow account", exact: true });
      const select = prompt.getByRole("combobox", { name: `Overflow account of ${capped}` });
      await use.click();
      await expect(prompt.getByText("Choose an account first.")).toBeVisible();
      await expect(select).toHaveAttribute("aria-invalid", "true");
      await chooseIn(select, spill);
      await use.click();
      await expect(prompt).toHaveCount(0);
      await expect(
        main(page)
          .getByRole("status")
          .filter({ hasText: `${spill} will be the overflow account of ${capped}` }),
      ).toBeFocused();
      await importButton(page).click();
      await expect(region(page, "4 movements imported")).toBeVisible();
    });
  } finally {
    await undoRecentImports(page, account);
    await archiveAccount(page, capped);
    await archiveAccount(page, spill);
    await archiveAccount(page, account);
  }
});

test("the balance of the bank is checked and aligned, and an undo keeps the focus in the page", async ({
  page,
}, testInfo) => {
  test.setTimeout(120_000);
  const account = `Bank ${testInfo.workerIndex}-${Date.now()}`;
  await page.goto("/accounts");
  await addOpenAccount(page, account);

  try {
    await openImportReview(page, account, fixture("statement.pdf"));
    await importButton(page).click();
    const result = region(page, "6 movements imported");

    await test.step("aligning starts the account from the balance of the bank", async () => {
      const align = result.getByRole("button", { name: "Start from the balance of the bank" });
      await expect(result.getByRole("status")).toContainText(
        "On Jul 10, 2026, Demain holds €512.35 less than the bank.",
      );
      expect(await primaryActions(page)).toEqual(["Start from the balance of the bank"]);
      await align.click();
      const status = result.getByRole("status");
      await expect(status).toContainText("All set: the account starts from €512.35");
      await expect(status).toBeFocused();
      await expect(align).toHaveCount(0);
      expect(await primaryActions(page)).toEqual(["See the transactions"]);
    });

    await test.step("the undo dialog returns the focus on Escape and keeps it after the undo", async () => {
      await result.getByRole("button", { name: "Import other files" }).click();
      const recent = region(page, "Last imports");
      const open = recent
        .getByRole("listitem")
        .filter({ hasText: account })
        .getByRole("button", { name: "Undo this import of the file statement.pdf" });
      await tabTo(page, open);
      await page.keyboard.press("Enter");
      const dialog = dialogOf(page, "statement.pdf");
      await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
      await expect(open).toBeFocused();
      await page.keyboard.press("Enter");
      await dialog.getByRole("button", { name: "Remove the movements of this file" }).click();
      await expect(recent.getByRole("status")).toHaveText("Import undone: 6 movements removed.");
      await expect(open).toHaveCount(0);
      expect(await page.evaluate(() => document.activeElement === document.body)).toBe(false);
    });
  } finally {
    // The aligned opening balance stays, and an account with a balance cannot be archived.
    await undoRecentImports(page, account);
  }
});

test("entries marked as paid are settled before the import, planned matches after it", async ({
  page,
}, testInfo) => {
  test.setTimeout(180_000);
  const tag = `${testInfo.workerIndex}-${Date.now()}`;
  const account = `Entered ${tag}`;
  const plannedA = `Shop A ${tag}`;
  // No space to break at, like a bank reference.
  const plannedB = `ShopB/REF0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ/${tag}`;
  const paid = `Market ${tag}`;
  const paidTwin = `Market twin ${tag}`;
  const name = `paid-${tag}.csv`;
  await page.goto("/accounts");
  await addOpenAccount(page, account);
  // Two planned expenses of the same date and amount give an ambiguous match group.
  for (const planned of [plannedA, plannedB]) {
    await addPlannedExpense(page, { name: planned, account, date: "2026-03-18", amount: "30" });
  }
  // Two entries marked as paid for one bank row: the owner has to choose.
  for (const planned of [paid, paidTwin]) {
    await addPlannedExpense(page, { name: planned, account, date: "2026-03-15", amount: "45.20" });
    await page.goto("/planned/due");
    const mark = page.getByRole("button", { name: `Mark as paid, ${planned},` });
    await mark.click();
    await expect(mark).toHaveCount(0);
  }

  try {
    await openImportReview(page, account, [
      csvFile(name, [
        "Date;Description;Montant",
        `15/03/2026;Carrefour ${tag};-45,20`,
        `18/03/2026;Bakery ${tag};-30,00`,
      ]),
    ]);
    const entered = region(page, "Entries already marked as paid");

    await test.step("the import waits for the entry to replace, and says so", async () => {
      const button = importButton(page);
      await expect(button).toHaveAttribute("aria-disabled", "true");
      await expect(button).toHaveAccessibleDescription(/choose what to do with the movement/);
      await button.focus();
      await button.press("Enter");
      await expect(button).not.toHaveAttribute("aria-busy");

      const keep = entered.getByRole("radio", { name: "Keep both" });
      await keep.check();
      await expect(button).not.toHaveAttribute("aria-disabled");
      const undoNote = entered.getByText(/If you undo this file later, a replaced entry/);
      await expect(undoNote).toHaveCount(0);
      await entered.getByRole("radio", { name: `Replace my entry ${paid} of` }).check();
      await expect(undoNote).toBeVisible();
      await button.click();
      await expect(region(page, "2 movements imported")).toBeVisible();
    });

    await test.step("an ambiguous planned match is confirmed with the keyboard and can be undone", async () => {
      const planned = region(page, "Planned items");
      const group = planned.getByRole("group", { name: "Possible matches, group 1" });
      const leave = group.getByRole("radio", { name: "Leave unmatched" });
      await expect(leave).toBeChecked();
      await leave.focus();
      await page.keyboard.press("ArrowUp");
      await expect(group.getByRole("radio", { name: `${plannedB},` })).toBeChecked();
      const confirm = planned.getByRole("button", { name: "Confirm this match" });
      await page.keyboard.press("Tab");
      await expect(confirm).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(planned.getByRole("status")).toHaveText("Match confirmed.");
      const heading = planned.getByRole("heading", { level: 2, name: "Planned items" });
      await expect(heading).toBeFocused();
      await planned.getByRole("button", { name: `Undo match of Bakery ${tag}` }).click();
      await expect(planned.getByRole("status")).toHaveText("Match undone.");
      await expect(heading).toBeFocused();
    });
  } finally {
    await undoRecentImports(page, account);
    await deleteTransaction(page, paidTwin);
    for (const planned of [plannedA, plannedB, paid, paidTwin]) {
      await deletePlannedItem(page, planned);
    }
    await archiveAccount(page, account);
  }
});

test("the import, the review and the result are accessible at every width, by keyboard too", async ({
  page,
}, testInfo) => {
  test.setTimeout(240_000);
  const account = `Sound ${testInfo.workerIndex}-${Date.now()}`;
  const name = "statement.pdf";
  await page.context().clearCookies({ name: "amounts" });
  await page.goto("/accounts");
  await addOpenAccount(page, account);

  async function expectSound(label: string, primary: string[]) {
    expect(await nestedCards(page), label).toEqual([]);
    expect(await primaryActions(page), label).toEqual(primary);
    expect(await colouredAmounts(page), label).toEqual([]);
    for (const width of [375, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      expect.soft(await smallTargets(page), `${label} ${width}: targets`).toEqual([]);
    }
    await expectSoundAtEveryWidth(page, label);
    await page.setViewportSize({ width: 1440, height: 900 });
  }

  try {
    // One recorded file, so that the import page shows its last imports.
    await openImportReview(page, account, fixture("statement.csv"));
    await importButton(page).click();
    await expect(region(page, "4 movements imported")).toBeVisible();

    await test.step("/imports, and the file field reached by keyboard", async () => {
      await page.goto("/imports");
      await expect(region(page, "Last imports")).toBeVisible();
      await expectSound("/imports", ["Continue"]);
      await tabTo(page, main(page).locator('input[type="file"]'));
      await page.keyboard.press("Shift+Tab");
      await expect(main(page).getByRole("combobox", { name: "Account" })).toBeFocused();
    });

    await test.step("the review with its rows and one editor open", async () => {
      await openImportReview(page, account, fixture(name));
      expect((await requireBox(main(page))).width).toBeLessThanOrEqual(1440);
      // Rows without a savings account were rows to fix: their editors opened and stay open.
      await openFile(page, name);
      await expectSound("/imports/review", ["Import 6 movements"]);
      expect(await amountsOutsideMarkers(page)).toEqual([]);
      await hideButton(page).click();
      await expectAllAmountsBlurred(page, "/imports/review");
      await showButton(page).click();
    });

    await test.step("the import button reached and pressed by keyboard, then the result", async () => {
      await tabTo(page, importButton(page));
      await page.keyboard.press("Enter");
      const result = region(page, "6 movements imported");
      await expect(result.getByRole("heading", { level: 2 })).toBeFocused();
      await expect(
        result.getByRole("button", { name: "Start from the balance of the bank" }),
      ).toBeVisible();
      await expectSound("the result", ["Start from the balance of the bank"]);
      await hideButton(page).click();
      await expectAllAmountsBlurred(page, "the result");
      await showButton(page).click();
    });
  } finally {
    await page.context().clearCookies({ name: "amounts" });
    await page.emulateMedia({ colorScheme: "light", reducedMotion: "no-preference" });
    await page.setViewportSize({ width: 1440, height: 900 });
    await undoRecentImports(page, account);
    await archiveAccount(page, account);
  }
});
