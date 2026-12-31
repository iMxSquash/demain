import { expect, test, type Page } from "@playwright/test";

import { addMonths } from "../src/domain/calendar-date";
import { monthOf } from "../src/domain/synthesis";
import {
  addAccount,
  addPlannedExpense,
  addTransaction,
  archiveAccount,
  beforeScripts,
  chooseIn,
  chooseOption,
  deletePlannedItem,
  deleteTransaction,
  setDate,
} from "./forms";
import { expectSoundAtEveryWidth } from "./layout";

/** Longer than the pause that applies a text (`use-page-query.ts`). */
const AFTER_TYPING_MS = 500;

const search = (page: Page) => page.getByRole("search");
const field = (page: Page) => page.getByRole("searchbox");
const status = (page: Page) => search(page).getByRole("status");
const rows = (page: Page) => page.getByRole("main").getByRole("table").getByRole("row");

async function openFilters(page: Page) {
  const button = search(page).getByRole("button", { name: /^Filters/ });
  // Retried: before hydration nothing listens to the click.
  await expect(async () => {
    if ((await button.getAttribute("aria-expanded")) === "false") await button.click();
    await expect(button).toHaveAttribute("aria-expanded", "true", { timeout: 500 });
  }).toPass();
  return button;
}

test("a search forgives a typo and filters the transactions, the queue and the calendar", async ({
  page,
}) => {
  test.setTimeout(240_000);
  const tag = Date.now().toString(36).slice(-5);
  const account = `Search ${tag}`;
  const bakery = `Bakery ${tag}`;
  const refund = `Refund ${tag}`;
  const rent = `Monthly rent ${tag}`;
  await page.emulateMedia({ reducedMotion: "reduce" });

  await page.goto("/accounts");
  await addAccount(page, { name: account, openingDate: "2020-01-01", openingBalance: "0" });
  await addTransaction(page, { account, label: bakery, amount: "4.80" });
  await addTransaction(page, { account, label: refund, amount: "24", kind: "Income" });
  await page.goto("/calendar");
  const today = (await page
    .getByRole("grid")
    .locator('[role="gridcell"][aria-current="date"] a')
    .getAttribute("data-date"))!;
  const month = monthOf(today);
  await addPlannedExpense(page, { name: rent, account, date: today, amount: "7" });

  try {
    await test.step("the transactions follow the text while it is typed, a typo included", async () => {
      await page.goto("/transactions");
      await field(page).pressSequentially(`bakrey ${tag}`);
      await expect(status(page)).toHaveText("No exact result. 1 close result");
      await expect(rows(page).filter({ hasText: bakery })).toBeVisible();
      await expect(rows(page).filter({ hasText: refund })).toHaveCount(0);
      await expect(page).toHaveURL(`/transactions?q=bakrey+${tag}`);
      await expect(field(page)).toBeFocused();

      await field(page).fill(tag);
      await expect(status(page)).toHaveText("2 results");
      await page.reload();
      await expect(field(page)).toHaveValue(tag);
      await expect(status(page)).toHaveText("2 results");
    });

    await test.step("the filters add up, and go with the text at once", async () => {
      const button = await openFilters(page);
      await chooseOption(search(page), "type", "Income");
      await expect(status(page)).toHaveText("1 result");
      await expect(rows(page).filter({ hasText: refund })).toBeVisible();
      await expect(button).toHaveAccessibleName("Filters, 1 active");
      await setDate(search(page), "to", "2020-01-02");
      await expect(status(page)).toHaveText("No results");
      await expect(page).toHaveURL(`/transactions?q=${tag}&type=income&to=2020-01-02`);
      await expect(rows(page)).toHaveCount(0);

      await search(page).getByRole("button", { name: "Clear all" }).click();
      await expect(page).toHaveURL("/transactions");
      await expect(field(page)).toHaveValue("");
      await expect(field(page)).toBeFocused();
      await expect(status(page)).toBeEmpty();
      await expect(rows(page).filter({ hasText: bakery })).toBeVisible();
    });

    await test.step("a text cleared before it was applied does not come back", async () => {
      await field(page).fill(tag);
      await expect(status(page)).toHaveText("2 results");
      await field(page).fill(`${tag} more`);
      await search(page).getByRole("button", { name: "Clear all" }).click();
      await page.waitForTimeout(AFTER_TYPING_MS);
      await expect(page).toHaveURL("/transactions");
      await expect(field(page)).toHaveValue("");
    });

    await test.step("a text typed before the page is interactive is applied", async () => {
      await beforeScripts(page, "/transactions", async () => {
        await field(page).fill(tag);
      });
      await expect(status(page)).toHaveText("2 results");
      await expect(field(page)).toHaveValue(tag);
    });

    await test.step("the search holds at every width, in both themes", async () => {
      await openFilters(page);
      await expectSoundAtEveryWidth(page, "transactions search");
      await page.setViewportSize({ width: 1440, height: 900 });
    });

    await test.step("the queue selects only the rows a search left", async () => {
      await page.goto("/categories");
      const queue = page.getByRole("list", { name: "Transactions waiting for a category" });
      await field(page).fill(tag);
      await expect(queue.getByRole("listitem")).toHaveCount(2);
      await openFilters(page);
      await chooseIn(search(page).getByRole("combobox", { name: "Type" }), "Income");
      await expect(queue.getByRole("listitem")).toHaveCount(1);
      await expect(queue).toContainText(refund);
      await page.getByRole("checkbox", { name: "Select all" }).check();
      await expect(page.getByText("1 transaction selected")).toBeVisible();

      await field(page).fill(`nothing like ${tag}`);
      await expect(status(page)).toHaveText("No results");
      await expect(queue).toBeHidden();
      await expect(page.getByText("Nothing to categorize")).toHaveCount(0);
    });

    await test.step("the calendar shows the entries found, and keeps its balances", async () => {
      await page.goto(`/calendar?month=${month}`);
      const cell = page.getByRole("grid").locator('[role="gridcell"][aria-current="date"]');
      const other = page
        .getByRole("grid")
        .locator('[role="gridcell"][aria-label]:not([aria-current])')
        .first();
      const label = (await cell.getAttribute("aria-label"))!;
      const balance = /end-of-day balance .+?(?=, |$)/.exec(label)![0];
      await field(page).fill(`rnet ${tag}`);
      await expect(status(page)).toHaveText("No exact result. 1 close result");
      await expect.poll(() => cell.getAttribute("aria-label")).toContain(`${balance}, 1 planned`);
      await expect(other).toHaveAccessibleName(/no entry found/);

      // The search follows to the other view and to another month.
      await page.getByRole("link", { name: "Lines", exact: true }).click();
      await expect(page).toHaveURL(
        `/calendar/lines?${new URLSearchParams({ month, account: "checking", q: `rnet ${tag}` })}`,
      );
      await expect(rows(page).filter({ hasText: rent })).toBeVisible();
      await expect(rows(page).filter({ hasText: bakery })).toHaveCount(0);
      await openFilters(page);
      await chooseOption(search(page), "kind", "Real");
      await expect(page.getByText("No line found this month.")).toBeVisible();
      await expect(status(page)).toHaveText("No results");
      await search(page).getByRole("button", { name: "Clear all" }).click();
      await expect(rows(page).filter({ hasText: bakery })).toBeVisible();
    });

    await test.step("a month followed while an account is still on its way keeps both", async () => {
      await page.goto(`/calendar?month=${month}`);
      const next = monthOf(addMonths(`${month}-01`, 1));
      const select = page.getByRole("combobox", { name: "Daily balance" });
      await expect(select.and(page.locator("button"))).toBeVisible();
      let release = () => {};
      const held = new Promise<void>((resolve) => (release = resolve));
      const isCalendar = (url: URL) => url.pathname === "/calendar";
      await page.route(isCalendar, async (route) => {
        await held;
        await route.continue();
      });
      await chooseIn(select, `${account}, EUR`);
      await page.getByRole("link", { name: /^Next month, / }).click();
      release();
      await expect(page).toHaveURL((url) => url.searchParams.get("month") === next);
      await expect(select).toHaveText(`${account}, EUR`);
      await expect(page.getByRole("grid").locator(`a[data-date="${next}-01"]`)).toBeVisible();
      await page.unroute(isCalendar);
    });
  } finally {
    await deletePlannedItem(page, rent);
    await deleteTransaction(page, bakery);
    await deleteTransaction(page, refund);
    await archiveAccount(page, account);
  }
});

