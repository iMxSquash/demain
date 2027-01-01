import { expect, test, type Locator, type Page } from "@playwright/test";

import { seriousViolations } from "./axe";
import {
  forgetBankSync,
  forgetBankSyncEverywhere,
  leaveForBank,
  setSession,
  type SharedAccount,
} from "./enable-banking";
import {
  addOpenAccount,
  archiveAccount,
  importButton,
  openImportReview,
  openSettled,
  pdfFile,
  settleScroll,
  tabTo,
  undoRecentImports,
  letterTag,
} from "./forms";
import { expectNoHorizontalScroll, expectSoundAtEveryWidth, requireBox } from "./layout";

// Made up, with valid check digits. Their account numbers end in 2233 and 5566.
const CHECKING: SharedAccount = {
  identification_hash: "e2e-checking",
  uid: "uid-checking",
  product: "Compte de particulier",
  currency: "EUR",
  account_id: { iban: "FR7612345678900001112223310" },
};
const JOINT: SharedAccount = {
  identification_hash: "e2e-joint",
  uid: "uid-joint",
  product: "Compte joint",
  currency: "EUR",
  account_id: { iban: "FR7612345678900004445556627" },
};
const CHECKING_FIELD = "Demain account for Compte de particulier, ending in 2233";
const JOINT_FIELD = "Demain account for Compte joint, ending in 5566";
const IGNORE = "Do not synchronise";
const REQUIRED = `Error: Choose an account, or "${IGNORE}"`;
const TWICE = "Error: This account already receives another one. Choose a different account.";

const main = (page: Page) => page.getByRole("main").filter({ visible: true });
const field = (page: Page, name: string) => main(page).getByRole("combobox", { name, exact: true });
const submit = (page: Page, name: "Start the sync" | "Save") =>
  main(page).getByRole("button", { name, exact: true });

/** Comes back from the bank with a first session: the page of the choice follows. */
async function connect(page: Page, accounts: SharedAccount[]) {
  leaveForBank("accounts-spec");
  setSession("accounts-spec", accounts);
  await page.goto("/bank/callback?code=1&state=accounts-spec");
  await expect(page).toHaveURL(/\/bank\/accounts$/);
  await expect(main(page).locator('[aria-busy="true"]')).toHaveCount(0);
}

/** The list closes on any scroll: the one that brings its combobox into view must be over first. */
async function openList(page: Page, combobox: Locator) {
  await combobox.scrollIntoViewIfNeeded();
  await settleScroll(page);
  await combobox.click();
}

/** Opens the list and clicks an option, as a user does. */
async function pick(page: Page, combobox: Locator, option: string) {
  await openList(page, combobox);
  await page.getByRole("option", { name: option, exact: true }).click();
  await expect(combobox).toHaveText(option);
}

async function addAccounts(page: Page, names: string[]) {
  await openSettled(page, "/accounts");
  for (const name of names) await addOpenAccount(page, name);
}

/** The connections go first: an archived account is not left linked to a bank account. */
async function cleanUp(page: Page, names: string[]) {
  forgetBankSync();
  for (const name of names) await archiveAccount(page, name);
}

test.beforeEach(({ page }) => forgetBankSyncEverywhere(page));
test.afterAll(forgetBankSync);

