import { expect, test, type Locator, type Page, type Route } from "@playwright/test";

import { tokenColor } from "./colors";
import {
  addAccount,
  addTransaction,
  archiveAccount,
  chooseOption,
  createScenario,
  deleteTransaction,
  openSettled,
  setDate,
  typeInto,
} from "./forms";
import {
  amountsOutsideMarkers,
  colouredAmounts,
  expectAllAmountsBlurred,
  expectSoundAtEveryWidth,
  expectTabOrder,
  hideButton,
  near,
  nestedCards,
  requireBox,
  showButton,
  stylesOf,
} from "./layout";

const OPENING_DATE = "2020-01-01";
const MINUS = "\u2212";

const MODIFICATION_TYPES = [
  { key: "subscription_change", name: "Subscription change", title: "New subscription change" },
  { key: "one_off_purchase", name: "One-off purchase", title: "New one-off purchase" },
  { key: "loan", name: "Loan", title: "New loan" },
  { key: "income_change", name: "Income change", title: "New income change" },
  { key: "savings_goal", name: "Savings goal", title: "New savings goal" },
  { key: "interest_projection", name: "Interest projection", title: "New interest projection" },
  {
    key: "category_budget_change",
    name: "Category budget change",
    title: "New category budget change",
  },
  { key: "life_event", name: "Life event", title: "New life event" },
] as const;

const visibleMain = (page: Page) => page.locator("main").filter({ visible: true });
const region = (page: Page, name: string) =>
  visibleMain(page).getByRole("region", { name, exact: true });

function shiftMonthDate(monthOffset: number, day: number): string {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + monthOffset, day))
    .toISOString()
    .slice(0, 10);
}

async function openNewModificationByKeyboard(
  page: Page,
  summary: Locator,
  typeName: string,
  expectedTitle: string,
) {
  const details = summary.locator("..");
  await summary.focus();
  // Next keeps the previous page in the DOM, so the native <details> can come back already open.
  if ((await details.getAttribute("open")) === null) {
    await page.keyboard.press("Enter");
  }
  await expect(details).toHaveAttribute("open", "");
  const link = details.getByRole("link").filter({ hasText: typeName }).first();
  await expect(link).toBeVisible();
  await link.focus();
  await page.keyboard.press("Enter");
  await expect(
    visibleMain(page).getByRole("heading", { level: 1, name: expectedTitle }),
  ).toBeVisible();
}

async function submitByKeyboard(page: Page, buttonName: string) {
  const submit = visibleMain(page).getByRole("button", { name: buttonName, exact: true });
  await submit.focus();
  await page.keyboard.press("Enter");
}

async function expectEstimateSignal(page: Page, label: string) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const block = visibleMain(page).locator("[data-estimate]").filter({ visible: true });
  await expect(block, `${label}: visible`).toHaveCount(1);
  await expect(block, `${label}: visible`).toBeVisible();

  const borderControl = await tokenColor(page, "--color-border-control");
  const textColor = await tokenColor(page, "--color-text");
  const mutedColor = await tokenColor(page, "--color-text-muted");

  expect
    .soft(
      await stylesOf(block, [
        "border-top-width",
        "border-top-style",
        "border-top-color",
        "border-top-left-radius",
        "padding-top",
        "padding-right",
        "padding-bottom",
        "padding-left",
        "background-color",
        "filter",
        "backdrop-filter",
      ]),
      `${label}: block box`,
    )
    .toEqual([
      "1px",
      "dashed",
      borderControl,
      "16px",
      "16px",
      "16px",
      "16px",
      "16px",
      "rgba(0, 0, 0, 0)",
      "none",
      "none",
    ]);

  const titleId = await block.getAttribute("aria-labelledby");
  expect(titleId, `${label}: aria-labelledby`).toBeTruthy();
  const title = block.locator("p").first();
  await expect(title).toHaveAttribute("id", titleId!);
  expect
    .soft(await stylesOf(title, ["font-size", "color"]), `${label}: title`)
    .toEqual(["15px", textColor]);

  const srEstimate = title.locator(".sr-only");
  await expect(srEstimate, `${label}: sr-only estimate suffix`).toContainText("estimate");

  const figure = block.locator("p").nth(1);
  expect.soft(await stylesOf(figure, ["font-size"]), `${label}: figure`).toEqual(["20px"]);

  const note = block.locator("p").nth(2);
  expect
    .soft(await stylesOf(note, ["font-size", "color"]), `${label}: note`)
    .toEqual(["13px", mutedColor]);

  // Exclude .sr-only so we verify the standalone word "estimate" never appears as a visible tag.
  const visibleText = await block.evaluate((node) => {
    const clone = node.cloneNode(true) as HTMLElement;
    clone.querySelectorAll(".sr-only").forEach((hidden) => hidden.remove());
    return clone.textContent ?? "";
  });
  expect.soft(visibleText, `${label}: no visible estimate tag`).not.toMatch(/\bestimate\b/i);
}

