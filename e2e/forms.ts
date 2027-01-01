import path from "node:path";

import { expect, type Locator, type Page, type Route } from "@playwright/test";

import { statementPdf } from "../tests/statement-pdf";

/**
 * Opens a page and waits until its streamed sections have replaced their skeletons. A cleanup that
 * counts what is left must start here: before that, the count is 0 and the rows stay.
 */
export async function openSettled(page: Page, path: string) {
  await page.goto(path);
  await expect(page.getByRole("main").locator('[aria-busy="true"]')).toHaveCount(0);
}

/** Presses Tab from where the focus is until the element has it. */
export async function tabTo(page: Page, target: Locator) {
  await expect(target).toBeVisible();
  for (let presses = 0; presses < 40; presses++) {
    await page.keyboard.press("Tab");
    if (await target.evaluate((node) => node === document.activeElement)) return;
  }
  throw new Error("The control is not reached with Tab");
}

/**
 * The list and the calendar close on any scroll, and a focus may scroll the page: the scroll event
 * comes with a later frame, so it must be over before a key opens the panel.
 */
export const settleScroll = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );

/**
 * Writes a date into the hidden native input of a date picker and says so, as the picker does. Scope
 * it to one form: another input of the same name can be in the page while it streams.
 */
export async function setDate(form: Locator, name: string, value: string) {
  await form.locator(`input[name="${name}"]`).evaluate((input: HTMLInputElement, date: string) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, date);
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  }, value);
}

/**
 * Chooses in the hidden native select, which carries the form value: the list drawn over it moves
 * with the scroll of a long page.
 */
export async function chooseOption(form: Locator, name: string, label: string) {
  await form.locator(`select[name="${name}"]`).selectOption({ label }, { force: true });
}

/** `chooseOption` for a select without a name, such as a cell of a table: reached from its combobox. */
export async function chooseIn(combobox: Locator, label: string) {
  await combobox.locator("..").locator("select").selectOption({ label }, { force: true });
  await expect(combobox).toHaveText(label);
}

/**
 * Opens an add dialog by clicking its button (or pressing Enter with the keyboard), retried in case
 * the first attempt landed before hydration, without opening it twice.
 */
export async function openAddDialog(
  page: Page,
  name: string,
  options?: { byKeyboard?: boolean },
): Promise<Locator> {
  const trigger = page.getByRole("button", { name, exact: true }).first();
  const dialog = page.getByRole("dialog", { name, exact: true });
  await expect(async () => {
    if (!(await dialog.isVisible())) {
      if (options?.byKeyboard) {
        await trigger.focus();
        await page.keyboard.press("Enter");
      } else {
        await trigger.click();
      }
    }
    await expect(dialog).toBeVisible({ timeout: 500 });
  }).toPass();
  await expect(dialog.locator('[aria-busy="true"]')).toHaveCount(0);
  // Wait for the entrance fade and rise to settle so contrast and geometry checks read final pixels.
  const panel = dialog.locator("xpath=./div[1]");
  await expect(panel).toHaveCSS("opacity", "1");
  await expect(panel).toHaveCSS("transform", "none");
  return dialog;
}

interface NewAccount {
  name: string;
  openingDate: string;
  openingBalance?: string;
  /** A ceiling makes it a savings account; without one it is a checking account. */
  depositCeiling?: string;
}