test("a text being typed is forgotten with the address it was typed on", async ({ page }) => {
  const mainNav = page.getByRole("navigation", { name: "Main" });
  const account = `Typed ${Date.now().toString(36).slice(-5)}`;
  await page.goto("/accounts");
  await addAccount(page, { name: account, openingDate: "2020-01-01", openingBalance: "0" });
  await addTransaction(page, { account, label: account, amount: "3" });

  try {
    await test.step("Back brings the text of its address, after a letter typed and erased", async () => {
      await page.goto("/transactions?q=first");
      await expect(status(page)).toHaveText("No results");
      await mainNav.getByRole("link", { name: "Transactions" }).click();
      await expect(page).toHaveURL("/transactions");
      await expect(field(page)).toHaveValue("");
      await field(page).pressSequentially("x");
      await page.keyboard.press("Backspace");
      await page.waitForTimeout(AFTER_TYPING_MS);
      await page.goBack();
      await expect(page).toHaveURL("/transactions?q=first");
      await expect(field(page)).toHaveValue("first");
    });

    await test.step("a page left while typing comes back as its address says", async () => {
      await field(page).fill("second");
      await mainNav.getByRole("link", { name: "Accounts" }).click();
      await expect(page.getByRole("heading", { level: 1, name: "Accounts" })).toBeVisible();
      await page.goBack();
      await expect(field(page)).toHaveValue("first");
      await page.waitForTimeout(AFTER_TYPING_MS);
      await expect(page).toHaveURL("/transactions?q=first");
      await expect(field(page)).toHaveValue("first");
    });
  } finally {
    await deleteTransaction(page, account);
    await archiveAccount(page, account);
  }
});

