import { expect, type Locator, type Page } from "@playwright/test";

/**
 * Writes a date into the hidden native input of a date picker. Scope it to one form: another input
 * of the same name can be in the page while it streams.
 */
export async function setDate(form: Locator, name: string, value: string) {
  await form.locator(`input[name="${name}"]`).evaluate((input: HTMLInputElement, date: string) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, date);
  }, value);
}

/**
 * Chooses in the hidden native select, which carries the form value: the list drawn over it moves
 * with the scroll of a long page.
 */
export async function chooseOption(form: Locator, name: string, label: string) {
  await form.locator(`select[name="${name}"]`).selectOption({ label }, { force: true });
}

interface NewAccount {
  name: string;
  openingDate: string;
  openingBalance?: string;
  /** A ceiling makes it a savings account; without one it is a checking account. */
  depositCeiling?: string;
}

/** Adds an account through the form of the accounts page, which must be open. */
export async function addAccount(page: Page, account: NewAccount) {
  const form = page.getByRole("region", { name: "Add an account" });
  await form.getByLabel("Name", { exact: true }).fill(account.name);
  await setDate(form, "openingDate", account.openingDate);
  if (account.openingBalance !== undefined) {
    await form.getByLabel("Opening balance", { exact: true }).fill(account.openingBalance);
  }
  if (account.depositCeiling !== undefined) {
    await chooseOption(form, "kind", "Savings");
    await form.getByLabel(/^Deposit ceiling/).fill(account.depositCeiling);
  }
  await form.getByRole("button", { name: "Add account" }).click();
  await expect(page.getByText(account.name).first()).toBeVisible();
}

export async function addOutflow(page: Page, account: string, label: string, amount: string) {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/transactions");
  const form = page.getByRole("region", { name: "New transaction" });
  await form.getByRole("textbox", { name: "Amount" }).fill(amount);
  await form.getByRole("textbox", { name: "What was it?" }).fill(label);
  await form.getByRole("group", { name: "Account" }).getByText(account).click();
  await form.getByRole("button", { name: /^Add expense/ }).click();
  await expect(page.getByRole("row").filter({ hasText: label })).toBeVisible();
}

export async function deleteTransaction(page: Page, label: string) {
  await page.goto("/transactions");
  const row = page.getByRole("row").filter({ hasText: label });
  await row.getByRole("button", { name: /^Delete/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
  await expect(row).toHaveCount(0);
}
