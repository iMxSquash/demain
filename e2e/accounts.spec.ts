import { expect, test, type Page } from "@playwright/test";

import { seriousViolations } from "./axe";
import {
  addAccount,
  archiveAccount,
  chooseOption,
  openAddDialog,
  openSettled,
  setDate,
} from "./forms";
import {
  amountsOutsideMarkers,
  atLeast,
  expectAllAmountsBlurred,
  expectNoHorizontalScroll,
  hideButton,
  near,
  requireBox,
  showButton,
} from "./layout";

const OPENING_DATE = "2020-01-01";
const WIDTHS = [375, 768, 1024, 1440];
const SCHEMES = ["light", "dark"] as const;
// Every transitioned property of the pseudo-element lasts 0 s.
const NO_DURATION = /^0s(, 0s)*$/;

const activeSection = (page: Page) =>
  page.getByRole("region", { name: "Active accounts", exact: true });
const rowOf = (page: Page, name: string) => page.getByRole("row").filter({ hasText: name });

async function editAccount(page: Page, name: string, change: (page: Page) => Promise<void>) {
  await page.goto("/accounts");
  await page.getByRole("link", { name: `Edit ${name}`, exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: `Edit ${name}` })).toBeVisible();
  await change(page);
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page).toHaveURL(/\/accounts$/);
}

// Runs first in the chromium project, right after owner.setup.ts creates the owner, while the
// shared instance has no account and no planned item yet.
test("empty /planned prompts for an account in a dialog, keeps focus, handles Escape, errors, phone width and axe", async ({
  page,
}, testInfo) => {
  const tag = `${testInfo.workerIndex}-${Date.now()}`;
  const account = `First ${tag}`;
  let created = false;

  await page.setViewportSize({ width: 1440, height: 900 });
  await openSettled(page, "/planned");

  try {
    await test.step("empty /planned shows a single Add an account prompt and no Add a planned item button", async () => {
      // In the page itself: a streamed block is first sent hidden, outside `main`.
      await expect(
        page.getByRole("main").getByText("Add an account before planning an item."),
      ).toBeVisible();
      await expect(page.getByRole("button", { name: "Add an account", exact: true })).toHaveCount(
        1,
      );
      await expect(page.getByRole("button", { name: "Add a planned item" })).toHaveCount(0);
    });

    await test.step("Escape closes the add dialog and gives the focus back to its button", async () => {
      const addButton = page.getByRole("button", { name: "Add an account", exact: true });
      const dialog = await openAddDialog(page, "Add an account");
      await expect(dialog.getByLabel("Name", { exact: true })).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
      await expect(addButton).toBeFocused();
    });

    await test.step("at 390 px phone width the dialog fills the screen without horizontal overflow and passes axe", async () => {
      await page.setViewportSize({ width: 390, height: 844 });
      for (const scheme of SCHEMES) {
        await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
        const dialog = await openAddDialog(page, "Add an account");
        const box = await requireBox(dialog);
        near(box.width, 390, `${scheme} 390: full-width dialog`);
        await expectNoHorizontalScroll(page, 390);
        expect(await seriousViolations(page), `${scheme} /planned add dialog 390`).toEqual([]);
        await page.keyboard.press("Escape");
        await expect(dialog).toBeHidden();
      }
      await page.emulateMedia({ colorScheme: "light", reducedMotion: "no-preference" });
      await page.setViewportSize({ width: 1440, height: 900 });
    });

    await test.step("a server error stays visible in the dialog, then saving switches the empty state to Add a planned item without losing focus", async () => {
      const dialog = await openAddDialog(page, "Add an account");
      await dialog.getByRole("button", { name: "Add account" }).click();
      await expect(dialog).toBeVisible();
      await expect(dialog.getByRole("alert").first()).toBeVisible();
      await expect(dialog.getByLabel("Name", { exact: true })).toHaveAttribute(
        "aria-invalid",
        "true",
      );

      await dialog.getByLabel("Name", { exact: true }).fill(account);
      await setDate(dialog, "openingDate", OPENING_DATE);
      await dialog.getByLabel("Opening balance", { exact: true }).fill("0");
      await dialog.getByRole("button", { name: "Add account" }).click();
      created = true;

      await expect(dialog).toBeHidden();
      await expect(page.getByText("Add an account before planning an item.")).toHaveCount(0);
      await expect(
        page.getByText(
          "No planned item yet. Add a bill or an income that comes back, and it will show here.",
        ),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Add a planned item", exact: true }).first(),
      ).toBeVisible();
      await expect
        .poll(() => page.evaluate(() => document.activeElement !== document.body))
        .toBe(true);
    });
  } finally {
    await page.emulateMedia({ colorScheme: "light", reducedMotion: "no-preference" });
    await page.setViewportSize({ width: 1440, height: 900 });
    if (created) {
      await openSettled(page, "/accounts");
      if ((await activeSection(page).getByRole("row").filter({ hasText: account }).count()) > 0) {
        await archiveAccount(page, account);
      }
    }
  }
});