test("a date filter is emptied alone, from the foot of its picker", async ({ page }) => {
  const account = `Dated ${Date.now().toString(36).slice(-5)}`;
  await page.goto("/accounts");
  await addAccount(page, { name: account, openingDate: "2020-01-01", openingBalance: "0" });
  await addTransaction(page, { account, label: account, amount: "3" });

  try {
    await page.goto("/transactions?from=2020-01-01&to=2020-01-31");
    await expect(status(page)).toHaveText("No results");
    await openFilters(page);
    const to = search(page).getByRole("button", { name: "To", exact: true });
    await to.click();
    await page
      .getByRole("dialog", { name: "Choose a date" })
      .getByRole("button", { name: "Clear" })
      .click();
    await expect(page).toHaveURL("/transactions?from=2020-01-01");
    await expect(to).toBeFocused();
    await expect(rows(page).filter({ hasText: account }).first()).toBeVisible();

    // Nothing to empty any more.
    await to.click();
    const picker = page.getByRole("dialog", { name: "Choose a date" });
    await expect(picker.getByRole("button", { name: "Today" })).toBeVisible();
    await expect(picker.getByRole("button", { name: "Clear" })).toHaveCount(0);
  } finally {
    await deleteTransaction(page, account);
    await archiveAccount(page, account);
  }
});

test("the focus goes to the heading when the only transaction found is deleted", async ({
  page,
}) => {
  const tag = Date.now().toString(36).slice(-5);
  const account = `Last ${tag}`;
  await page.goto("/accounts");
  await addAccount(page, { name: account, openingDate: "2020-01-01", openingBalance: "0" });
  await addTransaction(page, { account, label: `Other ${tag}`, amount: "3" });
  await addTransaction(page, { account, label: `Kiosk ${tag}`, amount: "3" });

  try {
    await page.goto(`/transactions?q=kiosk+${tag}`);
    await expect(status(page)).toHaveText("1 result");
    await page.getByRole("button", { name: /^Delete/ }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
    await expect(status(page)).toHaveText("No results");
    await expect(page.getByRole("heading", { name: "All transactions" })).toBeFocused();
  } finally {
    await deleteTransaction(page, `Other ${tag}`);
    await archiveAccount(page, account);
  }
});