test("the account of an imported statement is chosen in advance", async ({ page }, testInfo) => {
  const tag = letterTag(testInfo.workerIndex);
  const names = [`Other ${tag}`, `Statement ${tag}`];
  const [other, known] = names as [string, string];
  await addAccounts(page, names);

  try {
    await test.step("its account is chosen, from its latest imported movement", async () => {
      await openImportReview(
        page,
        known,
        pdfFile(`${tag}.pdf`, {
          title: `Compte ${tag}`,
          number: "12345 67890 00011122233 10",
          // All zero: undoing keeps the stated balances, and only an empty account is archived.
          opening: { date: "01/03/2026", amount: "0,00" },
          closing: { date: "31/03/2026", amount: "0,00" },
          rows: [
            { date: "14/03/2026", label: `VIR ${tag}`, credit: "10,00" },
            { date: "15/03/2026", label: `CARTE ${tag}`, debit: "10,00" },
          ],
        }),
      );
      await importButton(page).click();
      await expect(main(page).getByRole("region", { name: /imported$/ })).toBeVisible();

      await connect(page, [CHECKING]);
      const combobox = field(page, CHECKING_FIELD);
      await expect(combobox).toHaveText(known);
      await expect(combobox).not.toHaveText(other);
      await expect(combobox).toHaveAccessibleDescription("Movements from Mar 15, 2026");
    });
  } finally {
    forgetBankSync();
    await undoRecentImports(page, known);
    await cleanUp(page, names);
  }
});

test("choosing, saving, and changing the choice", async ({ page }, testInfo) => {
  const tag = letterTag(testInfo.workerIndex);
  // Two checking accounts: Demain then proposes neither.
  const names = [`Daily ${tag}`, `Spare ${tag}`];
  const [daily] = names as [string];
  await addAccounts(page, names);

  try {
    await test.step("the date follows the choice, and the first save is told on /bank", async () => {
      await connect(page, [CHECKING]);
      const combobox = field(page, CHECKING_FIELD);
      const from = main(page).getByText(/^Movements from /);
      await expect(combobox).toHaveText("Choose an account");
      await expect(from).toHaveCount(0);

      await pick(page, combobox, daily);
      await expect(from).toHaveText("Movements from Jan 1, 2020");
      await pick(page, combobox, IGNORE);
      await expect(from).toHaveCount(0);
      await pick(page, combobox, daily);
      await expect(from).toBeVisible();

      await expect(submit(page, "Save")).toHaveCount(0);
      await submit(page, "Start the sync").click();
      await expect(page).toHaveURL(/\/bank$/);
      await expect(main(page)).toContainText(`Goes to ${daily}`);

      await main(page).getByRole("link", { name: "Change the accounts" }).click();
      await expect(page).toHaveURL(/\/bank\/accounts$/);
      await expect(field(page, CHECKING_FIELD)).toHaveText(daily);
      await expect(submit(page, "Save")).toBeVisible();
      await expect(submit(page, "Start the sync")).toHaveCount(0);
    });
  } finally {
    await cleanUp(page, names);
  }
});

test("two bank accounts, each refusal on its field", async ({ page }, testInfo) => {
  const tag = letterTag(testInfo.workerIndex);
  const names = [`First ${tag}`, `Second ${tag}`];
  const [first, second] = names as [string, string];
  await addAccounts(page, names);

  try {
    await connect(page, [CHECKING, JOINT]);
    const checking = field(page, CHECKING_FIELD);
    const joint = field(page, JOINT_FIELD);

    await test.step("a choice left empty is refused, with the focus on it", async () => {
      await pick(page, checking, first);
      await submit(page, "Start the sync").click();
      await expect(main(page).getByRole("alert")).toHaveText(REQUIRED);
      await expect(joint).toHaveAttribute("aria-invalid", "true");
      await expect(joint).toHaveAccessibleDescription(REQUIRED);
      await expect(joint).toBeFocused();
      await expect(checking).toHaveText(first);
      await expect(checking).not.toHaveAttribute("aria-invalid", "true");
    });

    await test.step("the same account twice is refused on the second field", async () => {
      await pick(page, joint, first);
      await submit(page, "Start the sync").click();
      await expect(main(page).getByRole("alert")).toHaveText(TWICE);
      await expect(joint).toHaveAccessibleDescription(`Movements from Jan 1, 2020 ${TWICE}`);
      await expect(joint).toBeFocused();
      await expect(checking).not.toHaveAttribute("aria-invalid", "true");
      await expect(checking).toHaveText(first);
      await expect(joint).toHaveText(first);
    });

    await test.step("the choice kept after the refusals is the one saved", async () => {
      await pick(page, joint, second);
      await submit(page, "Start the sync").click();
      await expect(page).toHaveURL(/\/bank$/);
      const rows = main(page).getByRole("listitem");
      await expect(rows.filter({ hasText: "2233" })).toContainText(`Goes to ${first}`);
      await expect(rows.filter({ hasText: "5566" })).toContainText(`Goes to ${second}`);
    });
  } finally {
    await cleanUp(page, names);
  }
});

