import { expect, test, type Locator, type Page } from "@playwright/test";

import { seriousViolations } from "./axe";
import { rgbaOf, tokenColor } from "./colors";
import {
  addAccount,
  archiveAccount,
  chooseOption,
  deletePlannedItem,
  openSettled,
  setDate,
} from "./forms";
import {
  amountsOutsideMarkers,
  atLeast,
  colouredAmounts,
  expectAllAmountsBlurred,
  expectNoHorizontalScroll,
  expectSoundAtEveryWidth,
  near,
  primaryActions,
  requireBox,
  stylesOf,
} from "./layout";

const OPENING_DATE = "2020-01-01";
const MINUS = "\u2212";
const NO_DURATION = /^0s(, 0s)*$/;
const SCHEMES = ["light", "dark"] as const;

const main = (page: Page) => page.getByRole("main");
const banner = (page: Page) => page.getByRole("banner");
const hideButton = (page: Page) => banner(page).getByRole("button", { name: "Hide amounts" });
const showButton = (page: Page) => banner(page).getByRole("button", { name: "Show amounts" });
const region = (page: Page, name: string) => main(page).getByRole("region", { name, exact: true });
const scenarioRow = (page: Page, name: string) =>
  region(page, "Scenarios").getByRole("row").filter({ hasText: name });
const toast = (page: Page, text: string) =>
  page.getByRole("region", { name: "Notifications" }).getByRole("status").getByText(text);

async function contentWidth(page: Page) {
  const root = main(page);
  const box = await requireBox(root);
  const [padLeft, padRight] = await stylesOf(root, ["padding-left", "padding-right"]);
  return box.width - Number.parseFloat(padLeft!) - Number.parseFloat(padRight!);
}

async function createScenarioFromList(page: Page, name: string) {
  await openSettled(page, "/simulations");
  const form = region(page, "New scenario");
  await form.getByLabel("Name of the new scenario", { exact: true }).fill(name);
  await form.getByRole("button", { name: "Create scenario", exact: true }).click();
  await expect(page).toHaveURL(/\/simulations\/\d+$/);
  await expect(main(page).getByRole("heading", { level: 1, name, exact: true })).toBeVisible();
  return new URL(page.url()).pathname;
}

async function addOneOffPurchase(
  page: Page,
  scenarioPath: string,
  purchase: { label: string; account: string; date: string; amount: string },
) {
  await openSettled(page, `${scenarioPath}/modifications/new?type=one_off_purchase`);
  const form = main(page).locator("form");
  await form.getByRole("textbox", { name: "Label", exact: true }).fill(purchase.label);
  await chooseOption(form, "accountId", purchase.account);
  await setDate(form, "date", purchase.date);
  await form.getByRole("textbox", { name: "Amount", exact: true }).fill(purchase.amount);
  await form.getByRole("button", { name: "Add one-off purchase", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`${scenarioPath}$`));
  await expect(region(page, "Modifications")).toContainText(purchase.label);
}

async function addNewIncome(
  page: Page,
  scenarioPath: string,
  income: { label: string; account: string; date: string; amount: string },
) {
  await openSettled(page, `${scenarioPath}/modifications/new?type=income_change`);
  const form = main(page).locator("form");
  await form.getByRole("textbox", { name: "Label", exact: true }).fill(income.label);
  await chooseOption(form, "target", "New income");
  await chooseOption(form, "accountId", income.account);
  await form.getByRole("textbox", { name: "New amount", exact: true }).fill(income.amount);
  await setDate(form, "effectiveDate", income.date);
  await form.getByRole("button", { name: "Add income change", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`${scenarioPath}$`));
  await expect(region(page, "Modifications")).toContainText(income.label);
}

async function deleteScenarioIfPresent(page: Page, name: string) {
  await openSettled(page, "/simulations");
  const button = region(page, "Scenarios").getByRole("button", {
    name: `Delete ${name}`,
    exact: true,
  });
  if ((await button.count()) === 0) return;
  await button.click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete", exact: true }).click();
  await expect(button).toHaveCount(0);
}