// Still no active account here: the test above archives the one it adds.
test("without an account, the add-transaction dialog adds one, then shows the transaction form", async ({
  page,
}, testInfo) => {
  const account = `Flow ${testInfo.workerIndex}-${Date.now()}`;
  await page.setViewportSize({ width: 1440, height: 900 });
  await openSettled(page, "/");
  await page.getByRole("link", { name: "Add transaction", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "New transaction", exact: true });
  await expect(dialog.getByText("Add an account before entering transactions.")).toBeVisible();

  await dialog.getByRole("button", { name: "Add an account", exact: true }).click();
  await expect(dialog.getByLabel("Name", { exact: true })).toBeFocused();
  await dialog.getByLabel("Name", { exact: true }).fill(account);
  await setDate(dialog, "openingDate", OPENING_DATE);
  await dialog.getByRole("button", { name: "Add account", exact: true }).click();

  await expect(dialog.getByRole("textbox", { name: "Amount" })).toBeFocused();
  await expect(dialog.getByRole("group", { name: "Account" }).getByText(account)).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(1);

  await archiveAccount(page, account);
});

test("a save answered after Escape does not close the dialog opened since", async ({
  page,
}, testInfo) => {
  const account = `Slow ${testInfo.workerIndex}-${Date.now()}`;
  let answer = () => {};
  const held = new Promise<void>((resolve) => (answer = resolve));
  await openSettled(page, "/accounts");
  const first = await openAddDialog(page, "Add an account");
  await first.getByLabel("Name", { exact: true }).fill(account);
  await setDate(first, "openingDate", OPENING_DATE);
  await page.route("**/accounts", async (route) => {
    if (route.request().method() === "POST") await held;
    await route.continue();
  });

  await first.getByRole("button", { name: "Add account", exact: true }).click();
  await page.keyboard.press("Escape");
  await expect(first).toBeHidden();
  const second = await openAddDialog(page, "Add an account");
  await second.getByLabel("Name", { exact: true }).fill("Typed since");
  answer();

  await expect(rowOf(page, account)).toHaveCount(1);
  await expect(second.getByLabel("Name", { exact: true })).toHaveValue("Typed since");

  await page.keyboard.press("Escape");
  await archiveAccount(page, account);
});

