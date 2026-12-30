import { readFileSync } from "node:fs";
import path from "node:path";

import { expect, test, type Locator, type Page } from "@playwright/test";

import { seriousViolations } from "./axe";
import {
  addAccount,
  archiveAccount,
  beforeScripts,
  chooseIn,
  chooseOption,
  csvFile,
  letterTag,
  makeRef,
  openAddDialog,
  openFile,
  openSettled,
  pdfFile,
  setDate,
  TRANSFER_LABEL,
  undoRecentImports,
} from "./forms";
import { expectNoHorizontalScroll, expectSoundAtEveryWidth, smallTargets } from "./layout";

const fixture = (name: string) => path.join(process.cwd(), "tests/fixtures", name);
const pdfFixture = (name: string) => ({
  name,
  mimeType: "application/pdf",
  buffer: readFileSync(fixture(name)),
});

const MAIN_NUMBER = "12345 67890 00044455566 27";
const SAVINGS_NUMBER = "12345 67890 00011122233 10";
const CSV_HEADER = "Date;Libellé;Débit;Crédit";
const TRANSFER_DATE = "18/04/2026";
const TRANSFER_DATE_SHOWN = "Apr 18, 2026";
const CHECK_WIDTHS = [320, 375, 768, 1280, 1440] as const;

const main = (page: Page) => page.getByRole("main").filter({ visible: true });
const region = (page: Page, name: string) => main(page).getByRole("region", { name });
const importButton = (page: Page) => main(page).getByRole("button", { name: /^Import .*movement/ });
const rowsOf = (page: Page, name: string) =>
  main(page).getByRole("list", { name: `Movements of ${name}` });
const sortSelect = (page: Page, group: string) =>
  main(page)
    .getByRole("combobox", { name: `Account for ${group}`, exact: true })
    .and(page.locator("button"));
const groupRow = (page: Page, group: string) =>
  main(page)
    .getByRole("table")
    .getByRole("row")
    .filter({ has: page.getByRole("rowheader").locator("p").getByText(group, { exact: true }) });
const accountRow = (page: Page, name: string) =>
  region(page, "Active accounts").getByRole("row").filter({ hasText: name });
const transferRow = (page: Page, account: string, label: string) =>
  main(page)
    .getByRole("table")
    .getByRole("row")
    .filter({ hasText: account })
    .filter({ hasText: label });

const addOpenAccount = (page: Page, name: string, depositCeiling?: string) =>
  addAccount(page, {
    name,
    openingDate: "2020-01-01",
    openingBalance: "0",
    ...(depositCeiling === undefined ? {} : { depositCeiling }),
  });

async function archiveAccountIfActive(page: Page, name: string) {
  await openSettled(page, "/accounts");
  const button = page.getByRole("button", { name: `Archive ${name}`, exact: true });
  if ((await button.count()) > 0) await archiveAccount(page, name);
}

async function cleanAccounts(page: Page, names: readonly string[]) {
  for (const name of names) {
    await undoRecentImports(page, name);
  }
  for (const name of names) {
    await archiveAccountIfActive(page, name);
  }
}

async function dropFiles(
  page: Page,
  files: Parameters<Locator["setInputFiles"]>[0],
  expectedUrl: RegExp,
) {
  await openSettled(page, "/imports");
  const form = main(page).locator("form");
  const accountSelect = form.getByRole("combobox", { name: "Account", exact: true });
  // On a shared instance with a lone active account, /imports preselects it instead of detecting.
  if ((await accountSelect.textContent())?.trim() !== "Detect from the files") {
    await chooseOption(form, "accountId", "Detect from the files");
  }
  await expect(accountSelect).toHaveText("Detect from the files");
  await form.locator('input[type="file"]').setInputFiles(files);
  await form.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page).toHaveURL(expectedUrl);
}

async function expectNotBodyFocused(page: Page, step: string) {
  expect(
    await page.evaluate(() => document.activeElement === document.body),
    `${step}: focus fell on body`,
  ).toBe(false);
}

async function tabUntilFocused(page: Page, target: Locator, step: string) {
  for (let count = 0; count < 20; count += 1) {
    if (await target.evaluate((node) => node === document.activeElement)) return;
    await page.keyboard.press("Tab");
    await expectNotBodyFocused(page, `${step} (tab ${count + 1})`);
  }
  await expect(target).toBeFocused();
}

