import { expect, test, type Locator, type Page } from "@playwright/test";

import { seriousViolations } from "./axe";
import { tokenColor } from "./colors";
import {
  addAccount,
  addPlannedExpense,
  addTransaction,
  archiveAccount,
  chooseOption,
  deletePlannedItem,
  deleteTransaction,
  openAddDialog,
  openSettled,
  setDate,
  typeInto,
} from "./forms";
import {
  amountsOutsideMarkers,
  atLeast,
  expectAllAmountsBlurred,
  expectNoHorizontalScroll,
  expectTabOrder,
  hideButton,
  near,
  nestedCards,
  requireBox,
  showButton,
  stylesOf,
  whilePressed,
} from "./layout";

const OPENING_DATE = "2020-01-01";
const WIDTHS = [375, 768, 1024, 1440] as const;
const SCHEMES = ["light", "dark"] as const;
const PRESSED = "matrix(0.97, 0, 0, 0.97, 0, 0)";
// Every transitioned property of the pseudo-element lasts 0 s.
const NO_DURATION = /^0s(, 0s)*$/;
const MINUS = "\u2212";

const region = (page: Page, name: string) => page.getByRole("region", { name, exact: true });
const listSection = (page: Page) => region(page, "Current planned items");
const listRow = (page: Page, name: string) =>
  listSection(page).getByRole("row").filter({ hasText: name });
const toast = (page: Page, text: string) => page.getByRole("status").getByText(text);

async function openEditByKeyboard(page: Page, name: string) {
  const edit = listRow(page, name).getByRole("link", { name: `Edit ${name}`, exact: true });
  await edit.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1, name: `Edit ${name}` })).toBeVisible();
  return new URL(page.url()).pathname;
}

async function deletePlannedItemAt(page: Page, editPath: string, name: string) {
  await openSettled(page, editPath);
  const remove = region(page, "Delete").getByRole("button", {
    name: `Delete ${name}`,
    exact: true,
  });
  if ((await remove.count()) === 0) return;
  await remove.click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete the planned item" }).click();
  await expect(page).toHaveURL(/\/planned$/);
}

async function expectPillStyle(pill: Locator, expectedColor: string, label: string) {
  await expect(pill, `${label}: visible`).toBeVisible();
  near((await requireBox(pill)).height, 26, `${label}: height`);
  expect
    .soft(await stylesOf(pill, ["font-size", "padding-left", "padding-right", "color"]), label)
    .toEqual(["13px", "10px", "10px", expectedColor]);
  const radius = Number.parseFloat(
    await pill.evaluate((node) => getComputedStyle(node).borderTopLeftRadius),
  );
  expect.soft(radius, `${label}: pill radius`).toBeGreaterThanOrEqual(13);
}

