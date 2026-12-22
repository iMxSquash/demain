import { expect, test, type Page } from "@playwright/test";

import {
  addAccount,
  addOutflow,
  addPlannedExpense,
  archiveAccount,
  deletePlannedItem,
  deleteTransaction,
  openSettled,
  setDate,
} from "./forms";
import {
  expectAllAmountsBlurred,
  expectSoundAtEveryWidth,
  near,
  nestedCards,
  requireBox,
  stylesOf,
} from "./layout";

const MINUS = "\u2212";

const main = (page: Page) => page.getByRole("main");
const capsule = (page: Page) => page.getByRole("navigation", { name: "Main" });
const toastStatus = (page: Page) =>
  page.getByRole("region", { name: "Notifications" }).getByRole("status");
const setWidth = (page: Page, width: number) => page.setViewportSize({ width, height: 900 });

const dueCardOf = (page: Page, name: string) =>
  main(page).locator("li form").filter({ hasText: name });

const calendarLinkOf = (page: Page, name: string) =>
  main(page).getByRole("link", { name: `Link a transaction, ${name},` });

test("to pay and link: cards, keyboard payment, navigation, filters, responsive list, hide amounts and keyboard linking", async ({
  page,
}, testInfo) => {
  test.setTimeout(240_000);
  const tag = `${testInfo.workerIndex}-${Date.now()}`;
  const account = `Due ${tag}`;
  const overdueName = `Overdue bill ${tag}`;
  const todayName = `Today bill ${tag}`;
  const upcomingName = `Upcoming bill ${tag}`;
  const outflowLabel = `Unlinked payment ${tag}`;

  await page.context().clearCookies({ name: "amounts" });
  await page.context().clearCookies({ name: "theme" });
  await setWidth(page, 1440);

  // Take today's date from the server, not from the test runner.
  await page.goto("/");
  const today = (await page
    .getByRole("region", { name: "Home", exact: true })
    .locator("time")
    .getAttribute("datetime"))!;
  const [year, month] = today.split("-").map(Number) as [number, number];
  const overdueDate = new Date(Date.UTC(year, month - 2, 1)).toISOString().slice(0, 10);

  const upcomingDate = new Date(Date.parse(today) + 7 * 86_400_000).toISOString().slice(0, 10);

  await page.goto("/accounts");
  await addAccount(page, { name: account, openingDate: overdueDate });
  await addPlannedExpense(page, {
    name: overdueName,
    account,
    date: overdueDate,
    amount: "45",
  });
  await addPlannedExpense(page, {
    name: todayName,
    account,
    date: today,
    amount: "32.50",
  });
  await addPlannedExpense(page, {
    name: upcomingName,
    account,
    date: upcomingDate,
    amount: "12",
  });
  await addOutflow(page, account, outflowLabel, "32.50");

  let linkHref = "";

  try {
    await test.step("/planned/due has one h1 with id to-pay-heading, h2 sections, one card per occurrence and no nested cards", async () => {
      await setWidth(page, 1440);
      await page.goto("/planned/due");

      const h1 = page.getByRole("heading", { level: 1 });
      await expect(h1).toHaveCount(1);
      await expect(h1).toHaveText("To pay");
      await expect(h1).toHaveAttribute("id", "to-pay-heading");

      await expect(
        main(page).getByRole("heading", { level: 2, name: "Due", exact: true }),
      ).toBeVisible();
      const sectionCount = await main(page).locator("section").count();
      await expect(main(page).getByRole("heading", { level: 2 })).toHaveCount(sectionCount);

      await expect(dueCardOf(page, overdueName)).toHaveCount(1);
      await expect(dueCardOf(page, todayName)).toHaveCount(1);
      expect(await nestedCards(page)).toEqual([]);
    });

    await test.step("card measures match 1440 px and 375 px with a 44x44 mark button", async () => {
      const card = dueCardOf(page, overdueName);
      const markButton = card.getByRole("button", {
        name: `Mark as paid, ${overdueName}`,
      });

      await setWidth(page, 1440);
      await expect(card).toHaveCSS("padding", "24px");
      await expect(card).toHaveCSS("border-top-left-radius", "28px");
      const [columns, rowGap, columnGap] = await stylesOf(card, [
        "grid-template-columns",
        "row-gap",
        "column-gap",
      ]);
      const tracks = columns!.split(" ");
      expect(tracks).toHaveLength(4);
      expect(tracks.slice(1)).toEqual(["176px", "160px", "44px"]);
      expect(rowGap).toBe("16px");
      expect(columnGap).toBe("16px");

      const wideButton = await requireBox(markButton);
      near(wideButton.width, 44, "1440: mark button width");
      near(wideButton.height, 44, "1440: mark button height");

      await setWidth(page, 375);
      await expect(card).toHaveCSS("padding", "20px");
      await expect(card).toHaveCSS("border-top-left-radius", "24px");
      const [narrowColumns] = await stylesOf(card, ["grid-template-columns"]);
      expect(narrowColumns!.split(" ")).toHaveLength(1);

      const narrowButton = await requireBox(markButton);
      near(narrowButton.width, 44, "375: mark button width");
      near(narrowButton.height, 44, "375: mark button height");

      await setWidth(page, 1440);
    });

    await test.step("the overdue card shows an Overdue span with a 15 px svg and an unsigned amount field with its currency symbol", async () => {
      const card = dueCardOf(page, overdueName);
      const badge = card.locator("span").filter({ hasText: /^Overdue$/ });
      await expect(badge).toHaveCount(1);
      await expect(badge).toBeVisible();
      expect(await badge.evaluate((node) => node.closest("button"))).toBeNull();

      const svgBox = await requireBox(badge.locator("svg"));
      near(svgBox.width, 15, "Overdue icon width");

      const amountField = card.getByRole("textbox", {
        name: `Amount of ${overdueName}`,
      });
      await expect(amountField).toHaveValue("45.00");
      expect(await amountField.inputValue()).not.toMatch(/^[+\-\u2212]/);

      const currencySymbol = amountField.locator("xpath=../following-sibling::span[1]");
      await expect(currencySymbol).toHaveText("€");
      await expect(currencySymbol).toBeVisible();
      const fieldBox = await requireBox(amountField);
      const symbolBox = await requireBox(currencySymbol);
      expect(symbolBox.x).toBeGreaterThan(fieldBox.x);
      expect(symbolBox.x + symbolBox.width).toBeLessThanOrEqual(fieldBox.x + fieldBox.width);
    });

    await test.step("no horizontal scroll and no serious axe violation across widths and themes on /planned/due and /planned/link", async () => {
      await expectSoundAtEveryWidth(page, "/planned/due");

      await setWidth(page, 1440);
      await page.goto("/calendar/lines");
      const linkAction = calendarLinkOf(page, todayName);
      await expect(linkAction).toBeVisible();
      linkHref = (await linkAction.getAttribute("href"))!;
      expect(linkHref).toMatch(/^\/planned\/link\?/);

      await page.goto(linkHref);
      await expect(
        page.getByRole("heading", { level: 1, name: "Link a transaction" }),
      ).toBeVisible();
      await expect(
        main(page).getByRole("table").getByRole("rowheader", { name: outflowLabel }),
      ).toBeVisible();
      await expectSoundAtEveryWidth(page, "/planned/link");
    });

    await test.step("keyboard only on /planned/due edits amount, marks paid with Enter, moves focus and records the changed amount", async () => {
      await setWidth(page, 1440);
      await page.goto("/planned/due");
      const card = dueCardOf(page, overdueName);
      await expect(card).toBeVisible();

      const nextFocusId = await main(page)
        .locator("li form")
        .evaluateAll((forms, name) => {
          const index = forms.findIndex((form) => form.textContent?.includes(name));
          const nextForm = forms[index + 1];
          return (
            nextForm?.querySelector<HTMLButtonElement>('button[type="submit"]')?.id ??
            "to-pay-heading"
          );
        }, overdueName);

      const amountField = card.getByRole("textbox", {
        name: `Amount of ${overdueName}`,
      });
      const markButton = card.getByRole("button", {
        name: `Mark as paid, ${overdueName}`,
      });

      await amountField.focus();
      await expect(amountField).toBeFocused();
      await page.keyboard.press("ControlOrMeta+a");
      await page.keyboard.type("48.75");
      await expect(amountField).toHaveValue("48.75");

      await page.keyboard.press("Tab");
      await expect(markButton).toBeFocused();
      await page.keyboard.press("Enter");

      await expect(toastStatus(page)).toContainText(`${overdueName} marked as paid.`);
      await expect(card).toHaveCount(0);
      await expect(page.locator(`[id="${nextFocusId}"]`)).toBeFocused();

      await page.goto("/transactions");
      const recordedRow = main(page)
        .getByRole("table")
        .getByRole("row")
        .filter({ hasText: overdueName });
      await expect(recordedRow).toBeVisible();
      await expect(recordedRow.locator("[data-amount]")).toHaveText(`${MINUS}€48.75`);
    });

    await test.step("a message under the amount moves neither the date nor the button", async () => {
      await page.goto("/planned/due");
      const card = dueCardOf(page, todayName);
      const amountField = card.getByRole("textbox", { name: /^Amount of/ });
      const markButton = card.getByRole("button", { name: /^Mark as paid/ });
      const dateField = card.getByRole("button", { name: /^Date of/ });
      // Retried: a page that still settles moves between two measures.
      const expectAligned = () =>
        expect(async () => {
          const [amount, date, button] = await Promise.all(
            [amountField, dateField, markButton].map(requireBox),
          );
          expect(date!.y).toBeCloseTo(amount!.y, 0);
          expect(button!.y + button!.height).toBeCloseTo(amount!.y + amount!.height, 0);
        }).toPass({ timeout: 5_000 });

      await expectAligned();
      await amountField.fill("");
      await amountField.pressSequentially("45.");
      await amountField.press("Tab");
      await expect(amountField).toHaveAttribute("aria-invalid", "true");
      await expectAligned();
    });

    await test.step("paying the last card moves the focus to the title", async () => {
      await page.goto("/planned/due");
      const card = main(page).locator("li form").last();
      await expect(card).toContainText(upcomingName);
      await setDate(card, "date", today);
      await card.getByRole("button", { name: /^Mark as paid/ }).press("Enter");

      await expect(toastStatus(page)).toContainText(`${upcomingName} marked as paid.`);
      await expect(dueCardOf(page, upcomingName)).toHaveCount(0);
      await expect(page.locator("#to-pay-heading")).toBeFocused();
    });

    await test.step("capsule navigation marks Calendar current on /planned/due and /planned/link, not Planned", async () => {
      await setWidth(page, 1440);
      for (const path of ["/planned/due", linkHref]) {
        await page.goto(path);
        await expect(capsule(page).getByRole("link", { name: "Calendar" })).toHaveAttribute(
          "aria-current",
          "page",
        );
        await expect(capsule(page).getByRole("link", { name: "Planned" })).not.toHaveAttribute(
          "aria-current",
          "page",
        );
      }
    });

    await test.step("following Link a transaction by keyboard opens /planned/link with back link before h1, dashed card, search landmark and status count", async () => {
      await setWidth(page, 1440);
      await page.goto("/calendar/lines");
      const linkAction = calendarLinkOf(page, todayName);
      await linkAction.focus();
      await expect(linkAction).toBeFocused();
      await page.keyboard.press("Enter");

      await expect(page).toHaveURL(/\/planned\/link\?/);
      const backLink = main(page).getByRole("link", { name: "Back to the calendar" });
      const heading = page.getByRole("heading", { level: 1, name: "Link a transaction" });
      await expect(backLink).toBeVisible();
      await expect(heading).toBeVisible();

      const backBeforeHeading = await main(page).evaluate((root) => {
        const h1 = root.querySelector("h1");
        const back = [...root.querySelectorAll("a")].find(
          (link) => link.textContent?.trim() === "Back to the calendar",
        );
        return (
          h1 !== null &&
          back !== undefined &&
          Boolean(back.compareDocumentPosition(h1) & Node.DOCUMENT_POSITION_FOLLOWING)
        );
      });
      expect(backBeforeHeading).toBe(true);
      const backBox = await requireBox(backLink);
      const headingBox = await requireBox(heading);
      expect(backBox.y + backBox.height).toBeLessThanOrEqual(headingBox.y + 1);

      const filters = main(page).getByRole("search", {
        name: "Filter the transactions",
        exact: true,
      });
      await expect(filters).toBeVisible();
      await expect(filters.getByRole("textbox", { name: "Search" })).toBeVisible();
      await expect(filters.getByLabel("From")).toBeVisible();
      await expect(filters.getByLabel("To")).toBeVisible();
      await expect(filters.getByRole("button", { name: "Show", exact: true })).toBeVisible();

      const occurrenceCard = filters.locator("xpath=preceding-sibling::div[1]");
      await expect(occurrenceCard).toContainText(todayName);
      await expect(occurrenceCard).toHaveCSS("border-top-style", "dashed");
      await expect(occurrenceCard).toHaveCSS("border-top-width", "1px");

      await expect(main(page).getByRole("status")).toHaveText(/^\d+ transactions?$/);
    });

    await test.step("filtering handles empty matches then finds the transaction by text and dates", async () => {
      const filters = main(page).getByRole("search", {
        name: "Filter the transactions",
        exact: true,
      });
      await filters.getByRole("textbox", { name: "Search" }).fill(`no-match-${tag}`);
      await filters.getByRole("button", { name: "Show", exact: true }).click();

      await expect(main(page).getByRole("status")).toHaveText("0 transactions");
      await expect(main(page).getByText("No unlinked transaction matches.")).toBeVisible();

      await filters.getByRole("textbox", { name: "Search" }).fill(outflowLabel);
      await setDate(filters, "from", today);
      await setDate(filters, "to", today);
      await filters.getByRole("button", { name: "Show", exact: true }).click();

      await expect(page).toHaveURL((url) => url.searchParams.get("from") === today);
      await expect(page).toHaveURL((url) => url.searchParams.get("to") === today);
      await expect(main(page).getByRole("status")).toHaveText("1 transaction");
      await expect(
        main(page).getByRole("table").getByRole("rowheader", { name: outflowLabel }),
      ).toBeVisible();
    });

    await test.step("at 1440 px a table with visually hidden caption and Action column shows; at 375 px it swaps to a stacked list", async () => {
      await setWidth(page, 1440);
      const table = main(page).getByRole("table");
      await expect(table).toBeVisible();
      const caption = table.locator("caption");
      await expect(caption).toHaveText(`Unlinked transactions of ${account}, in EUR`);
      const captionBox = await requireBox(caption);
      expect(captionBox.width).toBeLessThanOrEqual(1);
      await expect(table.getByRole("columnheader", { name: "Action", exact: true })).toBeVisible();
      await expect(main(page).locator("ul")).toBeHidden();

      await setWidth(page, 375);
      await expect(main(page).locator("table")).toBeHidden();
      const list = main(page).getByRole("list");
      await expect(list).toBeVisible();
      await expect(list.getByRole("listitem").filter({ hasText: outflowLabel })).toBeVisible();

      await setWidth(page, 1440);
    });

    await test.step("Hide amounts blurs figures on /planned/link and omits the amount from the Link button name", async () => {
      const linkButton = main(page)
        .getByRole("table")
        .getByRole("row")
        .filter({ hasText: outflowLabel })
        .getByRole("button", { name: /^Link,/ });
      await expect(linkButton).toHaveAccessibleName(/32\.50/);

      const banner = page.getByRole("banner");
      await banner.getByRole("button", { name: "Hide amounts" }).click();
      await expect(banner.getByRole("button", { name: "Show amounts" })).toBeVisible();

      await expectAllAmountsBlurred(page, "/planned/link");
      await expect(linkButton).not.toHaveAccessibleName(/32\.50|€/);
      await expect(linkButton).toHaveAccessibleName(/^Link, .+ due /);
      await expect(linkButton).toContainText(outflowLabel);
      await expect(linkButton).toContainText(`to ${todayName} due`);

      await banner.getByRole("button", { name: "Show amounts" }).click();
      await expect(banner.getByRole("button", { name: "Hide amounts" })).toBeVisible();
      await expect(linkButton).toHaveAccessibleName(/32\.50/);
    });

    await test.step("linking with Enter returns to the calendar with a toast and removes the link action", async () => {
      const linkButton = main(page)
        .getByRole("table")
        .getByRole("row")
        .filter({ hasText: outflowLabel })
        .getByRole("button", { name: /^Link,/ });
      await linkButton.focus();
      await expect(linkButton).toBeFocused();
      await page.keyboard.press("Enter");

      await expect(page).toHaveURL(/\/calendar\/lines\?/);
      await expect(toastStatus(page)).toContainText(`${outflowLabel} linked to ${todayName}.`);
      const confirmedRow = main(page)
        .getByRole("table")
        .getByRole("row")
        .filter({ hasText: outflowLabel });
      await expect(confirmedRow).toBeVisible();
      await expect(confirmedRow).toContainText("Confirmed");
      await expect(calendarLinkOf(page, todayName)).toHaveCount(0);
    });
  } finally {
    await page.emulateMedia({ colorScheme: "light", reducedMotion: "no-preference" });
    await page.context().clearCookies({ name: "amounts" });
    await page.context().clearCookies({ name: "theme" });
    await setWidth(page, 1440);
    await deleteTransaction(page, outflowLabel);
    for (const name of [overdueName, upcomingName]) {
      if ((await page.getByRole("row").filter({ hasText: name }).count()) > 0) {
        await deleteTransaction(page, name);
      }
      await deletePlannedItem(page, name);
      await openSettled(page, "/transactions");
    }
    await deletePlannedItem(page, todayName);
    await archiveAccount(page, account);
  }
});