async function expectBackBeforeHeading(page: Page, backName: string) {
  const back = main(page).getByRole("link", { name: backName, exact: true });
  const heading = main(page).getByRole("heading", { level: 1 });
  await expect(back).toBeVisible();
  await expect(heading).toBeVisible();
  const inOrder = await main(page).evaluate((root, linkText) => {
    const h1 = root.querySelector("h1");
    const link = [...root.querySelectorAll("a")].find(
      (node) => node.textContent?.trim() === linkText,
    );
    return (
      h1 !== null &&
      link !== undefined &&
      Boolean(link.compareDocumentPosition(h1) & Node.DOCUMENT_POSITION_FOLLOWING)
    );
  }, backName);
  expect(inOrder, `back link ${backName} precedes h1`).toBe(true);
}

async function expectIconAction(
  locator: Locator,
  expectedName: string,
  expectedTip: string,
  label: string,
) {
  await expect(locator, `${label}: visible`).toBeVisible();
  await expect(locator, `${label}: accessible name`).toHaveAccessibleName(expectedName);
  await expect(locator, `${label}: data-tip`).toHaveAttribute("data-tip", expectedTip);
  const box = await requireBox(locator);
  atLeast(box.width, 44, `${label}: width`);
  atLeast(box.height, 44, `${label}: height`);
}

async function expectNoEstimateOrHolo(page: Page, label: string) {
  const estimateTags = await main(page)
    .getByText("Estimate", { exact: true })
    .evaluateAll((nodes) => nodes.filter((node) => (node as HTMLElement).checkVisibility()).length);
  expect(estimateTags, `${label}: visible Estimate tags`).toBe(0);

  const holoSignals = await main(page).evaluate((root) => {
    const hits: string[] = [];
    for (const node of root.querySelectorAll<HTMLElement>("*")) {
      if (!node.checkVisibility()) continue;
      if (node.classList.contains("holo")) {
        hits.push(`${node.tagName.toLowerCase()}.holo`);
        continue;
      }
      for (const pseudo of [null, "::before", "::after"] as const) {
        const style = getComputedStyle(node, pseudo);
        if (style.filter.includes("blur(") && style.backgroundImage.includes("radial-gradient")) {
          hits.push(`${node.tagName.toLowerCase()}${pseudo ?? ""}`);
        }
      }
    }
    return hits;
  });
  expect(holoSignals, `${label}: holographic blur`).toEqual([]);
}