/** Adds an account through the dialog of the accounts page, which must be open. */
export async function addAccount(page: Page, account: NewAccount) {
  const dialog = await openAddDialog(page, "Add an account");
  await dialog.getByLabel("Name", { exact: true }).fill(account.name);
  await setDate(dialog, "openingDate", account.openingDate);
  if (account.openingBalance !== undefined) {
    await dialog.getByLabel("Opening balance", { exact: true }).fill(account.openingBalance);
  }
  if (account.depositCeiling !== undefined) {
    await chooseOption(dialog, "kind", "Savings");
    await dialog.getByLabel(/^Deposit ceiling/).fill(account.depositCeiling);
  }
  await dialog.getByRole("button", { name: "Add account" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText(account.name).first()).toBeVisible();
}

/** An account that statements of any date can fill, and that can be archived once they are undone. */
export const addOpenAccount = (page: Page, name: string, depositCeiling?: string) =>
  addAccount(page, {
    name,
    openingDate: "2020-01-01",
    openingBalance: "0",
    ...(depositCeiling === undefined ? {} : { depositCeiling }),
  });

export async function archiveAccount(page: Page, name: string) {
  await page.goto("/accounts");
  await page.getByRole("button", { name: `Archive ${name}`, exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Archive account" }).click();
  await expect(
    page.getByRole("region", { name: "Archived accounts", exact: true }).getByText(name),
  ).toBeVisible();
}

interface NewTransaction {
  account: string;
  label: string;
  amount: string;
  kind?: "Expense" | "Income";
  when?: "Today" | "Yesterday";
  /** Calendar date ("YYYY-MM-DD"), used instead of `when` when set. */
  date?: string;
}

/** Adds a transaction through the page of the flow, `/transactions/new`, from a wide screen. */
export async function addTransaction(page: Page, transaction: NewTransaction) {
  const { account, label, amount, kind = "Expense", when = "Today", date } = transaction;
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/transactions/new");
  const form = page.getByRole("main");
  if (kind !== "Expense") await form.getByRole("group", { name: "Type" }).getByText(kind).click();
  await form.getByRole("textbox", { name: "Amount" }).fill(amount);
  await form.getByRole("textbox", { name: "What was it?" }).fill(label);
  if (date !== undefined) {
    // Retried: before hydration nothing listens to the date, and "Today" stays chosen.
    const today = form.getByRole("group", { name: "When" }).getByRole("radio", { name: "Today" });
    await expect(async () => {
      await setDate(form, "date", date);
      await expect(today).not.toBeChecked({ timeout: 500 });
    }).toPass();
  } else {
    await form.getByRole("group", { name: "When" }).getByText(when).click();
  }
  await form.getByRole("group", { name: "Account" }).getByText(account).click();
  await form.getByRole("button", { name: new RegExp(`^Add ${kind.toLowerCase()}`) }).click();
  await expect(page.getByText("Transaction recorded.")).toBeVisible();
  await page.goto("/transactions");
  await expect(page.getByRole("row").filter({ hasText: label })).toBeVisible();
}

export const addOutflow = (page: Page, account: string, label: string, amount: string) =>
  addTransaction(page, { account, label, amount });

/** Moves money between two accounts through the same page. */
export async function addTransfer(
  page: Page,
  transfer: { from: string; to: string; label: string; amount: string },
) {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/transactions/new");
  const form = page.getByRole("main");
  await form.getByRole("group", { name: "Type" }).getByText("Move").click();
  await form.getByRole("textbox", { name: "Amount" }).fill(transfer.amount);
  await form.getByRole("textbox", { name: "What was it?" }).fill(transfer.label);
  await form.getByRole("group", { name: "From" }).getByText(transfer.from).click();
  await form
    .getByRole("group", { name: "To, the account that receives" })
    .getByText(transfer.to)
    .click();
  await form.getByRole("button", { name: /^Move/ }).click();
  await expect(page.getByText("Transfer recorded.")).toBeVisible();
  await page.goto("/transactions");
  await expect(page.getByRole("row").filter({ hasText: transfer.label })).toBeVisible();
}

export async function deleteTransaction(page: Page, label: string) {
  // The table, with its Delete buttons, is drawn from a 1088 px page column.
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/transactions");
  const row = page.getByRole("row").filter({ hasText: label });
  await row.getByRole("button", { name: /^Delete/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
  await expect(row).toHaveCount(0);
}

/** Adds a one-off planned expense through the dialog of the planned page. */
export async function addPlannedExpense(
  page: Page,
  item: { name: string; account: string; date: string; amount: string },
) {
  await page.goto("/planned");
  const dialog = await openAddDialog(page, "Add a planned item");
  await dialog.getByRole("textbox", { name: "Name" }).fill(item.name);
  await chooseOption(dialog, "accountId", `${item.account} (EUR)`);
  await chooseOption(dialog, "repetition", "Does not repeat");
  await setDate(dialog, "startDate", item.date);
  await dialog.getByRole("textbox", { name: "Amount", exact: true }).fill(item.amount);
  await dialog.getByRole("button", { name: "Add planned expense" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("rowheader", { name: item.name })).toBeVisible();
}

export async function deletePlannedItem(page: Page, name: string) {
  await page.goto("/planned");
  await page.getByRole("link", { name: `Edit ${name}`, exact: true }).click();
  await page.getByRole("button", { name: `Delete ${name}`, exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete the planned item" }).click();
  await expect(page.getByRole("rowheader", { name })).toHaveCount(0);
}

/** Adds a category through the dialog of the categories page. */
export async function addCategory(page: Page, name: string) {
  await page.goto("/categories");
  const dialog = await openAddDialog(page, "Add a category");
  await dialog.getByLabel("Name", { exact: true }).fill(name);
  await dialog.getByRole("button", { name: "Add category" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("link", { name: `Edit ${name}`, exact: true })).toBeVisible();
}

export async function archiveCategory(page: Page, name: string) {
  await page.goto("/categories");
  await page.getByRole("button", { name: `Archive ${name}`, exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Archive category" }).click();
  await expect(page.getByRole("link", { name: `Edit ${name}`, exact: true })).toHaveCount(0);
}

/** Replaces the text of a field with the keyboard. */
export async function typeInto(field: Locator, text: string) {
  await expect(field).toBeVisible();
  await field.focus();
  await field.page().keyboard.press("ControlOrMeta+A");
  await field.page().keyboard.type(text);
}

/** Creates a scenario from `/simulations` and gives its id. */
export async function createScenario(page: Page, name: string): Promise<string> {
  await page.goto("/simulations");
  const dialog = await openAddDialog(page, "New scenario");
  await dialog.getByLabel("Name of the new scenario").fill(name);
  await dialog.getByRole("button", { name: "Create scenario" }).click();
  await expect(page).toHaveURL(/\/simulations\/\d+$/);
  await expect(dialog).toBeHidden();
  const match = /\/simulations\/(\d+)$/.exec(page.url());
  expect(match?.[1]).toBeTruthy();
  return match![1]!;
}

/** Adds a one-off purchase to a scenario, whose page is `scenarioPath`. */
export async function addOneOffPurchase(
  page: Page,
  scenarioPath: string,
  purchase: { label: string; account: string; date: string; amount: string },
) {
  await openSettled(page, `${scenarioPath}/modifications/new?type=one_off_purchase`);
  const form = page.getByRole("main").locator("form");
  await form.getByRole("textbox", { name: "Label", exact: true }).fill(purchase.label);
  await chooseOption(form, "accountId", purchase.account);
  await setDate(form, "date", purchase.date);
  await form.getByRole("textbox", { name: "Amount", exact: true }).fill(purchase.amount);
  await form.getByRole("button", { name: "Add one-off purchase", exact: true }).click();
  await expect(page).toHaveURL(scenarioPath);
  await expect(page.getByRole("region", { name: "Modifications", exact: true })).toContainText(
    purchase.label,
  );
}

export async function deleteScenarioIfPresent(page: Page, name: string) {
  await openSettled(page, "/simulations");
  const button = page.getByRole("region", { name: "Scenarios", exact: true }).getByRole("button", {
    name: `Delete ${name}`,
    exact: true,
  });
  if ((await button.count()) === 0) return;
  await button.click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete", exact: true }).click();
  await expect(button).toHaveCount(0);
}

export async function deleteRuleIfPresent(page: Page, label: string) {
  await openSettled(page, "/rules");
  const remove = page.getByRole("button", { name: `Delete Label equals "${label}"` });
  if ((await remove.count()) === 0) return;
  await remove.click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete rule" }).click();
  await expect(remove).toHaveCount(0);
}

/** A file of `tests/fixtures`. */
export const fixture = (name: string) => path.join(process.cwd(), "tests/fixtures", name);

/** An uploaded CSV file written by the spec itself. */
export const csvFile = (name: string, lines: string[]) => ({
  name,
  mimeType: "text/csv",
  buffer: Buffer.from(lines.join("\n")),
});

export const TRANSFER_LABEL = "M. JEAN EXEMPLE";

export const makeRef = (seed: string, workerIndex: number, group: number, index = 0) =>
  `${group}${workerIndex % 10}${seed}${String(index).padStart(3, "0")}`;

// Digits are mapped to letters because PDF titles with five or more digits are ignored.
export const letterTag = (workerIndex: number) =>
  `${workerIndex}${Date.now()}`.replace(/\d/g, (digit) => String.fromCharCode(97 + Number(digit)));

export const pdfFile = (name: string, statement: Parameters<typeof statementPdf>[0]) => ({
  name,
  mimeType: "application/pdf",
  buffer: statementPdf(statement),
});

/** Chooses the account and the files on the import page, then waits for their review. */
export async function openImportReview(
  page: Page,
  account: string,
  files: Parameters<Locator["setInputFiles"]>[0],
) {
  await page.goto("/imports");
  const form = page.getByRole("main").locator("form");
  await chooseOption(form, "accountId", account);
  await form.locator('input[type="file"]').setInputFiles(files);
  await form.getByRole("button", { name: "Continue" }).click();
  await expect(page).toHaveURL(/\/imports\/review$/);
}

/** The primary button of a review. */
export const importButton = (page: Page) =>
  page.getByRole("main").getByRole("button", { name: /^Import .*movement/ });

/** The movements of one file of a review. */
export const rowsOf = (page: Page, name: string) =>
  page.getByRole("main").getByRole("list", { name: `Movements of ${name}` });

/** The rows of `/transactions` with an account and a label. */
export const transactionRow = (page: Page, account: string, label: string) =>
  page
    .getByRole("main")
    .getByRole("table")
    .getByRole("row")
    .filter({ hasText: account })
    .filter({ hasText: label });

/** Undoes every recent import of an account, so that it leaves no movement behind. */
export async function undoRecentImports(page: Page, account: string) {
  await openSettled(page, "/imports");
  const rows = page
    .getByRole("region", { name: "Last imports" })
    .getByRole("listitem")
    .filter({ hasText: account });
  for (let left = await rows.count(); left > 0; left--) {
    await rows
      .first()
      .getByRole("button", { name: /^Undo this import/ })
      .click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Remove the movements of this file" })
      .click();
    await expect(rows).toHaveCount(left - 1);
  }
}

/** Unfolds a file of the review: it is already open when one of its rows is to check. */
export async function openFile(page: Page, name: string) {
  const summary = page.getByRole("main").locator("summary").filter({ hasText: name });
  if ((await summary.locator("..").getAttribute("open")) === null) await summary.click();
}

/** Runs `act` on the page as served, before any script file arrives, then lets the scripts come. */
export async function beforeScripts(page: Page, url: string, act: () => Promise<void>) {
  let releaseScripts = () => {};
  const scriptsHeld = new Promise<void>((resolve) => (releaseScripts = resolve));
  const isScript = (url: URL) => url.pathname.endsWith(".js");
  const holdScript = async (route: Route) => {
    await scriptsHeld;
    await route.continue();
  };
  await page.route(isScript, holdScript);
  try {
    await page.goto(url, { waitUntil: "commit" });
    await act();
  } finally {
    releaseScripts();
    // Waits for the held requests, so none is continued after its route is gone.
    await page.waitForLoadState();
    await page.unroute(isScript, holdScript);
  }
}