test("the choice with the keyboard only", async ({ page }, testInfo) => {
  const tag = letterTag(testInfo.workerIndex);
  // No space: in the open list, a space chooses instead of searching.
  const names = [`Keys-${tag}`, `Idle-${tag}`];
  const [keys] = names as [string];
  await addAccounts(page, names);

  try {
    await test.step("reach each select, open it, choose, submit", async () => {
      await connect(page, [CHECKING, JOINT]);
      const checking = field(page, CHECKING_FIELD);
      const joint = field(page, JOINT_FIELD);

      await tabTo(page, checking);
      await settleScroll(page);
      await page.keyboard.press("Enter");
      await expect(checking).toHaveAttribute("aria-expanded", "true");
      await page.keyboard.type(keys);
      await page.keyboard.press("Enter");
      await expect(checking).toHaveText(keys);

      await tabTo(page, joint);
      await settleScroll(page);
      await page.keyboard.press("Enter");
      await expect(joint).toHaveAttribute("aria-expanded", "true");
      // "Do not synchronise" is the last option.
      await page.keyboard.press("End");
      await page.keyboard.press("Enter");
      await expect(joint).toHaveText(IGNORE);

      await tabTo(page, submit(page, "Start the sync"));
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(/\/bank$/);
      await expect(main(page)).toContainText(`Goes to ${keys}`);
      await expect(main(page)).toContainText("Not synchronised");
    });
  } finally {
    await cleanUp(page, names);
  }
});

test("sound in both themes with a very long account name", async ({ page }, testInfo) => {
  test.slow();
  const tag = letterTag(testInfo.workerIndex);
  // The tag repeated has no space to break at.
  const long = `${tag.repeat(5)} joint household account for the rent, the groceries, the insurance and every other bill of the year`;
  await addAccounts(page, [long]);

  try {
    await connect(page, [CHECKING, JOINT]);

    await test.step("at rest", () => expectSoundAtEveryWidth(page, "choice"));

    await test.step("with the long name chosen and the errors shown", async () => {
      await pick(page, field(page, CHECKING_FIELD), long);
      await submit(page, "Start the sync").click();
      await expect(main(page).getByRole("alert")).toHaveText(REQUIRED);
      await expectSoundAtEveryWidth(page, "error");
    });

    await test.step("the long name wraps in the open list", async () => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      for (const width of [375, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        const combobox = field(page, JOINT_FIELD);
        await openList(page, combobox);
        const option = page.getByRole("option", { name: long, exact: true });
        // The panel fades in: axe would blend its colours with the page.
        await expect(page.getByRole("listbox").locator("..")).toHaveCSS("opacity", "1");
        const box = await requireBox(option);
        expect(box.x, `${width}: left`).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width, `${width}: right`).toBeLessThanOrEqual(width);
        expect(
          await option.evaluate((node) => node.scrollWidth - node.clientWidth),
          `${width}: text outside its option`,
        ).toBeLessThanOrEqual(0);
        if (width === 375) expect(box.height, "on several lines").toBeGreaterThan(44);
        await expectNoHorizontalScroll(page, width);
        expect(await seriousViolations(page), `open list ${width}`).toEqual([]);
        await page.keyboard.press("Escape");
        await expect(option).toHaveCount(0);
      }
    });
  } finally {
    await cleanUp(page, [long]);
  }
  await test.step("it wraps in the list of the accounts too", async () => {
    await page.setViewportSize({ width: 375, height: 900 });
    await expectNoHorizontalScroll(page, 375);
  });
});
