import { expect, test, type Page } from "@playwright/test";

import { addAccount, addCategory, addTransaction, openSettled } from "./forms";
import { expectNoHorizontalScroll, expectSoundAtEveryWidth } from "./layout";
import { OWNER_PASSWORD } from "./owner";

// This spec empties the shared instance: the specs that run after it create their own data.
const ACCOUNT = "Erasure account";
const CATEGORY = "Erasure category";
const LABEL = "Erasure purchase";
// The opening balance, the expense and what is left of the two.
const FIGURES = ["7,319.00", "41.17", "7,277.83"];

const ERASED = [
  "Accounts, transactions, imports and recorded balances",
  "Planned items and simulations",
  "Categories, rules and exchange rates",
  "Settings, back to their defaults (theme and language stay)",
  "The copies of the database kept on this server before an update or a restore",
];

/** The visible `main`: Next.js keeps the pages left behind in the document, hidden. */
const main = (page: Page) => page.getByRole("main").filter({ visible: true });
const capsule = (page: Page) => page.getByRole("navigation", { name: "Main" });

/** Reaches a page by a click, never by a load, and waits for its streamed sections. */
async function visit(page: Page, name: "Home" | "Accounts" | "Transactions" | "Settings") {
  const link =
    name === "Home"
      ? page.getByRole("banner").getByRole("link", { name: "Demain, home" })
      : capsule(page).getByRole("link", { name, exact: true });
  await link.click();
  await expect(link).toHaveAttribute("aria-current", "page");
  await expect(main(page)).toHaveCount(1);
  await expect(main(page).locator('[aria-busy="true"]')).toHaveCount(0);
}

test("all data is erased from Settings and the sign-in is kept", async ({ page }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  const open = page.getByRole("button", { name: "Delete all data", exact: true });
  const dialog = page.getByRole("dialog", { name: "Delete all data?", exact: true });
  const password = dialog.getByLabel("Your current Demain password", { exact: true });
  const confirm = dialog.getByRole("button", { name: "Delete everything", exact: true });
  const cancel = dialog.getByRole("button", { name: "Cancel", exact: true });
  const exportLink = dialog.getByRole("link", { name: "Open Backup and export", exact: true });

  await test.step("there is data, in pages that stay mounted", async () => {
    await openSettled(page, "/accounts");
    await addAccount(page, { name: ACCOUNT, openingDate: "2026-01-05", openingBalance: "7319.00" });
    await addCategory(page, CATEGORY);
    await addTransaction(page, { account: ACCOUNT, label: LABEL, amount: "41.17" });

    await visit(page, "Home");
    await expect(main(page)).toContainText(ACCOUNT);
    await visit(page, "Accounts");
    await expect(main(page)).toContainText(ACCOUNT);
    await visit(page, "Transactions");
    await expect(main(page)).toContainText(LABEL);
    await visit(page, "Settings");
  });

  await test.step("the dialog works from the keyboard and says what is erased", async () => {
    await open.focus();
    await page.keyboard.press("Enter");
    await expect(dialog).toBeVisible();
    await expect(exportLink).toBeFocused();
    await expect(exportLink).toHaveAttribute("href", "/backup");
    await expect(dialog.getByRole("listitem")).toHaveText(ERASED);
    await expect(dialog).toContainText(
      "Demain cannot erase backups and exports downloaded or made elsewhere",
    );

    const stops = [
      exportLink,
      password,
      dialog.getByRole("button", { name: "Show password", exact: true }),
      cancel,
      confirm,
    ];
    for (const [index, stop] of stops.entries()) {
      if (index > 0) await page.keyboard.press("Tab");
      await expect(stop).toBeFocused();
      await expect(stop).not.toHaveCSS("outline-style", "none");
    }

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(open).toBeFocused();
  });

  await test.step("the open dialog is sound at every width, light and dark", async () => {
    await open.click();
    await expect(dialog).toBeVisible();
    await expectSoundAtEveryWidth(page, "delete all data dialog");
    await page.setViewportSize({ width: 375, height: 812 });
    await expectNoHorizontalScroll(page, 375);
    expect(await dialog.evaluate((node) => node.scrollWidth - node.clientWidth)).toBe(0);
    await page.setViewportSize({ width: 1440, height: 900 });
  });

  await test.step("a wrong password erases nothing", async () => {
    await password.fill("not-the-password");
    await confirm.click();
    await expect(password).toHaveAccessibleDescription(/Incorrect password/);
    await expect(password).toBeFocused();
    await expect(dialog).toBeVisible();

    await cancel.click();
    await expect(dialog).toBeHidden();
    await visit(page, "Transactions");
    await expect(main(page)).toContainText(LABEL);
    await visit(page, "Settings");
    await expect(dialog).toBeHidden();
  });

  await test.step("the right password leaves an empty app, still signed in", async () => {
    await open.click();
    await password.fill(OWNER_PASSWORD);
    await confirm.click();
    await expect(page.getByText("All your data is erased.")).toBeVisible();
    await expect(page).toHaveURL("/");

    const pages = [
      ["Accounts", "No account yet. Add your first account."],
      ["Transactions", "Add an account before entering transactions."],
      ["Home", "No account yet: add your first account."],
    ] as const;
    for (const [name, empty] of pages) {
      await visit(page, name);
      await expect(main(page)).toContainText(empty);
      for (const erased of [ACCOUNT, CATEGORY, LABEL, ...FIGURES]) {
        await expect(main(page), `${name}: ${erased}`).not.toContainText(erased, {
          useInnerText: true,
        });
      }
    }

    await visit(page, "Settings");
    await expect(open).toBeVisible();
    await expect(dialog).toBeHidden();
  });
});
