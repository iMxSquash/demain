import { expect, test, type Locator, type Page } from "@playwright/test";

import { seriousViolations } from "./axe";
import { tokenColor } from "./colors";
import {
  addAccount,
  addCategory,
  addTransaction,
  archiveAccount,
  archiveCategory,
  deleteTransaction,
  openAddDialog,
  openSettled,
  settleScroll,
} from "./forms";
import {
  colouredAmounts,
  expectAllAmountsBlurred,
  expectSoundAtEveryWidth,
  hideButton,
  nestedCards,
  showButton,
} from "./layout";

const RULES_CAPTION = "Categorization rules, in order";
const VOCABULARY_CAPTION = "Words of the vocabulary, their type and where they come from";
const RATES_CAPTION = "Recorded exchange rates, by currency pair then date";
const MINUS = "\u2212";

/** One h1, the sections as cards that do not nest, and the ids the page is known by. */
async function expectPageFrame(page: Page, headings: string[], ids: string[]) {
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  const surface = await tokenColor(page, "--color-surface");
  for (const id of headings) {
    const section = page.locator(`main section[aria-labelledby="${id}"]`);
    await expect(section, id).toHaveAttribute("data-card", "");
    await expect(section, id).toHaveCSS("background-color", surface);
  }
  expect(await nestedCards(page)).toEqual([]);
  for (const id of [...headings, ...ids]) {
    await expect(page.locator(`main [id="${id}"]`), id).toHaveCount(1);
  }
}

/** The HTML as the server sends it, streamed data included, has no inline style. */
async function expectNoInlineStyle(page: Page, path: string, content: string) {
  const html = await (await page.request.get(path)).text();
  // Proof that this is the signed-in page with its data, not a redirect or a skeleton.
  expect(html).toContain(content);
  expect(html.match(/<[^<>]*\sstyle=[^<>]*>/g) ?? [], path).toEqual([]);
}

async function expectScrollingRegion(page: Page, name: string) {
  await page.setViewportSize({ width: 375, height: 900 });
  const region = page.getByRole("region", { name, exact: true });
  await region.focus();
  await expect(region).toBeFocused();
  expect(await region.evaluate((node) => node.scrollWidth > node.clientWidth)).toBe(true);
  await page.setViewportSize({ width: 1440, height: 900 });
}

/** Chooses in a combobox with the keyboard alone, by typing the start of the option. */
async function typeChoice(scope: Page | Locator, id: string, text: string) {
  const page = "page" in scope ? scope.page() : scope;
  const combobox = scope.locator(`#${id}`);
  await expect(combobox).toHaveRole("combobox");
  await combobox.focus();
  await page.keyboard.type(text);
  await page.keyboard.press("Enter");
  await expect(combobox).toContainText(text);
}

async function press(scope: Page | Locator, name: string) {
  const page = "page" in scope ? scope.page() : scope;
  const button = scope.getByRole("button", { name, exact: true });
  await button.focus();
  await page.keyboard.press("Enter");
}

async function expectDialogAxe(page: Page, dialogName: string, label: string) {
  try {
    for (const scheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
      const dialog = await openAddDialog(page, dialogName);
      expect(await seriousViolations(page), `${label} ${scheme}`).toEqual([]);
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
    }
  } finally {
    await page.emulateMedia({ colorScheme: "light", reducedMotion: "no-preference" });
  }
}

async function addRuleByKeyboard(page: Page, value: string, category: string) {
  const dialog = await openAddDialog(page, "Add a rule", { byKeyboard: true });
  await dialog.locator("#value").focus();
  await page.keyboard.type(value);
  await typeChoice(dialog, "categoryId", category);
  await press(dialog, "Add rule");
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("rowheader", { name: `Label contains "${value}"` })).toBeVisible();
}

