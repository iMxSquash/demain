import { expect, test, type Locator, type Page } from "@playwright/test";

import { seriousViolations } from "./axe";
import { addAccount, addOutflow, chooseOption, deleteTransaction, setDate } from "./forms";
import { atLeast, expectNoHorizontalScroll, near, requireBox, tabThroughMain } from "./layout";

const WIDTHS = [1440, 1100, 1024, 850, 768, 375] as const;
const THEMES = ["light", "dark"] as const;
const CHART_NAME = "Month-end balances of the checking accounts and the savings";
const TO_CATEGORIZE = /to categorize$/;
const PAYMENTS_DUE = /payments? due$/;

const main = (page: Page) => page.getByRole("main");
const region = (page: Page, name: string | RegExp) => page.getByRole("region", { name });
const balanceCard = (page: Page) => page.getByRole("region", { name: "Balance", exact: true });
const balanceAmount = (page: Page) =>
  balanceCard(page).getByText("Available today").locator("xpath=following-sibling::p[1]");

async function openOverview(page: Page, width: number, height = 900) {
  await page.setViewportSize({ width, height });
  await page.goto("/dashboard");
  await expect(balanceAmount(page)).toBeVisible();
  await expect(main(page).getByRole("img", { name: CHART_NAME })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

const cssOf = (locator: Locator, properties: string[]) =>
  locator.evaluate((node, names) => {
    const style = getComputedStyle(node);
    return names.map((name) => style.getPropertyValue(name));
  }, properties);

test("Overview renders the Brume grid, links, privacy, keyboard and accessibility", async ({
  page,
}, testInfo) => {
  test.setTimeout(180_000);
  const tag = `${testInfo.workerIndex}-${Date.now()}`;
  const checkingName = `Overview checking ${tag}`;
  const savingsName = `Overview savings ${tag}`;
  const upcomingName = `Overview upcoming ${tag}`;
  const recentName = `Overview coffee ${tag}`;
  const outflows: string[] = [];

  await page.context().clearCookies({ name: "amounts" });
  await page.context().clearCookies({ name: "theme" });

  await page.goto("/dashboard");
  const today = (await main(page).locator("time").first().getAttribute("datetime"))!;
  const [year, month, day] = today.split("-").map(Number) as [number, number, number];
  const monthStart = `${today.slice(0, 7)}-01`;
  const monthEnd = new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
  const previousMonth = new Date(Date.UTC(year, month - 2, 1)).toISOString().slice(0, 10);
  const monthName = new Intl.DateTimeFormat("en-US", { month: "long", timeZone: "UTC" }).format(
    new Date(today),
  );
  const ordinals: Record<string, string> = { one: "st", two: "nd", few: "rd", other: "th" };
  const ordinal = ordinals[new Intl.PluralRules("en-US", { type: "ordinal" }).select(day)]!;
  const monthTitle = `${monthName}, to the ${day}${ordinal}`;
  const hasUpcoming = today < monthEnd;

  await page.goto("/accounts");
  await addAccount(page, {
    name: checkingName,
    openingDate: monthStart,
    openingBalance: "17743.67",
  });
  await addAccount(page, {
    name: savingsName,
    openingDate: previousMonth,
    openingBalance: "4000",
    depositCeiling: "10000",
  });

  const planned = [{ name: `Overview due ${tag}`, date: monthStart }];
  if (hasUpcoming) planned.push({ name: upcomingName, date: monthEnd });
  for (const item of planned) {
    await page.goto("/planned");
    const form = region(page, "New planned item");
    await form.getByRole("textbox", { name: "Name" }).fill(item.name);
    await chooseOption(form, "accountId", `${checkingName} (EUR)`);
    await chooseOption(form, "repetition", "Does not repeat");
    await setDate(form, "startDate", item.date);
    await form.getByRole("textbox", { name: "Amount", exact: true }).fill("120");
    await form.getByRole("button", { name: "Add planned expense" }).click();
    await expect(page.getByRole("rowheader", { name: item.name })).toBeVisible();
  }

  outflows.push(recentName);
  await addOutflow(page, checkingName, recentName, "42.50");

  try {
    await test.step("grid spans across all six widths without horizontal scroll", async () => {
      for (const width of WIDTHS) {
        await openOverview(page, width);
        const cards = [
          balanceCard(page),
          region(page, "Accounts"),
          region(page, "Month-end balances"),
          region(page, "Upcoming to month end"),
          region(page, monthTitle),
          region(page, "Recent transactions"),
        ];
        const boxes = await Promise.all(cards.map(requireBox));
        const expectedGap = width < 761 ? 16 : 24;

        if (width >= 851) {
          const ratios =
            width >= 1101
              ? ([
                  [8, 4],
                  [8, 4],
                  [7, 5],
                ] as const)
              : ([
                  [7, 5],
                  [7, 5],
                  [6, 6],
                ] as const);
          for (const [row, [leftSpan, rightSpan]] of ratios.entries()) {
            const left = boxes[row * 2]!;
            const right = boxes[row * 2 + 1]!;
            near(left.y, right.y, `${width} row ${row + 1}: aligned top`);
            near(left.height, right.height, `${width} row ${row + 1}: equal height`);
            near(right.x - (left.x + left.width), expectedGap, `${width} row ${row + 1}: gap`);
            const colWidth = (left.width + right.width - 10 * expectedGap) / 12;
            near(
              left.width,
              leftSpan * colWidth + (leftSpan - 1) * expectedGap,
              `${width} row ${row + 1}: span ${leftSpan}`,
            );
            near(
              right.width,
              rightSpan * colWidth + (rightSpan - 1) * expectedGap,
              `${width} row ${row + 1}: span ${rightSpan}`,
            );
          }
        } else {
          for (let index = 1; index < boxes.length; index++) {
            const previous = boxes[index - 1]!;
            const current = boxes[index]!;
            near(
              current.y - (previous.y + previous.height),
              expectedGap,
              `${width} card ${index + 1}: stacked gap`,
            );
          }
        }

        await expectNoHorizontalScroll(page, width);
      }
    });

    await test.step("key dimensions match the spec on wide and compact screens", async () => {
      for (const width of [1440, 1100, 375] as const) {
        await openOverview(page, width);
        const phone = width < 761;
        const pad = phone ? "20px" : "28px";
        const radius = phone ? "24px" : "28px";

        const cards = [
          balanceCard(page),
          region(page, "Accounts"),
          region(page, "Month-end balances"),
          region(page, "Upcoming to month end"),
          region(page, monthTitle),
          region(page, "Recent transactions"),
        ];
        for (const card of cards) {
          const [top, right, bottom, left, borderRadius] = await cssOf(card, [
            "padding-top",
            "padding-right",
            "padding-bottom",
            "padding-left",
            "border-top-left-radius",
          ]);
          expect
            .soft([top, right, bottom, left], `${width}: card padding`)
            .toEqual(Array(4).fill(pad));
          expect.soft(borderRadius, `${width}: card radius`).toBe(radius);
        }

        const balanceBox = await requireBox(balanceCard(page));
        if (!phone) atLeast(balanceBox.height, 292, `${width}: balance card height`);

        const [balanceFont] = await cssOf(balanceAmount(page), ["font-size"]);
        expect
          .soft(balanceFont, `${width}: balance font size`)
          .toBe(width >= 1101 ? "72px" : phone ? "44px" : "64px");

        for (const pattern of [TO_CATEGORIZE, PAYMENTS_DUE]) {
          const box = await requireBox(balanceCard(page).getByRole("link", { name: pattern }));
          if (width === 1440) near(box.width, 300, `${width}: shortcut width`);
          atLeast(box.height, phone ? 56 : 64, `${width}: shortcut height`);
        }

        const roundLinks = [
          region(page, "Accounts").getByRole("link", { name: "See accounts" }),
          region(page, "Upcoming to month end").getByRole("link", { name: "See the calendar" }),
          region(page, monthTitle).getByRole("link", { name: "See the synthesis" }),
          region(page, "Recent transactions").getByRole("link", { name: "See transactions" }),
        ];
        for (const link of roundLinks) {
          const box = await requireBox(link);
          near(box.width, phone ? 44 : 36, `${width}: round link width`);
          near(box.height, phone ? 44 : 36, `${width}: round link height`);
          const hit = await link.evaluate((node) => {
            const rect = node.getBoundingClientRect();
            const border = Number.parseFloat(getComputedStyle(node).borderLeftWidth);
            const inset = Number.parseFloat(getComputedStyle(node, "::before").top);
            return rect.width - 2 * border - 2 * inset;
          });
          atLeast(hit, 44, `${width}: round link hit area`);
        }

        const plot = await requireBox(
          region(page, "Month-end balances").getByRole("img", { name: CHART_NAME }),
        );
        near(plot.height, phone ? 220 : 200, `${width}: chart plot height`);

        const accountRows = region(page, "Accounts").getByRole("listitem");
        if (!phone) {
          for (const row of await accountRows.all()) {
            atLeast((await requireBox(row)).height, 64, `${width}: account row height`);
          }
        }
        const meter = await requireBox(
          accountRows
            .filter({ hasText: savingsName })
            .getByRole("img", { name: /^Ceiling .* full$/ }),
        );
        near(meter.width, 120, `${width}: account meter width`);
        near(meter.height, 2, `${width}: account meter height`);

        if (hasUpcoming) {
          for (const row of await region(page, "Upcoming to month end")
            .getByRole("listitem")
            .all()) {
            atLeast((await requireBox(row)).height, phone ? 60 : 48, `${width}: upcoming row`);
          }
        }

        const recentRows = region(page, "Recent transactions").getByRole("listitem");
        for (const row of await recentRows.all()) {
          atLeast((await requireBox(row)).height, phone ? 60 : 52, `${width}: recent row`);
        }
        const tagBox = await requireBox(
          recentRows.filter({ hasText: recentName }).getByText("To categorize", { exact: true }),
        );
        near(tagBox.height, 22, `${width}: to-categorize tag height`);

        const monthCard = region(page, monthTitle);
        const bar = await requireBox(
          monthCard.getByRole("img", { name: `Breakdown of ${monthName} outflows by category` }),
        );
        near(bar.height, 8, `${width}: outflow bar height`);
        for (const row of await monthCard.getByRole("listitem").all()) {
          atLeast((await requireBox(row)).height, 32, `${width}: legend row height`);
        }
      }
    });

    await test.step("round links expose their names and hrefs and reach /synthesis", async () => {
      await openOverview(page, 1440);
      await expect(page).toHaveTitle("Overview | Demain");
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(["Overview"]);

      const expected = [
        ["Accounts", "See accounts", "/accounts"],
        ["Upcoming to month end", "See the calendar", "/calendar"],
        [monthTitle, "See the synthesis", "/synthesis"],
        ["Recent transactions", "See transactions", "/transactions"],
      ] as const;
      for (const [cardName, label, href] of expected) {
        const link = region(page, cardName).getByRole("link", { name: label });
        await expect(link).toBeVisible();
        await expect(link).toHaveAttribute("href", href);
      }

      await region(page, monthTitle).getByRole("link", { name: "See the synthesis" }).click();
      await expect(page).toHaveURL(/\/synthesis$/);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    });

    await test.step("Hide amounts blurs every amount and leaves none in plain text", async () => {
      await openOverview(page, 1440);
      const shown = main(page).locator("[data-amount]:not(details [data-amount])");
      const table = main(page).locator("details");
      const looks = () =>
        shown.evaluateAll((nodes) => [
          ...new Set(
            nodes.map(
              (node) => `${getComputedStyle(node).filter} ${node.getAttribute("aria-hidden")}`,
            ),
          ),
        ]);
      expect(await shown.count()).toBeGreaterThan(10);

      await page.getByRole("banner").getByRole("button", { name: "Hide amounts" }).click();
      await expect.poll(looks).toEqual(["blur(7px) true"]);

      const leftover = await main(page).evaluate((root) => {
        const copy = root.cloneNode(true) as HTMLElement;
        copy.querySelectorAll("[data-amount]").forEach((node) => node.remove());
        const labels = [...copy.querySelectorAll("[aria-label], [title]")].map(
          (node) => `${node.getAttribute("aria-label")} ${node.getAttribute("title")}`,
        );
        return [copy.textContent, ...labels]
          .join("\n")
          .match(/(?:[€$]\s*[-−+]?\s*\d|\d\s*[€$]).{0,12}/g);
      });
      expect(leftover).toBeNull();

      const tableLooks = await table.evaluate((details: HTMLDetailsElement) => {
        details.open = true;
        return [
          ...new Set(
            [...details.querySelectorAll("[data-amount]")].map(
              (node) => `${getComputedStyle(node).filter} ${node.getAttribute("aria-hidden")}`,
            ),
          ),
        ];
      });
      expect.soft(tableLooks, "chart table amounts while hidden").toEqual(["blur(7px) true"]);

      await page.getByRole("banner").getByRole("button", { name: "Show amounts" }).click();
      await expect.poll(looks).toEqual(["none null"]);
    });

    await test.step("keyboard Tab follows visual order with a visible 2 px focus ring", async () => {
      for (const width of [1440, 375] as const) {
        await openOverview(page, width);
        const { expected, stops } = await tabThroughMain(page);

        expect(stops.map((stop) => stop.index)).toEqual([...Array(expected).keys()]);
        for (const [index, stop] of stops.entries()) {
          expect.soft(stop.outline, `${width}: ring of ${stop.name}`).toBeGreaterThanOrEqual(2);
          const previous = stops[index - 1];
          if (previous) {
            const below = stop.top >= previous.bottom - 1;
            const beside = stop.top < previous.bottom && stop.left > previous.left;
            expect
              .soft(below || beside, `${width}: ${stop.name} after ${previous.name}`)
              .toBe(true);
          }
        }
      }
    });

    await test.step("under reduced motion nothing animates or moves on press", async () => {
      try {
        await page.emulateMedia({ reducedMotion: "reduce" });
        await openOverview(page, 1440);
        const animations = await page.evaluate(() =>
          document.getAnimations().map((animation) => animation.playState),
        );
        expect(animations).toEqual([]);

        const link = balanceCard(page).getByRole("link", { name: PAYMENTS_DUE });
        await link.hover();
        await page.mouse.down();
        expect(await cssOf(link, ["transform", "scale", "translate"])).toEqual([
          "none",
          "none",
          "none",
        ]);
        await expect(link).toHaveCSS("transition-duration", "0s");
        await page.mouse.move(0, 0);
        await page.mouse.up();
      } finally {
        await page.emulateMedia({ reducedMotion: null });
      }
    });

    await test.step("axe reports no serious or critical violation, light and dark", async () => {
      try {
        for (const theme of THEMES) {
          await page.emulateMedia({ colorScheme: theme });
          for (const width of [1440, 375] as const) {
            await openOverview(page, width);
            expect.soft(await seriousViolations(page), `${theme} ${width}`).toEqual([]);
          }
        }
      } finally {
        await page.emulateMedia({ colorScheme: null });
      }
    });

    await test.step("long amounts fit inside their cards down to 320 px", async () => {
      const bigLabel = `Overview large outflow ${tag}`;
      outflows.push(bigLabel);
      await addOutflow(page, checkingName, bigLabel, "250000");

      for (const width of [1440, 1101, 1100, 850, 375, 320] as const) {
        await openOverview(page, width);
        const bal = balanceAmount(page);
        await expect(bal).toHaveText(/^−€\d{3},\d{3}\.\d{2}$/);
        const balBox = await requireBox(bal.locator("[data-amount]"));
        const cardBox = await requireBox(balanceCard(page));
        const pad = width < 761 ? 20 : 28;
        expect
          .soft(balBox.x + balBox.width, `${width}: long balance inside card`)
          .toBeLessThanOrEqual(cardBox.x + cardBox.width - pad + 0.5);
        if (width >= 1101) {
          const shortcutBox = await requireBox(
            balanceCard(page).getByRole("link", { name: TO_CATEGORIZE }),
          );
          expect
            .soft(balBox.x + balBox.width, `${width}: long balance clear of shortcuts`)
            .toBeLessThanOrEqual(shortcutBox.x - 20);
        }

        const figures = region(page, monthTitle).getByRole("definition");
        await expect(figures).toHaveCount(4);
        for (const figure of await figures.all()) {
          const sides = await figure.evaluate((node) => {
            const style = getComputedStyle(node);
            const amount = node.querySelector("[data-amount]")!;
            return {
              text: amount.textContent,
              textRight: amount.getBoundingClientRect().right,
              contentRight:
                node.getBoundingClientRect().right -
                Number.parseFloat(style.paddingRight) -
                Number.parseFloat(style.borderRightWidth),
            };
          });
          expect
            .soft(sides.textRight, `${width}: ${sides.text} leaves its cell`)
            .toBeLessThanOrEqual(sides.contentRight + 0.5);
        }

        const fits = await main(page).evaluate((root) => root.scrollWidth <= root.clientWidth);
        expect.soft(fits, `${width}: main fits viewport`).toBe(true);
        if (width >= 375) await expectNoHorizontalScroll(page, width);
      }
    });
  } finally {
    await page.emulateMedia({ colorScheme: null, reducedMotion: null });
    await page.context().clearCookies({ name: "amounts" });
    for (const label of outflows) await deleteTransaction(page, label);
  }
});