test("planned items: journeys, zones, Brume measures, tab order, amounts, Hide amounts, reduced motion and axe", async ({
  page,
}, testInfo) => {
  test.setTimeout(300_000);
  const tag = `${testInfo.workerIndex}-${Date.now().toString(36).slice(-5)}`;
  const main = `Main ${tag}`;
  const reserve = `Reserve ${tag}`;
  const rent = `Rent ${tag}`;
  const groceries = `Groceries ${tag}`;
  const salary = `Salary ${tag}`;
  const saving = `Saving ${tag}`;
  const linked = `Bill ${tag}`;
  const txLabel = `Paid bill ${tag}`;
  const today = new Date().toISOString().slice(0, 10);
  const nextYear = new Date().getUTCFullYear() + 2;
  const futureVersionDate = `${nextYear}-01-05`;
  const endDate = `${nextYear + 1}-12-31`;

  let rentEditPath = "";
  let groceriesEditPath = "";
  let hasAccounts = false;
  let hasTx = false;
  let testFailed = false;

  await page.context().clearCookies({ name: "amounts" });
  await page.setViewportSize({ width: 1440, height: 900 });

  try {
    await page.goto("/accounts");
    await addAccount(page, { name: main, openingDate: OPENING_DATE, openingBalance: "0" });
    await addAccount(page, { name: reserve, openingDate: OPENING_DATE, openingBalance: "0" });
    hasAccounts = true;

    await test.step("keyboard: creates a monthly expense shown in the list with its signed amount", async () => {
      await page.goto("/planned");
      const form = await openAddDialog(page, "Add a planned item", { byKeyboard: true });
      await typeInto(form.getByRole("textbox", { name: "Name" }), rent);
      await chooseOption(form, "accountId", `${main} (EUR)`);
      await setDate(form, "startDate", "2025-01-05");
      await chooseOption(form, "repetition", "Monthly on a given day");
      await typeInto(form.getByRole("textbox", { name: "Day of the month" }), "5");
      await typeInto(form.getByRole("textbox", { name: "Amount", exact: true }), "650");
      await form.getByRole("button", { name: "Add planned expense" }).focus();
      await page.keyboard.press("Enter");

      await expect(form).toBeHidden();
      await expect(toast(page, "Planned item created.")).toBeVisible();
      const row = listRow(page, rent);
      await expect(row).toBeVisible();
      await expect(row).toContainText("Expense");
      await expect(row).toContainText("Monthly on day 5");
      await expect(row).toContainText(main);
      await expect(row.locator("[data-amount]")).toHaveText(`${MINUS}€650.00`);
    });

    await test.step("a refused form keeps every choice, links the error to its field and focuses it", async () => {
      const form = await openAddDialog(page, "Add a planned item");
      await typeInto(form.getByRole("textbox", { name: "Name" }), `Refused ${tag}`);
      await chooseOption(form, "accountId", `${reserve} (EUR)`);
      await setDate(form, "startDate", "2025-01-05");
      await chooseOption(form, "repetition", "Every N weeks");
      await typeInto(form.getByRole("textbox", { name: "Weeks between dates" }), "2");
      await chooseOption(form, "businessDayRule", "Previous business day");
      await form.getByText("Rolling average", { exact: true }).click();
      const amount = form.getByRole("textbox", { name: "Starting estimate" });
      await typeInto(amount, "0");
      await page.keyboard.press("Enter");

      await expect(form).toBeVisible();
      await expect(form.getByRole("alert")).toHaveCount(1);
      await expect(amount).toBeFocused();
      await expect(amount).toHaveAttribute("aria-invalid", "true");
      const errorId = await form.getByRole("alert").getAttribute("id");
      expect((await amount.getAttribute("aria-describedby"))?.split(" ")).toContain(errorId);
      await expect(form.getByRole("combobox", { name: "Account" })).toHaveText(`${reserve} (EUR)`);
      await expect(form.getByRole("combobox", { name: "Repeats" })).toHaveText("Every N weeks");
      await expect(form.getByRole("textbox", { name: "Weeks between dates" })).toHaveValue("2");
      await expect(
        form.getByRole("combobox", { name: "If the date falls on a weekend" }),
      ).toHaveText("Previous business day");
      await expect(form.getByRole("radio", { name: "Rolling average" })).toBeChecked();
      await page.keyboard.press("Escape");
      await expect(form).toBeHidden();
    });

    await test.step("keyboard: creates a provision with the provision checkbox", async () => {
      const form = await openAddDialog(page, "Add a planned item", { byKeyboard: true });
      await typeInto(form.getByRole("textbox", { name: "Name" }), groceries);
      await chooseOption(form, "accountId", `${main} (EUR)`);
      await setDate(form, "startDate", "2025-01-01");
      await chooseOption(form, "repetition", "Monthly on a given day");
      await typeInto(form.getByRole("textbox", { name: "Day of the month" }), "1");
      await typeInto(form.getByRole("textbox", { name: "Amount", exact: true }), "400");
      const provision = form.getByRole("checkbox", {
        name: "Provision: several transactions settle one occurrence",
      });
      await provision.focus();
      await page.keyboard.press("Space");
      await expect(provision).toBeChecked();
      await expect(form.getByRole("textbox", { name: /^Label filter/ })).toBeVisible();
      await form.getByRole("button", { name: "Add planned expense" }).focus();
      await page.keyboard.press("Enter");

      await expect(form).toBeHidden();
      await expect(listRow(page, groceries)).toBeVisible();
      groceriesEditPath = await openEditByKeyboard(page, groceries);
      await expect(region(page, "Summary")).toContainText(
        "Several transactions settle one occurrence",
      );
    });

    await test.step("keyboard: adds a future version from Change from a date with In effect and Upcoming pills", async () => {
      await page.goto("/planned");
      rentEditPath = await openEditByKeyboard(page, rent);
      const versionForm = region(page, "Change from a date");
      await setDate(versionForm, "effectiveFrom", futureVersionDate);
      await typeInto(versionForm.getByRole("textbox", { name: "Amount", exact: true }), "700");
      await versionForm.getByRole("button", { name: "Save the change" }).focus();
      await page.keyboard.press("Enter");

      await expect(toast(page, "Change saved.")).toBeVisible();
      const versions = region(page, "Versions");
      const currentRow = versions.getByRole("row").filter({ hasText: `${MINUS}€650.00` });
      const upcomingRow = versions.getByRole("row").filter({ hasText: `${MINUS}€700.00` });
      await expect(currentRow.getByText("In effect", { exact: true })).toBeVisible();
      await expect(upcomingRow.getByText("Upcoming", { exact: true })).toBeVisible();
    });

    await test.step("keyboard: sets an end date on a repeating item", async () => {
      const endForm = region(page, "End date");
      await setDate(endForm, "endDate", endDate);
      await endForm.getByRole("button", { name: "Save the end date" }).focus();
      await page.keyboard.press("Enter");

      await expect(toast(page, "End date saved.")).toBeVisible();
      await expect(region(page, "Summary")).toContainText(
        `Monthly on day 5, until Dec 31, ${nextYear + 1}`,
      );
    });

    await test.step("keyboard: cancels an item through the dialog, Escape returns focus, Cancelled pill shows and list excludes it", async () => {
      await page.goto(groceriesEditPath);
      const cancelButton = region(page, "Cancel").getByRole("button", {
        name: `Cancel this planned item ${groceries}`,
        exact: true,
      });
      await cancelButton.focus();
      await page.keyboard.press("Enter");

      const dialog = page.getByRole("dialog", { name: `Cancel ${groceries}?` });
      await expect(dialog).toBeVisible();
      await expect(dialog.getByRole("button", { name: "Cancel", exact: true })).toBeFocused();

      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
      await expect(cancelButton).toBeFocused();

      await page.keyboard.press("Enter");
      await expect(dialog).toBeVisible();
      await expect(dialog.getByRole("button", { name: "Cancel", exact: true })).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(dialog.getByRole("button", { name: "Cancel the planned item" })).toBeFocused();
      await page.keyboard.press("Enter");

      await expect(toast(page, "Planned item cancelled.")).toBeVisible();
      const cancelledPill = region(page, "Summary").getByText("Cancelled", { exact: true });
      await expectPillStyle(
        cancelledPill,
        await tokenColor(page, "--color-text-muted"),
        "Cancelled pill",
      );
      await expect(region(page, "Cancel")).toHaveCount(0);

      const back = page.getByRole("link", { name: "Back to planned items" });
      await back.focus();
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(/\/planned$/);
      await expect(listSection(page).getByRole("rowheader", { name: groceries })).toHaveCount(0);
    });

    await test.step("keyboard: a planned item linked to a transaction shows the blocked message instead of Delete", async () => {
      await addPlannedExpense(page, { name: linked, account: main, date: today, amount: "12" });
      await addTransaction(page, { account: main, label: txLabel, amount: "12" });
      hasTx = true;

      const txRow = page.getByRole("row").filter({ hasText: txLabel });
      await txRow.getByRole("link", { name: `Edit ${txLabel}` }).focus();
      await page.keyboard.press("Enter");
      await expect(page.getByRole("heading", { level: 2, name: "Planned item" })).toBeVisible();

      const plannedRegion = region(page, "Planned item");
      // Other active items on the same account may also appear in the candidate list.
      const optionLabel = await plannedRegion
        .locator('select[name="occurrence"] option')
        .evaluateAll(
          (options, needle) =>
            options.find((option) => option.textContent?.includes(needle))?.textContent ?? "",
          linked,
        );
      expect(optionLabel).toContain(linked);
      await chooseOption(plannedRegion, "occurrence", optionLabel);

      await plannedRegion.getByRole("combobox", { name: "Occurrence to link" }).focus();
      await page.keyboard.press("Tab");
      await expect(plannedRegion.getByRole("button", { name: "Link", exact: true })).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(toast(page, "Transaction linked to the planned item.")).toBeVisible();

      await page.goto("/planned");
      await openEditByKeyboard(page, linked);
      const deleteSection = region(page, "Delete");
      await expect(deleteSection.getByRole("button", { name: /^Delete/ })).toHaveCount(0);
      await expect(deleteSection).toContainText(
        "A transaction is linked to this item, so it cannot be deleted. Cancel it instead.",
      );
    });

    await test.step("signs and amount styling: + for income, minus for expense, no sign for transfer, all in [data-amount] and uncoloured", async () => {
      await page.goto("/planned");
      const incomeDialog = await openAddDialog(page, "Add a planned item");
      await typeInto(incomeDialog.getByRole("textbox", { name: "Name" }), salary);
      await incomeDialog
        .getByRole("group", { name: "Type" })
        .getByText("In", { exact: true })
        .click();
      await chooseOption(incomeDialog, "accountId", `${main} (EUR)`);
      await setDate(incomeDialog, "startDate", "2025-01-25");
      await chooseOption(incomeDialog, "repetition", "Monthly on a given day");
      await typeInto(incomeDialog.getByRole("textbox", { name: "Day of the month" }), "25");
      await typeInto(incomeDialog.getByRole("textbox", { name: "Amount", exact: true }), "2450");
      await incomeDialog.getByRole("button", { name: "Add planned income" }).click();
      await expect(incomeDialog).toBeHidden();
      await expect(listRow(page, salary)).toBeVisible();

      const transferDialog = await openAddDialog(page, "Add a planned item");
      await typeInto(transferDialog.getByRole("textbox", { name: "Name" }), saving);
      await transferDialog
        .getByRole("group", { name: "Type" })
        .getByText("Move", { exact: true })
        .click();
      await chooseOption(transferDialog, "accountId", `${main} (EUR)`);
      await chooseOption(transferDialog, "destinationAccountId", `${reserve} (EUR)`);
      await setDate(transferDialog, "startDate", "2025-01-10");
      await chooseOption(transferDialog, "repetition", "Monthly on a given day");
      await typeInto(transferDialog.getByRole("textbox", { name: "Day of the month" }), "10");
      await typeInto(transferDialog.getByRole("textbox", { name: "Amount", exact: true }), "300");
      await transferDialog.getByRole("button", { name: "Add planned transfer" }).click();
      await expect(transferDialog).toBeHidden();
      await expect(listRow(page, saving)).toBeVisible();

      await expect(listRow(page, rent).locator("[data-amount]")).toHaveText(`${MINUS}€650.00`);
      await expect(listRow(page, salary).locator("[data-amount]")).toHaveText("+€2,450.00");
      await expect(listRow(page, saving).locator("[data-amount]")).toHaveText("€300.00");

      for (const path of ["/planned", rentEditPath]) {
        await page.goto(path);
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        expect(await amountsOutsideMarkers(page), `${path}: outside [data-amount]`).toEqual([]);
        const textColor = await tokenColor(page, "--color-text");
        const amounts = page.locator("main [data-amount]:visible");
        await expect(amounts.first()).toBeVisible();
        for (const amount of await amounts.all()) {
          await expect(amount, `${path}: uncoloured amount`).toHaveCSS("color", textColor);
        }
      }
    });

    await test.step("zones: no nested cards on /planned or the edit page, and no inner box in the create form", async () => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto("/planned");
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      expect(await nestedCards(page), "/planned").toEqual([]);

      const dialog = await openAddDialog(page, "Add a planned item");
      const createForm = dialog.locator("form");
      await expect(createForm.getByRole("heading")).toHaveCount(0);
      const innerBoxes = await createForm.evaluate((form) =>
        [...form.querySelectorAll<HTMLElement>("section, fieldset, details, div:not(.segmented)")]
          .filter((node) => node.checkVisibility())
          .filter((node) => {
            const style = getComputedStyle(node);
            const hasFill = style.backgroundColor !== "rgba(0, 0, 0, 0)";
            const hasFullBorder =
              style.borderTopWidth !== "0px" &&
              style.borderRightWidth !== "0px" &&
              style.borderBottomWidth !== "0px" &&
              style.borderLeftWidth !== "0px";
            return hasFill || hasFullBorder;
          })
          .map((node) => `${node.tagName.toLowerCase()}.${node.className}`),
      );
      expect(innerBoxes, "inner boxes in create form").toEqual([]);
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();

      await page.goto(rentEditPath);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      expect(await nestedCards(page), rentEditPath).toEqual([]);
    });

    await test.step("measures and layout at 375, 768, 1024 and 1440 px in light and dark themes on both pages", async () => {
      for (const scheme of SCHEMES) {
        await page.emulateMedia({ colorScheme: scheme });
        for (const path of ["/planned", rentEditPath]) {
          await page.goto(path);
          await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
          const surface = await tokenColor(page, "--color-surface");
          const control = await tokenColor(page, "--color-control");
          const textColor = await tokenColor(page, "--color-text");

          for (const width of WIDTHS) {
            await page.setViewportSize({ width, height: 900 });
            const compact = width <= 761;
            const margin = compact ? 16 : 32;
            const label = `${scheme} ${path} ${width}`;

            await expectNoHorizontalScroll(page, width);

            const mainElement = page.getByRole("main");
            expect
              .soft(
                await stylesOf(mainElement, ["padding-left", "padding-right"]),
                `${label}: main`,
              )
              .toEqual([`${margin}px`, `${margin}px`]);
            const mainBox = await requireBox(mainElement);
            near(mainBox.width, Math.min(width, 1024), `${label}: main width`);
            expect
              .soft(mainBox.width - 2 * margin, `${label}: content width <= 960`)
              .toBeLessThanOrEqual(961);

            const h1 = page.getByRole("heading", { level: 1 });
            expect
              .soft(await stylesOf(h1, ["font-size", "line-height", "font-weight"]), `${label}: h1`)
              .toEqual([compact ? "28px" : "36px", compact ? "32px" : "40px", "300"]);

            const cards =
              path === "/planned"
                ? [listSection(page)]
                : [region(page, "Summary"), region(page, "Versions")];
            for (const card of cards) {
              expect
                .soft(
                  await stylesOf(card, [
                    "border-top-left-radius",
                    "background-color",
                    "padding-left",
                    "box-shadow",
                  ]),
                  `${label}: card`,
                )
                .toEqual([compact ? "24px" : "28px", surface, compact ? "20px" : "28px", "none"]);
            }

            const tableCard = path === "/planned" ? listSection(page) : region(page, "Versions");
            const table = tableCard.getByRole("table");
            const dataRow =
              path === "/planned"
                ? listRow(page, rent)
                : table.getByRole("row").filter({ hasText: `${MINUS}€650.00` });
            if (width === 375) {
              const scrollRegion = tableCard.getByRole("region").first();
              expect
                .soft(
                  await scrollRegion.evaluate((node) => node.scrollWidth - node.clientWidth),
                  `${label}: stacked table scroll`,
                )
                .toBe(0);
              const first = await requireBox(dataRow.getByRole("rowheader"));
              const second = await requireBox(dataRow.locator("td[data-label]").first());
              expect
                .soft(second.y, `${label}: stacked cells under rowheader`)
                .toBeGreaterThanOrEqual(first.y + first.height - 1);
            }
            if (width === 1440) {
              const colHeader = table.getByRole("columnheader").first();
              near((await requireBox(colHeader)).height, 40, `${label}: table header height`);
              const first = await requireBox(dataRow.getByRole("rowheader"));
              const second = await requireBox(dataRow.getByRole("cell").first());
              expect
                .soft(
                  Math.abs(second.y - first.y) < 10 && second.x > first.x,
                  `${label}: cells side by side`,
                )
                .toBe(true);
              atLeast((await requireBox(dataRow)).height, 56, `${label}: table row height`);
            }

            if (path === "/planned") {
              const editAction = listRow(page, rent).getByRole("link", {
                name: `Edit ${rent}`,
                exact: true,
              });
              const editBox = await requireBox(editAction);
              atLeast(editBox.width, 44, `${label}: edit action width`);
              atLeast(editBox.height, 44, `${label}: edit action height`);
              const addTrigger = page
                .getByRole("button", { name: "Add a planned item", exact: true })
                .first();
              near((await requireBox(addTrigger)).height, 44, `${label}: add button height`);

              const dialog = await openAddDialog(page, "Add a planned item");
              await expectNoHorizontalScroll(page, width);
              const fields = [
                dialog.getByRole("textbox", { name: "Name" }),
                dialog.getByRole("combobox", { name: "Account" }),
                dialog.getByRole("button", { name: /^First date/ }),
                dialog.getByRole("textbox", { name: "Amount", exact: true }),
              ];
              for (const field of fields) {
                near((await requireBox(field)).height, 48, `${label}: field height`);
                expect
                  .soft(
                    await stylesOf(field, ["border-top-left-radius", "background-color"]),
                    `${label}: field style`,
                  )
                  .toEqual(["16px", control]);
              }
              const submit = dialog.getByRole("button", { name: "Add planned expense" });
              near((await requireBox(submit)).height, 44, `${label}: submit button height`);
              await page.keyboard.press("Escape");
              await expect(dialog).toBeHidden();
            } else {
              const fields = [
                region(page, "Change from a date").getByRole("button", {
                  name: /^Effective from/,
                }),
                region(page, "Change from a date").getByRole("textbox", {
                  name: "Amount",
                  exact: true,
                }),
                region(page, "Details").getByRole("textbox", { name: "Name" }),
              ];
              for (const field of fields) {
                near((await requireBox(field)).height, 48, `${label}: field height`);
                expect
                  .soft(
                    await stylesOf(field, ["border-top-left-radius", "background-color"]),
                    `${label}: field style`,
                  )
                  .toEqual(["16px", control]);
              }
              const back = page.getByRole("link", { name: "Back to planned items" });
              atLeast((await requireBox(back)).height, 44, `${label}: back link height`);
              const buttons = [
                region(page, "Change from a date").getByRole("button", {
                  name: "Save the change",
                }),
                region(page, "End date").getByRole("button", { name: "Save the end date" }),
                region(page, "Details").getByRole("button", { name: "Save details" }),
                region(page, "Cancel").getByRole("button", {
                  name: `Cancel this planned item ${rent}`,
                  exact: true,
                }),
                region(page, "Delete").getByRole("button", {
                  name: `Delete ${rent}`,
                  exact: true,
                }),
              ];
              for (const button of buttons) {
                near((await requireBox(button)).height, 44, `${label}: button height`);
              }

              const versions = region(page, "Versions");
              await expectPillStyle(
                versions.getByText("In effect", { exact: true }),
                textColor,
                `${label}: In effect pill`,
              );
              await expectPillStyle(
                versions.getByText("Upcoming", { exact: true }),
                textColor,
                `${label}: Upcoming pill`,
              );
            }
          }
        }
      }
      await page.emulateMedia({ colorScheme: "light" });
    });

    await test.step("keyboard tab order and focus ring on both pages", async () => {
      // At 375 px, DataTable's stacked action button shifts -12 px left of its -4 px scroll region.
      const checks: ReadonlyArray<readonly [string, number]> = [
        ["/planned", 1440],
        [rentEditPath, 1440],
        [rentEditPath, 375],
      ];
      for (const [path, width] of checks) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(path);
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        await expectTabOrder(page, width);
      }
    });

    await test.step("Hide amounts blurs every amount on both pages and restores the initial state", async () => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto("/planned");
      await hideButton(page).click();
      await expect(showButton(page)).toHaveAttribute("aria-pressed", "true");
      await expectAllAmountsBlurred(page, "/planned");

      await page.goto(rentEditPath);
      await expectAllAmountsBlurred(page, rentEditPath);

      await showButton(page).click();
      await expect(hideButton(page)).toHaveAttribute("aria-pressed", "false");
      await expect(page.locator("main [data-amount]:visible").first()).toHaveCSS("filter", "none");
    });

    await test.step("reduced motion disables transitions on the row tooltip and type segments, and press scale", async () => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto("/planned");
      const edit = listRow(page, rent).getByRole("link", { name: `Edit ${rent}`, exact: true });
      const readTip = () =>
        edit.evaluate((node) => getComputedStyle(node, "::before").transitionDuration);

      await page.emulateMedia({ reducedMotion: "no-preference" });
      expect(await readTip()).not.toMatch(NO_DURATION);
      await page.emulateMedia({ reducedMotion: "reduce" });
      expect(await readTip()).toMatch(NO_DURATION);

      await page.emulateMedia({ reducedMotion: "no-preference" });
      const dialog = await openAddDialog(page, "Add a planned item");
      const submit = dialog.getByRole("button", { name: "Add planned expense" });
      const readSegmented = () =>
        dialog
          .locator(".segmented")
          .first()
          .evaluate((node) => getComputedStyle(node, "::before").transitionDuration);

      expect(await readSegmented()).not.toMatch(NO_DURATION);
      await whilePressed(page, submit, () => expect(submit).toHaveCSS("transform", PRESSED));

      await page.emulateMedia({ reducedMotion: "reduce" });
      expect(await readSegmented()).toMatch(NO_DURATION);
      await whilePressed(page, submit, () => expect(submit).toHaveCSS("transform", "none"));
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
      await page.emulateMedia({ reducedMotion: "no-preference" });
    });

    await test.step("axe: no serious accessibility violation on both pages, in both themes, at 375 and 1440, and with add and cancel dialogs open", async () => {
      for (const scheme of SCHEMES) {
        // No page fade: axe blends the colours of a page that is still fading in.
        await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
        for (const width of [375, 1440] as const) {
          await page.setViewportSize({ width, height: 900 });
          await page.goto("/planned");
          await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
          expect(await seriousViolations(page), `${scheme} /planned ${width}`).toEqual([]);

          const addDialog = await openAddDialog(page, "Add a planned item");
          expect(await seriousViolations(page), `${scheme} /planned add dialog ${width}`).toEqual(
            [],
          );
          await page.keyboard.press("Escape");
          await expect(addDialog).toBeHidden();

          await page.goto(rentEditPath);
          await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
          expect(await seriousViolations(page), `${scheme} ${rentEditPath} ${width}`).toEqual([]);

          await region(page, "Cancel")
            .getByRole("button", { name: `Cancel this planned item ${rent}`, exact: true })
            .click();
          const dialog = page.getByRole("dialog", { name: `Cancel ${rent}?` });
          await expect(dialog).toBeVisible();
          expect(
            await seriousViolations(page),
            `${scheme} ${rentEditPath} cancel dialog ${width}`,
          ).toEqual([]);
          await page.keyboard.press("Escape");
          await expect(dialog).toBeHidden();
        }
      }
      await page.emulateMedia({ colorScheme: "light", reducedMotion: "no-preference" });
    });
  } catch (error) {
    testFailed = true;
    throw error;
  } finally {
    try {
      await page.context().clearCookies({ name: "amounts" });
      await page.emulateMedia({ colorScheme: "light", reducedMotion: "no-preference" });
      await page.setViewportSize({ width: 1440, height: 900 });

      if (hasTx) {
        await deleteTransaction(page, txLabel);
      }
      if (groceriesEditPath !== "") {
        await deletePlannedItemAt(page, groceriesEditPath, groceries);
      }
      for (const name of [rent, salary, saving, linked]) {
        await openSettled(page, "/planned");
        if ((await listSection(page).getByRole("rowheader", { name }).count()) > 0) {
          await deletePlannedItem(page, name);
        }
      }
      if (hasAccounts) {
        for (const account of [main, reserve]) {
          await openSettled(page, "/accounts");
          const active = region(page, "Active accounts");
          if ((await active.getByRole("row").filter({ hasText: account }).count()) > 0) {
            await archiveAccount(page, account);
          }
        }
      }
    } catch (cleanupError) {
      // Never mask the test failure when cleanup fails partway through.
      if (!testFailed && testInfo.errors.length === 0) throw cleanupError;
    }
  }
});