async function deleteRuleByKeyboard(page: Page, value: string) {
  await press(page, `Delete Label contains "${value}"`);
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(dialog.getByRole("button", { name: "Delete rule" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("rowheader", { name: `Label contains "${value}"` })).toHaveCount(0);
}

test("the rules page is made of cards and works with the keyboard", async ({ page }) => {
  test.setTimeout(120_000);
  const tag = Date.now();
  const category = `Zq ${tag}`;
  const first = `first-${tag}`;
  const second = `second-${tag}`;
  const word = `zqword${tag}`;
  await addCategory(page, category);

  try {
    await openSettled(page, "/rules");
    const conditions = page
      .getByRole("table", { name: RULES_CAPTION })
      .getByRole("rowheader")
      .filter({ hasText: String(tag) });

    await test.step("two rules are created with the keyboard", async () => {
      await addRuleByKeyboard(page, first, category);
      await addRuleByKeyboard(page, second, category);
      await expect(conditions).toHaveText([
        `Label contains "${first}"`,
        `Label contains "${second}"`,
      ]);
    });

    await test.step("one h1, sections in cards, no nested card, ids kept", async () => {
      await expectPageFrame(page, ["list-heading", "vocabulary-heading"], []);
      await expect(page.getByRole("table", { name: RULES_CAPTION })).toBeVisible();
      await expect(page.getByRole("table", { name: VOCABULARY_CAPTION })).toBeVisible();

      const ruleDialog = await openAddDialog(page, "Add a rule");
      for (const id of ["operator", "value", "accountId", "categoryId"]) {
        await expect(ruleDialog.locator(`[id="${id}"]`), id).toHaveCount(1);
      }
      await page.keyboard.press("Escape");
      await expect(ruleDialog).toBeHidden();

      const vocabularyDialog = await openAddDialog(page, "Add or change a word");
      for (const id of ["vocabulary-word", "vocabulary-type"]) {
        await expect(vocabularyDialog.locator(`[id="${id}"]`), id).toHaveCount(1);
      }
      await page.keyboard.press("Escape");
      await expect(vocabularyDialog).toBeHidden();
    });

    await test.step("the server HTML has no inline style", async () => {
      await expectNoInlineStyle(page, "/rules", second);
    });

    await test.step("a rule moves up with the keyboard", async () => {
      await press(page, `Move up Label contains "${second}"`);
      await expect(conditions).toHaveText([
        `Label contains "${second}"`,
        `Label contains "${first}"`,
      ]);
    });

    await test.step("sound at every width, and the rules table scrolls in its region", async () => {
      await expectSoundAtEveryWidth(page, "/rules");
      await expectDialogAxe(page, "Add a rule", "/rules add dialog");
      await expectDialogAxe(page, "Add or change a word", "/rules vocabulary dialog");
      await expectScrollingRegion(page, RULES_CAPTION);
    });

    await test.step("both rules are deleted through the dialog with the keyboard", async () => {
      await deleteRuleByKeyboard(page, first);
      await deleteRuleByKeyboard(page, second);
    });

    const row = page
      .getByRole("table", { name: VOCABULARY_CAPTION })
      .getByRole("row")
      .filter({ has: page.getByRole("rowheader", { name: word, exact: true }) });
    const type = row.getByRole("cell").first();

    await test.step("a word is added to the vocabulary with the keyboard", async () => {
      const dialog = await openAddDialog(page, "Add or change a word", { byKeyboard: true });
      await dialog.locator("#vocabulary-word").focus();
      await page.keyboard.type(word);
      await press(dialog, "Save the word");
      await expect(dialog).toBeHidden();
      await expect(type).toHaveText("Income");
    });

    await test.step("its type is changed with the keyboard", async () => {
      const combobox = page.getByRole("combobox", { name: `Type of the word ${word}` });
      await combobox.focus();
      await settleScroll(page);
      await page.keyboard.type("Exp");
      await page.keyboard.press("Enter");
      await expect(combobox).toHaveText("Expense");
      await press(page, `Change type ${word}`);
      await expect(type).toHaveText("Expense");
    });

    await test.step("it is removed with the keyboard", async () => {
      await press(page, `Remove ${word}`);
      await expect(row).toHaveCount(0);
    });
  } finally {
    await openSettled(page, "/rules");
    for (const value of [first, second]) {
      const name = `Delete Label contains "${value}"`;
      if (await page.getByRole("button", { name, exact: true }).count()) {
        await deleteRuleByKeyboard(page, value);
      }
    }
    const remove = page.getByRole("button", { name: `Remove ${word}`, exact: true });
    if (await remove.count()) {
      await remove.click();
      await expect(remove).toHaveCount(0);
    }
    await archiveCategory(page, category);
  }
});

async function saveReferenceCurrency(page: Page, code: string) {
  await openSettled(page, "/currencies");
  const field = page.locator("#currency");
  await field.fill(code);
  await page.getByRole("button", { name: "Save reference currency" }).click();
  await expect(page.getByText("Reference currency saved.")).toBeVisible();
  await openSettled(page, "/currencies");
  await expect(field).toHaveValue(code);
}

test("the currencies page records a rate, keeps the ECB fetch off and hides amounts", async ({
  page,
}) => {
  test.setTimeout(120_000);
  // An ISO code no other spec records, so the row is found by its pair.
  const pair = "EUR/SEK";
  await openSettled(page, "/currencies");
  const row = page.getByRole("row").filter({ hasText: pair });

  try {
    await test.step("a rate is recorded by hand and its figure is marked as an amount", async () => {
      const dialog = await openAddDialog(page, "Add a rate");
      await dialog.getByLabel("Quote currency", { exact: true }).fill("SEK");
      await dialog.getByLabel("Rate", { exact: true }).fill("11.25");
      await dialog.getByRole("button", { name: "Save rate" }).click();
      await expect(dialog).toBeHidden();
      await expect(row.locator("[data-amount]")).toHaveText("11.25");
    });

    await test.step("one h1, sections in cards, no nested card, ids and caption kept", async () => {
      await openSettled(page, "/currencies");
      await expectPageFrame(
        page,
        ["reference-heading", "list-heading", "ecb-heading"],
        ["currency"],
      );
      await expect(page.getByRole("table", { name: RATES_CAPTION })).toBeVisible();

      const dialog = await openAddDialog(page, "Add a rate");
      for (const id of ["date", "base", "quote", "rate"]) {
        await expect(dialog.locator(`[id="${id}"]`), id).toHaveCount(1);
      }
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
    });

    await test.step("the server HTML has no inline style", async () => {
      await expectNoInlineStyle(page, "/currencies", pair);
    });

    await test.step("the ECB panel says it is off and offers no fetch", async () => {
      const panel = page.getByRole("region", { name: "European Central Bank rates", exact: true });
      await expect(panel).toContainText("ECB fetch is disabled.");
      await expect(panel).toContainText(
        "Disabled by default, so that Demain makes no outbound call. When enabled, the button below sends one request to ecb.europa.eu",
      );
      await expect(panel.getByRole("button", { name: "Enable ECB fetch" })).toBeVisible();
      await expect(page.getByRole("button", { name: "Fetch the ECB rates now" })).toHaveCount(0);
    });

    await test.step("sound at every width, and the rates table scrolls in its region", async () => {
      await expectSoundAtEveryWidth(page, "/currencies");
      await expectDialogAxe(page, "Add a rate", "/currencies add dialog");
      await expectScrollingRegion(page, "Exchange rates, scrollable table");
    });

    await test.step("Hide amounts blurs the rate, then shows it again", async () => {
      await hideButton(page).click();
      try {
        await expect(showButton(page)).toBeVisible();
        await expectAllAmountsBlurred(page, "/currencies");
      } finally {
        await showButton(page).click();
      }
      await expect(row.locator("[data-amount]")).toHaveCSS("filter", "none");
    });

    await test.step("the reference currency changes and goes back to EUR", async () => {
      try {
        await saveReferenceCurrency(page, "USD");
      } finally {
        await saveReferenceCurrency(page, "EUR");
      }
    });

    await test.step("the rate is deleted", async () => {
      await row.getByRole("button", { name: /^Delete/ }).click();
      await page.getByRole("dialog").getByRole("button", { name: "Delete rate" }).click();
      await expect(row).toHaveCount(0);
    });
  } finally {
    await openSettled(page, "/currencies");
    if (await row.count()) {
      await row.getByRole("button", { name: /^Delete/ }).click();
      await page.getByRole("dialog").getByRole("button", { name: "Delete rate" }).click();
      await expect(row).toHaveCount(0);
    }
  }
});

test("the synthesis shows signed, uncoloured figures that can be hidden", async ({ page }) => {
  test.setTimeout(120_000);
  const tag = Date.now();
  const account = `Synthesis ${tag}`;
  const income = `Synthesis in ${tag}`;
  const expense = `Synthesis out ${tag}`;
  // Two months back, so one month only gains and another only loses, whatever other specs left.
  const past = new Date();
  past.setUTCDate(15);
  past.setUTCMonth(past.getUTCMonth() - 2);
  await page.goto("/accounts");
  await addAccount(page, { name: account, openingDate: `${past.getUTCFullYear()}-01-01` });
  const added: string[] = [];

  try {
    await addTransaction(page, { account, label: income, amount: "90000", kind: "Income" });
    added.push(income);
    await addTransaction(page, {
      account,
      label: expense,
      amount: "90000",
      date: past.toISOString().slice(0, 10),
    });
    added.push(expense);
    await openSettled(page, "/synthesis");
    const table = page.getByRole("table", {
      name: "Net, savings, cumulative figures and end-of-month balances, month by month, in EUR unless stated.",
    });

    await test.step("one h1, the section in a card, no nested card, caption kept", async () => {
      await expectPageFrame(page, ["months-heading"], []);
      await expect(table).toBeVisible();
      await expect(table.getByRole("columnheader", { name: account })).toBeVisible();
    });

    await test.step("the server HTML has no inline style", async () => {
      await expectNoInlineStyle(page, "/synthesis", account);
    });

    await test.step("figures are marked, signed with + and U+2212, and never coloured", async () => {
      const figures = table.locator("tbody [data-amount]");
      await expect(figures.filter({ hasText: "+" }).first()).toBeVisible();
      await expect(figures.filter({ hasText: MINUS }).first()).toBeVisible();
      // Read in one call: every account of the other specs adds a column to this table.
      const unmarked = await table
        .locator("tbody td")
        .evaluateAll((cells) =>
          cells
            .map((cell) => [
              cell.textContent,
              [...cell.querySelectorAll("[data-amount]")].map((node) => node.textContent).join(),
            ])
            .filter(([text, amount]) => text !== amount),
        );
      expect(unmarked).toEqual([]);
      expect(await colouredAmounts(page)).toEqual([]);
    });

    await test.step("sound at every width, and the table scrolls in its region", async () => {
      await expectSoundAtEveryWidth(page, "/synthesis");
      await expectScrollingRegion(page, "Monthly synthesis table");
    });

    await test.step("Hide amounts blurs every figure, then shows them again", async () => {
      await hideButton(page).click();
      try {
        await expect(showButton(page)).toBeVisible();
        await expectAllAmountsBlurred(page, "/synthesis");
      } finally {
        await showButton(page).click();
      }
      await expect(table.locator("tbody [data-amount]").first()).toHaveCSS("filter", "none");
    });
  } finally {
    for (const label of added) await deleteTransaction(page, label);
    await archiveAccount(page, account);
  }
});
