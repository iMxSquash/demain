import { readFileSync } from "node:fs";
import path from "node:path";

import { expect, test, type Locator, type Page } from "@playwright/test";

import { statementPdf } from "../tests/statement-pdf";
import { seriousViolations } from "./axe";
import { tokenColor } from "./colors";
import {
  addAccount,
  addCategory,
  addOutflow,
  addPlannedExpense,
  archiveAccount,
  archiveCategory,
  chooseIn,
  chooseOption,
  csvFile,
  deletePlannedItem,
  deleteTransaction,
  openAddDialog,
  openFile,
  openImportReview,
  openSettled,
  setDate,
  typeInto,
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
const openingCheckbox = (page: Page) =>
  main(page).getByRole("checkbox", { name: /^Starting balance:/ });
const dialogOf = (page: Page, file: string) =>
  page.getByRole("dialog", { name: `Undo the import of ${file}?` });

const addOpenAccount = (page: Page, name: string, depositCeiling?: string) =>
  addAccount(page, {
    name,
    openingDate: "2020-01-01",
    openingBalance: "0",
    ...(depositCeiling === undefined ? {} : { depositCeiling }),
  });

const CSV_HEADER = "Date;Libellé;Débit;Crédit";
const MINUS = "\u2212";
// Day > 12 so date detection chooses day/month/year without ambiguity.
const TRANSFER_DATE = "18/04/2026";
const TRANSFER_DATE_SHOWN = "Apr 18, 2026";
const TRANSFER_LABEL = "M. JEAN EXEMPLE";

const rowsOf = (page: Page, name: string) =>
  main(page).getByRole("list", { name: `Movements of ${name}` });

const makeRef = (seed: string, workerIndex: number, group: number, index = 0) =>
  `${group}${workerIndex % 10}${seed}${String(index).padStart(3, "0")}`;

const sentTransferLine = (date: string, ref: string, debit: string) =>
  `${date};000001 VIR EUROPEEN EMIS LOGITEL POUR: ${TRANSFER_LABEL} 01 02 SG 00000 CPT 00000000000 REF: ${ref} MOTIF: EPARGNE;${debit};`;

const receivedTransferLine = (date: string, ref: string, credit: string) =>
  `${date};VIR RECU ${ref} DE: ${TRANSFER_LABEL} MOTIF: EPARGNE;;${credit}`;

// Trailing word stops trailing-reference stripping from removing the unique tag.
const cardLine = (date: string, tag: string, debit = "17,40") =>
  `${date};CARTE X1234 18/04 BOUTIQUE ${tag} PARIS;${debit};`;

const frAmount = (cents: number) =>
  `${Math.floor(cents / 100)},${String(cents % 100).padStart(2, "0")}`;

const transferRow = (page: Page, account: string, label: string) =>
  main(page)
    .getByRole("table")
    .getByRole("row")
    .filter({ hasText: account })
    .filter({ hasText: label });

async function openTransferAccounts(
  page: Page,
  mainAccount: string,
  savingsAccount: string,
  category?: string,
) {
  await page.goto("/accounts");
  await addOpenAccount(page, mainAccount);
  await addOpenAccount(page, savingsAccount, "100000");
  // "Classify by merchant" only lists rows when at least one category or other savings account exists.
  if (category !== undefined) await addCategory(page, category);
}

async function cleanTransferAccounts(
  page: Page,
  mainAccount: string,
  savingsAccount: string,
  category?: string,
) {
  await undoRecentImports(page, savingsAccount);
  await undoRecentImports(page, mainAccount);
  await archiveAccount(page, savingsAccount);
  await archiveAccount(page, mainAccount);
  if (category !== undefined) await archiveCategory(page, category);
}

async function addSavingsAccount(
  page: Page,
  account: {
    name: string;
    openingBalance: string;
    depositCeiling: string;
    overflowAccount?: string;
  },
) {
  const dialog = await openAddDialog(page, "Add an account");
  await dialog.getByLabel("Name", { exact: true }).fill(account.name);
  await setDate(dialog, "openingDate", "2020-01-01");
  await dialog.getByLabel("Opening balance", { exact: true }).fill(account.openingBalance);
  await chooseOption(dialog, "kind", "Savings");
  await dialog.getByLabel(/^Deposit ceiling/).fill(account.depositCeiling);
  if (account.overflowAccount !== undefined) {
    await chooseOption(dialog, "overflowAccountId", `${account.overflowAccount} (EUR)`);
  }
  await dialog.getByRole("button", { name: "Add account" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText(account.name).first()).toBeVisible();
}

async function resetAndArchiveAccount(page: Page, name: string) {
  await openSettled(page, "/accounts");
  const edit = page.getByRole("link", { name: `Edit ${name}`, exact: true });
  if ((await edit.count()) === 0) return;
  await edit.click();
  const form = main(page).locator("form");
  await form.getByLabel("Opening balance", { exact: true }).fill("0");
  await chooseOption(form, "overflowAccountId", "None");
  await form.getByRole("button", { name: "Save changes" }).click();
  await expect(page).toHaveURL(/\/accounts$/);
  await archiveAccount(page, name);
}

const statementsWarning = (page: Page, account: string) =>
  main(page).getByText(
    `${account} has its own statements in Demain. Movements classified as savings towards it may be counted twice: choose "Later" for them, and link them when you import its statements.`,
  );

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

    await test.step("the import is held with its reason until a choice is made", async () => {
      await expect(importButton(page)).toHaveAttribute("aria-disabled", "true");
      await expect(importButton(page)).toHaveAccessibleDescription(
        /Choose where the surplus of Capped .* goes/,
      );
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
      await expect(importButton(page)).not.toHaveAttribute("aria-disabled", "true");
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

test("an empty account starts from the balance of its first statement, and switching accounts follows", async ({
  page,
}, testInfo) => {
  test.setTimeout(120_000);
  const tag = `${testInfo.workerIndex}-${Date.now()}`;
  const account = `Open ${tag}`;
  const prefilled = `Prefilled ${tag}`;
  const used = `Used ${tag}`;
  const coffee = `Coffee ${tag}`;
  await page.goto("/accounts");
  await addOpenAccount(page, account);
  await addAccount(page, { name: prefilled, openingDate: "2020-01-01", openingBalance: "1200" });
  await addOpenAccount(page, used);
  await addOutflow(page, used, coffee, "5.00");

  try {
    await openImportReview(page, account, fixture("statement.pdf"));
    const opening = openingCheckbox(page);

    await test.step("the starting balance is shown and checked, with no replacement note", async () => {
      await expect(opening).toBeVisible();
      await expect(opening).toBeChecked();
      await expect(opening).toHaveAccessibleName(
        "Starting balance: €512.35 on Jun 11, 2026, read in statement.pdf.",
      );
      await expect(main(page).getByText(/It replaces the opening balance/)).toHaveCount(0);
    });

    await test.step("changing accounts resets the choice, warns on a non-zero opening and hides on a used account", async () => {
      await opening.uncheck();
      await expect(opening).not.toBeChecked();

      const receiving = main(page).getByRole("combobox", { name: "Account", exact: true });
      await chooseIn(receiving, prefilled);
      await expect(receiving).toBeFocused();
      await expect(opening).toBeChecked();
      await expect(
        main(page).getByText("It replaces the opening balance of the account, €1,200.00."),
      ).toBeVisible();
      await expectSoundAtEveryWidth(page, "the starting balance");
      await page.setViewportSize({ width: 1440, height: 900 });

      await chooseIn(receiving, used);
      await expect(receiving).toBeFocused();
      await expect(opening).toHaveCount(0);

      await chooseIn(receiving, account);
      await expect(receiving).toBeFocused();
      await expect(opening).toBeChecked();
      await expect(main(page).getByText(/It replaces the opening balance/)).toHaveCount(0);
    });

    await test.step("the files read again from the import page start a new review", async () => {
      await opening.uncheck();
      await main(page).locator("header").getByRole("link", { name: "Back to the import" }).click();
      const form = main(page).locator("form");
      await form.locator('input[type="file"]').setInputFiles(fixture("statement.pdf"));
      await form.getByRole("button", { name: "Continue" }).click();
      await expect(page).toHaveURL(/\/imports\/review$/);
      await expect(opening).toBeChecked();
    });

    await test.step("importing opens the account at the statement balance and lands on the bank balance", async () => {
      await importButton(page).click();
      const result = region(page, "6 movements imported");
      await expect(result.getByRole("status")).toContainText(
        "On Jul 10, 2026, the balances match.",
      );
      await expect(
        result.getByRole("button", { name: "Start from the balance of the bank" }),
      ).toHaveCount(0);

      await openSettled(page, "/accounts");
      const row = page.getByRole("row").filter({ hasText: account });
      await expect(row).toContainText("€512.35");
      await expect(row).toContainText("€1,572.85");
    });
  } finally {
    // Accounts with a non-zero opening balance stay unarchived; the zero-balance one is archived.
    await undoRecentImports(page, account);
    await deleteTransaction(page, coffee);
    await archiveAccount(page, used);
  }
});

test("several files given out of order open the account from the earliest one only", async ({
  page,
}, testInfo) => {
  test.setTimeout(120_000);
  const tag = `${testInfo.workerIndex}-${Date.now()}`;
  const account = `Multi ${tag}`;
  const later = csvFile(`july-${tag}.csv`, [
    "Solde;31/07/2026;1500,00 EUR",
    "Date;Description;Montant",
    `15/07/2026;Bakery ${tag};-72,85`,
  ]);
  const earlier = {
    name: "statement.pdf",
    mimeType: "application/pdf",
    buffer: readFileSync(fixture("statement.pdf")),
  };
  await page.goto("/accounts");
  await addOpenAccount(page, account);

  try {
    await test.step("the review takes the starting balance from the earliest file", async () => {
      await openImportReview(page, account, [later, earlier]);
      const opening = openingCheckbox(page);
      await expect(opening).toBeChecked();
      await expect(opening).toHaveAccessibleName(
        "Starting balance: €512.35 on Jun 11, 2026, read in statement.pdf.",
      );
    });

    await test.step("importing both files records the opening once and reaches the final balance", async () => {
      await importButton(page).click();
      const result = region(page, "7 movements imported");
      await expect(result.getByRole("status")).toContainText(
        "On Jul 31, 2026, the balances match.",
      );
      await expect(
        result.getByRole("button", { name: "Start from the balance of the bank" }),
      ).toHaveCount(0);

      await openSettled(page, "/accounts");
      const row = page.getByRole("row").filter({ hasText: account });
      await expect(row).toContainText("€512.35");
      await expect(row).toContainText("€1,500.00");
    });
  } finally {
    await undoRecentImports(page, account);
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
    const opening = openingCheckbox(page);
    await expect(opening).toBeChecked();
    await opening.focus();
    await page.keyboard.press("Space");
    await expect(opening).not.toBeChecked();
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

test("the two sides of a transfer are linked at the second import", async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  const now = Date.now();
  const tag = `${testInfo.workerIndex}-${now}`;
  const seed = String(now).slice(-8);
  const mainAccount = `Main ${tag}`;
  const savingsAccount = `Savings ${tag}`;
  const category = `General ${tag}`;
  const ref = makeRef(seed, testInfo.workerIndex, 1);
  const mainFile = `main-${tag}.csv`;
  const savingsFile = `savings-${tag}.csv`;
  await openTransferAccounts(page, mainAccount, savingsAccount, category);

  try {
    await test.step("importing Main shows no transfer section", async () => {
      await openImportReview(page, mainAccount, [
        csvFile(mainFile, [
          CSV_HEADER,
          sentTransferLine(TRANSFER_DATE, ref, "200,00"),
          cardLine(TRANSFER_DATE, tag),
        ]),
      ]);
      await expect(region(page, "Transfers between your accounts")).toHaveCount(0);
      await importButton(page).click();
      await expect(region(page, "2 movements imported")).toBeVisible();
    });

    await test.step("reviewing Savings pre-selects the proven transfer and keeps it out of classification", async () => {
      await openImportReview(page, savingsAccount, [
        csvFile(savingsFile, [CSV_HEADER, receivedTransferLine(TRANSFER_DATE, ref, "200,00")]),
      ]);
      const transfers = region(page, "Transfers between your accounts");
      await expect(transfers).toHaveCount(1);
      await expect(transfers).toBeVisible();
      await expect(
        transfers.getByRole("checkbox", {
          name: "Link the transfer found by the bank reference",
        }),
      ).toBeChecked();

      const see = transfers.locator("summary").filter({ hasText: "See the transfers" });
      const disclosure = see.locator("..");
      await expect(disclosure).toHaveJSProperty("open", false);
      await see.click();
      await expect(disclosure).toHaveJSProperty("open", true);

      const transferBox = transfers.getByRole("list").getByRole("checkbox");
      await expect(transferBox).toHaveCount(1);
      await expect(transferBox).toBeChecked();
      await expect(transferBox).toHaveAccessibleName(
        `${TRANSFER_LABEL}, ${TRANSFER_DATE_SHOWN}, +€200.00 From ${mainAccount} to ${savingsAccount}`,
      );

      await expect(region(page, "Classify by merchant").getByText(TRANSFER_LABEL)).toHaveCount(0);

      await openFile(page, savingsFile);
      const fileRow = rowsOf(page, savingsFile)
        .getByRole("listitem")
        .filter({ hasText: TRANSFER_LABEL });
      await expect(fileRow).toContainText(`Transfer with ${mainAccount}`);
      await expect(fileRow.getByRole("button", { name: /^Edit / })).toHaveCount(0);
    });

    await test.step("importing Savings reports one linked transfer", async () => {
      await importButton(page).click();
      await expect(region(page, "1 movement imported")).toContainText(
        "1 transfer linked with another account.",
      );
    });

    await test.step("/transactions displays one transfer from Main to Savings and no €200.00 income", async () => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await openSettled(page, "/transactions");
      const moved = transferRow(page, mainAccount, TRANSFER_LABEL);
      await expect(moved).toHaveCount(1);
      await expect(moved).toContainText(`${mainAccount} to ${savingsAccount}`);
      await expect(moved).toContainText("Transfer");
      await expect(moved.getByRole("img", { name: "Internal transfer" })).toBeVisible();
      await expect(moved.locator("[data-amount]")).toHaveText("€200.00");
      await expect(
        main(page).getByRole("table").getByRole("row").filter({ hasText: savingsAccount }),
      ).toHaveCount(1);
      await expect(
        main(page)
          .getByRole("table")
          .getByRole("row")
          .filter({ hasText: savingsAccount })
          .filter({ hasText: "Income" }),
      ).toHaveCount(0);
    });

    await test.step("undoing Savings restores Main as a €200.00 expense", async () => {
      await undoRecentImports(page, savingsAccount);
      await page.setViewportSize({ width: 1440, height: 900 });
      await openSettled(page, "/transactions");
      const restored = transferRow(page, mainAccount, TRANSFER_LABEL);
      await expect(restored).toHaveCount(1);
      await expect(restored).toContainText("Expense");
      await expect(restored.locator("[data-amount]")).toHaveText(`${MINUS}€200.00`);
    });
  } finally {
    await cleanTransferAccounts(page, mainAccount, savingsAccount, category);
  }
});

test("an unlinked transfer stays two separate movements", async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  const now = Date.now();
  const tag = `${testInfo.workerIndex}-${now}`;
  const seed = String(now).slice(-8);
  const mainAccount = `Main ${tag}`;
  const savingsAccount = `Savings ${tag}`;
  const category = `General ${tag}`;
  const ref = makeRef(seed, testInfo.workerIndex, 2);
  const mainFile = `main-${tag}.csv`;
  const savingsFile = `savings-${tag}.csv`;
  await openTransferAccounts(page, mainAccount, savingsAccount, category);

  try {
    await openImportReview(page, mainAccount, [
      csvFile(mainFile, [
        CSV_HEADER,
        sentTransferLine(TRANSFER_DATE, ref, "200,00"),
        cardLine(TRANSFER_DATE, tag),
      ]),
    ]);
    await importButton(page).click();
    await expect(region(page, "2 movements imported")).toBeVisible();

    await openImportReview(page, savingsAccount, [
      csvFile(savingsFile, [CSV_HEADER, receivedTransferLine(TRANSFER_DATE, ref, "200,00")]),
    ]);
    const transfers = region(page, "Transfers between your accounts");
    const linkAllBox = transfers.getByRole("checkbox", {
      name: "Link the transfer found by the bank reference",
    });
    const groups = region(page, "Classify by merchant");
    await openFile(page, savingsFile);
    const fileRow = rowsOf(page, savingsFile)
      .getByRole("listitem")
      .filter({ hasText: TRANSFER_LABEL });

    await expect(linkAllBox).toBeChecked();
    await linkAllBox.uncheck();
    await expect(groups.getByRole("listitem").filter({ hasText: TRANSFER_LABEL })).toBeVisible();
    await expect(fileRow.getByRole("button", { name: /^Edit / })).toBeVisible();
    await expect(fileRow).not.toContainText(`Transfer with ${mainAccount}`);

    await linkAllBox.check();
    await expect(groups.getByText(TRANSFER_LABEL)).toHaveCount(0);
    await expect(fileRow).toContainText(`Transfer with ${mainAccount}`);
    await expect(fileRow.getByRole("button", { name: /^Edit / })).toHaveCount(0);

    await linkAllBox.uncheck();
    await expect(linkAllBox).not.toBeChecked();
    await importButton(page).click();
    const result = region(page, "1 movement imported");
    await expect(result).toBeVisible();
    await expect(result).not.toContainText("transfer linked");

    await page.setViewportSize({ width: 1440, height: 900 });
    await openSettled(page, "/transactions");
    const expense = transferRow(page, mainAccount, TRANSFER_LABEL);
    await expect(expense).toHaveCount(1);
    await expect(expense).toContainText("Expense");
    await expect(expense.locator("[data-amount]")).toHaveText(`${MINUS}€200.00`);
    await expect(expense.getByRole("img", { name: "Internal transfer" })).toHaveCount(0);

    const income = transferRow(page, savingsAccount, TRANSFER_LABEL);
    await expect(income).toHaveCount(1);
    await expect(income).toContainText("Income");
    await expect(income.locator("[data-amount]")).toHaveText("+€200.00");
    await expect(income.getByRole("img", { name: "Internal transfer" })).toHaveCount(0);
  } finally {
    await cleanTransferAccounts(page, mainAccount, savingsAccount, category);
  }
});

test("an amount being typed keeps its editor when it matches a transfer on the way", async ({
  page,
}, testInfo) => {
  test.setTimeout(120_000);
  const now = Date.now();
  const tag = `${testInfo.workerIndex}-${now}`;
  const mainAccount = `Main ${tag}`;
  const savingsAccount = `Savings ${tag}`;
  const ref = makeRef(String(now).slice(-8), testInfo.workerIndex, 4);
  const savingsFile = `savings-${tag}.csv`;
  await openTransferAccounts(page, mainAccount, savingsAccount);

  try {
    await openImportReview(page, mainAccount, [
      csvFile(`main-${tag}.csv`, [CSV_HEADER, sentTransferLine(TRANSFER_DATE, ref, "30,00")]),
    ]);
    await importButton(page).click();
    await expect(region(page, "1 movement imported")).toBeVisible();

    await openImportReview(page, savingsAccount, [
      csvFile(savingsFile, [CSV_HEADER, receivedTransferLine(TRANSFER_DATE, ref, "45,00")]),
    ]);
    const transfers = region(page, "Transfers between your accounts");
    await expect(importButton(page)).toBeVisible();
    await expect(transfers).toHaveCount(0);
    await openFile(page, savingsFile);
    const row = rowsOf(page, savingsFile).getByRole("listitem");
    await row.getByRole("button", { name: /^Edit / }).click();
    const amount = row.getByRole("textbox", { name: "Amount, row 2" });

    await typeInto(amount, "30");
    await expect(transfers.getByRole("checkbox").first()).toBeChecked();
    await expect(amount).toBeFocused();
    await page.keyboard.type("00");
    await expect(amount).toHaveValue("3000");
    await expect(transfers).toHaveCount(0);

    await typeInto(amount, "30");
    await row.getByRole("button", { name: "Done" }).click();
    await expect(row).toContainText(`Transfer with ${mainAccount}`);
    expect(await page.evaluate(() => document.activeElement === document.body)).toBe(false);
  } finally {
    await cleanTransferAccounts(page, mainAccount, savingsAccount);
  }
});

test("transfers to confirm wait for a choice, and the list holds at a hundred", async ({
  page,
}, testInfo) => {
  test.setTimeout(300_000);
  const now = Date.now();
  const tag = `${testInfo.workerIndex}-${now}`;
  const seed = String(now).slice(-8);
  const mainAccount = `Main ${tag}`;
  const savingsAccount = `Savings ${tag}`;
  const mainFile = `main-${tag}.csv`;
  const savingsFile = `savings-${tag}.csv`;
  const unrefDate = "19/04/2026";
  const unrefLabel = `VIR JEAN EXEMPLE ${tag}`;
  const ambigDate = "20/04/2026";
  const ambigDateShown = "Apr 20, 2026";
  const ambigMainA = `VIR COMPTE A ${tag}`;
  const ambigMainB = `VIR COMPTE B ${tag}`;
  const ambigSavingsLabel = `VIR RETOUR ${tag}`;
  const provenCount = 100;
  const provenPairs = Array.from({ length: provenCount }, (_, index) => ({
    ref: makeRef(seed, testInfo.workerIndex, 3, index),
    amount: frAmount(1001 + index),
  }));

  await page.context().clearCookies({ name: "amounts" });
  await openTransferAccounts(page, mainAccount, savingsAccount);

  try {
    await openImportReview(page, mainAccount, [
      csvFile(mainFile, [
        CSV_HEADER,
        ...provenPairs.map(({ ref, amount }) => sentTransferLine(TRANSFER_DATE, ref, amount)),
        `${unrefDate};${unrefLabel};75,00;`,
        `${ambigDate};${ambigMainA};90,00;`,
        `${ambigDate};${ambigMainB};90,00;`,
        cardLine(TRANSFER_DATE, tag),
      ]),
    ]);
    await importButton(page).click();
    await expect(region(page, "104 movements imported")).toBeVisible();

    await openImportReview(page, savingsAccount, [
      csvFile(savingsFile, [
        CSV_HEADER,
        ...provenPairs.map(({ ref, amount }) => receivedTransferLine(TRANSFER_DATE, ref, amount)),
        `${unrefDate};${unrefLabel};;75,00`,
        `${ambigDate};${ambigSavingsLabel};;90,00`,
      ]),
    ]);

    const transfers = region(page, "Transfers between your accounts");
    const linkAllBox = transfers.getByRole("checkbox", {
      name: "Link the 100 transfers found by the bank reference",
    });
    const see = transfers.locator("summary").filter({ hasText: "See the transfers" });
    const listBoxes = transfers.getByRole("list").getByRole("checkbox");
    const singleConfirm = transfers.getByRole("checkbox", { name: unrefLabel });
    const ambiguousGroup = transfers.getByRole("group", {
      name: `${ambigSavingsLabel}, ${ambigDateShown}, +€90.00`,
    });
    const doNotLink = ambiguousGroup.getByRole("radio", { name: "Do not link" });
    const choiceB = ambiguousGroup.getByRole("radio", {
      name: `${mainAccount}: ${ambigMainB}, ${ambigDateShown}`,
    });

    await test.step("unreferenced transfers wait under To confirm with Do not link selected", async () => {
      await expect(transfers.getByRole("heading", { level: 3, name: "To confirm" })).toBeVisible();
      await expect(singleConfirm).not.toBeChecked();
      await expect(ambiguousGroup.getByRole("radio")).toHaveCount(3);
      await expect(
        ambiguousGroup.getByRole("radio", {
          name: `${mainAccount}: ${ambigMainA}, ${ambigDateShown}`,
        }),
      ).not.toBeChecked();
      await expect(choiceB).not.toBeChecked();
      await expect(doNotLink).toBeChecked();
    });

    await test.step("the select-all checkbox reflects partial selection and restores all with Space", async () => {
      await expect(linkAllBox).toBeChecked();
      await see.click();
      await expect(listBoxes).toHaveCount(provenCount);
      await listBoxes.first().uncheck();
      await expect(linkAllBox).toBeChecked({ indeterminate: true });
      await expect(linkAllBox).toHaveJSProperty("indeterminate", true);
      await linkAllBox.focus();
      await page.keyboard.press("Space");
      await expect(linkAllBox).toBeChecked();
      await expect(linkAllBox).toHaveJSProperty("indeterminate", false);
      await expect(linkAllBox).toBeFocused();
      await expect(listBoxes.first()).toBeChecked();
    });

    await test.step("the transfers to confirm can be chosen by keyboard and checkbox", async () => {
      await doNotLink.focus();
      await page.keyboard.press("ArrowUp");
      await expect(choiceB).toBeChecked();
      await singleConfirm.check();
      await expect(singleConfirm).toBeChecked();
    });

    await test.step("with all hundred transfers open the panel stays sound and hides amounts", async () => {
      expect(await nestedCards(page), "the transfers").toEqual([]);
      expect(await colouredAmounts(page), "the transfers").toEqual([]);
      for (const width of [375, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        expect.soft(await smallTargets(page), `the transfers ${width}: targets`).toEqual([]);
      }
      await expectSoundAtEveryWidth(page, "the transfers");
      await page.setViewportSize({ width: 1440, height: 900 });
      await hideButton(page).click();
      await expectAllAmountsBlurred(page, "the transfers");
      await showButton(page).click();
      await expect(hideButton(page)).toBeVisible();
    });

    await test.step("importing Savings links all 102 transfers", async () => {
      await importButton(page).click();
      await expect(region(page, "102 movements imported")).toContainText(
        "102 transfers linked with your other accounts.",
      );
    });
  } finally {
    await page.context().clearCookies({ name: "amounts" });
    await page.emulateMedia({ colorScheme: "light", reducedMotion: "no-preference" });
    await page.setViewportSize({ width: 1440, height: 900 });
    await cleanTransferAccounts(page, mainAccount, savingsAccount);
  }
});

test("a savings withdrawal takes from the overflow account first and warns when an account has statements", async ({
  page,
}, testInfo) => {
  test.setTimeout(180_000);
  const tag = `${testInfo.workerIndex}-${Date.now()}`;
  const mainAccount = `Main ${tag}`;
  const overflowAccount = `Overflow ${tag}`;
  const savingsAccount = `Savings ${tag}`;
  const firstFile = `withdraw-first-${tag}.csv`;
  const overflowFile = `overflow-${tag}.csv`;
  const secondFile = `withdraw-second-${tag}.csv`;
  const withdrawLabel = `RETRAIT EPARGNE ${tag}`;
  const overflowCreditLabel = `CREDIT DIVERS ${tag}`;
  const secondLabel = `RETRAIT DEUX ${tag}`;

  try {
    await test.step("create checking, Overflow, and Savings pointing to Overflow", async () => {
      await openSettled(page, "/accounts");
      await addOpenAccount(page, mainAccount);
      await addSavingsAccount(page, {
        name: overflowAccount,
        openingBalance: "300",
        depositCeiling: "100000",
      });
      await addSavingsAccount(page, {
        name: savingsAccount,
        openingBalance: "1000",
        depositCeiling: "1000",
        overflowAccount,
      });
    });

    await test.step("classifying a 500 withdrawal as savings splits from Overflow first, then Savings", async () => {
      await openImportReview(page, mainAccount, [
        csvFile(firstFile, [CSV_HEADER, `${TRANSFER_DATE};${withdrawLabel};;500,00`]),
      ]);
      await openFile(page, firstFile);
      const row = rowsOf(page, firstFile).getByRole("listitem");
      await expect(row).toContainText(withdrawLabel);
      await row.getByRole("button", { name: /^Edit / }).click();
      await chooseIn(row.getByRole("combobox", { name: "Type, row 2" }), "Savings");
      await chooseIn(row.getByRole("combobox", { name: "Savings account, row 2" }), savingsAccount);
      await row.getByRole("button", { name: "Done" }).click();
      await expect(row).toContainText(
        `Split: €300.00 from ${overflowAccount}, €200.00 from ${savingsAccount}`,
      );
    });

    await test.step("no double-counting warning appears while neither savings account has imports", async () => {
      await expect(main(page).getByText("has its own statements in Demain")).toHaveCount(0);
    });

    await test.step("importing records two transfers: 300 from Overflow and 200 from Savings", async () => {
      await importButton(page).click();
      await expect(region(page, "1 movement imported")).toBeVisible();

      await page.setViewportSize({ width: 1440, height: 900 });
      await openSettled(page, "/transactions");
      await expect(
        main(page).getByRole("table").getByRole("row").filter({ hasText: withdrawLabel }),
      ).toHaveCount(2);

      const fromOverflow = transferRow(page, overflowAccount, withdrawLabel);
      await expect(fromOverflow).toHaveCount(1);
      await expect(fromOverflow).toContainText(`${overflowAccount} to ${mainAccount}`);
      await expect(fromOverflow).toContainText("Transfer");
      await expect(fromOverflow.locator("[data-amount]")).toHaveText("€300.00");

      const fromSavings = transferRow(page, savingsAccount, withdrawLabel);
      await expect(fromSavings).toHaveCount(1);
      await expect(fromSavings).toContainText(`${savingsAccount} to ${mainAccount}`);
      await expect(fromSavings).toContainText("Transfer");
      await expect(fromSavings.locator("[data-amount]")).toHaveText("€200.00");
    });

    await test.step("importing statements on Overflow raises a non-blocking warning cleared by changing type", async () => {
      await openImportReview(page, overflowAccount, [
        csvFile(overflowFile, [CSV_HEADER, `19/04/2026;${overflowCreditLabel};;150,00`]),
      ]);
      await importButton(page).click();
      await expect(region(page, "1 movement imported")).toBeVisible();

      await openImportReview(page, mainAccount, [
        csvFile(secondFile, [CSV_HEADER, `20/04/2026;${secondLabel};;250,00`]),
      ]);
      await openFile(page, secondFile);
      const row = rowsOf(page, secondFile).getByRole("listitem");
      await expect(row).toContainText(secondLabel);
      await row.getByRole("button", { name: /^Edit / }).click();
      await chooseIn(row.getByRole("combobox", { name: "Type, row 2" }), "Savings");
      await chooseIn(row.getByRole("combobox", { name: "Savings account, row 2" }), savingsAccount);

      await expect(row).toContainText(
        `Split: €150.00 from ${overflowAccount}, €100.00 from ${savingsAccount}`,
      );
      await expect(statementsWarning(page, overflowAccount)).toHaveCount(1);
      await expect(statementsWarning(page, overflowAccount)).toBeVisible();
      await expect(statementsWarning(page, savingsAccount)).toHaveCount(0);
      await expect(importButton(page)).not.toHaveAttribute("aria-disabled", "true");

      await chooseIn(row.getByRole("combobox", { name: "Type, row 2" }), "Income");
      await expect(statementsWarning(page, overflowAccount)).toHaveCount(0);
    });

    await test.step("with the warning displayed, the review is sound at every width and theme", async () => {
      const row = rowsOf(page, secondFile).getByRole("listitem");
      await chooseIn(row.getByRole("combobox", { name: "Type, row 2" }), "Savings");
      await chooseIn(row.getByRole("combobox", { name: "Savings account, row 2" }), savingsAccount);
      await row.getByRole("button", { name: "Done" }).click();
      await expect(statementsWarning(page, overflowAccount)).toHaveCount(1);
      await expect(statementsWarning(page, overflowAccount)).toBeVisible();
      await expectSoundAtEveryWidth(page, "savings statements warning");
    });
  } finally {
    await page.emulateMedia({ colorScheme: "light", reducedMotion: "no-preference" });
    await page.setViewportSize({ width: 1440, height: 900 });
    await undoRecentImports(page, mainAccount);
    await undoRecentImports(page, overflowAccount);
    await resetAndArchiveAccount(page, savingsAccount);
    await resetAndArchiveAccount(page, overflowAccount);
    await openSettled(page, "/accounts");
    if (
      (await page.getByRole("button", { name: `Archive ${mainAccount}`, exact: true }).count()) > 0
    ) {
      await archiveAccount(page, mainAccount);
    }
  }
});

const WRONG_ACCOUNT_REASON =
  "Some files belong to another account: choose what to do with them, just above.";

// Digits are mapped to letters because PDF titles with five or more digits are ignored.
const letterTag = (workerIndex: number) =>
  `${workerIndex}${Date.now()}`.replace(/\d/g, (digit) => String.fromCharCode(97 + Number(digit)));

const pdfFile = (name: string, statement: Parameters<typeof statementPdf>[0]) => ({
  name,
  mimeType: "application/pdf",
  buffer: statementPdf(statement),
});

const mismatchNotice = (page: Page, text: string) =>
  main(page).locator('[aria-live="polite"]').getByText(text, { exact: true });

test("a statement of another account holds the import until switched or confirmed, then remembers its number", async ({
  page,
}, testInfo) => {
  test.setTimeout(120_000);
  const tag = letterTag(testInfo.workerIndex);
  const upperTag = tag.toUpperCase();
  const mainAccount = `Main ${tag}`;
  const savingsAccount = `Livret A ${tag}`;
  const statementNumber = "12345 67890 00044455566 27";
  const savingsFileName = `livret-${tag}.pdf`;
  const unnamedFileName = `unnamed-${tag}.pdf`;
  const shopLabel = `SHOP ${upperTag}`;
  const acmeLabel = `ACME ${upperTag}`;
  const savingsPdf = pdfFile(savingsFileName, {
    title: `LIVRET A ${upperTag} - en euros`,
    number: statementNumber,
    // Keep opening at 0,00 so undoing the imports leaves the accounts archivable.
    opening: { date: "31/05/2026", amount: "0,00" },
    closing: { date: "30/06/2026", amount: "87,50" },
    rows: [
      { date: "13/06/2026", label: shopLabel, debit: "12,50" },
      { date: "14/06/2026", label: acmeLabel, credit: "100,00" },
    ],
  });
  const unnamedPdf = pdfFile(unnamedFileName, {
    title: "RELEVE - en euros",
    number: statementNumber,
    opening: { date: "30/06/2026", amount: "87,50" },
    closing: { date: "31/07/2026", amount: "137,50" },
    rows: [{ date: "15/07/2026", label: `BONUS ${upperTag}`, credit: "50,00" }],
  });
  const otherFileName = `other-${tag}.pdf`;
  const otherPdf = pdfFile(otherFileName, {
    title: "RELEVE - en euros",
    number: "12345 67890 00011122233 10",
    opening: { date: "30/06/2026", amount: "0,00" },
    closing: { date: "31/07/2026", amount: "20,00" },
    rows: [{ date: "16/07/2026", label: `GIFT ${upperTag}`, credit: "20,00" }],
  });
  const warningText = `${savingsFileName} is a statement of ${savingsAccount}, not of ${mainAccount}.`;
  const confirmBox = main(page).getByRole("checkbox", {
    name: `Import into ${mainAccount} anyway`,
    exact: true,
  });
  const receiving = main(page).getByRole("combobox", { name: "Account", exact: true });

  await page.goto("/accounts");
  await addOpenAccount(page, mainAccount);
  await addOpenAccount(page, savingsAccount, "100000");

  try {
    await test.step("the warning holds the import and ignores clicks on the blocked button", async () => {
      await openImportReview(page, mainAccount, savingsPdf);
      const warning = mismatchNotice(page, warningText);
      await expect(warning).toBeVisible();
      const button = importButton(page);
      await expect(button).toHaveAttribute("aria-disabled", "true");
      await expect(main(page).getByText(WRONG_ACCOUNT_REASON)).toBeVisible();
      await expect(button).toHaveAccessibleDescription(
        /Some files belong to another account: choose what to do with them, just above\./,
      );

      // Playwright treats aria-disabled as disabled, so force dispatches the real click event.
      await button.click({ force: true });
      await expect(button).not.toHaveAttribute("aria-busy");
      await expect(page).toHaveURL(/\/imports\/review$/);
      await expect(warning).toBeVisible();
      await expect(region(page, "2 movements imported")).toHaveCount(0);
    });

    await test.step("with the warning visible, the review is sound across widths including 320 px", async () => {
      await expectSoundAtEveryWidth(page, "account mismatch");
      try {
        for (const scheme of ["light", "dark"] as const) {
          await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
          await page.setViewportSize({ width: 320, height: 900 });
          // Not the document: at 320 px the AppShell top bar overflows by under a pixel (home.spec.ts).
          const mainFits = await main(page).evaluate(
            (root) => root.scrollWidth <= root.clientWidth,
          );
          expect
            .soft(mainFits, `account mismatch ${scheme} 320: main horizontal scroll`)
            .toBe(true);
          await expect(async () => {
            expect(await seriousViolations(page), `account mismatch ${scheme} 320`).toEqual([]);
          }).toPass({ timeout: 10_000 });
        }
      } finally {
        await page.emulateMedia({ colorScheme: "light", reducedMotion: "no-preference" });
      }
      await page.setViewportSize({ width: 1440, height: 900 });
    });

    await test.step("switching to the detected account clears the warning and imports the file", async () => {
      await main(page)
        .getByRole("button", { name: `Import into ${savingsAccount}`, exact: true })
        .click();
      await expect(receiving).toHaveText(savingsAccount);
      await expect(receiving).toBeFocused();
      await expect(mismatchNotice(page, warningText)).toHaveCount(0);
      await expect(confirmBox).toHaveCount(0);
      await expect(importButton(page)).not.toHaveAttribute("aria-disabled", "true");

      await importButton(page).click();
      await expect(region(page, "2 movements imported")).toBeVisible();
    });

    await test.step("after undoing, confirming imports the file into the chosen account", async () => {
      await undoRecentImports(page, savingsAccount);
      await openImportReview(page, mainAccount, savingsPdf);
      await expect(mismatchNotice(page, warningText)).toBeVisible();
      await expect(importButton(page)).toHaveAttribute("aria-disabled", "true");

      await confirmBox.check();
      await expect(confirmBox).toBeChecked();
      await expect(importButton(page)).not.toHaveAttribute("aria-disabled", "true");

      await importButton(page).click();
      await expect(region(page, "2 movements imported")).toBeVisible();

      await page.setViewportSize({ width: 1440, height: 900 });
      await openSettled(page, "/transactions");
      for (const label of [shopLabel, acmeLabel]) {
        const row = main(page).getByRole("table").getByRole("row").filter({ hasText: label });
        await expect(row).toHaveCount(1);
        await expect(row).toContainText(mainAccount);
      }
    });

    await test.step("the statement number is remembered even without a recognizable PDF title", async () => {
      await openImportReview(page, savingsAccount, unnamedPdf);
      const rememberedWarning = `${unnamedFileName} is a statement of ${mainAccount}, not of ${savingsAccount}.`;
      await expect(mismatchNotice(page, rememberedWarning)).toBeVisible();
      await expect(importButton(page)).toHaveAttribute("aria-disabled", "true");
      await expect(main(page).getByText(WRONG_ACCOUNT_REASON)).toBeVisible();
    });

    await test.step("a lone file with another number can be left out, then taken back", async () => {
      await openImportReview(page, mainAccount, otherPdf);
      const unknownWarning = `${otherFileName} has an account number that is not the one of ${mainAccount}.`;
      await expect(mismatchNotice(page, unknownWarning)).toBeVisible();
      await main(page).getByRole("button", { name: "Leave this file out", exact: true }).click();
      await expect(
        main(page).getByRole("heading", { level: 2, name: "Nothing to import" }),
      ).toBeFocused();
      await expect(mismatchNotice(page, unknownWarning)).toHaveCount(0);

      await openFile(page, otherFileName);
      await main(page).getByRole("button", { name: "Import this file after all" }).click();
      await expect(mismatchNotice(page, unknownWarning)).toBeVisible();
      await expect(importButton(page)).toHaveAttribute("aria-disabled", "true");
    });
  } finally {
    await page.emulateMedia({ colorScheme: "light", reducedMotion: "no-preference" });
    await page.setViewportSize({ width: 1440, height: 900 });
    await cleanTransferAccounts(page, mainAccount, savingsAccount);
  }
});

test("a mismatched statement beside another file is left out by keyboard and keeps focus", async ({
  page,
}, testInfo) => {
  test.setTimeout(120_000);
  const tag = letterTag(testInfo.workerIndex);
  const upperTag = tag.toUpperCase();
  const mainAccount = `Main ${tag}`;
  const savingsAccount = `Livret A ${tag}`;
  const savingsFileName = `livret-${tag}.pdf`;
  const savingsPdf = pdfFile(savingsFileName, {
    title: `LIVRET A ${upperTag} - en euros`,
    number: "12345 67890 00011122233 10",
    opening: { date: "31/05/2026", amount: "0,00" },
    closing: { date: "30/06/2026", amount: "50,00" },
    rows: [{ date: "13/06/2026", label: `CREDIT ${upperTag}`, credit: "50,00" }],
  });
  const unnumberedCsv = csvFile(`other-${tag}.csv`, [
    CSV_HEADER,
    `16/06/2026;BOUTIQUE ${upperTag} PARIS;15,00;`,
  ]);
  const warningText = `${savingsFileName} is a statement of ${savingsAccount}, not of ${mainAccount}.`;

  await page.goto("/accounts");
  await addOpenAccount(page, mainAccount);
  await addOpenAccount(page, savingsAccount, "100000");

  try {
    await openImportReview(page, mainAccount, [savingsPdf, unnumberedCsv]);
    await expect(mismatchNotice(page, warningText)).toBeVisible();
    await expect(importButton(page)).toHaveAttribute("aria-disabled", "true");
    await expect(
      main(page).getByRole("button", { name: `Import into ${savingsAccount}`, exact: true }),
    ).toHaveCount(0);

    const leaveOut = main(page).getByRole("button", { name: "Leave this file out", exact: true });
    await leaveOut.focus();
    await page.keyboard.press("Enter");

    await expect(mismatchNotice(page, warningText)).toHaveCount(0);
    await expect(importButton(page)).not.toHaveAttribute("aria-disabled", "true");
    await expect(
      main(page).getByRole("heading", { level: 2, name: "1 movement to import" }),
    ).toBeFocused();
    expect(await page.evaluate(() => document.activeElement === document.body)).toBe(false);
  } finally {
    await cleanTransferAccounts(page, mainAccount, savingsAccount);
  }
});

test("confirming the chosen account covers only the files it was asked for", async ({
  page,
}, testInfo) => {
  test.setTimeout(120_000);
  const tag = letterTag(testInfo.workerIndex);
  const mainAccount = `Main ${tag}`;
  const savingsAccount = `Livret A ${tag}`;
  const statement = (month: string) =>
    pdfFile(`${month}-${tag}.pdf`, {
      title: `LIVRET A ${tag.toUpperCase()} - en euros`,
      number: "12345 67890 00044455566 27",
      opening: { date: `01/${month}/2026`, amount: "0,00" },
      closing: { date: `28/${month}/2026`, amount: "30,00" },
      rows: [{ date: `14/${month}/2026`, label: `CREDIT ${month}`, credit: "30,00" }],
    });
  const [may, june] = [statement("05"), statement("06")];
  const confirmBox = main(page).getByRole("checkbox", {
    name: `Import into ${mainAccount} anyway`,
    exact: true,
  });

  await page.goto("/accounts");
  await addOpenAccount(page, mainAccount);
  await addOpenAccount(page, savingsAccount, "100000");

  try {
    await openImportReview(page, mainAccount, [may, june]);
    const bothWarning = `2 files are statements of ${savingsAccount}, not of ${mainAccount}.`;
    await expect(mismatchNotice(page, bothWarning)).toBeVisible();

    await openFile(page, june.name);
    await main(page).getByRole("button", { name: "Leave this file out", exact: true }).click();
    await expect(
      mismatchNotice(
        page,
        `${may.name} is a statement of ${savingsAccount}, not of ${mainAccount}.`,
      ),
    ).toBeVisible();
    await confirmBox.check();
    await expect(importButton(page)).not.toHaveAttribute("aria-disabled", "true");

    await main(page).getByRole("button", { name: "Import this file after all" }).click();
    await expect(mismatchNotice(page, bothWarning)).toBeVisible();
    await expect(confirmBox).not.toBeChecked();
    await expect(importButton(page)).toHaveAttribute("aria-disabled", "true");
  } finally {
    await archiveAccount(page, savingsAccount);
    await archiveAccount(page, mainAccount);
  }
});
