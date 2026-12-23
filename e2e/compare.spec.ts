import { expect, test, type Page } from "@playwright/test";

import { rgbaOf, tokenColor } from "./colors";
import {
  addAccount,
  addOneOffPurchase,
  archiveAccount,
  createScenario,
  deleteScenarioIfPresent,
  openSettled,
} from "./forms";
import {
  amountsOutsideMarkers,
  colouredAmounts,
  expectAllAmountsBlurred,
  expectSoundAtEveryWidth,
  hideButton,
  near,
  nestedCards,
  requireBox,
  showButton,
  stylesOf,
} from "./layout";

const main = (page: Page) => page.getByRole("main").filter({ visible: true });
const region = (page: Page, name: string) => main(page).getByRole("region", { name, exact: true });
const rail = (page: Page) => region(page, "What to compare");
const charts = (page: Page) => region(page, "Charts");
const status = (page: Page) => rail(page).getByRole("status");
const draft = (page: Page, name: string) => rail(page).getByRole("checkbox", { name, exact: true });
const show = (page: Page, segment: string) =>
  charts(page).getByRole("radiogroup").getByText(segment, { exact: true }).click();
/** One property of the shapes drawn: a flat line has no height, which Playwright takes for hidden. */
const painted = (page: Page, selector: string, property: string) =>
  charts(page)
    .locator(selector)
    .evaluateAll(
      (nodes, name) =>
        nodes
          .filter((node) => node.checkVisibility())
          .map((node) => getComputedStyle(node).getPropertyValue(name)),
      property,
    );

function isoDate(monthsAhead: number, day: number) {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + monthsAhead, day))
    .toISOString()
    .slice(0, 10);
}

