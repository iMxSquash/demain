import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { loanSchedule as appLoanSchedule } from "../../src/domain/loan";

// The landing page is plain JavaScript served as is, outside the TypeScript project.
const landing = new URL("../../landing/", import.meta.url);
const {
  dailyForecast,
  decisions,
  HORIZON_MONTHS,
  loanSchedule,
  monthEnd,
  monthStart,
  parseAmount,
  project,
} = await import(new URL("forecast.js", landing).href);

const ITEMS = [
  { name: "Salaire", amount: 214_000, day: 28 },
  { name: "Loyer", amount: -72_000, day: 5 },
];

describe("parseAmount", () => {
  it.each([
    ["1 240", 124_000],
    ["1\u202f240,5", 124_050],
    ["0.07", 7],
    ["-80,10", -8_010],
    ["\u221280", -8_000],
    ["-0", 0],
  ])("reads %j", (text, cents) => {
    expect(parseAmount(text)).toBe(cents);
  });

  it.each(["", "abc", "1,234", "1.2.3", "12345678", "--5"])("refuses %j", (text) => {
    expect(parseAmount(text)).toBeNull();
  });
});

describe("months", () => {
  it("crosses the end of the year and leap days", () => {
    expect(monthEnd("2026-12-26", 0)).toBe("2026-12-31");
    expect(monthEnd("2026-12-26", 1)).toBe("2027-01-31");
    expect(monthEnd("2028-01-31", 1)).toBe("2028-02-29");
    expect(monthStart("2026-12-26", 24)).toBe("2028-12-01");
  });
});

describe("dailyForecast", () => {
  it("applies each dated item on its day and finds the lowest one", () => {
    const { days, low, final } = dailyForecast({
      today: "2027-01-02",
      end: "2027-01-31",
      balance: 124_000,
      items: ITEMS,
    });

    expect(days).toHaveLength(30);
    expect(low).toMatchObject({ date: "2027-01-05", balance: 52_000 });
    expect(final).toBe(266_000);
  });

  it("leaves out what is due today, already in the balance", () => {
    const { final } = dailyForecast({
      today: "2027-01-28",
      end: "2027-01-31",
      balance: 100,
      items: ITEMS,
    });

    expect(final).toBe(100);
  });

  it("moves day 31 to the last day of a shorter month", () => {
    const { days } = dailyForecast({
      today: "2027-02-01",
      end: "2027-02-28",
      balance: 0,
      items: [{ name: "Salaire", amount: 500, day: 31 }],
    });

    expect(days.at(-1)).toMatchObject({ date: "2027-02-28", balance: 500 });
  });
});

describe("loanSchedule", () => {
  it.each([
    [900_000, 48, 590],
    [240_000, 12, 990],
    [100_001, 7, 0],
    [1, 3, 3_000],
  ])(
    "gives the payments of the app for %i cents over %i months at %i bp",
    (principal, months, rate) => {
      const app = appLoanSchedule(principal, months, rate, "2027-01-15");
      const page: { amount: number; remaining: number }[] = loanSchedule(principal, months, rate);

      expect(page.map(({ amount }) => amount)).toEqual(app.map(({ amount }) => amount));
      expect(page.at(-1)?.remaining).toBe(0);
    },
  );
});

describe("decisions", () => {
  const figures = {
    rent: 72_000,
    price: 900_000,
    running: 14_000,
    carRate: 590,
    carMonths: 48,
    newRent: 86_000,
    movingFees: 190_000,
    tripPrice: 240_000,
    tripRate: 990,
    tripMonths: 12,
  };
  const projectAll = (id: string) =>
    decisions[id](figures).map((option: object) =>
      project({ start: 724_000, monthly: 46_000, option }),
    );

  it("goes below zero when the car is paid in cash, not on credit", () => {
    const [cash, credit] = projectAll("car");

    expect(cash.balances[1]).toBe(-144_000);
    expect(cash.lowMonth).toBe(1);
    expect(credit.balances[credit.lowMonth]).toBeGreaterThan(0);
    expect(credit.cost).toBeGreaterThan(cash.cost);
  });

  it.each(Object.keys(decisions))("projects three options over the whole horizon for %s", (id) => {
    const options = projectAll(id);

    expect(options).toHaveLength(3);
    for (const { balances } of options) expect(balances).toHaveLength(HORIZON_MONTHS + 1);
  });

  it("ends with the same balance whether the trip is paid sooner or later", () => {
    const [sooner, later] = projectAll("trip");

    expect(sooner.balances.at(-1)).toBe(later.balances.at(-1));
  });

  it("keeps the unpaid part of a loan longer than the horizon", () => {
    const [, credit] = projectAll("car");
    // Signed in month 1, 23 payments made at the end of month 24.
    const app = appLoanSchedule(900_000, 48, 590, "2027-01-15").slice(0, 23);

    expect(credit.owedAtEnd).toBe(900_000 - app.reduce((sum, { principal }) => sum + principal, 0));
  });

  it("matches the cost of a move with the balance it takes away", () => {
    const [stay, soon, later] = projectAll("move");

    expect(stay.balances.at(-1) - soon.balances.at(-1)).toBe(soon.cost);
    expect(stay.balances.at(-1) - later.balances.at(-1)).toBe(later.cost);
  });
});

describe("files copied from the app", () => {
  it.each([
    ["tokens.css", "src/app/tokens.css"],
    ["fonts/Outfit-Variable.woff2", "src/app/fonts/Outfit-Variable.woff2"],
    ["fonts/OFL-Outfit.txt", "src/app/fonts/OFL-Outfit.txt"],
  ])("%s is the same as %s (copy it again when the app changes)", (copy, source) => {
    const root = new URL("../../", import.meta.url);
    expect(readFileSync(new URL(copy, landing)).equals(readFileSync(new URL(source, root)))).toBe(
      true,
    );
  });
});