test("accounts and balances: journeys, anchors, Brume measures, themes, Hide amounts and accessibility", async ({
  page,
}, testInfo) => {
  test.setTimeout(240_000);
  const tag = `${testInfo.workerIndex}-${Date.now()}`;
  // The names avoid the words the page uses itself (Checking, Savings), so a text check is exact.
  const main = `Main ${tag}`;
  const renamed = `Primary ${tag}`;
  const reserve = `Reserve ${tag}`;
  let accountId = "";
  let reserveId = "";

  await page.context().clearCookies({ name: "amounts" });

  try {
    await test.step("the add-account form hints that the first statement gives the starting balance", async () => {
      await page.goto("/accounts");
      const dialog = await openAddDialog(page, "Add an account");
      const hint =
        "Leave 0 if you import your statements: the first one gives the starting balance.";
      await expect(dialog.getByText(hint)).toBeVisible();
      await expect(
        dialog.getByLabel("Opening balance", { exact: true }),
      ).toHaveAccessibleDescription(hint);
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
    });

    await test.step("creates a checking account and a savings account with a ceiling, shown in words and as a gauge", async () => {
      await page.goto("/accounts");
      await addAccount(page, { name: main, openingDate: OPENING_DATE, openingBalance: "0" });
      await addAccount(page, {
        name: reserve,
        openingDate: OPENING_DATE,
        openingBalance: "1000",
        depositCeiling: "4000",
      });
      const checkingRow = rowOf(page, main);
      await expect(checkingRow).toContainText("Checking · EUR");
      await expect(checkingRow.getByRole("img")).toHaveCount(0);
      const savingsRow = rowOf(page, reserve);
      await expect(savingsRow.getByText(/^Ceiling €4,000\.00 \(25\s% full\)$/)).toBeVisible();
      await expect(savingsRow.getByRole("img", { name: /^Ceiling 25\s% full$/ })).toBeVisible();
      await expect(savingsRow.getByText("Savings", { exact: true })).toHaveCount(0);
    });

    await test.step("edits an account from its row", async () => {
      await editAccount(page, main, async (edit) => {
        await edit.getByLabel("Name", { exact: true }).fill(renamed);
      });
      await expect(rowOf(page, renamed)).toBeVisible();
      await expect(rowOf(page, main)).toHaveCount(0);

      await editAccount(page, reserve, async (edit) => {
        await edit.getByLabel(/^Deposit ceiling/).fill("5000");
      });
      await expect(
        rowOf(page, reserve).getByText(/^Ceiling €5,000\.00 \(20\s% full\)$/),
      ).toBeVisible();
      accountId = /\/accounts\/(\d+)\/edit$/.exec(
        (await page
          .getByRole("link", { name: `Edit ${renamed}`, exact: true })
          .getAttribute("href"))!,
      )![1]!;
      reserveId = /\/accounts\/(\d+)\/edit$/.exec(
        (await page
          .getByRole("link", { name: `Edit ${reserve}`, exact: true })
          .getAttribute("href"))!,
      )![1]!;
    });

    await test.step("adds a balance from the page of the account and finds it in the balances of all accounts", async () => {
      await page.getByRole("link", { name: `Balances ${renamed}`, exact: true }).click();
      await expect(page).toHaveURL(`/accounts/${accountId}/balances`);
      await expect(
        page.getByRole("heading", { level: 1, name: `Balance assertions: ${renamed}` }),
      ).toBeVisible();
      const dialog = await openAddDialog(page, "Record a balance");
      await dialog.getByLabel("Balance shown by the bank").fill("25.50");
      await dialog.getByRole("button", { name: "Record balance" }).click();
      await expect(dialog).toBeHidden();
      await expect(page.getByRole("row").filter({ hasText: "25.50" })).toBeVisible();

      await page.goto("/balances");
      const row = page.getByRole("row").filter({ hasText: renamed });
      await expect(row).toContainText("25.50");
    });

    await test.step("the anchors #active-heading and #list-heading exist and add buttons open their dialogs", async () => {
      await page.goto("/accounts");
      await expect(page.locator("#active-heading")).toHaveText("Active accounts");
      const accountDialog = await openAddDialog(page, "Add an account");
      await page.keyboard.press("Escape");
      await expect(accountDialog).toBeHidden();
      for (const path of ["/balances", `/accounts/${accountId}/balances`]) {
        await page.goto(path);
        await expect(page.locator("#list-heading")).toHaveText("Recorded balances");
        const balanceDialog = await openAddDialog(page, "Record a balance");
        await page.keyboard.press("Escape");
        await expect(balanceDialog).toBeHidden();
      }
    });

    await test.step("the round buttons of a row have a 44 px target and a tooltip at once on focus", async () => {
      for (const width of [375, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto("/accounts");
        for (const name of [`Edit ${renamed}`, `Balances ${renamed}`, `Archive ${renamed}`]) {
          const target = page
            .getByRole("link", { name, exact: true })
            .or(page.getByRole("button", { name, exact: true }));
          const box = await requireBox(target);
          atLeast(box.width, 44, `${width}: ${name}`);
          atLeast(box.height, 44, `${width}: ${name}`);
        }
      }
      await page.setViewportSize({ width: 1440, height: 900 });
      const edit = page.getByRole("link", { name: `Edit ${renamed}`, exact: true });
      const tip = () =>
        edit.evaluate((node) => {
          const style = getComputedStyle(node, "::before");
          return { opacity: style.opacity, content: style.content };
        });
      expect((await tip()).opacity).toBe("0");
      // A key press first: the ring and the tooltip belong to keyboard focus.
      await page.keyboard.press("Shift");
      await edit.focus();
      await expect.poll(async () => (await tip()).opacity).toBe("1");
      expect((await tip()).content).toContain("Edit");
      await expect(edit).toHaveCSS("outline-width", "2px");

      await page.keyboard.press("Escape");
      await expect.poll(async () => (await tip()).opacity).toBe("0");
      await expect(edit).toBeFocused();
      await edit.blur();
      await edit.focus();
      await expect.poll(async () => (await tip()).opacity).toBe("1");
      await edit.blur();

      // The pointer crosses the 6 px gap and rests on the tooltip.
      const box = await requireBox(edit);
      await edit.hover();
      await expect.poll(async () => (await tip()).opacity).toBe("1");
      await page.mouse.move(box.x + box.width / 2, box.y - 16);
      await expect.poll(() => edit.evaluate((node) => node.matches(":hover"))).toBe(true);
      expect((await tip()).opacity).toBe("1");
    });

    await test.step("the tooltip and the sign control do not move under reduced motion", async () => {
      const edit = page.getByRole("link", { name: `Edit ${renamed}`, exact: true });
      const readTip = () =>
        edit.evaluate((node) => getComputedStyle(node, "::before").transitionDuration);
      await page.emulateMedia({ reducedMotion: "no-preference" });
      expect(await readTip()).not.toMatch(NO_DURATION);
      await page.emulateMedia({ reducedMotion: "reduce" });
      expect(await readTip()).toMatch(NO_DURATION);

      await page.emulateMedia({ reducedMotion: "no-preference" });
      const dialog = await openAddDialog(page, "Add an account");
      const readSign = () =>
        dialog
          .locator(".segmented.sign")
          .first()
          .evaluate((node) => getComputedStyle(node, "::before").transitionDuration);
      expect(await readSign()).not.toMatch(NO_DURATION);
      await page.emulateMedia({ reducedMotion: "reduce" });
      expect(await readSign()).toMatch(NO_DURATION);
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
      await page.emulateMedia({ reducedMotion: "no-preference" });
    });

    await test.step("archives an account with a zero balance after a dialog that Escape closes", async () => {
      await page.goto("/accounts");
      const archive = page.getByRole("button", { name: `Archive ${renamed}`, exact: true });
      await archive.click();
      const dialog = page.getByRole("dialog", { name: `Archive ${renamed}?` });
      await expect(dialog).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
      await expect(archive).toBeFocused();

      await archive.click();
      await page.getByRole("dialog").getByRole("button", { name: "Archive account" }).click();
      const archived = page.getByRole("region", { name: "Archived accounts", exact: true });
      await expect(archived.getByText(renamed)).toBeVisible();
      await expect(activeSection(page).getByText(renamed)).toHaveCount(0);
      await expect(page.locator("#archived-heading")).toHaveText("Archived accounts");

      // The savings account still holds money: it has no archive button and says why.
      await expect(
        page.getByRole("button", { name: `Archive ${reserve}`, exact: true }),
      ).toHaveCount(0);
      await expect(rowOf(page, reserve)).toContainText("Balance is not zero");
    });

    await test.step("no page scrolls sideways at 375, 768, 1024 and 1440 px, in both themes", async () => {
      const paths = [
        "/accounts",
        `/accounts/${reserveId}/edit`,
        `/accounts/${accountId}/balances`,
        "/balances",
        "/balances/summary",
      ];
      for (const scheme of SCHEMES) {
        await page.emulateMedia({ colorScheme: scheme });
        for (const path of paths) {
          await page.goto(path);
          await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
          for (const width of WIDTHS) {
            await page.setViewportSize({ width, height: 900 });
            await expectNoHorizontalScroll(page, width);
            const wide = await page.evaluate(() =>
              [...document.querySelectorAll<HTMLElement>("main [role=region][tabindex]")]
                .filter((region) => region.checkVisibility())
                .map((region) => region.scrollWidth - region.clientWidth),
            );
            // A table stacks its rows on a phone: nothing is left to scroll there.
            if (width === 375) {
              expect.soft(wide, `${scheme} ${path}: tables at 375`).toEqual(wide.map(() => 0));
            }
          }
        }
      }
      await page.emulateMedia({ colorScheme: "light" });
    });

    await test.step("Brume measures: cards of 28 px (20 px on a phone), page widths and two fields side by side", async () => {
      for (const [width, padding] of [
        [375, "20px"],
        [768, "28px"],
        [1440, "28px"],
      ] as const) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto("/accounts");
        await expect(activeSection(page), `${width}`).toHaveCSS("padding-left", padding);
      }

      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto("/accounts");
      near((await requireBox(page.getByRole("main"))).width, 1024, "default page width");
      const dialog = await openAddDialog(page, "Add an account");
      const side = async () => {
        const currency = await requireBox(dialog.getByLabel("Currency", { exact: true }));
        const date = await requireBox(dialog.getByRole("button", { name: /^Opening date/ }));
        return { sameRow: Math.abs(currency.y - date.y) < 30, beside: date.x > currency.x };
      };
      expect(await side()).toEqual({ sameRow: true, beside: true });
      await page.setViewportSize({ width: 375, height: 900 });
      expect((await side()).sameRow).toBe(false);
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();

      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(`/accounts/${reserveId}/edit`);
      near((await requireBox(page.getByRole("main"))).width, 704, "narrow page width");
    });

    await test.step("no serious accessibility violation on the five pages, in both themes", async () => {
      const paths = [
        "/accounts",
        `/accounts/${reserveId}/edit`,
        `/accounts/${accountId}/balances`,
        "/balances",
        "/balances/summary",
      ];
      await page.setViewportSize({ width: 1440, height: 900 });
      for (const scheme of SCHEMES) {
        // No page fade: axe blends the colours of a page that is still fading in.
        await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
        for (const path of paths) {
          await page.goto(path);
          await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
          expect(await seriousViolations(page), `${scheme} ${path}`).toEqual([]);
          if (path === "/accounts" || path === "/balances") {
            const label = path === "/accounts" ? "Add an account" : "Record a balance";
            const dialog = await openAddDialog(page, label);
            expect(await seriousViolations(page), `${scheme} ${path} dialog`).toEqual([]);
            await page.keyboard.press("Escape");
            await expect(dialog).toBeHidden();
          }
        }
      }
      await page.emulateMedia({ colorScheme: "light", reducedMotion: "no-preference" });
    });

    await test.step("Hide amounts blurs every amount of the five pages and leaves none outside [data-amount]", async () => {
      await page.goto("/accounts");
      await hideButton(page).click();
      await expect(showButton(page)).toHaveAttribute("aria-pressed", "true");
      for (const path of ["/accounts", `/accounts/${accountId}/balances`, "/balances"]) {
        await page.goto(path);
        await expectAllAmountsBlurred(page, path);
      }

      // The edit form holds the opening balance in a field, not in text: nothing to mark there.
      await page.goto(`/accounts/${reserveId}/edit`);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      expect(await amountsOutsideMarkers(page)).toEqual([]);

      await page.goto("/balances/summary");
      const form = page.locator("form").filter({ has: page.locator('input[type="file"]') });
      const csv = [
        "Month;Final balance;Savings;Cumulative savings;Cumulative account;Real account balance;Real savings balance",
        "January;100,00;50,00;50,00;50,00;1 234,56;1 500,00",
        "February;90,00;40,00;90,00;140,00;1 300,75;1 600,00",
      ].join("\n");
      await form.locator('input[type="file"]').setInputFiles({
        name: "summary.csv",
        mimeType: "text/csv",
        buffer: Buffer.from(csv),
      });
      await chooseOption(form, "accountId", reserve);
      await form.getByLabel(/^Year of the months/).fill("2024");
      await form.getByRole("button", { name: "Preview" }).click();
      await expect(form.getByRole("status")).toContainText("Ready to record");
      await expectAllAmountsBlurred(page, "/balances/summary preview");

      await showButton(page).click();
      await expect(hideButton(page)).toHaveAttribute("aria-pressed", "false");
      await expect(page.locator("main [data-amount]").first()).toHaveCSS("filter", "none");
    });
  } finally {
    await page.context().clearCookies({ name: "amounts" });
    // The savings account holds money other specs would count: empty it, then archive it.
    await editAccount(page, reserve, async (edit) => {
      await edit.getByLabel("Opening balance", { exact: true }).fill("0");
    });
    await archiveAccount(page, reserve);
  }
});