test("the comparison page: composition, charts, change at once, zoom, amounts and accessibility", async ({
  page,
}, testInfo) => {
  test.setTimeout(240_000);
  // A missing element fails here, not at the end of the test.
  page.setDefaultTimeout(15_000);
  const tag = `${testInfo.workerIndex}-${Date.now().toString(36).slice(-5)}`;
  const account = `Compare ${tag}`;
  const names = ["Sofa", "Bike", "Trip", "Idle"].map((name) => `${name} ${tag}`);
  const [sofa, bike, trip, idle] = names as [string, string, string, string];
  const ids: Record<string, string> = {};

  await page.context().clearCookies({ name: "amounts" });
  await page.setViewportSize({ width: 1440, height: 900 });
  try {
    await page.goto("/accounts");
    await addAccount(page, {
      name: account,
      openingDate: isoDate(-3, 1),
      // Zero, so the account can be archived at the end.
      openingBalance: "0",
    });
    for (const name of names) ids[name] = await createScenario(page, name);
    for (const [name, amount] of [
      [sofa, "500"],
      [bike, "1200"],
      [trip, "2000"],
    ] as const) {
      await addOneOffPurchase(page, `/simulations/${ids[name]}`, {
        label: name,
        account,
        date: isoDate(2, 10),
        amount,
      });
    }
    const two = `/simulations/compare?s=${ids[bike]}&s=${ids[sofa]}&h=12`;

    await test.step("one frame: the title row, the rail of 336 px and the main column", async () => {
      await openSettled(page, two);
      await expect(
        main(page).getByRole("heading", { level: 1, name: "Compare simulations" }),
      ).toBeVisible();
      await expect(
        main(page).getByRole("link", { name: "Simulations", exact: true }),
      ).toBeVisible();
      await expect(rail(page).getByRole("button", { name: "Update comparison" })).toHaveCount(0);
      const railBox = await requireBox(rail(page));
      const chartsBox = await requireBox(charts(page));
      near(railBox.width, 336, "rail width");
      near(chartsBox.x - (railBox.x + railBox.width), 24, "gap between the columns");
      near(chartsBox.y, railBox.y, "tops of the columns");
      expect(await nestedCards(page)).toEqual([]);

      await page.setViewportSize({ width: 1024, height: 900 });
      const [stackedRail, stackedCharts] = [
        await requireBox(rail(page)),
        await requireBox(charts(page)),
      ];
      near(stackedRail.x, stackedCharts.x, "stacked columns");
      expect(stackedCharts.y).toBeGreaterThan(stackedRail.y + stackedRail.height);
      await page.setViewportSize({ width: 1440, height: 900 });
    });

    await test.step("each simulation has its colour, its line, its marker and its final balance", async () => {
      await openSettled(page, two);
      const series = await Promise.all(
        ["--series-1", "--series-2", "--series-3"].map((token) => tokenColor(page, token)),
      );
      expect(await painted(page, "path[data-simulation]", "stroke")).toEqual(series);
      expect(await painted(page, "path[data-simulation]", "stroke-dasharray")).toEqual([
        "none",
        "6px, 5px",
        "0px, 5px",
      ]);
      const rows = rail(page).getByRole("listitem");
      await expect(rows).not.toHaveCount(0);
      for (const name of [bike, sofa, idle]) {
        await expect(rows.filter({ hasText: name })).toContainText(/Final balance on .+: ?−?€/);
        await expect(rows.filter({ hasText: name }).locator("svg line")).toHaveCount(
          name === idle ? 0 : 1,
        );
      }
    });

    await test.step("today, the real months and the estimates are told apart without a visible tag", async () => {
      const plot = charts(page).getByRole("group", {
        name: /^Month-end balances, Checking, .*The months after today are estimates\.$/,
      });
      await expect(plot).toBeVisible();
      expect(await painted(page, "path[data-real]", "stroke")).toEqual([
        await tokenColor(page, "--chart-checking"),
      ]);
      const today = await requireBox(plot.locator("[data-today]"));
      const band = await requireBox(plot.locator("[data-estimate-band]"));
      near(band.x, today.x + today.width / 2, "the band starts on today");
      await expect(plot.getByText("Today", { exact: true })).toBeVisible();
      await expect(main(page).getByText("Up to today")).toHaveCount(0);
      await expect(
        main(page).getByText("Estimate", { exact: true }).filter({ visible: true }),
      ).toHaveCount(0);
      await expect(main(page).locator(".holo")).toHaveCount(0);

      await plot.focus();
      await page.keyboard.press("End");
      const tip = plot.locator(".glass");
      await expect(tip).toContainText("Estimate");
      await expect(tip).toContainText(bike);
      expect(await stylesOf(tip, ["border-radius"])).toEqual(["16px"]);
      const glass = await rgbaOf(page, (await stylesOf(tip, ["background-color"]))[0]!);
      expect(glass.a).toBeLessThan(1);
      await page.keyboard.press("Escape");
      await expect(tip).toHaveCount(0);
    });

    await test.step("a segment shows one diagram at a time, by keyboard too", async () => {
      await charts(page).getByRole("radio", { name: "Balances" }).focus();
      await page.keyboard.press("ArrowRight");
      const nav = charts(page).getByRole("navigation", { name: "Simulation shown" });
      await expect(nav).toBeVisible();
      await expect(charts(page).getByRole("radio", { name: "Savings" })).toBeHidden();
      const patterns = await charts(page)
        .locator("path[data-bar='income'], path[data-bar='expenses']")
        .filter({ visible: true })
        .evaluateAll((nodes) => [
          ...new Set(nodes.map((node) => (node as SVGElement).dataset.pattern)),
        ]);
      expect(patterns).toEqual(expect.arrayContaining(["striped", "dotted"]));

      await nav.getByRole("link", { name: bike, exact: true }).click();
      await expect(page).toHaveURL((url) => url.searchParams.get("bars") === String(ids[bike]));
      await expect(nav.getByRole("link", { name: bike, exact: true })).toHaveAttribute(
        "aria-current",
        "true",
      );
      await expect(nav).toBeVisible();

      await show(page, "Categories");
      await expect(nav).toBeHidden();
      await expect(
        charts(page).getByRole("group", { name: `${bike}, expenses by category, estimate` }),
      ).toBeVisible();

      await show(page, "Balances");
      await show(page, "Savings");
      expect(await painted(page, "path[data-real]", "stroke")).toEqual([
        await tokenColor(page, "--chart-savings"),
      ]);
      await show(page, "Checking");
    });

    await test.step("a change applies at once: address replaced, focus kept, no skeleton, said in words", async () => {
      await openSettled(page, two);
      const entries = await page.evaluate(() => history.length);
      await page.evaluate(() => {
        const seen = window as unknown as { sawSkeleton: boolean };
        seen.sawSkeleton = false;
        new MutationObserver(() => {
          for (const busy of document.querySelectorAll("main [aria-busy='true']"))
            if (busy.checkVisibility()) seen.sawSkeleton = true;
        }).observe(document.body, { childList: true, subtree: true });
      });

      await draft(page, trip).focus();
      await page.keyboard.press("Space");
      await expect(page).toHaveURL((url) =>
        url.search.includes(`s=${ids[trip]}&s=${ids[bike]}&s=${ids[sofa]}&h=12`),
      );
      await expect(status(page)).toHaveText(
        `Comparison updated: Constant pace, ${trip}, ${bike}, ${sofa}.`,
      );
      await expect(draft(page, trip)).toBeFocused();
      await expect(draft(page, idle)).toBeDisabled();
      expect(await painted(page, "path[data-simulation]", "stroke")).toHaveLength(4);
      await expect(main(page).getByText("The constant pace and 3 drafts")).toBeVisible();

      await rail(page).locator("label").filter({ hasText: "24 months" }).click();
      await expect(page).toHaveURL(/h=24/);
      await expect(status(page)).toContainText("Comparison updated");
      await rail(page).locator("label").filter({ hasText: "Custom" }).click();
      await expect(page).toHaveURL(/h=custom&end=\d{4}-\d{2}-\d{2}/);
      await expect(rail(page).getByText("Ends on", { exact: true })).toBeVisible();
      await expect(rail(page).getByRole("alert")).toHaveCount(0);

      expect(await page.evaluate(() => history.length)).toBe(entries);
      expect(
        await page.evaluate(() => (window as unknown as { sawSkeleton: boolean }).sawSkeleton),
      ).toBe(false);
      await expect(status(page)).toHaveText("", { timeout: 8000 });
    });

    await test.step("a diagram 2 chip keeps a choice the server has not answered yet", async () => {
      await openSettled(page, two);
      await show(page, "Income and expenses");
      // The comparison is slow to come back, so the chip is clicked while the old page shows.
      await page.route("**/simulations/compare?**", async (route) => {
        await new Promise((resolve) => setTimeout(resolve, 1000));
        await route.continue();
      });
      await draft(page, trip).click();
      await charts(page).getByRole("link", { name: bike, exact: true }).click();
      await expect(page).toHaveURL(
        (url) =>
          url.searchParams.get("bars") === ids[bike] &&
          url.searchParams.getAll("s").includes(ids[trip]!),
      );
      await page.unrouteAll({ behavior: "wait" });

      // The other way round: the rail changes before the chip is answered.
      await openSettled(page, two);
      await show(page, "Income and expenses");
      await page.route("**/simulations/compare?**", async (route) => {
        await new Promise((resolve) => setTimeout(resolve, 1000));
        await route.continue();
      });
      await charts(page).getByRole("link", { name: bike, exact: true }).click();
      await draft(page, trip).click();
      await expect(page).toHaveURL(
        (url) =>
          url.searchParams.get("bars") === ids[bike] &&
          url.searchParams.getAll("s").includes(ids[trip]!),
      );
      await page.unrouteAll({ behavior: "wait" });
    });

    await test.step("the last draft cannot be unticked", async () => {
      await openSettled(page, `/simulations/compare?s=${ids[bike]}&h=12`);
      await expect(async () => {
        await draft(page, bike).click();
        await expect(rail(page).getByRole("alert")).toHaveText("Error: keep at least one draft.", {
          timeout: 500,
        });
      }).toPass();
      await expect(draft(page, bike)).toBeChecked();
      await expect(page).toHaveURL((url) => url.search.endsWith(`s=${ids[bike]}&h=12`));
      await draft(page, sofa).click();
      await expect(rail(page).getByRole("alert")).toHaveCount(0);
    });

    await test.step("a refused address keeps the form, with its error and no diagram", async () => {
      await openSettled(page, `/simulations/compare?s=${ids[bike]}&h=5`);
      await expect(rail(page).getByRole("alert")).toContainText("choose 6, 12 or 24 months");
      await expect(charts(page)).toHaveCount(0);
      // Interactive (the date picker replaces the native input), the page keeps the refused address.
      await expect(rail(page).getByRole("button", { name: /^Savings at/ })).toBeVisible();
      await expect(rail(page).getByRole("alert")).toBeVisible();
      await expect(page).toHaveURL(/h=5$/);
      await rail(page).locator("label").filter({ hasText: "6 months" }).click();
      await expect(charts(page)).toBeVisible();
      await expect(rail(page).getByRole("alert")).toHaveCount(0);
    });

    await test.step("a zoom button glides to fewer months, and jumps under reduced motion", async () => {
      await openSettled(page, two);
      const zoom = charts(page).getByRole("group", { name: "Zoom, Month-end balances, Checking" });
      const curve = charts(page).locator("path[data-simulation]").first();
      const shapes = (press: string) =>
        curve.evaluate(async (path, name) => {
          const button = [...document.querySelectorAll<HTMLElement>("main button")].find(
            (node) => (node.ariaLabel ?? node.textContent) === name && node.checkVisibility(),
          )!;
          const seen = new Set([path.getAttribute("d")]);
          button.click();
          const start = performance.now();
          while (performance.now() - start < 500) {
            await new Promise(requestAnimationFrame);
            seen.add(path.getAttribute("d"));
          }
          return seen.size;
        }, press);

      await expect(zoom.getByRole("button", { name: "Zoom out" })).toHaveAttribute(
        "aria-disabled",
        "true",
      );
      expect(await shapes("Zoom in")).toBeGreaterThan(3);
      await expect(zoom).toContainText("Showing");
      await page.emulateMedia({ reducedMotion: "reduce" });
      await openSettled(page, two);
      expect(await shapes("Zoom in")).toBe(2);
      await zoom.getByRole("button", { name: "Show all" }).click();
      await expect(zoom).not.toContainText("Showing");
      await page.emulateMedia({ reducedMotion: null });
    });

    await test.step("the indicators end with a link to validate each draft", async () => {
      const table = main(page).getByRole("region", { name: "Indicators table" });
      const link = table.getByRole("link", { name: `Validate ${bike}`, exact: true });
      await expect(link).toHaveText("Validate");
      await expect(link).toHaveAttribute("href", `/simulations/${ids[bike]}/validate`);
      await expect(main(page).getByRole("heading", { name: "Validate a draft" })).toHaveCount(0);
      expect(await colouredAmounts(page)).toEqual([]);
      expect(await amountsOutsideMarkers(page)).toEqual([]);
    });

    await test.step("Hide amounts blurs every figure, the axis included", async () => {
      await hideButton(page).click();
      await expect(showButton(page)).toBeVisible();
      await expectAllAmountsBlurred(page, "comparison");
      await expect(charts(page).locator("svg text[data-amount]").first()).toHaveCSS(
        "filter",
        "blur(7px)",
      );
      await showButton(page).click();
      await expect(hideButton(page)).toBeVisible();
    });

    await test.step("no horizontal scroll and no axe violation, each diagram, width and theme", async () => {
      for (const segment of ["Balances", "Income and expenses", "Categories"]) {
        await openSettled(page, two);
        await show(page, segment);
        await expectSoundAtEveryWidth(page, segment, true);
      }
      await page.setViewportSize({ width: 375, height: 900 });
      await openSettled(page, two);
      // A name is cut on its own room, though the diagram was hidden when the page was drawn.
      await show(page, "Income and expenses");
      const card = await requireBox(charts(page));
      for (const label of await charts(page)
        .locator("svg g > text")
        .filter({ visible: true })
        .all()) {
        const box = await requireBox(label);
        expect.soft(box.x + box.width).toBeLessThanOrEqual(card.x + card.width);
      }
    });
  } finally {
    await page.emulateMedia({ colorScheme: null, reducedMotion: null });
    await page.context().clearCookies({ name: "amounts" });
    await page.setViewportSize({ width: 1440, height: 900 });
    for (const name of names) await deleteScenarioIfPresent(page, name);
    await archiveAccount(page, account);
  }
});