const mainStatement = (
  name: string,
  upperTag: string,
  opening: { date: string; amount: string },
  closing: { date: string; amount: string },
  rows: readonly { date: string; label: string; debit?: string; credit?: string }[],
) =>
  pdfFile(name, {
    title: `MAIN ${upperTag} - en euros`,
    number: MAIN_NUMBER,
    opening,
    closing,
    rows,
  });

const savingsStatement = (
  name: string,
  upperTag: string,
  opening: { date: string; amount: string },
  closing: { date: string; amount: string },
  rows: readonly { date: string; label: string; debit?: string; credit?: string }[],
) =>
  pdfFile(name, {
    title: `LIVRET A ${upperTag} - en euros`,
    number: SAVINGS_NUMBER,
    opening,
    closing,
    rows,
  });

test("mixed files of two accounts and an unreadable PDF are grouped with the right accounts", async ({
  page,
}, testInfo) => {
  test.setTimeout(120_000);
  const tag = letterTag(testInfo.workerIndex);
  const upperTag = tag.toUpperCase();
  const mainAccount = `Main ${tag}`;
  const savingsAccount = `Livret A ${tag}`;
  const mainGroup = `MAIN ${upperTag}`;
  const savingsGroup = `LIVRET A ${upperTag}`;
  const mainMay = `main-may-${tag}.pdf`;
  const mainJune = `main-june-${tag}.pdf`;
  const mainCsv = `main-extra-${tag}.csv`;
  const savingsPdf = `livret-${tag}.pdf`;

  await openSettled(page, "/accounts");
  await addOpenAccount(page, mainAccount);
  await addOpenAccount(page, savingsAccount, "100000");

  try {
    await test.step("dropping PDFs, a numbered CSV and an unreadable PDF opens /imports/sort", async () => {
      await dropFiles(
        page,
        [
          mainStatement(
            mainMay,
            upperTag,
            { date: "01/05/2026", amount: "0,00" },
            { date: "31/05/2026", amount: "30,00" },
            [{ date: "15/05/2026", label: `CREDIT MAI ${upperTag}`, credit: "30,00" }],
          ),
          savingsStatement(
            savingsPdf,
            upperTag,
            { date: "01/06/2026", amount: "0,00" },
            { date: "30/06/2026", amount: "100,00" },
            [{ date: "14/06/2026", label: `DEPOT ${upperTag}`, credit: "100,00" }],
          ),
          csvFile(mainCsv, [
            `Compte;${MAIN_NUMBER};;`,
            CSV_HEADER,
            `15/06/2026;BOUTIQUE ${upperTag} PARIS;10,00;`,
          ]),
          pdfFixture("fee-summary.pdf"),
          mainStatement(
            mainJune,
            upperTag,
            { date: "01/06/2026", amount: "30,00" },
            { date: "30/06/2026", amount: "80,00" },
            [{ date: "16/06/2026", label: `CREDIT JUIN ${upperTag}`, credit: "50,00" }],
          ),
        ],
        /\/imports\/sort$/,
      );
      await expect(
        main(page).getByRole("heading", { level: 1, name: "Sort the files" }),
      ).toBeFocused();
    });

    await test.step("the two PDFs and the numbered CSV join Main, and Livret A is its own group", async () => {
      await expect(main(page).getByRole("table").locator("tbody tr")).toHaveCount(2);

      const mainRow = groupRow(page, mainGroup);
      await expect(mainRow).toBeVisible();
      await expect(sortSelect(page, mainGroup)).toHaveText(mainAccount);
      const mainFiles = mainRow.locator("summary").filter({ hasText: "3 files" });
      await mainFiles.click();
      for (const fileName of [mainMay, mainCsv, mainJune]) {
        await expect(mainRow).toContainText(fileName);
      }

      const savingsRow = groupRow(page, savingsGroup);
      await expect(savingsRow).toBeVisible();
      await expect(sortSelect(page, savingsGroup)).toHaveText(savingsAccount);
      await savingsRow.locator("summary").filter({ hasText: "1 file" }).click();
      await expect(savingsRow).toContainText(savingsPdf);
    });

    await test.step("the unreadable PDF is listed separately and the primary action is ready", async () => {
      const unreadableNotice = main(page).getByText("1 file cannot be read and is left out.");
      await expect(unreadableNotice).toBeVisible();
      const unreadableList = unreadableNotice.locator("../..");
      await unreadableList.locator("summary").filter({ hasText: "1 file" }).click();
      await expect(unreadableList).toContainText("fee-summary.pdf:");
      await expect(unreadableList).toContainText("This PDF holds no table of movements");

      const startButton = main(page).getByRole("button", {
        name: `Check ${mainAccount} (1 of 2)`,
        exact: true,
      });
      await expect(startButton).toBeVisible();
      await expect(startButton).not.toHaveAttribute("aria-disabled", "true");
    });
  } finally {
    await cleanAccounts(page, [savingsAccount, mainAccount]);
  }
});

