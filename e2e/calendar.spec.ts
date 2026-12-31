import { expect, test, type Locator, type Page } from "@playwright/test";

import { addMonths } from "../src/domain/calendar-date";
import { monthOf } from "../src/domain/synthesis";
import { seriousViolations } from "./axe";
import { tokenColor } from "./colors";
import {
  addAccount,
  addPlannedExpense,
  addTransaction,
  archiveAccount,
  deletePlannedItem,
  deleteTransaction,
} from "./forms";
import { atLeast, expectNoHorizontalScroll, near, requireBox, stylesOf } from "./layout";

const OPENING_DATE = "2020-01-01";

const toggle = (page: Page) => page.getByRole("navigation", { name: "Calendar view" });
const grid = (page: Page) => page.getByRole("grid");
const todayCell = (page: Page) => grid(page).locator('[role="gridcell"][aria-current="date"]');
const dayLink = (page: Page, date: string) => grid(page).locator(`a[data-date="${date}"]`);
const selectedDay = (page: Page) =>
  grid(page).locator('[role="gridcell"][aria-selected="true"] a[data-date]');
// The card of the chosen day, named by its h3.
const details = (page: Page) => page.locator('section[aria-labelledby="month-grid-day-heading"]');
// The card around the grid.
const gridCard = (page: Page) => grid(page).locator("..");

const resize = (page: Page, width: number) => page.setViewportSize({ width, height: 900 });

/** The box of the pseudo-element that draws the today bar, wherever it sits in the cell. */
const todayBar = (cell: Locator) =>
  cell.evaluate((root) =>
    [...root.querySelectorAll<HTMLElement>("*")]
      .filter((node) => node.checkVisibility())
      .map((node) => getComputedStyle(node, "::after"))
      .filter((style) => style.content !== "none" && style.height === "2px")
      .map((style) => `${style.width} x ${style.height}`),
  );

/** The tooltip is a `::before`: its opacity is 1 once shown. */
const tooltipOpacity = (locator: Locator) =>
  locator.evaluate((node) => getComputedStyle(node, "::before").opacity);

/** Opens the details of a day, once the client behaviour of the grid is there. */
async function openDay(page: Page, date: string) {
  // One tab stop only once hydrated: before that a click follows the link to the lines.
  await expect(grid(page).locator('a[tabindex="0"]')).toHaveCount(1);
  await dayLink(page, date).click();
  await expect(details(page).getByRole("heading", { level: 3 })).toBeFocused();
}

/** 0 is Sunday, the first day of the week in en-US. */
const weekdayOf = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();