test("modification forms and estimation settings: frame, keyboard, errors, estimate signal, window, layout, amounts and accessibility", async ({
  page,
}, testInfo) => {
  test.setTimeout(300_000);
  const tag = `${testInfo.workerIndex}-${Date.now().toString(36).slice(-5)}`;
  const checking = `Check ${tag}`;
  const savings = `Save ${tag}`;
  const txLabel = `Past spend ${tag}`;
  const scenarioName = `Plan ${tag}`;

  const subLabel = `Sub ${tag}`;
  const purchaseLabel = `Laptop ${tag}`;
  const editedPurchaseLabel = `Laptop pro ${tag}`;
  const loanLabel = `Bike loan ${tag}`;
  const incomeLabel = `Side gig ${tag}`;
  const goalLabel = `Emergency fund ${tag}`;
  const interestLabel = `Livret interest ${tag}`;
  const budgetLabel = `Cut spend ${tag}`;
  const eventLabel = `Moving house ${tag}`;
  const childPurchaseLabel = `Moving truck ${tag}`;

  const prevMonthDate = shiftMonthDate(-1, 10);
  const firstFuture = shiftMonthDate(2, 10);
  const laterFuture = shiftMonthDate(8, 10);

  let scenarioId = "";
  let scenarioPath = "";
  let oneOffEditPath = "";
  let goalEditPath = "";
  let lifeEventEditPath = "";
  let hasAccounts = false;
  let hasTx = false;
  let testFailed = false;

  await page.context().clearCookies({ name: "amounts" });
  await page.setViewportSize({ width: 1440, height: 900 });

  try {
    await page.goto("/accounts");
    await addAccount(page, { name: checking, openingDate: OPENING_DATE, openingBalance: "0" });
    await addAccount(page, {
      name: savings,
      openingDate: OPENING_DATE,
      openingBalance: "0",
      depositCeiling: "10000",
    });
    hasAccounts = true;

    await addTransaction(page, {
      account: checking,
      label: txLabel,
      amount: "120",
      date: prevMonthDate,
    });
    hasTx = true;

    scenarioId = await createScenario(page, scenarioName);
    scenarioPath = `/simulations/${scenarioId}`;

    await test.step("1. frame: each modification page has one h1, scenario back link, 640 px card at most at 1440, no nested cards and a label field", async () => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.setViewportSize({ width: 1440, height: 900 });

      for (const type of MODIFICATION_TYPES) {
        const path = `${scenarioPath}/modifications/new?type=${type.key}`;
        await openSettled(page, path);
        const main = visibleMain(page);
        await expect(main.getByRole("heading", { level: 1 }), `${type.key}: single h1`).toHaveCount(
          1,
        );
        await expect(
          main.getByRole("heading", { level: 1, name: type.title }),
          `${type.key}: title`,
        ).toBeVisible();

        const back = main.getByRole("link", { name: scenarioName, exact: true });
        await expect(back, `${type.key}: back link`).toBeVisible();
        await expect(back, `${type.key}: back href`).toHaveAttribute("href", scenarioPath);

        const cardBox = await requireBox(main.locator("form").locator(".."));
        expect.soft(cardBox.width, `${type.key}: card width <= 640`).toBeLessThanOrEqual(640);
        expect.soft(await nestedCards(page), `${type.key}: nestedCards`).toEqual([]);

        await expect(
          main.getByRole("textbox", { name: "Label", exact: true }),
          `${type.key}: label field`,
        ).toBeVisible();
      }

      const back = visibleMain(page).getByRole("link", { name: scenarioName, exact: true });
      await back.focus();
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL((url) => url.pathname === scenarioPath);
      await expect(
        visibleMain(page).getByRole("heading", { level: 1, name: scenarioName }),
      ).toBeVisible();
    });

    await test.step("2. keyboard: creates every modification type from Add a modification, edits one and adds a child to the life event", async () => {
      await page.emulateMedia({ reducedMotion: "no-preference" });
      await openSettled(page, scenarioPath);
      const pageMenuSummary = () => visibleMain(page).locator("#add-modification");
      const expectBackOnScenario = async (expectedText: string) => {
        await expect(page).toHaveURL((url) => url.pathname === scenarioPath);
        await expect(
          visibleMain(page).getByRole("heading", { level: 1, name: scenarioName }),
        ).toBeVisible();
        await expect(visibleMain(page).getByText(expectedText, { exact: true })).toBeVisible();
      };

      // 1) subscription_change
      await openNewModificationByKeyboard(
        page,
        pageMenuSummary(),
        "Subscription change",
        "New subscription change",
      );
      let form = visibleMain(page).locator("form");
      await typeInto(form.getByRole("textbox", { name: "Label", exact: true }), subLabel);
      await chooseOption(form, "target", "New subscription");
      await chooseOption(form, "accountId", checking);
      await typeInto(form.getByRole("textbox", { name: "Amount", exact: true }), "15");
      await setDate(form, "startDate", firstFuture);
      await submitByKeyboard(page, "Add subscription change");
      await expectBackOnScenario(subLabel);

      // 2) one_off_purchase
      await openNewModificationByKeyboard(
        page,
        pageMenuSummary(),
        "One-off purchase",
        "New one-off purchase",
      );
      form = visibleMain(page).locator("form");
      await typeInto(form.getByRole("textbox", { name: "Label", exact: true }), purchaseLabel);
      await chooseOption(form, "accountId", checking);
      await setDate(form, "date", firstFuture);
      await typeInto(form.getByRole("textbox", { name: "Amount", exact: true }), "450");
      await submitByKeyboard(page, "Add one-off purchase");
      await expectBackOnScenario(purchaseLabel);

      // 3) loan
      await openNewModificationByKeyboard(page, pageMenuSummary(), "Loan", "New loan");
      form = visibleMain(page).locator("form");
      await typeInto(form.getByRole("textbox", { name: "Label", exact: true }), loanLabel);
      await typeInto(form.getByRole("textbox", { name: "Principal" }), "1200");
      await typeInto(form.getByRole("textbox", { name: "Duration, in months" }), "12");
      await typeInto(form.getByRole("textbox", { name: "Annual rate, in percent" }), "4.5");
      await setDate(form, "receivedOn", firstFuture);
      await chooseOption(form, "accountId", checking);
      await submitByKeyboard(page, "Add loan");
      await expectBackOnScenario(loanLabel);

      // 4) income_change
      await openNewModificationByKeyboard(
        page,
        pageMenuSummary(),
        "Income change",
        "New income change",
      );
      form = visibleMain(page).locator("form");
      await typeInto(form.getByRole("textbox", { name: "Label", exact: true }), incomeLabel);
      await chooseOption(form, "target", "New income");
      await chooseOption(form, "accountId", checking);
      await typeInto(form.getByRole("textbox", { name: "New amount" }), "300");
      await setDate(form, "effectiveDate", firstFuture);
      await submitByKeyboard(page, "Add income change");
      await expectBackOnScenario(incomeLabel);

      // 5) savings_goal (Target mode so later steps can inspect its estimate block)
      await openNewModificationByKeyboard(
        page,
        pageMenuSummary(),
        "Savings goal",
        "New savings goal",
      );
      form = visibleMain(page).locator("form");
      await typeInto(form.getByRole("textbox", { name: "Label", exact: true }), goalLabel);
      await chooseOption(form, "sourceAccountId", checking);
      await chooseOption(form, "savingsAccountId", savings);
      await setDate(form, "firstTransferDate", firstFuture);
      const monthlyRadio = form.getByRole("radio", { name: "Monthly amount", exact: true });
      await monthlyRadio.focus();
      await page.keyboard.press("ArrowRight");
      await expect(form.getByRole("radio", { name: "Target", exact: true })).toBeChecked();
      await typeInto(form.getByRole("textbox", { name: "Target amount" }), "1400");
      await setDate(form, "targetDate", laterFuture);
      await expect(form.locator("[data-estimate]")).toBeVisible();
      await submitByKeyboard(page, "Add savings goal");
      await expectBackOnScenario(goalLabel);

      // 6) interest_projection
      await openNewModificationByKeyboard(
        page,
        pageMenuSummary(),
        "Interest projection",
        "New interest projection",
      );
      form = visibleMain(page).locator("form");
      await typeInto(form.getByRole("textbox", { name: "Label", exact: true }), interestLabel);
      await chooseOption(form, "accountId", savings);
      await typeInto(form.getByRole("textbox", { name: "Annual rate, in percent" }), "3");
      await setDate(form, "startDate", firstFuture);
      await submitByKeyboard(page, "Add interest projection");
      await expectBackOnScenario(interestLabel);

      // 7) category_budget_change
      await openNewModificationByKeyboard(
        page,
        pageMenuSummary(),
        "Category budget change",
        "New category budget change",
      );
      form = visibleMain(page).locator("form");
      await typeInto(form.getByRole("textbox", { name: "Label", exact: true }), budgetLabel);
      await chooseOption(form, "accountId", checking);
      await chooseOption(form, "categoryId", "Uncategorized");
      await typeInto(form.getByRole("textbox", { name: "Percent", exact: true }), "20");
      await submitByKeyboard(page, "Add category budget change");
      await expectBackOnScenario(budgetLabel);

      // 8) life_event
      await openNewModificationByKeyboard(page, pageMenuSummary(), "Life event", "New life event");
      form = visibleMain(page).locator("form");
      await typeInto(form.getByRole("textbox", { name: "Label", exact: true }), eventLabel);
      await submitByKeyboard(page, "Add life event");
      await expectBackOnScenario(eventLabel);

      // Edit one modification by keyboard
      const editPurchase = visibleMain(page).getByRole("link", {
        name: `Edit ${purchaseLabel}`,
        exact: true,
      });
      await editPurchase.focus();
      await page.keyboard.press("Enter");
      await expect(
        visibleMain(page).getByRole("heading", { level: 1, name: `Edit ${purchaseLabel}` }),
      ).toBeVisible();
      oneOffEditPath = new URL(page.url()).pathname;

      form = visibleMain(page).locator("form");
      await typeInto(
        form.getByRole("textbox", { name: "Label", exact: true }),
        editedPurchaseLabel,
      );
      await typeInto(form.getByRole("textbox", { name: "Amount", exact: true }), "500");
      await submitByKeyboard(page, "Save one-off purchase");
      await expectBackOnScenario(editedPurchaseLabel);

      // Capture edit paths for later steps while on the scenario page.
      goalEditPath =
        (await visibleMain(page)
          .getByRole("link", { name: `Edit ${goalLabel}`, exact: true })
          .getAttribute("href")) ?? "";
      lifeEventEditPath =
        (await visibleMain(page)
          .getByRole("link", { name: `Edit ${eventLabel}`, exact: true })
          .getAttribute("href")) ?? "";
      expect(goalEditPath).toBeTruthy();
      expect(lifeEventEditPath).toBeTruthy();

      // Add a modification inside the life event by keyboard
      const eventRow = visibleMain(page).getByRole("listitem").filter({ hasText: eventLabel });
      const eventMenuSummary = eventRow.locator("summary");
      await openNewModificationByKeyboard(
        page,
        eventMenuSummary,
        "One-off purchase",
        "New one-off purchase",
      );
      await expect(
        visibleMain(page).getByRole("link", { name: eventLabel, exact: true }),
      ).toBeVisible();
      form = visibleMain(page).locator("form");
      await typeInto(form.getByRole("textbox", { name: "Label", exact: true }), childPurchaseLabel);
      await chooseOption(form, "accountId", checking);
      await setDate(form, "date", firstFuture);
      await typeInto(form.getByRole("textbox", { name: "Amount", exact: true }), "180");
      await submitByKeyboard(page, "Add one-off purchase");
      await expectBackOnScenario(childPurchaseLabel);
      await expect(
        visibleMain(page).getByRole("listitem").filter({ hasText: eventLabel }),
      ).toContainText("1 modification");
    });

    await test.step("3. errors: one-off purchase without amount and settings override refused by the server focus the field, set aria-invalid and link via aria-describedby", async () => {
      // One-off purchase missing amount
      await openSettled(page, `${scenarioPath}/modifications/new?type=one_off_purchase`);
      const purchaseForm = visibleMain(page).locator("form");
      await typeInto(
        purchaseForm.getByRole("textbox", { name: "Label", exact: true }),
        `Refused ${tag}`,
      );
      await chooseOption(purchaseForm, "accountId", checking);
      await setDate(purchaseForm, "date", firstFuture);
      await submitByKeyboard(page, "Add one-off purchase");

      const purchaseAmount = purchaseForm.getByRole("textbox", { name: "Amount", exact: true });
      const purchaseAlert = purchaseForm.getByRole("alert");
      await expect(purchaseAlert).toHaveCount(1);
      await expect(purchaseAmount).toBeFocused();
      await expect(purchaseAmount).toHaveAttribute("aria-invalid", "true");
      const purchaseErrorId = await purchaseAlert.getAttribute("id");
      expect(purchaseErrorId).toBeTruthy();
      expect((await purchaseAmount.getAttribute("aria-describedby"))?.split(" ")).toContain(
        purchaseErrorId,
      );

      // Estimation settings override refused by the server (3 decimals for EUR passes draft syntax, fails server parse)
      await openSettled(page, "/simulations/settings");
      const linesCard = region(page, "Estimate lines");
      const overrideInput = linesCard.getByLabel(`Override for ${checking}, Uncategorized`);
      await typeInto(overrideInput, "12.345");
      await linesCard.getByRole("button", { name: "Save overrides" }).click();

      const settingsAlert = linesCard.getByRole("alert");
      await expect(settingsAlert).toHaveCount(1);
      await expect(overrideInput).toBeFocused();
      await expect(overrideInput).toHaveAttribute("aria-invalid", "true");
      const settingsErrorId = await settingsAlert.getAttribute("id");
      expect(settingsErrorId).toBeTruthy();
      expect((await overrideInput.getAttribute("aria-describedby"))?.split(" ")).toContain(
        settingsErrorId,
      );
    });

    await test.step("4. estimate signal: dashed outline, typography and sr-only estimate word on savings goal in Target mode and settings", async () => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await openSettled(page, goalEditPath);
      await expectEstimateSignal(page, "savings goal target");

      await openSettled(page, "/simulations/settings");
      await expectEstimateSignal(page, "estimation settings");
      await page.emulateMedia({ reducedMotion: "no-preference" });
    });

    await test.step("5. settings window: arrow keys save without a button, status disappears after ~4 s, focus stays, reload persists, no toast, failure restores choice and shows alert", async () => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await openSettled(page, "/simulations/settings");
      const windowCard = region(page, "Window");
      const notifications = page.getByRole("region", { name: "Notifications" });
      await expect(windowCard.getByRole("button")).toHaveCount(0);

      const radio3 = windowCard.getByRole("radio", { name: "3", exact: true });
      const radio6 = windowCard.getByRole("radio", { name: "6", exact: true });
      const status = windowCard.getByRole("status");

      await expect(radio3).toBeChecked();
      await radio3.focus();
      await page.keyboard.press("ArrowRight");

      await expect(radio6).toBeChecked();
      await expect(status).toHaveText("Saved: 6 months.");
      await expect(radio6).toBeFocused();
      await expect(
        notifications.getByRole("button", { name: "Dismiss the notification" }),
      ).toHaveCount(0);

      // The saved status clears itself after 4 s.
      await expect(status).toHaveText("", { timeout: 8000 });

      await page.reload();
      await expect(windowCard.getByRole("radio", { name: "6", exact: true })).toBeChecked();

      const settingsMatcher = (url: URL) => url.pathname === "/simulations/settings";
      const abortPost = (route: Route) =>
        route.request().method() === "POST" ? route.abort("failed") : route.continue();
      await page.route(settingsMatcher, abortPost);
      try {
        const reloadedRadio6 = windowCard.getByRole("radio", { name: "6", exact: true });
        await reloadedRadio6.focus();
        await page.keyboard.press("ArrowRight");

        const errorNotice = windowCard.getByRole("alert");
        await expect(errorNotice).toHaveText(
          "Error: the window was not saved. The previous choice is back. Try again.",
        );
        await expect(reloadedRadio6).toBeChecked();
      } finally {
        await page.unroute(settingsMatcher, abortPost);
      }

      // Next successful choice clears the error notice and restores the shared default window (3).
      const restoredRadio6 = windowCard.getByRole("radio", { name: "6", exact: true });
      await restoredRadio6.focus();
      await page.keyboard.press("ArrowLeft");

      await expect(windowCard.getByRole("radio", { name: "3", exact: true })).toBeChecked();
      await expect(windowCard.getByRole("status")).toHaveText("Saved: 3 months.");
      await expect(windowCard.getByRole("alert")).toHaveCount(0);

      // Two quick choices: the first answer does not speak for the second one, still on its way.
      let posts = 0;
      let releaseSecond = () => {};
      const secondHeld = new Promise<void>((resolve) => (releaseSecond = resolve));
      const holdSecondPost = async (route: Route) => {
        if (route.request().method() === "POST" && ++posts === 2) await secondHeld;
        await route.continue();
      };
      await page.route(settingsMatcher, holdSecondPost);
      await page.keyboard.press("ArrowRight");
      await expect(radio6).toBeChecked();
      await page.keyboard.press("ArrowRight");
      await expect.poll(() => posts).toBe(2);
      await expect(status).toHaveText("Saving…");
      await expect(windowCard.getByRole("radio", { name: "12", exact: true })).toBeChecked();
      releaseSecond();
      await expect(status).toHaveText("Saved: 12 months.");
      await page.unroute(settingsMatcher, holdSecondPost);

      // A choice made before the scripts arrive is saved once the page is interactive.
      let releaseScripts = () => {};
      const scriptsHeld = new Promise<void>((resolve) => (releaseScripts = resolve));
      const isScript = (url: URL) => url.pathname.endsWith(".js");
      const holdScript = async (route: Route) => {
        await scriptsHeld;
        await route.continue();
      };
      await page.route(isScript, holdScript);
      await page.goto("/simulations/settings", { waitUntil: "commit" });
      await expect(windowCard.getByRole("radio", { name: "12", exact: true })).toBeChecked();
      await windowCard.getByText("3", { exact: true }).click();
      await expect(status).toHaveText("");
      releaseScripts();
      await expect(status).toHaveText("Saved: 3 months.");
      await expect(radio3).toBeChecked();
      await page.unroute(isScript, holdScript);
    });

    await test.step("6. settings layout and overrides: 336 px rail and 24 px gap at 1440, stacked at 1024, block list at 375, override saves and resets", async () => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.setViewportSize({ width: 1440, height: 900 });
      await openSettled(page, "/simulations/settings");

      const windowCard = region(page, "Window");
      const linesCard = region(page, "Estimate lines");

      await expect(windowCard.locator("[data-estimate]")).toBeVisible();
      await expect(linesCard.getByRole("columnheader")).toHaveCount(7);
      await expect(linesCard.getByRole("button", { name: "Save overrides" })).toBeVisible();

      const rail1440 = await requireBox(windowCard);
      const lines1440 = await requireBox(linesCard);
      near(rail1440.width, 336, "1440: rail width");
      near(lines1440.y, rail1440.y, "1440: rail and lines aligned at top");
      near(lines1440.x - (rail1440.x + rail1440.width), 24, "1440: rail to lines gap");

      // 1024: rail stacked above Estimate lines
      await page.setViewportSize({ width: 1024, height: 900 });
      const rail1024 = await requireBox(windowCard);
      const lines1024 = await requireBox(linesCard);
      expect
        .soft(lines1024.y, "1024: Estimate lines below rail")
        .toBeGreaterThanOrEqual(rail1024.y + rail1024.height - 1);
      near(lines1024.x, rail1024.x, "1024: stacked left alignment");

      // 375: table becomes a list of blocks (thead hidden, input spans card content width)
      await page.setViewportSize({ width: 375, height: 900 });
      await expect(linesCard.locator("thead")).toBeHidden();
      const lines375 = await requireBox(linesCard);
      const phoneRow = linesCard.locator("tbody tr").filter({ hasText: checking });
      const phoneInput = phoneRow.getByRole("textbox");
      const input375 = await requireBox(phoneInput);
      // Compact card padding is 20 px on each side.
      near(input375.width, lines375.width - 40, "375: override input spans card width");

      // Save an override and reset it back at 1440.
      await page.setViewportSize({ width: 1440, height: 900 });
      const row = linesCard.getByRole("row").filter({ hasText: checking });
      const overrideInput = linesCard.getByLabel(`Override for ${checking}, Uncategorized`);
      await typeInto(overrideInput, "75");
      await linesCard.getByRole("button", { name: "Save overrides" }).click();

      await expect(row.getByText("Override", { exact: true })).toBeVisible();
      await expect(row.locator("[data-amount]:visible").nth(1)).toHaveText(`${MINUS}€75.00`);

      const reset = row.getByRole("button", {
        name: `Reset ${checking}, Uncategorized`,
        exact: true,
      });
      await reset.click();
      await expect(row.getByText("Override", { exact: true })).toHaveCount(0);
      await expect(reset).toHaveCount(0);
      await page.emulateMedia({ reducedMotion: "no-preference" });
    });

    await test.step("7. amounts: uncoloured, inside [data-amount], negative amounts use U+2212, and Hide amounts blurs and restores", async () => {
      await page.setViewportSize({ width: 1440, height: 900 });

      // Settings page: negative spending amounts must use U+2212, never ASCII hyphen-minus.
      await openSettled(page, "/simulations/settings");
      expect(await colouredAmounts(page), "/simulations/settings: colouredAmounts").toEqual([]);
      expect(
        await amountsOutsideMarkers(page),
        "/simulations/settings: amountsOutsideMarkers",
      ).toEqual([]);
      const settingsAmountTexts = await visibleMain(page)
        .locator("[data-amount]:visible")
        .allTextContents();
      expect(settingsAmountTexts.some((text) => text.startsWith(MINUS))).toBe(true);
      expect(settingsAmountTexts.filter((text) => text.includes("-"))).toEqual([]);

      // Savings goal edit page with its computed Target result
      await openSettled(page, goalEditPath);
      await expect(visibleMain(page).locator("[data-estimate]")).toBeVisible();
      expect(await colouredAmounts(page), "savings goal: colouredAmounts").toEqual([]);
      expect(await amountsOutsideMarkers(page), "savings goal: amountsOutsideMarkers").toEqual([]);

      // Hide amounts blurs every amount on both pages, then restores visible state.
      await hideButton(page).click();
      await expect(showButton(page)).toHaveAttribute("aria-pressed", "true");
      await expectAllAmountsBlurred(page, "savings goal");

      await openSettled(page, "/simulations/settings");
      await expectAllAmountsBlurred(page, "/simulations/settings");

      await showButton(page).click();
      await expect(hideButton(page)).toHaveAttribute("aria-pressed", "false");
      await expect(visibleMain(page).locator("[data-amount]:visible").first()).toHaveCSS(
        "filter",
        "none",
      );
    });

    await test.step("8. soundness at every width in light and dark themes and 1440 tab order", async () => {
      await openSettled(page, oneOffEditPath);
      await expectSoundAtEveryWidth(page, "one-off purchase form");

      await openSettled(page, goalEditPath);
      await expect(visibleMain(page).locator("[data-estimate]")).toBeVisible();
      await expectSoundAtEveryWidth(page, "savings goal with result");

      await openSettled(page, lifeEventEditPath);
      await expectSoundAtEveryWidth(page, "life event form");

      await page.setViewportSize({ width: 1440, height: 900 });
      await openSettled(page, oneOffEditPath);
      await expectTabOrder(page, 1440);

      await openSettled(page, "/simulations/settings");
      // At 1024 px "Save overrides" otherwise rests under the glass of the capsule, which axe reads
      // as the background of a navigation link.
      await expectSoundAtEveryWidth(page, "/simulations/settings", true);
    });
  } catch (error) {
    testFailed = true;
    throw error;
  } finally {
    try {
      await page.unrouteAll({ behavior: "ignoreErrors" });
      await page.context().clearCookies({ name: "amounts" });
      await page.emulateMedia({ colorScheme: "light", reducedMotion: "no-preference" });
      await page.setViewportSize({ width: 1440, height: 900 });

      // Ensure shared estimation window is back to 3 and no override remains.
      await openSettled(page, "/simulations/settings");
      const windowCard = region(page, "Window");
      const radio3 = windowCard.getByRole("radio", { name: "3", exact: true });
      if ((await radio3.count()) > 0 && !(await radio3.isChecked())) {
        await windowCard.getByText("3", { exact: true }).click();
        await expect(windowCard.getByRole("status")).toHaveText("Saved: 3 months.");
      }
      const leftoverReset = region(page, "Estimate lines").getByRole("button", {
        name: `Reset ${checking}, Uncategorized`,
        exact: true,
      });
      if ((await leftoverReset.count()) > 0) {
        await leftoverReset.click();
        await expect(leftoverReset).toHaveCount(0);
      }

      if (scenarioId !== "") {
        await openSettled(page, scenarioPath);
        const deleteScenario = visibleMain(page).getByRole("button", {
          name: `Delete ${scenarioName}`,
          exact: true,
        });
        if ((await deleteScenario.count()) > 0) {
          await deleteScenario.click();
          await page
            .getByRole("dialog")
            .getByRole("button", { name: "Delete", exact: true })
            .click();
          await expect(page).toHaveURL(/\/simulations$/);
        }
      }

      if (hasTx) {
        await openSettled(page, "/transactions");
        if ((await page.getByRole("row").filter({ hasText: txLabel }).count()) > 0) {
          await deleteTransaction(page, txLabel);
        }
      }

      if (hasAccounts) {
        for (const account of [checking, savings]) {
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
