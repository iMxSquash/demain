import { expect, test, type Locator, type Page, type TestInfo } from "@playwright/test";

import { addAccount, chooseOption, setDate } from "./forms";
import { seriousViolations } from "./axe";
import { contrast, rgbaOf, type Rgb } from "./colors";
import { requireBox } from "./layout";

const WIDTHS = [1440, 1280, 1024, 768, 375] as const;
// 961 px is the narrowest screen with the mist at full opacity: the closest to the balance.
const CONTRAST_WIDTHS = [...WIDTHS, 961] as const;
const THEMES = ["light", "dark"] as const;
const CHART_NAME = "Month-end balances of the checking accounts and the savings";
const TO_CATEGORIZE = /to categorize$/;
const PAYMENTS_DUE = /payments? due$/;

const main = (page: Page) => page.getByRole("main");
const hero = (page: Page) => page.getByRole("region", { name: "Home", exact: true });
const region = (page: Page, name: string | RegExp) => page.getByRole("region", { name });
const balance = (page: Page) =>
  hero(page).getByText("Available today").locator("xpath=following-sibling::p[1]");
/** A shortcut capsule is a link when something waits, a plain line at zero. */
const capsule = (page: Page, text: RegExp) =>
  hero(page)
    .getByRole("link", { name: text })
    .or(hero(page).getByRole("paragraph").filter({ hasText: text }));

