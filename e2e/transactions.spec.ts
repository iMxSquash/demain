import path from "node:path";

import { expect, test, type Page } from "@playwright/test";
import Database from "better-sqlite3";

import { seriousViolations } from "./axe";
import { tokenColor } from "./colors";
import {
  addAccount,
  addPlannedExpense,
  addTransaction,
  addTransfer,
  deletePlannedItem,
  deleteTransaction,
  openSettled,
} from "./forms";
import {
  amountsOutsideMarkers,
  atLeast,
  expectAllAmountsBlurred,
  expectNoHorizontalScroll,
  near,
  requireBox,
} from "./layout";
import { ownerState } from "./owner";

const OPENING_DATE = "2020-01-01";
const WIDTHS = [375, 768, 1024, 1440];
const SCHEMES = ["light", "dark"] as const;
const MINUS = "\u2212";

const table = (page: Page) => page.getByRole("table");
const tableRow = (page: Page, label: string) =>
  table(page).getByRole("row").filter({ hasText: label });
const dayRow = (page: Page, label: string) => page.getByRole("listitem").filter({ hasText: label });

test("the list shows newest first, one row for a transfer and the amounts by their sign", async ({
  page,
}) => {
  test.setTimeout(180_000);
  // Short, so the two account names of a transfer fit the 200 px column on one line.
  const tag = Date.now().toString(36).slice(-5);
  const from = `A${tag}`;
  const to = `B${tag}`;
  const [older, newer, pay, move] = ["Older", "Newer", "Pay", "Move"].map(
    (name) => `${name} ${tag}`,
  );
  const labels = [older!, newer!, pay!, move!];
  let editPath = "";

  await page.goto("/accounts");
  await addAccount(page, { name: from, openingDate: OPENING_DATE, openingBalance: "100" });
  await addAccount(page, { name: to, openingDate: OPENING_DATE, openingBalance: "0" });
  // Entered oldest first, so the order shown cannot come from the order of entry alone.
  await addTransaction(page, { account: from, label: older!, amount: "3.50", when: "Yesterday" });
  await addTransaction(page, { account: from, label: newer!, amount: "3.50" });
  await addTransaction(page, { account: from, label: pay!, amount: "20", kind: "Income" });
  await addTransfer(page, { from, to, label: move!, amount: "5" });

  try {
    await test.step("newest first, a transfer once as 'A to B' with its icon, no sign and no Edit", async () => {
      await page.goto("/transactions");
      await expect(tableRow(page, older!)).toBeVisible();
      const shown = (await table(page).getByRole("rowheader").allTextContents())
        .map((text) => text.trim())
        .filter((text) => text.endsWith(tag));
      expect(shown).toEqual([move, pay, newer, older]);

      const row = tableRow(page, move!);
      await expect(row).toHaveCount(1);
      await expect(row).toContainText(`${from} to ${to}`);
      await expect(row.getByRole("img", { name: "Internal transfer" })).toBeVisible();
      await expect(row.locator("[data-amount]")).toHaveText("€5.00");
      await expect(row.getByRole("link", { name: /^Edit/ })).toHaveCount(0);
      await expect(row.getByRole("button", { name: `Delete transfer ${move}` })).toBeVisible();
      await expect(
        tableRow(page, newer!).getByRole("link", { name: `Edit ${newer}` }),
      ).toBeVisible();
    });

    await test.step("an expense has the minus sign U+2212 in the colour of the text, an income a plus in the positive colour", async () => {
      const expense = tableRow(page, newer!).locator("[data-amount]");
      await expect(expense).toHaveText(`${MINUS}€3.50`);
      const textColor = await tableRow(page, newer!)
        .getByRole("rowheader")
        .evaluate((node) => getComputedStyle(node).color);
      await expect(expense).toHaveCSS("color", textColor);

      const income = tableRow(page, pay!).locator("[data-amount]");
      await expect(income).toHaveText("+€20.00");
      await expect(income).toHaveCSS("color", await tokenColor(page, "--color-positive"));
    });

    await test.step("every amount of the list is inside [data-amount]", async () => {
      const amounts = await amountsOutsideMarkers(page);
      expect(amounts).toEqual([]);
    });

    await test.step("1440: the header row is 40 px high and the rows 56 px", async () => {
      near((await requireBox(table(page).getByRole("columnheader").first())).height, 40, "head");
      for (const label of labels) {
        near((await requireBox(tableRow(page, label))).height, 56, `row ${label}`);
      }
    });

    await test.step("the words 'To categorize' tag an uncategorized row in the table and in the list", async () => {
      await expect(tableRow(page, newer!).getByText("To categorize")).toBeVisible();
      await expect(tableRow(page, move!).getByText("To categorize")).toHaveCount(0);
      await page.setViewportSize({ width: 375, height: 900 });
      await expect(dayRow(page, newer!).getByText("To categorize")).toBeVisible();
      await page.setViewportSize({ width: 1440, height: 900 });
    });

    await test.step("375: rows of 64 px or more, a link to the edit page, a transfer with a 44 px Delete", async () => {
      await page.setViewportSize({ width: 375, height: 900 });
      await expect(page.getByRole("heading", { level: 3, name: /^Today/ })).toBeVisible();
      for (const label of labels) {
        atLeast((await requireBox(dayRow(page, label))).height, 64, `row ${label}`);
      }
      const link = dayRow(page, newer!).getByRole("link");
      await expect(link).toHaveAttribute("href", /^\/transactions\/\d+\/edit$/);
      editPath = (await link.getAttribute("href"))!;
      const transfer = dayRow(page, move!);
      await expect(transfer.getByRole("link")).toHaveCount(0);
      const box = await requireBox(
        transfer.getByRole("button", { name: `Delete transfer ${move}` }),
      );
      atLeast(box.width, 44, "delete width");
      atLeast(box.height, 44, "delete height");
    });

    await test.step("no page scrolls sideways at 375, 768, 1024 and 1440 px, in both themes", async () => {
      for (const scheme of SCHEMES) {
        await page.emulateMedia({ colorScheme: scheme });
        for (const path of ["/transactions", editPath]) {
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
        for (const path of ["/transactions", editPath]) {
          await page.goto(path);
          await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
          for (const width of [375, 1440]) {
            await page.setViewportSize({ width, height: 900 });
            expect(await seriousViolations(page), `${scheme} ${path} ${width}`).toEqual([]);
          }
        }
      }
      await page.emulateMedia({ colorScheme: "light", reducedMotion: "no-preference" });
    });

    await test.step("Hide amounts blurs every amount of the table and of the list", async () => {
      await page.goto("/transactions");
      await page.getByRole("banner").getByRole("button", { name: "Hide amounts" }).click();
      await expect(
        page.getByRole("banner").getByRole("button", { name: "Show amounts" }),
      ).toHaveAttribute("aria-pressed", "true");
      for (const width of [1440, 375]) {
        await page.setViewportSize({ width, height: 900 });
        await expectAllAmountsBlurred(page, `${width}`);
      }
    });
  } finally {
    await page.context().clearCookies({ name: "amounts" });
    for (const label of labels) await deleteTransaction(page, label);
  }
});

const BATCH = 50;
const BULK_ROWS = 120;
// The marker below, and the bulk rows.
const TOTAL_ROWS = BULK_ROWS + 1;

/**
 * Writes rows straight into the database of the run: the form would take minutes. The cached reads
 * of the pages do not see them until a write through the app, which the caller makes.
 */
function insertBulkRows(accountName: string, label: (index: number) => string) {
  const db = new Database(path.join(process.env.DEMAIN_E2E_DATA_DIR!, "demain.db"));
  try {
    const account = db.prepare("SELECT id FROM accounts WHERE name = ?").get(accountName) as {
      id: number;
    };
    const date = new Date().toISOString().slice(0, 10);
    const insert = db.prepare(
      "INSERT INTO transactions (account_id, date, amount, kind, label) VALUES (?, ?, -100, 'expense', ?)",
    );
    db.transaction(() => {
      for (let index = 1; index <= BULK_ROWS; index++) insert.run(account.id, date, label(index));
    })();
  } finally {
    db.close();
  }
}

function deleteBulkRows(prefix: string) {
  const db = new Database(path.join(process.env.DEMAIN_E2E_DATA_DIR!, "demain.db"));
  try {
    db.prepare("DELETE FROM transactions WHERE label LIKE ?").run(`${prefix}%`);
  } finally {
    db.close();
  }
}

/** Scrolls with the wheel, as a reader does, until the list holds `count` rows. */
async function scrollToRows(page: Page, count: number) {
  await page.mouse.move(720, 450);
  await expect
    .poll(
      async () => {
        await page.mouse.wheel(0, 600);
        return page.getByRole("table").getByRole("rowheader").count();
      },
      { timeout: 30_000, intervals: [150] },
    )
    .toBe(count);
}

test("a list of more than 100 transactions loads by batches, survives a failure and a missing script, and keeps its place after a delete", async ({
  page,
  browser,
}) => {
  test.setTimeout(300_000);
  const tag = Date.now().toString(36).slice(-5);
  const account = `L${tag}`;
  const marker = `Marker ${tag}`;
  const prefix = `Bulk ${tag} `;
  const rows = page.getByRole("table").getByRole("rowheader");
  const loaded = (count: number) =>
    page.getByText(`${count} transactions loaded.`, { exact: true });
  const listHeading = page.locator("#list-heading");

  await page.goto("/accounts");
  await addAccount(page, { name: account, openingDate: OPENING_DATE, openingBalance: "1000" });
  insertBulkRows(account, (index) => `${prefix}${index}`);
  // A write through the app, which drops the cached reads that miss the rows above.
  await addTransaction(page, { account, label: marker, amount: "1" });

  try {
    await test.step("50 rows first, opening the add form from the top bar adds none", async () => {
      await page.goto("/transactions");
      await expect(rows).toHaveCount(BATCH);
      await page.getByRole("banner").getByRole("link", { name: "Add transaction" }).click();
      await expect(page.getByRole("dialog", { name: "New transaction" })).toBeVisible();
      await page.waitForLoadState("networkidle");
      await page.keyboard.press("Escape");
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await expect(rows).toHaveCount(BATCH);
    });

    await test.step("near the end 50 more load, the address says 100 and the focus stays", async () => {
      await page.goto("/transactions");
      await expect(rows).toHaveCount(BATCH);
      const focused = page.getByRole("link", { name: `Edit ${marker}` });
      await focused.focus();
      await scrollToRows(page, 2 * BATCH);
      await expect(page).toHaveURL(/\?count=100$/);
      await expect(loaded(BATCH)).toBeAttached();
      await expect(focused).toBeFocused();
    });

    await test.step("a reload keeps the 100 rows and the end of the list says so", async () => {
      await page.reload();
      await expect(rows).toHaveCount(2 * BATCH);
      await scrollToRows(page, TOTAL_ROWS);
      await expect(loaded(TOTAL_ROWS - 2 * BATCH)).toBeAttached();
      await expect(page.getByText("All transactions are loaded.")).toBeVisible();
    });

    await test.step("a failed load shows its error and Retry, tries once, then Retry loads the batch", async () => {
      let attempts = 0;
      const isAction = (url: URL) => url.pathname === "/transactions";
      await page.route(isAction, (route) => {
        const request = route.request();
        if (request.method() === "POST" && "next-action" in request.headers()) {
          attempts++;
          return route.abort();
        }
        return route.continue();
      });
      await page.goto("/transactions");
      await expect(rows).toHaveCount(BATCH);
      await page.mouse.move(720, 450);
      const alert = page.getByRole("alert").filter({ hasText: "could not be loaded" });
      await expect
        .poll(
          async () => {
            await page.mouse.wheel(0, 600);
            return alert.count();
          },
          { intervals: [150] },
        )
        .toBe(1);
      await expect(alert).toHaveText("Error: The next transactions could not be loaded.");
      const retry = page.getByRole("button", { name: "Retry" });
      await expect(retry).toBeVisible();

      // More scrolling must not ask again.
      await page.mouse.wheel(0, 2000);
      await page.waitForLoadState("networkidle");
      expect(attempts).toBe(1);
      await expect(rows).toHaveCount(BATCH);

      await page.unroute(isAction);
      await retry.click();
      await expect(rows).toHaveCount(2 * BATCH);
      await expect(listHeading).toBeFocused();
      await expect(alert).toHaveCount(0);
    });

    await test.step("without JavaScript 50 rows show and Show more leads to 100", async () => {
      const plain = await browser.newContext({
        javaScriptEnabled: false,
        storageState: ownerState(),
        locale: "en-US",
        viewport: { width: 1440, height: 900 },
      });
      try {
        const bare = await plain.newPage();
        await bare.goto("/transactions");
        const bareRows = bare.getByRole("table").getByRole("rowheader");
        await expect(bareRows).toHaveCount(BATCH);
        await bare.getByRole("link", { name: "Show more" }).click();
        await expect(bare).toHaveURL(/\?count=100$/);
        await expect(bareRows).toHaveCount(2 * BATCH);
      } finally {
        await plain.close();
      }
    });

    await test.step("deleting a row far down keeps the place, after Escape cancelled the dialog", async () => {
      await page.goto("/transactions");
      await expect(rows).toHaveCount(BATCH);
      await scrollToRows(page, 2 * BATCH);
      const label = `${prefix}30`;
      const row = tableRow(page, label);
      await row.scrollIntoViewIfNeeded();
      const before = await page.evaluate(() => window.scrollY);
      const remove = row.getByRole("button", { name: `Delete ${label}` });
      await remove.click();
      await expect(page.getByRole("dialog", { name: `Delete ${label}?` })).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(page.getByRole("dialog")).toBeHidden();
      await expect(remove).toBeFocused();

      await remove.click();
      await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
      await expect(page.getByText("Transaction deleted.")).toBeVisible();
      await expect(row).toHaveCount(0);
      await expect(listHeading).toBeFocused();
      const after = await page.evaluate(() => window.scrollY);
      expect(Math.abs(after - before), `scroll ${before} then ${after}`).toBeLessThanOrEqual(80);
    });
  } finally {
    deleteBulkRows(prefix);
    await deleteTransaction(page, marker);
  }
});

test("the edit page works by keyboard: change, link to a planned item, unlink, delete", async ({
  page,
}) => {
  test.setTimeout(180_000);
  const tag = Date.now().toString(36).slice(-5);
  const account = `K${tag}`;
  const label = `Keys ${tag}`;
  const renamed = `Renamed ${tag}`;
  const planned = `Rent ${tag}`;
  let isDeleted = false;
  const toast = (text: string) => page.getByRole("status").getByText(text);

  await page.goto("/accounts");
  await addAccount(page, { name: account, openingDate: OPENING_DATE, openingBalance: "100" });
  await addPlannedExpense(page, {
    name: planned,
    account,
    date: new Date().toISOString().slice(0, 10),
    amount: "12",
  });
  await addTransaction(page, { account, label, amount: "12" });

  try {
    await test.step("opens the edit page from the Edit link, changes the label and saves", async () => {
      await tableRow(page, label)
        .getByRole("link", { name: `Edit ${label}` })
        .focus();
      await page.keyboard.press("Enter");
      await expect(page.getByRole("heading", { level: 1, name: `Edit ${label}` })).toBeVisible();
      await page.getByLabel("Label", { exact: true }).focus();
      await page.keyboard.press("ControlOrMeta+A");
      await page.keyboard.type(renamed);
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(/\/transactions$/);
      await expect(toast("Changes saved.")).toBeVisible();
      await expect(tableRow(page, renamed)).toBeVisible();
    });

    await test.step("links the transaction to the planned occurrence, then unlinks it, the focus on the section heading", async () => {
      await tableRow(page, renamed)
        .getByRole("link", { name: `Edit ${renamed}` })
        .focus();
      await page.keyboard.press("Enter");
      const heading = page.getByRole("heading", { level: 2, name: "Planned item" });
      await expect(heading).toBeVisible();
      await page.getByRole("combobox", { name: "Occurrence to link" }).focus();
      await page.keyboard.press("Tab");
      await expect(page.getByRole("button", { name: "Link", exact: true })).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(toast("Transaction linked to the planned item.")).toBeVisible();
      await expect(
        page.getByText(new RegExp(`^Linked to ${planned}, occurrence of`)),
      ).toBeVisible();
      await expect(heading).toBeFocused();

      await page.getByRole("button", { name: "Unlink" }).focus();
      await page.keyboard.press("Enter");
      await expect(toast("Transaction unlinked from the planned item.")).toBeVisible();
      await expect(page.getByRole("combobox", { name: "Occurrence to link" })).toBeVisible();
      await expect(heading).toBeFocused();
    });

    await test.step("deletes from the edit page: back to the list, no dialog left, the links work", async () => {
      const remove = page.getByRole("button", { name: `Delete ${renamed}` });
      await remove.focus();
      await page.keyboard.press("Enter");
      const dialog = page.getByRole("dialog", { name: `Delete ${renamed}?` });
      await expect(dialog).toBeVisible();
      await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(dialog.getByRole("button", { name: "Delete" })).toBeFocused();
      await page.keyboard.press("Enter");
      isDeleted = true;
      await expect(page).toHaveURL(/\/transactions$/);
      await expect(toast("Transaction deleted.")).toBeVisible();
      await expect(tableRow(page, renamed)).toHaveCount(0);
      await expect(page.locator("dialog[open]")).toHaveCount(0);
      await page.getByRole("link", { name: /^(To categorize|Nothing to categorize)/ }).click();
      await expect(page).toHaveURL(/\/categories$/);
    });
  } finally {
    await deletePlannedItem(page, planned);
    if (!isDeleted) {
      for (const name of [label, renamed]) {
        await openSettled(page, "/transactions");
        if ((await tableRow(page, name).count()) > 0) await deleteTransaction(page, name);
      }
    }
  }
});