test("the calendar follows the Brume layout, marks today and keeps its keyboard and dialog", async ({
  page,
}) => {
  test.setTimeout(240_000);
  const tag = Date.now().toString(36).slice(-5);
  const account = `Cal ${tag}`;
  const real = `Paid ${tag}`;
  const planned = `Planned ${tag}`;
  let accountId = "";
  let today = "";
  // The page enters with a small move: a box read during it is off by a pixel or two.
  await page.emulateMedia({ reducedMotion: "reduce" });

  await page.goto("/accounts");
  await addAccount(page, { name: account, openingDate: OPENING_DATE, openingBalance: "0" });
  await addTransaction(page, { account, label: real, amount: "12.50" });
  // The day of the run, as the app sees it.
  await page.goto("/calendar");
  await expect(todayCell(page)).toHaveCount(1);
  today = (await todayCell(page).locator("a").getAttribute("data-date"))!;
  // A first visit has nothing to come back to: today is selected, and the focus stays where it is.
  await expect(selectedDay(page)).toHaveAttribute("data-date", today);
  await expect(details(page).getByRole("heading", { level: 3 })).toContainText("Today");
  await expect(details(page).getByRole("heading", { level: 3 })).not.toBeFocused();
  const option = page.locator('select[name="account"] option', { hasText: `${account}, EUR` });
  // The streamed page holds the select twice until it is in place.
  await expect(option).toHaveCount(1);
  accountId = (await option.getAttribute("value"))!;
  const month = today.slice(0, 7);
  const gridUrl = `/calendar?month=${month}&account=${accountId}`;
  const linesUrl = `/calendar/lines?month=${month}&account=${accountId}`;
  await addPlannedExpense(page, { name: planned, account, date: today, amount: "7" });

  try {
    await test.step("1: row actions are 44 px icon buttons with a name and a tooltip", async () => {
      await resize(page, 1440);
      await page.goto(linesUrl);
      const row = page.getByRole("row").filter({ hasText: planned });
      const actions = [
        row.getByRole("button", { name: new RegExp(`^Mark as paid, ${planned}, `) }),
        row.getByRole("link", { name: new RegExp(`^Link a transaction, ${planned}, `) }),
        row.getByRole("button", { name: new RegExp(`^Change ${planned}, `) }),
      ];
      for (const [index, tip] of ["Mark as paid", "Link a transaction", "Change"].entries()) {
        const action = actions[index]!;
        const box = await requireBox(action);
        near(box.width, 44, `${tip} width`);
        near(box.height, 44, `${tip} height`);
        await expect(action).toHaveAttribute("data-tip", tip);
        await expect(action).not.toHaveAttribute("title");
      }
      await actions[0]!.focus();
      await page.keyboard.press("Tab");
      await expect(actions[1]!).toBeFocused();
      await expect.poll(() => tooltipOpacity(actions[1]!)).toBe("1");
    });

    await test.step("1: the view switch is two icon links 56 px wide", async () => {
      for (const name of ["Grid", "Lines"]) {
        const link = toggle(page).getByRole("link", { name, exact: true });
        near((await requireBox(link)).width, 56, `${name} width`);
        await expect(link).toHaveAttribute("data-tip", name);
      }
      await expect(toggle(page).getByRole("link", { name: "Lines" })).toHaveAttribute(
        "aria-current",
        "page",
      );
    });

    await test.step("1: the lines are a table from a 1088 px page column, a list below", async () => {
      // The page keeps 32 px on each side: 1152 px leaves a column of 1088.
      await resize(page, 1152);
      await expect(page.getByRole("table")).toBeVisible();
      await expect(page.getByRole("listitem").filter({ hasText: planned })).toBeHidden();
      await resize(page, 1151);
      await expect(page.getByRole("table")).toBeHidden();
      await expect(page.getByRole("listitem").filter({ hasText: planned })).toBeVisible();
    });

    await test.step("1: the day panel is 360 px beside the grid from a 1180 px column, under it below", async () => {
      await resize(page, 1244);
      await page.goto(gridUrl);
      await openDay(page, today);
      const beside = await requireBox(details(page));
      const card = await requireBox(gridCard(page));
      near(beside.width, 360, "panel width");
      near(beside.y, card.y, "panel top");
      atLeast(beside.x, card.x + card.width + 16, "panel beside the grid");
      expect(await stylesOf(details(page), ["position"])).toEqual(["sticky"]);

      await resize(page, 1243);
      const under = await requireBox(details(page));
      const wide = await requireBox(gridCard(page));
      atLeast(under.y, wide.y + wide.height, "panel under the grid");
      near(under.width, wide.width, "panel as wide as the grid");
    });

    await test.step("the account applies when it is chosen, in both views, and keeps the focus", async () => {
      for (const view of ["/calendar", "/calendar/lines"]) {
        await page.goto(`${view}?month=${month}`);
        const select = page.getByRole("combobox", { name: "Daily balance" });
        await expect(select.and(page.locator("button"))).toBeVisible();
        await select.click();
        await page.getByRole("option", { name: `${account}, EUR` }).click();
        await expect(page).toHaveURL(`${view}?month=${month}&account=${accountId}`);
        await expect(select).toHaveText(`${account}, EUR`);
        await expect(select).toBeFocused();
      }
      // The month and the account of the address are the ones drawn, links included.
      await expect(toggle(page).getByRole("link", { name: "Grid" })).toHaveAttribute(
        "href",
        gridUrl,
      );
      await expect(page.getByRole("row").filter({ hasText: planned })).toBeVisible();
    });

    await test.step("the month and the day are still there after another page, and Today leads back", async () => {
      const mainNav = page.getByRole("navigation", { name: "Main" });
      const todayLink = page.getByRole("link", { name: "Today", exact: true });
      const previous = monthOf(addMonths(`${month}-01`, -1));
      await resize(page, 1440);
      await page.goto("/calendar");
      await page.getByRole("link", { name: /^Previous month, / }).click();
      await expect(page).toHaveURL(`/calendar?month=${previous}&account=checking`);
      await expect(selectedDay(page)).toHaveAttribute("data-date", `${previous}-01`);
      await openDay(page, `${previous}-15`);

      await mainNav.getByRole("link", { name: "Overview" }).click();
      await expect(page.getByRole("heading", { level: 1, name: "Overview" })).toBeVisible();
      await mainNav.getByRole("link", { name: "Calendar" }).click();
      await expect(page).toHaveURL(`/calendar?month=${previous}`);
      await expect(selectedDay(page)).toHaveAttribute("data-date", `${previous}-15`);
      await expect(details(page).getByRole("heading", { level: 3 })).toContainText(" 15, ");
      await expect(details(page).getByRole("heading", { level: 3 })).not.toBeFocused();
      await page.reload();
      await expect(grid(page).locator('a[tabindex="0"]')).toHaveAttribute(
        "data-date",
        `${previous}-15`,
      );
      await expect(selectedDay(page)).toHaveAttribute("data-date", `${previous}-15`);

      await todayLink.click();
      await expect(page).toHaveURL("/calendar?account=checking");
      await expect(selectedDay(page)).toHaveAttribute("data-date", today);
      // In the month of today, from another day.
      await openDay(page, `${month}-${today.endsWith("-01") ? "02" : "01"}`);
      await todayLink.click();
      await expect(selectedDay(page)).toHaveAttribute("data-date", today);

      // The line view selects no day, but its month is kept too.
      await toggle(page).getByRole("link", { name: "Lines" }).click();
      // The switch shows the choice at once: the address says that the lines are there.
      await expect(page).toHaveURL(`/calendar/lines?month=${month}&account=checking`);
      await page.getByRole("link", { name: /^Previous month, / }).click();
      await expect(page).toHaveURL(`/calendar/lines?month=${previous}&account=checking`);
      await mainNav.getByRole("link", { name: "Overview" }).click();
      await page.getByRole("link", { name: "See the calendar" }).click();
      await expect(page).toHaveURL(`/calendar?month=${previous}`);
      await todayLink.click();
      await expect(selectedDay(page)).toHaveAttribute("data-date", today);

      // Today keeps the view and the account.
      await page.goto(`/calendar/lines?month=${previous}&account=${accountId}`);
      await todayLink.click();
      await expect(page).toHaveURL(`/calendar/lines?account=${accountId}`);
      await expect(page.getByRole("row").filter({ hasText: planned })).toBeVisible();
    });

    await test.step("2: today has a 14 x 2 px bar, the word Today and aria-current", async () => {
      await resize(page, 1440);
      await page.goto(gridUrl);
      await expect(todayCell(page)).toHaveCount(1);
      await expect(todayCell(page).getByText("Today", { exact: true })).toBeVisible();
      expect(await todayBar(todayCell(page))).toEqual(["14px x 2px"]);
      await resize(page, 375);
      expect(await todayBar(todayCell(page))).toEqual(["14px x 2px"]);
    });

    await test.step("5: wide cells are 96 x 112 px or more, compact ones below 752 px with a Diamond legend", async () => {
      const legend = page.getByText(/Diamond: below zero\./);
      // 816 px leaves a column of 752 px, the first wide one.
      for (const width of [1440, 816]) {
        await resize(page, width);
        const box = await requireBox(dayLink(page, today));
        atLeast(box.width, 96, `${width}: cell width`);
        atLeast(box.height, 112, `${width}: cell height`);
        await expect(legend).toBeHidden();
      }
      for (const width of [815, 375]) {
        await resize(page, width);
        await expect(legend).toBeVisible();
        near((await requireBox(dayLink(page, today))).height, 56, `${width}: cell height`);
      }
    });

    await test.step("5: everything in the chosen cell is on-primary, the focus ring is 2 px focus", async () => {
      await resize(page, 1440);
      await openDay(page, today);
      const onPrimary = await tokenColor(page, "--color-on-primary");
      const colors = await dayLink(page, today).evaluate((root) =>
        [root, ...root.querySelectorAll<HTMLElement>("*")]
          .filter((node) => node.checkVisibility())
          .map((node) => getComputedStyle(node).color),
      );
      expect(new Set(colors)).toEqual(new Set([onPrimary]));
      await expect(dayLink(page, today)).toHaveCSS(
        "background-color",
        await tokenColor(page, "--color-primary"),
      );

      // Reached with the keyboard, so that the ring shows; a neighbour of today in the month.
      const neighbour = `${month}-${today.endsWith("-01") ? "02" : "01"}`;
      await dayLink(page, neighbour).focus();
      await page.keyboard.press("ArrowRight");
      await page.keyboard.press("ArrowLeft");
      await expect(dayLink(page, neighbour)).toBeFocused();
      await expect(dayLink(page, neighbour)).toHaveCSS("outline-style", "solid");
      await expect(dayLink(page, neighbour)).toHaveCSS("outline-width", "2px");
      await expect(dayLink(page, neighbour)).toHaveCSS(
        "outline-color",
        await tokenColor(page, "--color-focus"),
      );
    });

    await test.step("8: Escape closes the Change dialog and gives the focus back to its button", async () => {
      await page.goto(gridUrl);
      await openDay(page, today);
      const change = details(page).getByRole("button", {
        name: new RegExp(`^Change ${planned}, `),
      });
      await change.focus();
      await page.keyboard.press("Enter");
      const dialog = page.getByRole("dialog", { name: new RegExp(`^Change ${planned}, `) });
      await expect(dialog).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
      await expect(change).toBeFocused();
    });

    await test.step("9: the keys of the grid move within the month and Enter opens a day", async () => {
      await page.goto(gridUrl);
      await expect(grid(page).locator('a[tabindex="0"]')).toHaveCount(1);
      // The 15th is far from both ends of every month.
      const day = (number: number) => `${month}-${String(number).padStart(2, "0")}`;
      const [year, monthNumber] = month.split("-").map(Number) as [number, number];
      const last = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
      const sunday = 15 - weekdayOf(day(15));
      await dayLink(page, day(15)).focus();
      for (const [key, expected] of [
        ["ArrowLeft", 14],
        ["ArrowRight", 15],
        ["ArrowUp", 8],
        ["ArrowDown", 15],
        ["Home", sunday],
        ["End", sunday + 6],
        ["PageUp", 1],
        ["PageDown", last],
      ] as const) {
        await page.keyboard.press(key);
        await expect(dayLink(page, day(expected)), key).toBeFocused();
      }
      await expect(grid(page).locator('a[tabindex="0"]')).toHaveCount(1);
      await page.keyboard.press("Enter");
      await expect(details(page).getByRole("heading", { level: 3 })).toBeFocused();
      await expect(page).toHaveURL(gridUrl);
    });

    await test.step("9: no sideways scroll at 375 px and no serious axe violation in both themes", async () => {
      for (const scheme of ["light", "dark"] as const) {
        await page.emulateMedia({ colorScheme: scheme });
        for (const url of [gridUrl, linesUrl]) {
          await resize(page, 375);
          await page.goto(url);
          if (url === gridUrl) await openDay(page, today);
          else await expect(page.getByRole("listitem").filter({ hasText: planned })).toBeVisible();
          await expectNoHorizontalScroll(page, 375);
          for (const width of [375, 1440]) {
            await resize(page, width);
            // Older than Brume: the name of a cell is a sentence (DESIGN section 18), not its visible text.
            const violations = (await seriousViolations(page)).filter(
              (violation) =>
                violation.id !== "label-content-name-mismatch" ||
                !violation.targets
                  .flat()
                  .every((target) => /gridcell|aria-current="date"/.test(target)),
            );
            expect(violations, `${scheme} ${url} ${width}`).toEqual([]);
          }
        }
      }
    });
  } finally {
    await page.emulateMedia({ colorScheme: null, reducedMotion: null });
    await deletePlannedItem(page, planned);
    await deleteTransaction(page, real);
    await archiveAccount(page, account);
  }
});