test("reviewing both accounts in sequence links the transfer and leaves the statement balances", async ({
  page,
}, testInfo) => {
  test.setTimeout(120_000);
  const now = Date.now();
  const tag = letterTag(testInfo.workerIndex);
  const upperTag = tag.toUpperCase();
  const ref = makeRef(String(now).slice(-8), testInfo.workerIndex, 7);
  const mainAccount = `Main ${tag}`;
  const savingsAccount = `Livret A ${tag}`;
  const mainFile = `main-${tag}.pdf`;
  const savingsFile = `livret-${tag}.pdf`;

  const mainPdf = mainStatement(
    mainFile,
    upperTag,
    { date: "01/04/2026", amount: "0,00" },
    { date: "30/04/2026", amount: "300,00" },
    [
      { date: "15/04/2026", label: `SALAIRE ${upperTag}`, credit: "500,00" },
      {
        date: TRANSFER_DATE,
        label: `VIR EMIS POUR: ${TRANSFER_LABEL} REF: ${ref}`,
        debit: "200,00",
      },
    ],
  );
  const savingsPdf = savingsStatement(
    savingsFile,
    upperTag,
    { date: "01/04/2026", amount: "0,00" },
    { date: "30/04/2026", amount: "200,00" },
    [
      {
        date: TRANSFER_DATE,
        label: `VIR RECU ${ref} DE: ${TRANSFER_LABEL} MOTIF: EPARGNE`,
        credit: "200,00",
      },
    ],
  );

  await openSettled(page, "/accounts");
  await addOpenAccount(page, mainAccount);
  await addOpenAccount(page, savingsAccount, "100000");

  try {
    await test.step("step 1 reviews and imports Main with progress and no transfer section", async () => {
      await dropFiles(page, [mainPdf, savingsPdf], /\/imports\/sort$/);
      await main(page)
        .getByRole("button", { name: `Check ${mainAccount} (1 of 2)`, exact: true })
        .click();
      await expect(page).toHaveURL(/\/imports\/review$/);
      await expect(
        main(page).getByRole("heading", { level: 1, name: "Check and import" }),
      ).toBeFocused();
      await expect(main(page).getByText(`Account 1 of 2: ${mainAccount}`)).toBeVisible();
      await expect(region(page, "Transfers between your accounts")).toHaveCount(0);
      await expect(
        main(page).getByText(
          "Cancelling also drops the next accounts. What is already imported stays.",
        ),
      ).toBeVisible();

      await importButton(page).click();
      const result = region(page, "2 movements imported");
      await expect(result).toBeVisible();
      await expect(
        result.getByRole("button", { name: `Continue with ${savingsAccount} (2 of 2)` }),
      ).toBeVisible();
      await expect(result.getByRole("button", { name: "Import other files" })).toHaveCount(0);
    });

    await test.step("step 2 pre-selects the proven transfer from Main to Livret A", async () => {
      await main(page)
        .getByRole("button", { name: `Continue with ${savingsAccount} (2 of 2)` })
        .click();
      await expect(
        main(page).getByRole("heading", { level: 1, name: "Check and import" }),
      ).toBeFocused();
      await expect(main(page).getByText(`Account 2 of 2: ${savingsAccount}`)).toBeVisible();

      const transfers = region(page, "Transfers between your accounts");
      await expect(transfers).toHaveCount(1);
      await expect(transfers).toBeVisible();
      await expect(
        transfers.getByRole("checkbox", {
          name: "Link the transfer found by the bank reference",
        }),
      ).toBeChecked();

      const see = transfers.locator("summary").filter({ hasText: "See the transfers" });
      await see.click();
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

    await test.step("importing Livret A links the transfer and shows Import other files again", async () => {
      await importButton(page).click();
      const result = region(page, "1 movement imported");
      await expect(result).toContainText("1 transfer linked with another account.");
      await expect(result.getByRole("button", { name: "Import other files" })).toBeVisible();
      await expect(result.getByRole("button", { name: /^Continue with / })).toHaveCount(0);
    });

    await test.step("transactions show one linked transfer and accounts show both statement balances", async () => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await openSettled(page, "/transactions");
      const moved = transferRow(page, mainAccount, TRANSFER_LABEL);
      await expect(moved).toHaveCount(1);
      await expect(moved).toContainText(`${mainAccount} to ${savingsAccount}`);
      await expect(moved).toContainText("Transfer");
      await expect(moved.getByRole("img", { name: "Internal transfer" })).toBeVisible();
      await expect(moved.locator("[data-amount]")).toHaveText("€200.00");
      await expect(
        main(page)
          .getByRole("table")
          .getByRole("row")
          .filter({ hasText: savingsAccount })
          .filter({ hasText: "Income" }),
      ).toHaveCount(0);

      await openSettled(page, "/accounts");
      await expect(accountRow(page, mainAccount).locator('td[data-cell="figure"]')).toHaveText(
        "€300.00",
      );
      await expect(accountRow(page, savingsAccount).locator('td[data-cell="figure"]')).toHaveText(
        "€200.00",
      );
    });
  } finally {
    await cleanAccounts(page, [savingsAccount, mainAccount]);
  }
});

test("re-dropping imported files reports already imported for both accounts and advances", async ({
  page,
}, testInfo) => {
  test.setTimeout(120_000);
  const tag = letterTag(testInfo.workerIndex);
  const upperTag = tag.toUpperCase();
  const mainAccount = `Main ${tag}`;
  const savingsAccount = `Livret A ${tag}`;
  const mainPdf = mainStatement(
    `main-${tag}.pdf`,
    upperTag,
    { date: "01/05/2026", amount: "0,00" },
    { date: "31/05/2026", amount: "50,00" },
    [{ date: "14/05/2026", label: `CREDIT MAIN ${upperTag}`, credit: "50,00" }],
  );
  const savingsPdf = savingsStatement(
    `livret-${tag}.pdf`,
    upperTag,
    { date: "01/05/2026", amount: "0,00" },
    { date: "31/05/2026", amount: "75,00" },
    [{ date: "15/05/2026", label: `CREDIT LIVRET ${upperTag}`, credit: "75,00" }],
  );

  await openSettled(page, "/accounts");
  await addOpenAccount(page, mainAccount);
  await addOpenAccount(page, savingsAccount, "100000");

  try {
    await test.step("import both files once through /imports/sort", async () => {
      await dropFiles(page, [mainPdf, savingsPdf], /\/imports\/sort$/);
      await main(page)
        .getByRole("button", { name: `Check ${mainAccount} (1 of 2)`, exact: true })
        .click();
      await expect(page).toHaveURL(/\/imports\/review$/);
      await importButton(page).click();
      await expect(region(page, "1 movement imported")).toBeVisible();
      await main(page)
        .getByRole("button", { name: `Continue with ${savingsAccount} (2 of 2)` })
        .click();
      await expect(main(page).getByText(`Account 2 of 2: ${savingsAccount}`)).toBeVisible();
      await importButton(page).click();
      const result = region(page, "1 movement imported");
      await expect(result).toBeVisible();
      await result.getByRole("button", { name: "Import other files" }).click();
      await expect(page).toHaveURL(/\/imports$/);
    });

    await test.step("re-dropping reports both accounts as already imported and skips cleanly", async () => {
      await dropFiles(page, [mainPdf, savingsPdf], /\/imports\/sort$/);
      await main(page)
        .getByRole("button", { name: `Check ${mainAccount} (1 of 2)`, exact: true })
        .click();
      await expect(page).toHaveURL(/\/imports\/review$/);
      await expect(main(page).getByText(`Account 1 of 2: ${mainAccount}`)).toBeVisible();
      await expect(region(page, "Everything is already imported")).toBeVisible();

      const skipButton = main(page).getByRole("button", {
        name: `Go to ${savingsAccount} without importing`,
        exact: true,
      });
      await expect(skipButton).toBeVisible();
      await skipButton.click();

      await expect(
        main(page).getByRole("heading", { level: 1, name: "Check and import" }),
      ).toBeFocused();
      await expect(main(page).getByText(`Account 2 of 2: ${savingsAccount}`)).toBeVisible();
      await expect(region(page, "Everything is already imported")).toBeVisible();
      await main(page).getByRole("button", { name: "Back to the import", exact: true }).click();
      await expect(page).toHaveURL(/\/imports$/);
    });
  } finally {
    await cleanAccounts(page, [savingsAccount, mainAccount]);
  }
});

test("skipping groups omits them, skipping all holds the action, and cancelling at step 2 keeps step 1", async ({
  page,
}, testInfo) => {
  test.setTimeout(120_000);
  const tag = letterTag(testInfo.workerIndex);
  const upperTag = tag.toUpperCase();
  const mainAccount = `Main ${tag}`;
  const savingsAccount = `Livret A ${tag}`;
  const mainGroup = `MAIN ${upperTag}`;
  const savingsGroup = `LIVRET A ${upperTag}`;
  const mainLabel = `SALAIRE GARDE ${upperTag}`;
  const savingsLabel = `DEPOT IGNORE ${upperTag}`;
  const mainPdf = mainStatement(
    `main-${tag}.pdf`,
    upperTag,
    { date: "01/05/2026", amount: "0,00" },
    { date: "31/05/2026", amount: "60,00" },
    [{ date: "14/05/2026", label: mainLabel, credit: "60,00" }],
  );
  const savingsPdf = savingsStatement(
    `livret-${tag}.pdf`,
    upperTag,
    { date: "01/05/2026", amount: "0,00" },
    { date: "31/05/2026", amount: "40,00" },
    [{ date: "15/05/2026", label: savingsLabel, credit: "40,00" }],
  );

  await openSettled(page, "/accounts");
  await addOpenAccount(page, mainAccount);
  await addOpenAccount(page, savingsAccount, "100000");

  try {
    await test.step("setting every group to Do not import holds the button with its reason", async () => {
      await dropFiles(page, [mainPdf, savingsPdf], /\/imports\/sort$/);
      await chooseIn(sortSelect(page, mainGroup), "Do not import");
      await chooseIn(sortSelect(page, savingsGroup), "Do not import");

      const reason = 'Every group is on "Do not import": there is nothing to check.';
      // With no step left, the button falls back to the first active account on the instance.
      const startButton = main(page).getByRole("button", { name: /^Check / });
      await expect(main(page).getByText(reason)).toBeVisible();
      await expect(startButton).toHaveAttribute("aria-disabled", "true");
      await expect(startButton).toHaveAccessibleDescription(
        /Every group is on "Do not import": there is nothing to check\./,
      );

      await startButton.click({ force: true });
      await expect(page).toHaveURL(/\/imports\/sort$/);
    });

    await test.step("keeping only Main drops Livret A from the steps", async () => {
      await chooseIn(sortSelect(page, mainGroup), mainAccount);
      const startButton = main(page).getByRole("button", {
        name: `Check ${mainAccount}`,
        exact: true,
      });
      await expect(startButton).not.toHaveAttribute("aria-disabled", "true");
      await startButton.click();

      await expect(page).toHaveURL(/\/imports\/review$/);
      await expect(main(page).getByText(/^Account \d+ of \d+:/)).toHaveCount(0);
      await expect(main(page).getByRole("button", { name: /^Go to / })).toHaveCount(0);
    });

    await test.step("cancelling at step 2 leaves the first account imported and drops the second", async () => {
      await dropFiles(page, [mainPdf, savingsPdf], /\/imports\/sort$/);
      await main(page)
        .getByRole("button", { name: `Check ${mainAccount} (1 of 2)`, exact: true })
        .click();
      await expect(page).toHaveURL(/\/imports\/review$/);
      await expect(main(page).getByText(`Account 1 of 2: ${mainAccount}`)).toBeVisible();

      await importButton(page).click();
      await expect(region(page, "1 movement imported")).toBeVisible();
      await main(page)
        .getByRole("button", { name: `Continue with ${savingsAccount} (2 of 2)` })
        .click();
      await expect(main(page).getByText(`Account 2 of 2: ${savingsAccount}`)).toBeVisible();
      await main(page).getByRole("button", { name: "Cancel", exact: true }).click();
      await expect(page).toHaveURL(/\/imports$/);

      await page.setViewportSize({ width: 1440, height: 900 });
      await openSettled(page, "/transactions");
      await expect(
        main(page).getByRole("table").getByRole("row").filter({ hasText: mainLabel }),
      ).toHaveCount(1);
      await expect(
        main(page).getByRole("table").getByRole("row").filter({ hasText: savingsLabel }),
      ).toHaveCount(0);
    });
  } finally {
    await cleanAccounts(page, [savingsAccount, mainAccount]);
  }
});

test("an account added from /imports/sort is proposed immediately for the matching unknown title", async ({
  page,
}, testInfo) => {
  test.setTimeout(120_000);
  const tag = letterTag(testInfo.workerIndex);
  const upperTag = tag.toUpperCase();
  const mainAccount = `Main ${tag}`;
  const unknownTitle = `Livret Jeune ${tag}`;
  const mainPdf = mainStatement(
    `main-${tag}.pdf`,
    upperTag,
    { date: "01/05/2026", amount: "0,00" },
    { date: "31/05/2026", amount: "20,00" },
    [{ date: "14/05/2026", label: `CREDIT ${upperTag}`, credit: "20,00" }],
  );
  const unknownPdf = pdfFile(`jeune-${tag}.pdf`, {
    title: `${unknownTitle} - en euros`,
    number: SAVINGS_NUMBER,
    opening: { date: "01/05/2026", amount: "0,00" },
    closing: { date: "31/05/2026", amount: "10,00" },
    rows: [{ date: "15/05/2026", label: `DEPOT ${upperTag}`, credit: "10,00" }],
  });

  await openSettled(page, "/accounts");
  await addOpenAccount(page, mainAccount);

  try {
    await test.step("the unknown title starts unchosen and holds the primary button", async () => {
      await dropFiles(page, [mainPdf, unknownPdf], /\/imports\/sort$/);
      await expect(sortSelect(page, unknownTitle)).toHaveText("Choose an account");

      const reason = 'Choose an account or "Do not import" for each group.';
      // Only Main is chosen so far: the label names one step until the second group gets an account.
      const startButton = main(page).getByRole("button", {
        name: `Check ${mainAccount}`,
        exact: true,
      });
      await expect(main(page).getByText(reason)).toBeVisible();
      await expect(startButton).toHaveAttribute("aria-disabled", "true");
      await expect(startButton).toHaveAccessibleDescription(
        /Choose an account or "Do not import" for each group\./,
      );
    });

    await test.step("creating the matching account from the page selects it immediately", async () => {
      const dialog = await openAddDialog(page, "Add an account");
      await dialog.getByLabel("Name", { exact: true }).fill(unknownTitle);
      await chooseOption(dialog, "kind", "Savings");
      await setDate(dialog, "openingDate", "2020-01-01");
      await dialog.getByRole("button", { name: "Add account", exact: true }).click();
      await expect(dialog).toBeHidden();

      await expect(sortSelect(page, unknownTitle)).toHaveText(unknownTitle);
      const startButton = main(page).getByRole("button", {
        name: `Check ${mainAccount} (1 of 2)`,
        exact: true,
      });
      await expect(startButton).not.toHaveAttribute("aria-disabled", "true");
    });
  } finally {
    await cleanAccounts(page, [unknownTitle, mainAccount]);
  }
});

test("single-group and failing submissions stay on /imports or open the review directly", async ({
  page,
}, testInfo) => {
  test.setTimeout(120_000);
  const tag = letterTag(testInfo.workerIndex);
  const upperTag = tag.toUpperCase();
  const mainAccount = `Main ${tag}`;
  const savingsAccount = `Livret A ${tag}`;
  const mainPdf = mainStatement(
    `main-${tag}.pdf`,
    upperTag,
    { date: "01/05/2026", amount: "0,00" },
    { date: "31/05/2026", amount: "25,00" },
    [{ date: "14/05/2026", label: `CREDIT ${upperTag}`, credit: "25,00" }],
  );
  const unnumberedCsv = csvFile(`unnumbered-${tag}.csv`, [
    CSV_HEADER,
    `16/05/2026;BOUTIQUE ${upperTag} PARIS;12,00;`,
  ]);

  await openSettled(page, "/accounts");
  await addOpenAccount(page, mainAccount);
  await addOpenAccount(page, savingsAccount, "100000");

  try {
    await test.step("submitting without files reports that a file is required", async () => {
      await openSettled(page, "/imports");
      const form = main(page).locator("form");
      await expect(form.getByRole("combobox", { name: "Account", exact: true })).toHaveText(
        "Detect from the files",
      );
      await form.getByRole("button", { name: "Continue", exact: true }).click();
      await expect(page).toHaveURL(/\/imports$/);
      await expect(form.getByText("Choose a file to import.")).toBeVisible();
    });

    await test.step("an unreadable file stays on /imports with its reason", async () => {
      await dropFiles(page, [fixture("fee-summary.pdf")], /\/imports$/);
      await expect(main(page).getByText("fee-summary.pdf:")).toBeVisible();
      await expect(main(page).getByText("This PDF holds no table of movements")).toBeVisible();
    });

    await test.step("a file without an account number asks for the account, then opens the review", async () => {
      await dropFiles(page, [unnumberedCsv], /\/imports$/);
      const form = main(page).locator("form");
      const message = form.getByText(
        "This file does not match any of your accounts. Choose the account to import into.",
      );
      await expect(message).toBeVisible();

      await chooseOption(form, "accountId", mainAccount);
      await expect(message).toHaveCount(0);
      await form.getByRole("button", { name: "Continue", exact: true }).click();
      await expect(page).toHaveURL(/\/imports\/review$/);
      await expect(main(page).getByRole("combobox", { name: "Account", exact: true })).toHaveText(
        mainAccount,
      );
      await expect(main(page).getByText(/^Account \d+ of \d+:/)).toHaveCount(0);
    });

    await test.step("an account chosen before the scripts arrive stays chosen", async () => {
      await beforeScripts(page, "/imports", () =>
        chooseOption(main(page).locator("form"), "accountId", savingsAccount),
      );
      const select = main(page).getByRole("combobox", { name: "Account", exact: true });
      await expect(select.and(page.locator("button"))).toHaveText(savingsAccount);
    });

    await test.step("a single file of a known account opens its review straight away", async () => {
      await dropFiles(page, [mainPdf], /\/imports\/review$/);
      await expect(main(page).getByRole("combobox", { name: "Account", exact: true })).toHaveText(
        mainAccount,
      );
      await expect(main(page).getByText(/^Account \d+ of \d+:/)).toHaveCount(0);
    });
  } finally {
    await cleanAccounts(page, [savingsAccount, mainAccount]);
  }
});

test("/imports/sort handles empty visits, accessibility, responsive widths, and keyboard navigation", async ({
  page,
}, testInfo) => {
  test.setTimeout(120_000);
  const tag = letterTag(testInfo.workerIndex);
  const upperTag = tag.toUpperCase();
  const mainAccount = `Main ${tag}`;
  const savingsAccount = `Livret A ${tag}`;
  const mainGroup = `MAIN ${upperTag}`;
  const unknownTitle = `Livret Jeune ${tag}`;
  const mainFileName = `main-${tag}.pdf`;
  const mainPdf = mainStatement(
    mainFileName,
    upperTag,
    { date: "01/05/2026", amount: "0,00" },
    { date: "31/05/2026", amount: "20,00" },
    [{ date: "14/05/2026", label: `CREDIT ${upperTag}`, credit: "20,00" }],
  );
  const unknownPdf = pdfFile(`jeune-${tag}.pdf`, {
    title: `${unknownTitle} - en euros`,
    number: SAVINGS_NUMBER,
    opening: { date: "01/05/2026", amount: "0,00" },
    closing: { date: "31/05/2026", amount: "10,00" },
    rows: [{ date: "15/05/2026", label: `DEPOT ${upperTag}`, credit: "10,00" }],
  });

  await test.step("opening /imports/sort without a drop offers the way back to /imports", async () => {
    await openSettled(page, "/imports/sort");
    const heading = main(page).getByRole("heading", { level: 1, name: "Sort the files" });
    await expect(heading).toBeFocused();
    await expect(heading).toHaveAttribute("tabindex", "-1");
    await expect(
      main(page).getByText("No file to check. Choose the files on the import page."),
    ).toBeVisible();
    const backLink = main(page)
      .getByRole("link", { name: "Back to the import", exact: true })
      .last();
    await expect(backLink).toHaveAttribute("href", "/imports");
    await backLink.click();
    await expect(page).toHaveURL(/\/imports$/);
  });

  await openSettled(page, "/accounts");
  await addOpenAccount(page, mainAccount);
  await addOpenAccount(page, savingsAccount, "100000");

  try {
    await test.step("the whole sorting flow works by keyboard without losing focus to body", async () => {
      await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
      await page.setViewportSize({ width: 1440, height: 900 });
      await dropFiles(
        page,
        [mainPdf, unknownPdf, pdfFixture("fee-summary.pdf")],
        /\/imports\/sort$/,
      );

      const heading = main(page).getByRole("heading", { level: 1, name: "Sort the files" });
      await expect(heading).toBeFocused();
      await expectNotBodyFocused(page, "sort start");

      const firstSummary = groupRow(page, mainGroup)
        .locator("summary")
        .filter({ hasText: "1 file" });
      await tabUntilFocused(page, firstSummary, "open file list");
      await page.keyboard.press("Enter");
      await expect(groupRow(page, mainGroup)).toContainText(mainFileName);
      await expectNotBodyFocused(page, "after opening file list");

      const unknownCombobox = sortSelect(page, unknownTitle);
      await tabUntilFocused(page, unknownCombobox, "unknown group select");
      await page.keyboard.press("ArrowDown");
      await expectNotBodyFocused(page, "after opening select");
      // The first option is the placeholder; step down until the target account is highlighted.
      const listbox = page.getByRole("listbox");
      await expect(listbox).toBeVisible();
      const targetIndex = await listbox
        .getByRole("option")
        .evaluateAll(
          (options, label) => options.findIndex((option) => option.textContent?.trim() === label),
          savingsAccount,
        );
      expect(targetIndex).toBeGreaterThan(0);
      for (let step = 0; step < targetIndex; step += 1) {
        await page.keyboard.press("ArrowDown");
      }
      await page.keyboard.press("Enter");
      await expect(unknownCombobox).toHaveText(savingsAccount);
      await expect(unknownCombobox).toBeFocused();
      await expectNotBodyFocused(page, "after selecting account");

      const startButton = main(page).getByRole("button", {
        name: `Check ${mainAccount} (1 of 2)`,
        exact: true,
      });
      await tabUntilFocused(page, startButton, "start review button");
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(/\/imports\/review$/);
      await expect(
        main(page).getByRole("heading", { level: 1, name: "Check and import" }),
      ).toBeFocused();
      await expectNotBodyFocused(page, "after launching review");
    });

    await test.step("axe, targets, and horizontal scroll pass across widths and both themes", async () => {
      await dropFiles(
        page,
        [mainPdf, unknownPdf, pdfFixture("fee-summary.pdf")],
        /\/imports\/sort$/,
      );
      await expect(
        main(page).getByRole("heading", { level: 1, name: "Sort the files" }),
      ).toBeFocused();
      await expectNotBodyFocused(page, "initial load");

      await page.emulateMedia({ reducedMotion: "reduce" });
      for (const width of CHECK_WIDTHS) {
        await page.setViewportSize({ width, height: 900 });
        if (width === 320) {
          // Not the document: at 320 px the AppShell top bar overflows by 1 px (home.spec.ts).
          const mainFits = await main(page).evaluate(
            (root) => root.scrollWidth <= root.clientWidth,
          );
          expect.soft(mainFits, "file sorting 320: main horizontal scroll").toBe(true);
        } else {
          await expectNoHorizontalScroll(page, width);
        }
        expect.soft(await smallTargets(page), `file sorting ${width}: targets`).toEqual([]);
      }

      await page.setViewportSize({ width: 320, height: 900 });
      for (const scheme of ["light", "dark"] as const) {
        await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
        expect(await seriousViolations(page), `file sorting ${scheme} 320`).toEqual([]);
      }

      // Muted text would fall under 4.5:1 on the hover fill of a table row, in dark.
      await page.setViewportSize({ width: 768, height: 900 });
      await groupRow(page, unknownTitle).hover();
      expect(await seriousViolations(page), "file sorting dark 768, hovered row").toEqual([]);

      await expectSoundAtEveryWidth(page, "file sorting");
    });
  } finally {
    await page.emulateMedia({ colorScheme: "light", reducedMotion: "no-preference" });
    await page.setViewportSize({ width: 1440, height: 900 });
    await cleanAccounts(page, [savingsAccount, mainAccount]);
  }
});