async function openHome(page: Page, width: number, height = 900) {
  await page.setViewportSize({ width, height });
  await page.goto("/");
  await expect(balance(page)).toBeVisible();
  await expect(capsule(page, PAYMENTS_DUE)).toBeVisible();
  await expect(main(page).getByRole("img", { name: CHART_NAME })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

/** Soft, so one run reports every measure that is off. */
function near(actual: number, expected: number, label: string) {
  expect
    .soft(Math.abs(actual - expected), `${label}: ${actual} instead of ${expected}`)
    .toBeLessThanOrEqual(1);
}

function atLeast(actual: number, expected: number, label: string) {
  expect
    .soft(actual, `${label}: ${actual} instead of ${expected} or more`)
    .toBeGreaterThanOrEqual(expected - 1);
}

const stylesOf = (locator: Locator, properties: string[]) =>
  locator.evaluate((node, names) => {
    const style = getComputedStyle(node);
    return names.map((name) => style.getPropertyValue(name));
  }, properties);

async function expectNoHorizontalScroll(page: Page, width: number) {
  const sizes = await page.evaluate(() => [
    document.documentElement.scrollWidth,
    document.documentElement.clientWidth,
  ]);
  expect.soft(sizes[0]!, `${width}: horizontal scroll`).toBeLessThanOrEqual(sizes[1]!);
}

async function expectShortcutsMatchTheirCount(page: Page) {
  for (const [text, zero, href] of [
    [TO_CATEGORIZE, "Nothing to categorize", "/categories"],
    [PAYMENTS_DUE, "No payment due", "/planned/due"],
  ] as const) {
    const shortcut = capsule(page, text);
    await expect(shortcut).toBeVisible();
    if ((await shortcut.innerText()).trim() === zero) {
      await expect(shortcut).not.toHaveAttribute("href");
      await expect(shortcut.locator("a, svg")).toHaveCount(0);
    } else {
      await expect(shortcut).toHaveAttribute("href", href);
      await expect(shortcut.locator("svg")).toHaveCount(1);
    }
  }
}

/**
 * The lowest WCAG contrast of each hero text against the pixels really painted under it: the text
 * and the icons are made transparent, the page is captured, and every second pixel is read.
 */
async function heroContrasts(page: Page) {
  await page.mouse.move(0, 0);
  const texts = await hero(page).evaluate((root) => {
    const leaf = (text: string) =>
      [...root.querySelectorAll("*")].find(
        (node) => node.childElementCount === 0 && node.textContent === text,
      )!;
    const textNodes = (node: Node): Text[] =>
      node instanceof Text
        ? node.data.trim()
          ? [node]
          : []
        : [...node.childNodes].flatMap(textNodes);
    const own = (node: Element) => textNodes(node).filter((text) => text.parentElement === node);
    const [amountLine, outlook, lowest] = [...root.querySelectorAll("p")].filter((node) =>
      node.querySelector(":scope > [data-amount]"),
    );
    const amount = amountLine!.querySelector("[data-amount]")!;
    const minor = [...amount.querySelectorAll(":scope > span")];
    const outlookAmount = outlook!.querySelector("[data-amount]")!;
    const groups: [string, Text[]][] = [
      ["date", textNodes(root.querySelector("time")!)],
      ["h1", textNodes(root.querySelector("h1")!)],
      ["Today", textNodes(leaf("Today"))],
      ["Month end", textNodes(leaf("Month end"))],
      ["Available today", textNodes(leaf("Available today"))],
      ["balance", own(amount)],
      ...minor.map((node): [string, Text[]] => [
        /\d/.test(node.textContent!) ? "cents" : "currency sign",
        textNodes(node),
      ]),
      ["outlook, dim", textNodes(outlook!.querySelector(":scope > span:not([data-amount])")!)],
      ["outlook", [...own(outlook!), ...textNodes(outlookAmount)]],
      ["lowest point", textNodes(lowest!)],
      ...[...root.querySelectorAll(".glass")].map((node, index): [string, Text[]] => [
        `shortcut ${index + 1}`,
        textNodes(node),
      ]),
    ];
    return groups.map(([label, nodes]) => {
      const style = getComputedStyle(nodes[0]!.parentElement!);
      const rects = nodes.flatMap((node) => {
        const range = document.createRange();
        range.selectNodeContents(node);
        return [...range.getClientRects()].map(({ x, y, width, height }) => ({
          x,
          y,
          width,
          height,
        }));
      });
      return { label, color: style.color, size: Number.parseFloat(style.fontSize), rects };
    });
  });

  // Nothing floating may cover a text: its glass would be measured instead of the halo.
  const bar = await requireBox(page.getByRole("banner"));
  const nav = await requireBox(page.getByRole("navigation", { name: "Main" }));
  for (const rect of texts.flatMap((text) => text.rects)) {
    expect(rect.y).toBeGreaterThanOrEqual(bar.y + bar.height);
    expect(rect.y + rect.height).toBeLessThanOrEqual(nav.y);
  }

  // Written through the CSSOM: the content security policy refuses an added style sheet. The mist
  // is left alone, its mask reads the text colour.
  await hero(page).evaluate((root) => {
    const mist = root.firstElementChild!;
    for (const node of [root, ...root.querySelectorAll<HTMLElement>("*")]) {
      if (node !== mist) {
        (node as HTMLElement).style.setProperty("color", "transparent", "important");
      }
    }
  });
  const png = await page.screenshot({ animations: "disabled", scale: "css" });
  const grounds = await page.evaluate(
    async ({ base64, areas }) => {
      const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
      const image = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
      const canvas = document.createElement("canvas");
      canvas.width = image.width;
      canvas.height = image.height;
      const context = canvas.getContext("2d", { willReadFrequently: true })!;
      context.drawImage(image, 0, 0);
      return areas.map((rects) => {
        const colors = new Set<string>();
        for (const rect of rects) {
          const width = Math.ceil(rect.width);
          const height = Math.ceil(rect.height);
          const { data } = context.getImageData(rect.x, rect.y, width, height);
          for (let y = 0; y < height; y += 2) {
            for (let x = 0; x < width; x += 2) {
              const at = (y * width + x) * 4;
              colors.add(`${data[at]},${data[at + 1]},${data[at + 2]}`);
            }
          }
        }
        return [...colors];
      });
    },
    { base64: png.toString("base64"), areas: texts.map((text) => text.rects) },
  );

  const results = [];
  for (const [index, { label, color, size }] of texts.entries()) {
    const ink = await rgbaOf(page, color);
    expect(ink.a, `${label} is opaque`).toBe(1);
    const ratios = grounds[index]!.map((key) => {
      const [r, g, b] = key.split(",").map(Number) as [number, number, number];
      return contrast(ink, { r, g, b } satisfies Rgb);
    });
    results.push({
      label,
      size,
      min: Math.floor(Math.min(...ratios) * 100) / 100,
      threshold: size >= 24 ? 3 : 4.5,
    });
  }
  return results;
}

/** Every hero text at every width, light and dark. */
async function expectHeroContrasts(page: Page, testInfo: TestInfo, name: string) {
  const table = [];
  try {
    for (const theme of THEMES) {
      await page.emulateMedia({ colorScheme: theme });
      for (const width of CONTRAST_WIDTHS) {
        // Tall enough for the whole hero to stay above the floating capsule.
        await openHome(page, width, 1400);
        for (const result of await heroContrasts(page)) {
          table.push({ theme, width, ...result });
        }
      }
    }
  } finally {
    await page.emulateMedia({ colorScheme: null });
  }
  await testInfo.attach(name, { body: JSON.stringify(table), contentType: "application/json" });
  expect.soft(table.filter((entry) => entry.min < entry.threshold)).toEqual([]);
}

/** Tabs from the top bar through the page and reports each stop, until the focus leaves `main`. */
async function tabThroughMain(page: Page) {
  const expected = await main(page).evaluate((root) => {
    const stops = [
      ...root.querySelectorAll<HTMLElement>("a[href], button, input, summary, select, [tabindex]"),
    ].filter(
      (node) =>
        node.tabIndex >= 0 &&
        node.checkVisibility() &&
        !(node instanceof HTMLInputElement && node.type === "radio" && !node.checked),
    );
    stops.forEach((node, index) => (node.dataset.stop = String(index)));
    return stops.length;
  });
  const stops = [];
  await page.getByRole("banner").getByRole("link", { name: "Add transaction" }).focus();
  for (let step = 0; step <= expected; step++) {
    await page.keyboard.press("Tab");
    const stop = await page.evaluate(() => {
      const node = document.activeElement as HTMLElement;
      if (node.closest("main") === null) return null;
      // A radio is visually hidden: its label is what is seen and ringed.
      const seen = node.matches('input[type="radio"]') ? node.closest("label")! : node;
      const style = getComputedStyle(seen);
      const rect = seen.getBoundingClientRect();
      return {
        index: Number(node.dataset.stop),
        name: (seen.textContent || seen.getAttribute("aria-label") || seen.tagName).trim(),
        outline: style.outlineStyle === "none" ? 0 : Number.parseFloat(style.outlineWidth),
        left: rect.left + window.scrollX,
        top: rect.top + window.scrollY,
        bottom: rect.bottom + window.scrollY,
      };
    });
    if (stop === null) break;
    stops.push(stop);
  }
  return { expected, stops };
}

async function addOutflow(page: Page, account: string, label: string, amount: string) {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/transactions");
  const form = region(page, "New transaction");
  await form.getByRole("textbox", { name: "Amount" }).fill(amount);
  await form.getByRole("textbox", { name: "What was it?" }).fill(label);
  await form.getByRole("group", { name: "Account" }).getByText(account).click();
  await form.getByRole("button", { name: /^Add expense/ }).click();
  await expect(page.getByRole("row").filter({ hasText: label })).toBeVisible();
}

async function deleteTransaction(page: Page, label: string) {
  await page.goto("/transactions");
  const row = page.getByRole("row").filter({ hasText: label });
  await row.getByRole("button", { name: /^Delete/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
  await expect(row).toHaveCount(0);
}

/** The balance and the four month figures stay inside their block, down to 320 px. */
async function expectAmountsFit(page: Page, monthTitle: string, written: RegExp) {
  for (const width of [320, 375, 1280]) {
    await openHome(page, width);
    await expect(balance(page)).toHaveText(written);
    const figures = region(page, monthTitle).getByRole("definition");
    await expect(figures).toHaveCount(4);
    for (const block of [balance(page), ...(await figures.all())]) {
      const sides = await block.evaluate((node) => {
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
        .soft(sides.textRight, `${width}: ${sides.text} leaves its block`)
        .toBeLessThanOrEqual(sides.contentRight + 0.5);
    }
    const fits = await main(page).evaluate((root) => root.scrollWidth <= root.clientWidth);
    expect.soft(fits, `${width}: the page is wider than the screen`).toBe(true);
    // At 320 px the top bar of the shell, outside this page, overflows by under a pixel.
    if (width >= 375) await expectNoHorizontalScroll(page, width);
  }
}

test("Home shows the figures of the accounts in the Brume layout", async ({ page }, testInfo) => {
  test.setTimeout(180_000);
  const tag = `${testInfo.workerIndex}-${Date.now()}`;
  const checkingName = `Home checking ${tag}`;
  const savingsName = `Home savings ${tag}`;
  const upcomingName = `Home upcoming ${tag}`;
  const outflows: string[] = [];

  await page.context().clearCookies({ name: "amounts" });
  await page.context().clearCookies({ name: "theme" });

  await test.step("a shortcut at zero is a capsule without link nor arrow", async () => {
    await page.goto("/");
    await expectShortcutsMatchTheirCount(page);
  });

  // The day of the server, not of the test runner.
  const today = (await hero(page).locator("time").getAttribute("datetime"))!;
  const [year, month, day] = today.split("-").map(Number) as [number, number, number];
  const monthStart = `${today.slice(0, 7)}-01`;
  const monthEnd = new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
  // A month of history for the chart, whatever the specs that ran before added.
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

  // One occurrence already due, and one before the month ends when a day is left.
  const planned = [{ name: `Home due ${tag}`, date: monthStart }];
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

  try {
    await test.step("the title, one h1 and the four h2 in order", async () => {
      await openHome(page, 1440);
      await expect(page).toHaveTitle("Home | Demain");
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(["Home"]);
      await expect(main(page).getByRole("heading", { level: 2 })).toHaveText([
        "Accounts",
        "Month-end balances",
        "Upcoming to month end",
        monthTitle,
      ]);
    });

    await test.step("the measures of the mockup at every width, without horizontal scroll", async () => {
      for (const width of WIDTHS) {
        await openHome(page, width);
        const phone = width < 761;

        const [display, columns, gap, minHeight, direction] = await stylesOf(hero(page), [
          "display",
          "grid-template-columns",
          "column-gap",
          "min-height",
          "flex-direction",
        ]);
        if (phone) {
          expect
            .soft([display, direction], `${width}: hero is one column`)
            .toEqual(["flex", "column"]);
          expect.soft(minHeight, `${width}: hero minimum height`).toBe("0px");
        } else {
          expect.soft(display, `${width}: hero display`).toBe("grid");
          const tracks = columns!.split(" ").map(Number.parseFloat);
          expect.soft(tracks, `${width}: hero columns`).toHaveLength(2);
          near(tracks[1]!, 320, `${width}: hero side column`);
          near(Number.parseFloat(gap!), 64, `${width}: hero column gap`);
          near(Number.parseFloat(minHeight!), 600, `${width}: hero minimum height`);
          atLeast((await requireBox(hero(page))).height, 600, `${width}: hero height`);
        }

        const first = await requireBox(capsule(page, TO_CATEGORIZE));
        const second = await requireBox(capsule(page, PAYMENTS_DUE));
        for (const box of [first, second]) {
          near(box.width, phone ? 343 : 320, `${width}: shortcut width`);
          near(box.height, phone ? 64 : 78, `${width}: shortcut height`);
        }
        near(second.y - (first.y + first.height), phone ? 10 : 12, `${width}: shortcut gap`);

        const rows = region(page, "Accounts").getByRole("listitem");
        if (!phone) {
          for (const row of await rows.all()) {
            atLeast((await requireBox(row)).height, 96, `${width}: account row height`);
          }
        }
        const savings = rows.filter({ hasText: savingsName });
        const meter = await requireBox(savings.getByRole("img", { name: /^Ceiling .* full$/ }));
        near(meter.height, 2, `${width}: meter height`);
        if (phone) {
          const name = await requireBox(savings.getByText(savingsName, { exact: true }));
          atLeast(meter.y, name.y + name.height, `${width}: meter under the name`);
        } else {
          near(meter.width, width === 768 ? 140 : 200, `${width}: meter width`);
        }

        const card = region(page, "Month-end balances");
        const [top, right, bottom, left, radius] = await stylesOf(card, [
          "padding-top",
          "padding-right",
          "padding-bottom",
          "padding-left",
          "border-top-left-radius",
        ]);
        expect
          .soft([top, right, bottom, left], `${width}: chart card padding`)
          .toEqual(Array(4).fill(phone ? "20px" : "40px"));
        expect.soft(radius, `${width}: chart card radius`).toBe(phone ? "24px" : "28px");
        const plot = await requireBox(card.getByRole("img", { name: CHART_NAME }));
        near(plot.height, phone ? 240 : 340, `${width}: chart height`);

        const upcoming = await requireBox(region(page, "Upcoming to month end"));
        const figures = await requireBox(region(page, monthTitle));
        if (width >= 1280) {
          near(figures.y, upcoming.y, `${width}: bottom blocks side by side`);
          near(figures.x - (upcoming.x + upcoming.width), 64, `${width}: bottom gap`);
          near(upcoming.width, ((upcoming.width + figures.width) * 7) / 12, `${width}: 7fr`);
        } else {
          atLeast(figures.y, upcoming.y + upcoming.height, `${width}: bottom blocks stacked`);
        }

        if (hasUpcoming) {
          const events = region(page, "Upcoming to month end").getByRole("listitem");
          await expect(events.filter({ hasText: upcomingName })).toBeVisible();
          for (const event of await events.all()) {
            atLeast((await requireBox(event)).height, width === 375 ? 68 : 64, `${width}: row`);
          }
        }

        await expectNoHorizontalScroll(page, width);
      }
    });

    await test.step("every hero text keeps its contrast on the halo, light and dark", async () => {
      await expectHeroContrasts(page, testInfo, "hero-contrast.json");
    });

    await test.step("the chart horizon changes with the arrow keys", async () => {
      await openHome(page, 1440);
      const chart = region(page, "Month-end balances");
      const months = (name: string) => chart.getByRole("radio", { name, exact: true });
      const rows = chart.locator("tbody tr");
      await expect(months("6 months")).toBeChecked();
      const sixMonths = await rows.count();

      await months("6 months").focus();
      await page.keyboard.press("ArrowRight");
      await expect(months("12 months")).toBeChecked();
      await expect(rows).toHaveCount(sixMonths + 6);

      await page.keyboard.press("ArrowLeft");
      await page.keyboard.press("ArrowLeft");
      await expect(months("3 months")).toBeChecked();
      await expect(rows).toHaveCount(sixMonths - 3);
    });

    await test.step("Hide amounts blurs every figure and leaves none in the text", async () => {
      await openHome(page, 1440);
      const amounts = main(page).locator("[data-amount]");
      // A closed table skips its content: it is read apart, at the moment it opens.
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
      expect(await amounts.count()).toBeGreaterThan(10);
      expect(await table.locator("[data-amount]").count()).toBeGreaterThan(0);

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

      const opening = await table.evaluate((details: HTMLDetailsElement) => {
        details.open = true;
        return [
          ...new Set(
            [...details.querySelectorAll("[data-amount]")].map(
              (node) => `${getComputedStyle(node).filter} ${node.getAttribute("aria-hidden")}`,
            ),
          ),
        ];
      });
      expect.soft(opening, "figures of the table as it opens").toEqual(["blur(7px) true"]);

      await page.getByRole("banner").getByRole("button", { name: "Show amounts" }).click();
      await expect.poll(looks).toEqual(["none null"]);
    });

    await test.step("Tab reaches every link and control in visual order with a focus ring", async () => {
      for (const width of [1440, 375]) {
        await openHome(page, width);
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

    await test.step("under reduced motion a pressed shortcut neither moves nor transitions", async () => {
      await openHome(page, 1440);
      const link = hero(page).getByRole("link", { name: PAYMENTS_DUE });
      const motion = () => stylesOf(link, ["transform", "scale", "translate"]);
      const press = async () => {
        await link.hover();
        await page.mouse.down();
      };
      // Released away from the link, so that the press is not a click.
      const release = async () => {
        await page.mouse.move(0, 0);
        await page.mouse.up();
      };
      try {
        // The press does move without the preference: the check below is not empty.
        await page.emulateMedia({ reducedMotion: "no-preference" });
        await press();
        await expect.poll(async () => (await motion())[0]).not.toBe("none");
        await release();

        await page.emulateMedia({ reducedMotion: "reduce" });
        await press();
        expect(await motion()).toEqual(["none", "none", "none"]);
        await expect(link).toHaveCSS("transition-duration", "0s");
        await release();
      } finally {
        await page.emulateMedia({ reducedMotion: null });
      }
    });

    await test.step("axe reports no serious or critical violation, light and dark", async () => {
      try {
        for (const theme of THEMES) {
          await page.emulateMedia({ colorScheme: theme });
          for (const width of [1440, 375]) {
            await openHome(page, width);
            expect.soft(await seriousViolations(page), `${theme} ${width}`).toEqual([]);
          }
        }
      } finally {
        await page.emulateMedia({ colorScheme: null });
      }
    });

    await test.step("a shortcut with a count links to its queue", async () => {
      // A large uncategorized outflow: it also makes the balance and the month figures long.
      outflows.push(`Home outflow ${tag}`);
      await addOutflow(page, checkingName, outflows[0]!, "250000");

      await openHome(page, 1440);
      await expectShortcutsMatchTheirCount(page);
      await expect(hero(page).getByRole("link", { name: TO_CATEGORIZE })).toBeVisible();
      await expect(hero(page).getByRole("link", { name: PAYMENTS_DUE })).toBeVisible();
    });

    await test.step("a balance of 12 characters stays inside its block and keeps its contrast", async () => {
      await expectAmountsFit(page, monthTitle, /^−€\d{3},\d{3}\.\d{2}$/);
      await expectHeroContrasts(page, testInfo, "hero-contrast-long.json");
    });

    await test.step("a balance over a million stays inside its block", async () => {
      outflows.push(`Home second outflow ${tag}`);
      await addOutflow(page, checkingName, outflows[1]!, "2000000");
      await expectAmountsFit(page, monthTitle, /^−€\d{1,3}(,\d{3}){2}\.\d{2}$/);
    });
  } finally {
    await page.emulateMedia({ colorScheme: null, reducedMotion: null });
    await page.context().clearCookies({ name: "amounts" });
    // The database is shared: the other specs keep their figures.
    for (const label of outflows) await deleteTransaction(page, label);
  }
});