test("simulations Brume: list, scenario page and validation", async ({ page }, testInfo) => {
  test.setTimeout(300_000);
  const tag = `${testInfo.workerIndex}-${Date.now().toString(36).slice(-5)}`;
  const mainAccount = `Main ${tag}`;
  const archivedAccount = `Temp ${tag}`;
  const draftName = `Plan ${tag}`;
  const validateName = `Confirm ${tag}`;
  const refusedName = `Blocked ${tag}`;
  const opsName = `Ops ${tag}`;
  const renamedOpsName = `Renamed ${tag}`;
  const copiedOpsName = `${renamedOpsName} (copy)`;
  const sofaLabel = `Sofa ${tag}`;
  const bonusLabel = `Bonus ${tag}`;
  const validItemLabel = `Desk ${tag}`;
  const refusedItemLabel = `Chair ${tag}`;
  const futureDate = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);

  let draftPath = "";
  let validatePath = "";
  let refusedPath = "";
  let hasMainAccount = false;
  let hasArchivedAccount = false;
  let archivedTemp = false;
  let testFailed = false;

  await page.context().clearCookies({ name: "amounts" });
  await page.context().clearCookies({ name: "theme" });
  await page.setViewportSize({ width: 1440, height: 900 });

  try {
    await page.goto("/accounts");
    await addAccount(page, { name: mainAccount, openingDate: OPENING_DATE, openingBalance: "0" });
    hasMainAccount = true;
    await addAccount(page, {
      name: archivedAccount,
      openingDate: OPENING_DATE,
      openingBalance: "0",
    });
    hasArchivedAccount = true;

    refusedPath = await createScenarioFromList(page, refusedName);
    await addOneOffPurchase(page, refusedPath, {
      label: refusedItemLabel,
      account: archivedAccount,
      date: futureDate,
      amount: "90",
    });
    await archiveAccount(page, archivedAccount);
    archivedTemp = true;

    validatePath = await createScenarioFromList(page, validateName);
    await addOneOffPurchase(page, validatePath, {
      label: validItemLabel,
      account: mainAccount,
      date: futureDate,
      amount: "75",
    });

    await test.step("structure: one h1, back links, sections, preserved ids, and 960/640 px widths", async () => {
      await openSettled(page, "/simulations");
      await expect(main(page).getByRole("heading", { level: 1 })).toHaveCount(1);
      await expect(main(page).locator("#scenarios")).toBeVisible();
      await expect(main(page).locator("#new-scenario-heading")).toBeVisible();
      await expect(main(page).locator(".row-actions").first()).toBeVisible();
      await expect(region(page, "New scenario")).toBeVisible();
      await expect(region(page, "Scenarios")).toBeVisible();
      near(await contentWidth(page), 960, "/simulations content width");

      draftPath = await createScenarioFromList(page, draftName);
      const draftHeading = main(page).getByRole("heading", { level: 1, name: draftName });
      await expect(main(page).getByRole("heading", { level: 1 })).toHaveCount(1);
      await expect(draftHeading).toBeVisible();
      await expectBackBeforeHeading(page, "Simulations");
      await expect(main(page).locator("#modifications")).toBeVisible();
      await expect(main(page).locator("#add-modification")).toBeVisible();
      near(await contentWidth(page), 960, "draft scenario content width");

      await addOneOffPurchase(page, draftPath, {
        label: sofaLabel,
        account: mainAccount,
        date: futureDate,
        amount: "150",
      });
      await addNewIncome(page, draftPath, {
        label: bonusLabel,
        account: mainAccount,
        date: futureDate,
        amount: "500",
      });
      await expect(main(page).locator(".row-actions").first()).toBeVisible();

      await openSettled(page, `${draftPath}/validate`);
      await expect(main(page).getByRole("heading", { level: 1 })).toHaveCount(1);
      await expectBackBeforeHeading(page, draftName);
      await expect(main(page).locator("#validate-changes")).toBeVisible();
      await expect(region(page, "Changes to your planned items")).toBeVisible();
      near(await contentWidth(page), 640, "valid validation content width");

      await openSettled(page, `${refusedPath}/validate`);
      await expect(main(page).getByRole("heading", { level: 1 })).toHaveCount(1);
      await expectBackBeforeHeading(page, refusedName);
      await expect(main(page).locator("#validate-refusal")).toBeVisible();
      near(await contentWidth(page), 640, "refused validation content width");
    });

    await test.step("validation: valid draft validates into read-only with created items; refused draft shows Problem error alerts, edit links and no validate button", async () => {
      await openSettled(page, `${validatePath}/validate`);
      const changesSection = region(page, "Changes to your planned items");
      await expect(changesSection.getByRole("listitem")).toHaveCount(1);
      await expect(changesSection).toContainText(`New planned item ${validItemLabel}`);
      expect(await primaryActions(page), "single primary action on validate").toEqual([
        `Validate ${validateName}`,
      ]);

      await main(page)
        .getByRole("button", { name: `Validate ${validateName}`, exact: true })
        .click();
      await expect(page).toHaveURL(new RegExp(`${validatePath}$`));
      const validatedHeading = main(page).getByRole("heading", {
        level: 1,
        name: validateName,
        exact: true,
      });
      await expect(validatedHeading).toBeVisible();
      await expect(validatedHeading, "h1 focused after validation").toBeFocused();
      await expect(main(page).getByText(/^Validated on /)).toBeVisible();
      await expect(
        main(page).getByText("Read only. Its changes are now planned items."),
      ).toBeVisible();

      await expect(main(page).locator("#add-modification")).toHaveCount(0);
      await expect(main(page).getByRole("link", { name: `Compare ${validateName}` })).toHaveCount(
        0,
      );
      await expect(main(page).getByRole("link", { name: `Validate ${validateName}` })).toHaveCount(
        0,
      );
      await expect(main(page).getByRole("button", { name: `Rename ${validateName}` })).toHaveCount(
        0,
      );
      await expect(
        region(page, "Modifications").getByRole("link", { name: `Edit ${validItemLabel}` }),
      ).toHaveCount(0);
      await expect(
        region(page, "Modifications").getByRole("button", { name: `Delete ${validItemLabel}` }),
      ).toHaveCount(0);

      await expect(main(page).locator("#planned-created")).toBeVisible();
      near(await contentWidth(page), 960, "validated scenario content width");
      const createdSection = region(page, "Planned items created");
      const createdLink = createdSection.getByRole("link", { name: new RegExp(validItemLabel) });
      await expect(createdLink).toBeVisible();
      await expect(createdLink).toHaveAttribute("href", /^\/planned\/\d+\/edit$/);

      await openSettled(page, `${refusedPath}/validate`);
      const refusalSection = region(page, `${refusedName} cannot be validated`);
      const refusedRows = refusalSection.getByRole("listitem");
      await expect(refusedRows).toHaveCount(1);
      const negativeColor = await tokenColor(page, "--color-negative");
      for (const row of await refusedRows.all()) {
        const alert = row.getByRole("alert");
        await expect(alert).toBeVisible();
        await expect(alert).toContainText("Problem:");
        await expect(alert.locator("strong")).toHaveCSS("color", negativeColor);
        const editLink = row.getByRole("link", { name: new RegExp(`^Edit `) });
        await expect(editLink).toBeVisible();
        await expect(editLink).toHaveAttribute(
          "href",
          new RegExp(`^${refusedPath}/modifications/\\d+/edit$`),
        );
      }
      await expect(main(page).getByRole("button", { name: /^Validate / })).toHaveCount(0);
      expect(await primaryActions(page), "no primary action on refused validate").toEqual([]);
    });

    await test.step("status tags: Reference, Draft and Validated on {date} are 26 px tall", async () => {
      await openSettled(page, "/simulations");
      const refPill = scenarioRow(page, "Constant pace").getByText("Reference", { exact: true });
      const draftPill = scenarioRow(page, draftName).getByText("Draft", { exact: true });
      const validatedPill = scenarioRow(page, validateName).getByText(/^Validated on /);
      near((await requireBox(refPill)).height, 26, "list Reference tag height");
      near((await requireBox(draftPill)).height, 26, "list Draft tag height");
      near((await requireBox(validatedPill)).height, 26, "list Validated tag height");

      await openSettled(page, draftPath);
      near(
        (await requireBox(main(page).getByText("Draft", { exact: true }))).height,
        26,
        "draft scenario Draft tag height",
      );

      await openSettled(page, validatePath);
      near(
        (await requireBox(main(page).getByText(/^Validated on /))).height,
        26,
        "validated scenario Validated tag height",
      );

      await openSettled(page, `${draftPath}/validate`);
      near(
        (await requireBox(main(page).getByText("Draft", { exact: true }))).height,
        26,
        "validate page Draft tag height",
      );
    });

    await test.step("Add a modification menu: keyboard open/Tab/Escape, outside click, floating surface styles, fits 375 px and last entry clickable", async () => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await openSettled(page, draftPath);
      const summary = main(page).locator("#add-modification");
      const details = summary.locator("xpath=..");
      const menu = details.locator("ul");

      await summary.focus();
      await page.keyboard.press("Enter");
      await expect(details).toHaveAttribute("open", "");
      await expect(menu).toBeVisible();
      await expect(menu.getByRole("link")).toHaveCount(8);

      await page.keyboard.press("Tab");
      await expect(menu.getByRole("link").first()).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(menu.getByRole("link").nth(1)).toBeFocused();

      await page.keyboard.press("Escape");
      await expect(details).not.toHaveAttribute("open", "");
      await expect(menu).toBeHidden();
      await expect(summary).toBeFocused();

      await page.keyboard.press("Enter");
      await expect(menu).toBeVisible();
      await main(page).getByRole("heading", { level: 1 }).click();
      await expect(menu).toBeHidden();

      await summary.focus();
      await page.keyboard.press("Enter");
      await menu.getByRole("link").last().focus();
      await page.keyboard.press("Tab");
      await expect(menu, "closed once the focus leaves it").toBeHidden();

      await summary.click();
      await expect(menu).toBeVisible();
      const [shadow, radius, borderWidth, borderStyle, bgColor] = await stylesOf(menu, [
        "box-shadow",
        "border-top-left-radius",
        "border-top-width",
        "border-top-style",
        "background-color",
      ]);
      expect(shadow, "menu box-shadow").toBe("none");
      expect(radius, "menu border-radius").toBe("16px");
      expect(borderWidth, "menu border-width").toBe("1px");
      expect(borderStyle, "menu border-style").toBe("solid");
      expect((await rgbaOf(page, bgColor!)).a, "menu background opaque").toBe(1);

      await page.setViewportSize({ width: 375, height: 667 });
      await expectNoHorizontalScroll(page, 375);
      const menuBox = await requireBox(menu);
      expect(menuBox.x, "375: menu left edge inside viewport").toBeGreaterThanOrEqual(0);
      expect(menuBox.x + menuBox.width, "375: menu right edge inside viewport").toBeLessThanOrEqual(
        375.5,
      );

      const lastItem = menu.getByRole("link").last();
      await lastItem.scrollIntoViewIfNeeded();
      const lastHit = await lastItem.evaluate((link) => {
        const rect = link.getBoundingClientRect();
        const nav = document.querySelector<HTMLElement>('nav[aria-label="Main"]');
        const navRect = nav?.getBoundingClientRect();
        const hit = document.elementFromPoint(
          rect.left + rect.width / 2,
          rect.top + rect.height / 2,
        );
        return {
          hitInsideLink: hit !== null && link.contains(hit),
          hitTag: hit ? `${hit.tagName.toLowerCase()}.${hit.className}` : null,
          linkBottom: Math.round(rect.bottom),
          navTop: navRect ? Math.round(navRect.top) : null,
        };
      });
      expect(lastHit.hitInsideLink, `375: last entry clickable (${JSON.stringify(lastHit)})`).toBe(
        true,
      );
      await lastItem.click({ timeout: 5_000 });
      await expect(page).toHaveURL(new RegExp(`${draftPath}/modifications/new\\?type=life_event$`));
      await page.goBack();
      await expect(summary).toBeVisible();
      await expect(menu, "closed when the page comes back").toBeHidden();
      await page.setViewportSize({ width: 1440, height: 900 });
    });

    await test.step("estimate signal: no visible Estimate tag and no holographic blur on the three pages", async () => {
      for (const path of [
        "/simulations",
        draftPath,
        validatePath,
        `${draftPath}/validate`,
        `${refusedPath}/validate`,
      ]) {
        await openSettled(page, path);
        await expectNoEstimateOrHolo(page, path);
      }
    });

    await test.step("amounts: uncoloured, signed, inside Amount, and blurred by Hide amounts on the three pages", async () => {
      await openSettled(page, "/simulations");
      expect(await amountsOutsideMarkers(page), "/simulations outside [data-amount]").toEqual([]);

      await openSettled(page, draftPath);
      const draftAmounts = main(page).locator("[data-amount]:visible");
      await expect(draftAmounts).toHaveCount(2);
      await expect(draftAmounts.nth(0)).toHaveText(`${MINUS}€150.00`);
      await expect(draftAmounts.nth(1)).toHaveText("+€500.00");
      expect(await colouredAmounts(page), "draft coloured amounts").toEqual([]);
      expect(await amountsOutsideMarkers(page), "draft outside [data-amount]").toEqual([]);

      await openSettled(page, `${draftPath}/validate`);
      const validateAmounts = main(page).locator("[data-amount]:visible");
      await expect(validateAmounts).toHaveCount(2);
      await expect(validateAmounts.nth(0)).toHaveText(`${MINUS}€150.00`);
      await expect(validateAmounts.nth(1)).toHaveText("+€500.00");
      expect(await colouredAmounts(page), "validate coloured amounts").toEqual([]);
      expect(await amountsOutsideMarkers(page), "validate outside [data-amount]").toEqual([]);

      await openSettled(page, validatePath);
      const validatedAmounts = main(page).locator("[data-amount]:visible");
      await expect(validatedAmounts).toHaveCount(1);
      await expect(validatedAmounts.first()).toHaveText(`${MINUS}€75.00`);
      expect(await colouredAmounts(page), "validated coloured amounts").toEqual([]);
      expect(await amountsOutsideMarkers(page), "validated outside [data-amount]").toEqual([]);

      await hideButton(page).click();
      await expect(showButton(page)).toHaveAttribute("aria-pressed", "true");
      await expectAllAmountsBlurred(page, validatePath);

      await openSettled(page, "/simulations");
      await expect(showButton(page)).toHaveAttribute("aria-pressed", "true");
      expect(
        await amountsOutsideMarkers(page),
        "/simulations hidden outside [data-amount]",
      ).toEqual([]);

      await openSettled(page, draftPath);
      await expectAllAmountsBlurred(page, draftPath);

      await openSettled(page, `${draftPath}/validate`);
      await expectAllAmountsBlurred(page, `${draftPath}/validate`);

      await showButton(page).click();
      await expect(hideButton(page)).toHaveAttribute("aria-pressed", "false");
      await expect(main(page).locator("[data-amount]:visible").first()).toHaveCSS("filter", "none");
    });

    await test.step("layout, axe and icon actions: no horizontal scroll or serious axe violations across widths and themes (menu open included), 44 px icon actions with names and tooltips", async () => {
      await openSettled(page, "/simulations");
      const row = scenarioRow(page, draftName);
      await expectIconAction(
        row.getByRole("button", { name: `Rename ${draftName}`, exact: true }),
        `Rename ${draftName}`,
        "Rename",
        "list Rename",
      );
      await expectIconAction(
        row.getByRole("button", { name: `Duplicate ${draftName}`, exact: true }),
        `Duplicate ${draftName}`,
        "Duplicate",
        "list Duplicate",
      );
      await expectIconAction(
        row.getByRole("button", { name: `Delete ${draftName}`, exact: true }),
        `Delete ${draftName}`,
        "Delete",
        "list Delete",
      );
      await expectSoundAtEveryWidth(page, "/simulations");

      await openSettled(page, draftPath);
      await expectIconAction(
        main(page).getByRole("button", { name: `Rename ${draftName}`, exact: true }),
        `Rename ${draftName}`,
        "Rename",
        "scenario Rename",
      );
      await expectIconAction(
        main(page).getByRole("button", { name: `Duplicate ${draftName}`, exact: true }),
        `Duplicate ${draftName}`,
        "Duplicate",
        "scenario Duplicate",
      );
      await expectIconAction(
        main(page).getByRole("button", { name: `Delete ${draftName}`, exact: true }),
        `Delete ${draftName}`,
        "Delete",
        "scenario Delete",
      );
      await expectIconAction(
        region(page, "Modifications").getByRole("button", {
          name: `Move ${sofaLabel} down`,
          exact: true,
        }),
        `Move ${sofaLabel} down`,
        "Move down",
        "modification Move down",
      );
      await expectIconAction(
        region(page, "Modifications").getByRole("link", {
          name: `Edit ${sofaLabel}`,
          exact: true,
        }),
        `Edit ${sofaLabel}`,
        "Edit",
        "modification Edit",
      );
      await expectIconAction(
        region(page, "Modifications").getByRole("button", {
          name: `Delete ${sofaLabel}`,
          exact: true,
        }),
        `Delete ${sofaLabel}`,
        "Delete",
        "modification Delete",
      );
      await expectSoundAtEveryWidth(page, draftPath);

      for (const scheme of SCHEMES) {
        await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
        for (const width of [375, 1440] as const) {
          await page.setViewportSize({ width, height: 900 });
          await openSettled(page, draftPath);
          const summary = main(page).locator("#add-modification");
          await summary.click();
          await expect(summary.locator("xpath=..").locator("ul")).toBeVisible();
          await expectNoHorizontalScroll(page, width);
          expect(await seriousViolations(page), `open menu ${scheme} ${width}`).toEqual([]);
        }
      }
      await page.emulateMedia({ colorScheme: "light", reducedMotion: "no-preference" });
      await page.setViewportSize({ width: 1440, height: 900 });

      for (const path of [`${draftPath}/validate`, `${refusedPath}/validate`, validatePath]) {
        await openSettled(page, path);
        await expectSoundAtEveryWidth(page, path);
      }
    });

    await test.step("list stacking and scenario actions: rows stack at 375 px keeping table roles; rename, duplicate and delete work including by keyboard", async () => {
      await createScenarioFromList(page, opsName);
      await page.setViewportSize({ width: 375, height: 900 });
      await openSettled(page, "/simulations");

      const table = region(page, "Scenarios").getByRole("table");
      await expect(table).toBeVisible();
      await expect(table.getByRole("columnheader")).toHaveCount(3);
      const scrollRegion = region(page, "Scenarios").getByRole("region").first();
      expect(await scrollRegion.evaluate((node) => node.scrollWidth - node.clientWidth)).toBe(0);

      const row = scenarioRow(page, draftName);
      const nameHeader = row.getByRole("rowheader");
      const statusCell = row.getByRole("cell").nth(0);
      const actionsCell = row.getByRole("cell").nth(1);
      await expect(nameHeader).toBeVisible();
      await expect(statusCell).toContainText("2 modifications");
      await expect(row.getByRole("cell")).toHaveCount(2);

      const [nameBox, statusBox, actionsBox] = await Promise.all([
        requireBox(nameHeader),
        requireBox(statusCell),
        requireBox(actionsCell),
      ]);
      expect(statusBox.y, "375: status below name").toBeGreaterThanOrEqual(
        nameBox.y + nameBox.height - 1,
      );
      expect(actionsBox.y, "375: actions below status").toBeGreaterThanOrEqual(
        statusBox.y + statusBox.height - 1,
      );

      await page.setViewportSize({ width: 1440, height: 900 });

      const renameButton = scenarioRow(page, opsName).getByRole("button", {
        name: `Rename ${opsName}`,
        exact: true,
      });
      await renameButton.focus();
      await page.keyboard.press("Enter");
      const renameDialog = page.getByRole("dialog", { name: `Rename ${opsName}` });
      await expect(renameDialog).toBeVisible();
      await expect(
        renameDialog.getByRole("button", { name: "Keep it", exact: true }),
      ).toBeFocused();
      const nameField = renameDialog.getByRole("textbox", { name: "Name", exact: true });
      await nameField.focus();
      await page.keyboard.press("ControlOrMeta+A");
      await page.keyboard.type(renamedOpsName);
      await page.keyboard.press("Enter");
      await expect(toast(page, "Scenario renamed.")).toBeVisible();
      await expect(scenarioRow(page, renamedOpsName)).toBeVisible();

      await scenarioRow(page, renamedOpsName)
        .getByRole("button", { name: `Duplicate ${renamedOpsName}`, exact: true })
        .click();
      await expect(page).toHaveURL(/\/simulations\/\d+$/);
      await expect(
        main(page).getByRole("heading", { level: 1, name: copiedOpsName, exact: true }),
      ).toBeVisible();
      await expect(toast(page, `${copiedOpsName} is a new draft.`)).toBeVisible();

      await openSettled(page, "/simulations");
      const deleteCopy = scenarioRow(page, copiedOpsName).getByRole("button", {
        name: `Delete ${copiedOpsName}`,
        exact: true,
      });
      await deleteCopy.focus();
      await page.keyboard.press("Enter");
      const deleteDialog = page.getByRole("dialog", { name: `Delete ${copiedOpsName}?` });
      await expect(deleteDialog).toBeVisible();
      await expect(
        deleteDialog.getByRole("button", { name: "Keep it", exact: true }),
      ).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(deleteDialog.getByRole("button", { name: "Delete", exact: true })).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(toast(page, "Scenario deleted.")).toBeVisible();
      await expect(scenarioRow(page, copiedOpsName)).toHaveCount(0);
      await expect(
        region(page, "Scenarios").getByRole("heading", { name: "Scenarios" }),
        "focus after the row left",
      ).toBeFocused();

      await deleteScenarioIfPresent(page, renamedOpsName);
    });

    await test.step("deleting the last modification moves the focus to Add a modification", async () => {
      const path = await createScenarioFromList(page, opsName);
      await addOneOffPurchase(page, path, {
        label: sofaLabel,
        account: mainAccount,
        date: futureDate,
        amount: "10",
      });
      // Reached by links: the first scenario page stays in the document, hidden.
      await openSettled(page, draftPath);
      await main(page).getByRole("link", { name: "Simulations", exact: true }).click();
      await scenarioRow(page, opsName).getByRole("link", { name: opsName, exact: true }).click();
      await main(page)
        .getByRole("button", { name: `Delete ${sofaLabel}`, exact: true })
        .click();
      await page.getByRole("dialog").getByRole("button", { name: "Delete", exact: true }).click();
      await expect(main(page).getByText(sofaLabel)).toHaveCount(0);
      await expect(
        main(page).getByRole("group").locator("#add-modification:visible"),
      ).toBeFocused();
      await deleteScenarioIfPresent(page, opsName);
    });

    await test.step("reduced motion: caret and menu do not animate", async () => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await openSettled(page, draftPath);
      const summary = main(page).locator("#add-modification");
      const caret = summary.locator('span[aria-hidden="true"]');
      const menu = summary.locator("xpath=..").locator("ul");

      await page.emulateMedia({ reducedMotion: "no-preference" });
      await summary.click();
      await expect(menu).toBeVisible();
      const [movingCaret] = await stylesOf(caret, ["transition-duration"]);
      expect(movingCaret, "caret transitions without reduced motion").not.toMatch(NO_DURATION);

      await page.emulateMedia({ reducedMotion: "reduce" });
      const [stillCaret] = await stylesOf(caret, ["transition-duration"]);
      const [stillMenuTransition, stillMenuAnimation] = await stylesOf(menu, [
        "transition-duration",
        "animation-duration",
      ]);
      expect(stillCaret, "caret transition under reduced motion").toMatch(NO_DURATION);
      expect(stillMenuTransition, "menu transition under reduced motion").toMatch(NO_DURATION);
      expect(stillMenuAnimation, "menu animation under reduced motion").toMatch(NO_DURATION);
      await page.emulateMedia({ reducedMotion: "no-preference" });
    });
  } catch (error) {
    testFailed = true;
    throw error;
  } finally {
    try {
      await page.context().clearCookies({ name: "amounts" });
      await page.context().clearCookies({ name: "theme" });
      await page.emulateMedia({ colorScheme: "light", reducedMotion: "no-preference" });
      await page.setViewportSize({ width: 1440, height: 900 });

      await openSettled(page, "/planned");
      if ((await main(page).getByRole("rowheader", { name: validItemLabel }).count()) > 0) {
        await deletePlannedItem(page, validItemLabel);
      }
      for (const name of [
        draftName,
        validateName,
        refusedName,
        opsName,
        renamedOpsName,
        copiedOpsName,
      ]) {
        await deleteScenarioIfPresent(page, name);
      }
      if (hasMainAccount) {
        await openSettled(page, "/accounts");
        const active = region(page, "Active accounts");
        if ((await active.getByRole("row").filter({ hasText: mainAccount }).count()) > 0) {
          await archiveAccount(page, mainAccount);
        }
      }
      if (hasArchivedAccount && !archivedTemp) {
        await openSettled(page, "/accounts");
        const active = region(page, "Active accounts");
        if ((await active.getByRole("row").filter({ hasText: archivedAccount }).count()) > 0) {
          await archiveAccount(page, archivedAccount);
        }
      }
    } catch (cleanupError) {
      if (!testFailed && testInfo.errors.length === 0) throw cleanupError;
    }
  }
});
