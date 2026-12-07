import { describe, expect, it } from "vitest";

import {
  formatTolerancePercent,
  fromRepetition,
  isPlannedItemOver,
  isTolerancePercentDraft,
  parseTolerancePercent,
  percentToBasisPoints,
  PlannedItemValidationError,
  toRepetition,
  validatePlannedItemDetails,
  validatePlannedItemEndDate,
  validatePlannedItemInput,
  validateOccurrenceOverride,
  validateOccurrenceOverrideRemoval,
  validatePlannedItemVersion,
  versionInEffectAt,
  type OccurrenceOverrideContext,
  type OccurrenceOverrideInput,
  type PlannedItemContext,
  type PlannedItemInput,
  type PlannedItemVersionInput,
} from "../../src/domain/planned-item";
import type { Repetition } from "../../src/domain/recurrence";
import type { PlannedSchedule, PlannedVersion } from "../../src/domain/occurrences";

const CONTEXT: PlannedItemContext = {
  accounts: [
    { id: 1, currency: "EUR", archived: false },
    { id: 2, currency: "EUR", archived: false },
    { id: 3, currency: "USD", archived: false },
    { id: 4, currency: "EUR", archived: true },
  ],
  categories: [
    { id: 10, archived: false },
    { id: 11, archived: true },
  ],
};

const RENT: PlannedItemInput = {
  name: "Rent",
  kind: "expense",
  accountId: 1,
  startDate: "2026-01-05",
  repetition: { kind: "monthly_on_day", day: 5 },
  amount: -80_000,
};

function refusal(input: PlannedItemInput) {
  try {
    validatePlannedItemInput(input, CONTEXT);
  } catch (error) {
    if (error instanceof PlannedItemValidationError) return error;
    throw error;
  }
  throw new Error("The input was accepted");
}

describe("validatePlannedItemInput", () => {
  it.each([
    ["an empty name", { name: "   " }, "name"],
    ["an archived account", { accountId: 4 }, "accountId"],
    ["an unknown account", { accountId: 99 }, "accountId"],
    [
      "a transfer to the same account",
      { kind: "transfer", destinationAccountId: 1 },
      "destinationAccountId",
    ],
    [
      "a transfer between two currencies",
      { kind: "transfer", destinationAccountId: 3 },
      "destinationAccountId",
    ],
    [
      "a transfer to an archived account",
      { kind: "transfer", destinationAccountId: 4 },
      "destinationAccountId",
    ],
    ["a transfer without destination", { kind: "transfer" }, "destinationAccountId"],
    [
      "a transfer with a category",
      { kind: "transfer", destinationAccountId: 2, categoryId: 10 },
      "categoryId",
    ],
    ["a destination on an expense", { destinationAccountId: 2 }, "destinationAccountId"],
    ["an archived category", { categoryId: 11 }, "categoryId"],
    ["an end date before the start date", { endDate: "2026-01-04" }, "endDate"],
    ["an invalid start date", { startDate: "2026-02-30" }, "startDate"],
    ["an end date on a one-off event", { repetition: null, endDate: "2026-06-01" }, "endDate"],
    ["a zero amount", { amount: 0 }, "amount"],
    ["a positive expense", { amount: 100 }, "amount"],
    ["a negative income", { kind: "income", amount: -100 }, "amount"],
    ["a positive transfer", { kind: "transfer", destinationAccountId: 2, amount: 100 }, "amount"],
    ["a fractional amount", { amount: -10.5 }, "amount"],
    ["day 32", { repetition: { kind: "monthly_on_day", day: 32 } }, "repetition"],
    ["a window of -1", { matchWindowDays: -1 }, "matchWindowDays"],
    ["a tolerance of 10001", { matchAmountToleranceBp: 10_001 }, "matchAmountToleranceBp"],
    ["a fractional tolerance", { matchAmountToleranceBp: 12.5 }, "matchAmountToleranceBp"],
    ["an average window of 5", { averageWindow: 5 }, "averageWindow"],
    [
      "a label filter on an item that is not a provision",
      { provisionLabelFilter: "fuel" },
      "provisionLabelFilter",
    ],
    [
      "a provision without repetition",
      { repetition: null, acceptsMultipleTransactions: true },
      "acceptsMultipleTransactions",
    ],
  ] as const)("refuses %s", (_label, change, field) => {
    const error = refusal({ ...RENT, ...change } as PlannedItemInput);

    expect(error.field).toBe(field);
    expect(error.ref.key).toEqual(expect.any(String));
  });

  it("refuses a provision on a planned transfer", () => {
    const error = refusal({
      ...RENT,
      kind: "transfer",
      destinationAccountId: 2,
      acceptsMultipleTransactions: true,
    });

    expect(error.field).toBe("acceptsMultipleTransactions");
    expect(error.ref.key).toBe("plannedItemProvisionOnTransfer");
  });

  it("accepts a monthly expense", () => {
    expect(validatePlannedItemInput(RENT, CONTEXT)).toMatchObject({
      name: "Rent",
      destinationAccountId: null,
      categoryId: null,
      endDate: null,
      acceptsMultipleTransactions: false,
      provisionLabelFilter: null,
      matchWindowDays: 5,
      matchAmountToleranceBp: 500,
      businessDayRule: "none",
      amountMode: "fixed",
      averageWindow: 3,
    });
  });

  it("accepts a one-off income", () => {
    const valid = validatePlannedItemInput(
      { ...RENT, name: " Tax refund ", kind: "income", amount: 25_000, repetition: null },
      CONTEXT,
    );

    expect(valid).toMatchObject({ name: "Tax refund", repetition: null, endDate: null });
  });

  it("accepts a transfer between two accounts of the same currency", () => {
    const valid = validatePlannedItemInput(
      { ...RENT, kind: "transfer", destinationAccountId: 2, amount: -5_000 },
      CONTEXT,
    );

    expect(valid.destinationAccountId).toBe(2);
  });

  it.each([0, 10_000])("accepts a tolerance of %i basis points", (tolerance) => {
    expect(
      validatePlannedItemInput({ ...RENT, matchAmountToleranceBp: tolerance }, CONTEXT)
        .matchAmountToleranceBp,
    ).toBe(tolerance);
  });

  it("accepts a provision with a repetition and a label filter", () => {
    const valid = validatePlannedItemInput(
      { ...RENT, acceptsMultipleTransactions: true, provisionLabelFilter: " fuel " },
      CONTEXT,
    );

    expect(valid.provisionLabelFilter).toBe("fuel");
  });

  it("reads a blank label filter as none", () => {
    const valid = validatePlannedItemInput(
      { ...RENT, acceptsMultipleTransactions: true, provisionLabelFilter: "   " },
      CONTEXT,
    );

    expect(valid.provisionLabelFilter).toBeNull();
  });

  it("accepts a blank label filter on an item that is not a provision", () => {
    const valid = validatePlannedItemInput({ ...RENT, provisionLabelFilter: "  " }, CONTEXT);

    expect(valid.provisionLabelFilter).toBeNull();
  });
});

describe("validatePlannedItemDetails", () => {
  const ITEM = { kind: "expense", acceptsMultipleTransactions: false } as const;
  const DETAILS = {
    name: "Rent",
    categoryId: null,
    matchWindowDays: 5,
    matchAmountToleranceBp: 500,
    provisionLabelFilter: null,
  };

  it("refuses an archived category", () => {
    expect(() =>
      validatePlannedItemDetails({ ...DETAILS, categoryId: 11 }, ITEM, CONTEXT.categories),
    ).toThrow(expect.objectContaining({ field: "categoryId" }));
  });

  it("refuses a label filter on an item that is not a provision", () => {
    expect(() =>
      validatePlannedItemDetails(
        { ...DETAILS, provisionLabelFilter: "fuel" },
        ITEM,
        CONTEXT.categories,
      ),
    ).toThrow(expect.objectContaining({ field: "provisionLabelFilter" }));
  });

  it("trims the label filter of a provision and reads a blank one as none", () => {
    const provision = { kind: "expense", acceptsMultipleTransactions: true } as const;

    expect(
      validatePlannedItemDetails(
        { ...DETAILS, provisionLabelFilter: " Market " },
        provision,
        CONTEXT.categories,
      ),
    ).toMatchObject({ provisionLabelFilter: "Market" });
    expect(
      validatePlannedItemDetails(
        { ...DETAILS, provisionLabelFilter: "  " },
        provision,
        CONTEXT.categories,
      ),
    ).toMatchObject({ provisionLabelFilter: null });
  });

  it("refuses a category on a transfer", () => {
    expect(() =>
      validatePlannedItemDetails(
        { ...DETAILS, categoryId: 10 },
        { kind: "transfer", acceptsMultipleTransactions: false },
        CONTEXT.categories,
      ),
    ).toThrow(expect.objectContaining({ field: "categoryId" }));
  });
});

describe("repetition mapping", () => {
  const REPETITIONS: Repetition[] = [
    { kind: "monthly_on_day", day: 15 },
    { kind: "monthly_on_last_day" },
    { kind: "every_n_months", months: 2 },
    { kind: "quarterly" },
    { kind: "yearly" },
    { kind: "every_n_weeks", weeks: 3 },
  ];

  it.each(REPETITIONS)("round-trips $kind", (repetition) => {
    const { kind, value } = fromRepetition(repetition);

    expect(toRepetition(kind, value)).toEqual(repetition);
  });

  it("round-trips a one-off event", () => {
    expect(fromRepetition(null)).toEqual({ kind: null, value: null });
    expect(toRepetition(null, null)).toBeNull();
  });

  it("refuses a stored kind that lacks its value", () => {
    expect(() => toRepetition("monthly_on_day", null)).toThrow(RangeError);
  });
});

describe("isPlannedItemOver", () => {
  const SCHEDULE: PlannedSchedule = {
    startDate: "2026-01-05",
    endDate: "2026-03-05",
    cancelled: false,
    versions: [
      {
        effectiveFrom: "2026-01-05",
        repetition: { kind: "monthly_on_day", day: 5 },
        businessDayRule: "none",
        amount: -100,
        amountMode: "fixed",
        averageWindow: 3,
      },
    ],
  };

  it("is over once cancelled", () => {
    expect(isPlannedItemOver({ ...SCHEDULE, cancelled: true }, [], "2026-01-06")).toBe(true);
  });

  it("is never over without an end date", () => {
    expect(isPlannedItemOver({ ...SCHEDULE, endDate: null }, [], "2099-01-01")).toBe(false);
  });

  it("is not over on the day of its last occurrence", () => {
    expect(isPlannedItemOver(SCHEDULE, [], "2026-03-05")).toBe(false);
  });

  it("is over the day after its last occurrence", () => {
    expect(isPlannedItemOver(SCHEDULE, [], "2026-03-06")).toBe(true);
  });

  it("ignores a cancelled last occurrence", () => {
    const cancelled = [
      {
        nominalDate: "2026-03-05",
        status: "cancelled" as const,
        overrideDate: null,
        overrideAmount: null,
      },
    ];

    expect(isPlannedItemOver(SCHEDULE, cancelled, "2026-03-06")).toBe(true);
    expect(isPlannedItemOver(SCHEDULE, cancelled, "2026-02-05")).toBe(false);
  });

  it("follows the effective date of a moved occurrence", () => {
    const moved = [
      {
        nominalDate: "2026-03-05",
        status: "modified" as const,
        overrideDate: "2026-04-10",
        overrideAmount: null,
      },
    ];

    expect(isPlannedItemOver(SCHEDULE, moved, "2026-04-01")).toBe(false);
    expect(isPlannedItemOver(SCHEDULE, moved, "2026-04-11")).toBe(true);
  });
});

describe("parseTolerancePercent", () => {
  it.each([
    ["5", 500],
    ["2,5", 250],
    ["2.5", 250],
    ["0", 0],
    ["100", 10_000],
    ["0,01", 1],
    ["12.34", 1234],
    [" 5 ", 500],
  ])("reads %j as %d basis points", (text, expected) => {
    expect(parseTolerancePercent(text)).toBe(expected);
  });

  it.each([
    ["an empty text", ""],
    ["a sign", "-1"],
    ["more than two decimals", "5,555"],
    ["a grouping space", "1 000"],
    ["a percent sign", "5%"],
    ["more than 100 percent", "101"],
    ["a trailing separator", "5,"],
    ["a second separator", "1.2.3"],
  ])("refuses %s", (_label, text) => {
    expect(() => parseTolerancePercent(text)).toThrow(PlannedItemValidationError);
  });

  it("names the tolerance field in its refusal", () => {
    try {
      parseTolerancePercent("101");
    } catch (error) {
      expect(error).toMatchObject({ field: "matchAmountToleranceBp" });
      return;
    }
    throw new Error("The text was accepted");
  });
});

describe("formatTolerancePercent", () => {
  it.each([
    [500, "5"],
    [250, "2.5"],
    [1, "0.01"],
    [0, "0"],
    [10_000, "100"],
    [1234, "12.34"],
  ])("writes %d basis points as %j", (basisPoints, expected) => {
    expect(formatTolerancePercent(basisPoints)).toBe(expected);
  });

  it.each([0, 1, 250, 500, 1234, 9999, 10_000])(
    "reads back what it wrote for %d",
    (basisPoints) => {
      expect(parseTolerancePercent(formatTolerancePercent(basisPoints))).toBe(basisPoints);
    },
  );
});

describe("isTolerancePercentDraft", () => {
  it.each(["", "5", "2,", "2.5", "12,34", "100", "100,0", "100.00", "0"])(
    "accepts %j, which can still become a tolerance",
    (text) => {
      expect(isTolerancePercentDraft(text)).toBe(true);
    },
  );

  it.each([
    ["a sign", "-1"],
    ["a percent sign", "5%"],
    ["a third decimal", "5,555"],
    ["a second separator", "1.2.3"],
    ["a grouping space", "1 000"],
    ["more than 100", "101"],
    ["more than three digits", "1000"],
    ["decimals after 100", "100,5"],
    ["a letter", "a"],
  ])("refuses %s", (_label, text) => {
    expect(isTolerancePercentDraft(text)).toBe(false);
  });

  it.each(["", "5", "2,", "2.5", "12,34", "100", "0"])(
    "agrees with the parser: a complete draft %j is read or refused only for its shape",
    (text) => {
      // Whatever the browser lets through, the server never refuses it for being above 100.
      if (text === "" || text.endsWith(",")) return;
      expect(() => parseTolerancePercent(text)).not.toThrow();
    },
  );
});

describe("a percentage with a maximum", () => {
  it("reads up to the maximum given in basis points", () => {
    expect(percentToBasisPoints("1000", 100_000)).toBe(100_000);
    expect(percentToBasisPoints("1000,01", 100_000)).toBeNull();
    expect(percentToBasisPoints("101")).toBeNull();
  });

  it("lets the browser type up to the same maximum", () => {
    expect(isTolerancePercentDraft("1000", 100_000)).toBe(true);
    expect(isTolerancePercentDraft("999,5", 100_000)).toBe(true);
    expect(isTolerancePercentDraft("1000,5", 100_000)).toBe(false);
    expect(isTolerancePercentDraft("1001", 100_000)).toBe(false);
  });
});

describe("versionInEffectAt", () => {
  const VERSIONS = [
    { effectiveFrom: "2026-01-05", amount: 1 },
    { effectiveFrom: "2026-04-05", amount: 2 },
    { effectiveFrom: "2026-09-05", amount: 3 },
  ];

  it.each([
    ["on the first effective date", "2026-01-05", 1],
    ["between two versions", "2026-06-30", 2],
    ["on the effective date of a version", "2026-04-05", 2],
    ["after the last version", "2030-01-01", 3],
    ["before the first version", "2025-01-01", 1],
  ])("picks the version in effect %s", (_label, date, amount) => {
    expect(versionInEffectAt(VERSIONS, date).amount).toBe(amount);
  });

  it("throws on an empty list", () => {
    expect(() => versionInEffectAt([], "2026-01-01")).toThrow(RangeError);
  });
});

describe("validatePlannedItemVersion amount mode", () => {
  const rollingVersion = {
    effectiveFrom: "2026-01-05",
    repetition: { kind: "monthly_on_day", day: 5 } as Repetition,
    businessDayRule: "none" as const,
    amount: -80_000,
    amountMode: "rolling_average" as const,
    averageWindow: 12,
  };
  const fixedVersion = { ...rollingVersion, amountMode: "fixed" as const, averageWindow: 3 };

  const contextOf = (version: PlannedVersion) => ({
    item: {
      kind: "expense" as const,
      startDate: "2026-01-05",
      endDate: null,
      cancelled: false,
      versions: [version],
    },
    accountArchived: false,
    settledNominalDates: [],
    overrides: [],
  });

  const change: PlannedItemVersionInput = {
    effectiveFrom: "2026-04-05",
    repetition: { kind: "monthly_on_day", day: 5 },
    amount: -85_000,
  };

  it("returns the submitted mode and window", () => {
    const valid = validatePlannedItemVersion(
      { ...change, amountMode: "rolling_average", averageWindow: 6 },
      contextOf(fixedVersion),
    );

    expect(valid).toMatchObject({ amountMode: "rolling_average", averageWindow: 6 });
  });

  it("inherits the mode and window of the version in effect when absent", () => {
    const valid = validatePlannedItemVersion(change, contextOf(rollingVersion));

    expect(valid).toMatchObject({ amountMode: "rolling_average", averageWindow: 12 });
  });

  it("refuses a window outside the allowed values", () => {
    let error: unknown;
    try {
      validatePlannedItemVersion(
        { ...change, amountMode: "rolling_average", averageWindow: 5 },
        contextOf(fixedVersion),
      );
    } catch (caught) {
      error = caught;
    }

    expect(error).toBeInstanceOf(PlannedItemValidationError);
    expect((error as PlannedItemValidationError).field).toBe("averageWindow");
  });

  it("accepts switching back to the fixed mode", () => {
    const valid = validatePlannedItemVersion(
      { ...change, amountMode: "fixed" },
      contextOf(rollingVersion),
    );

    expect(valid).toMatchObject({ amountMode: "fixed" });
  });
});

describe("validatePlannedItemEndDate", () => {
  const monthlyOn5th: PlannedVersion = {
    effectiveFrom: "2026-01-05",
    repetition: { kind: "monthly_on_day", day: 5 },
    businessDayRule: "none",
    amount: -80_000,
    amountMode: "fixed",
    averageWindow: 3,
  };

  function contextOf(
    change: Partial<Parameters<typeof validatePlannedItemEndDate>[1]> = {},
  ): Parameters<typeof validatePlannedItemEndDate>[1] {
    return {
      item: { startDate: "2026-01-05", versions: [monthlyOn5th] },
      settledNominalDates: [],
      overrides: [],
      ...change,
    };
  }

  const skippedMarch = {
    nominalDate: "2026-03-05",
    status: "cancelled",
    overrideDate: null,
    overrideAmount: null,
  } as const;

  function refusalOf(action: () => unknown): PlannedItemValidationError {
    try {
      action();
    } catch (error) {
      if (error instanceof PlannedItemValidationError) return error;
      throw error;
    }
    throw new Error("The end date was accepted");
  }

  it("refuses an end date before a skipped occurrence and names its nominal date", () => {
    const error = refusalOf(() =>
      validatePlannedItemEndDate("2026-03-04", contextOf({ overrides: [skippedMarch] })),
    );

    expect(error.field).toBe("endDate");
    expect(error.ref.key).toBe("plannedItemEndBeforeChangedOccurrence");
    expect(error.ref.values).toEqual({ date: "2026-03-05" });
  });

  it.each([
    [
      "a moved occurrence",
      { overrides: [{ ...skippedMarch, status: "modified", overrideDate: "2026-03-10" }] },
    ],
    [
      "an occurrence with a changed amount",
      { overrides: [{ ...skippedMarch, status: "modified", overrideAmount: -95_000 }] },
    ],
    ["a linked occurrence", { settledNominalDates: ["2026-03-05"] }],
  ] as const)("refuses an end date before %s", (_label, change) => {
    const error = refusalOf(() => validatePlannedItemEndDate("2026-02-28", contextOf(change)));

    expect(error.ref.key).toBe("plannedItemEndBeforeChangedOccurrence");
    expect(error.ref.values).toEqual({ date: "2026-03-05" });
  });

  it("names the latest blocking nominal date", () => {
    const context = contextOf({ settledNominalDates: ["2026-05-05"], overrides: [skippedMarch] });

    expect(refusalOf(() => validatePlannedItemEndDate("2026-02-28", context)).ref.values).toEqual({
      date: "2026-05-05",
    });
  });

  it.each([
    ["on the nominal date of the last changed occurrence", "2026-03-05"],
    ["after it", "2026-03-31"],
  ])("accepts an end date %s", (_label, endDate) => {
    const context = contextOf({ settledNominalDates: ["2026-02-05"], overrides: [skippedMarch] });

    expect(validatePlannedItemEndDate(endDate, context)).toBe(endDate);
  });

  it("accepts clearing the end date whatever is changed", () => {
    expect(validatePlannedItemEndDate(null, contextOf({ overrides: [skippedMarch] }))).toBeNull();
  });

  it("accepts an end date before the override date of an occurrence moved past it", () => {
    const movedToApril = {
      ...skippedMarch,
      status: "modified",
      overrideDate: "2026-04-10",
    } as const;

    expect(validatePlannedItemEndDate("2026-03-31", contextOf({ overrides: [movedToApril] }))).toBe(
      "2026-03-31",
    );
  });
});

describe("validateOccurrenceOverride", () => {
  const monthlyOn5th = {
    effectiveFrom: "2026-01-05",
    repetition: { kind: "monthly_on_day", day: 5 } as Repetition,
    businessDayRule: "none" as const,
    amount: -80_000,
    amountMode: "fixed" as const,
    averageWindow: 3,
  };

  function contextOf(
    overrides: Partial<OccurrenceOverrideContext> = {},
    version: PlannedVersion = monthlyOn5th,
  ) {
    return {
      item: {
        kind: "expense" as const,
        startDate: "2026-01-05",
        endDate: null,
        cancelled: false,
        versions: [version],
      },
      accountArchived: false,
      settledNominalDates: [],
      ...overrides,
    } satisfies OccurrenceOverrideContext;
  }

  const moveFebruary: OccurrenceOverrideInput = {
    nominalDate: "2026-02-05",
    status: "modified",
    overrideDate: "2026-02-10",
    overrideAmount: null,
  };

  function refusalOf(action: () => unknown): PlannedItemValidationError {
    try {
      action();
    } catch (error) {
      if (error instanceof PlannedItemValidationError) return error;
      throw error;
    }
    throw new Error("The override was accepted");
  }

  it("returns a moved occurrence", () => {
    expect(validateOccurrenceOverride(moveFebruary, contextOf())).toEqual(moveFebruary);
  });

  it("returns a changed amount", () => {
    const input = { ...moveFebruary, overrideDate: null, overrideAmount: -95_000 };

    expect(validateOccurrenceOverride(input, contextOf())).toEqual(input);
  });

  it("clears the date and the amount of a skipped occurrence", () => {
    const valid = validateOccurrenceOverride(
      { ...moveFebruary, status: "cancelled", overrideAmount: -95_000 },
      contextOf(),
    );

    expect(valid).toEqual({
      nominalDate: "2026-02-05",
      status: "cancelled",
      overrideDate: null,
      overrideAmount: null,
    });
  });

  it("accepts a nominal date on a weekend that the business-day rule moves", () => {
    // 2026-04-05 is a Sunday: the occurrence is shown on Friday 3 April.
    const context = contextOf({}, { ...monthlyOn5th, businessDayRule: "previous" });

    expect(
      validateOccurrenceOverride({ ...moveFebruary, nominalDate: "2026-04-05" }, context),
    ).toMatchObject({
      nominalDate: "2026-04-05",
    });
  });

  it("accepts an override date after the end date of the item", () => {
    const context = contextOf();
    const bounded = { ...context, item: { ...context.item, endDate: "2026-02-28" } };

    expect(
      validateOccurrenceOverride({ ...moveFebruary, overrideDate: "2026-03-15" }, bounded),
    ).toMatchObject({ overrideDate: "2026-03-15" });
  });

  it.each([
    [
      "a date the schedule does not produce",
      { nominalDate: "2026-02-06" },
      "nominalDate",
      "plannedItemOccurrenceNotProduced",
    ],
    [
      "a date before the start date",
      { nominalDate: "2025-12-05" },
      "nominalDate",
      "plannedItemOccurrenceNotProduced",
    ],
    ["an empty nominal date", { nominalDate: "" }, "nominalDate", "plannedItemDateInvalid"],
    ["a garbage nominal date", { nominalDate: "soon" }, "nominalDate", "plannedItemDateInvalid"],
    [
      "an impossible override date",
      { overrideDate: "2026-02-30" },
      "overrideDate",
      "plannedItemDateInvalid",
    ],
    ["an empty override date", { overrideDate: "" }, "overrideDate", "plannedItemDateInvalid"],
    [
      "neither a date nor an amount",
      { overrideDate: null, overrideAmount: null },
      "overrideDate",
      "plannedItemOverrideEmpty",
    ],
    ["a zero amount", { overrideAmount: 0 }, "amount", "transactionAmountNonZero"],
    ["a fractional amount", { overrideAmount: 1.5 }, "amount", "transactionAmountNonZero"],
    [
      "a positive amount on an expense",
      { overrideAmount: 5_000 },
      "amount",
      "expenseMustBeNegative",
    ],
  ] as const)("refuses %s", (_label, change, field, key) => {
    const error = refusalOf(() =>
      validateOccurrenceOverride({ ...moveFebruary, ...change }, contextOf()),
    );

    expect(error.field).toBe(field);
    expect(error.ref.key).toBe(key);
  });

  it("refuses a date past the end date of the item", () => {
    const context = contextOf();
    const bounded = { ...context, item: { ...context.item, endDate: "2026-01-31" } };

    expect(refusalOf(() => validateOccurrenceOverride(moveFebruary, bounded)).ref.key).toBe(
      "plannedItemOccurrenceNotProduced",
    );
  });

  it.each([
    [
      "a cancelled item",
      (context: OccurrenceOverrideContext) => ({
        ...context,
        item: { ...context.item, cancelled: true },
      }),
      "plannedItemOccurrenceOnCancelled",
    ],
    [
      "an archived account",
      (context: OccurrenceOverrideContext) => ({ ...context, accountArchived: true }),
      "plannedItemOccurrenceAccountArchived",
    ],
    [
      "a linked occurrence",
      (context: OccurrenceOverrideContext) => ({ ...context, settledNominalDates: ["2026-02-05"] }),
      "plannedItemOccurrenceLinked",
    ],
  ])("refuses an override and its removal on %s", (_label, change, key) => {
    const context = change(contextOf());

    expect(refusalOf(() => validateOccurrenceOverride(moveFebruary, context)).ref.key).toBe(key);
    expect(refusalOf(() => validateOccurrenceOverrideRemoval("2026-02-05", context)).ref.key).toBe(
      key,
    );
  });

  it("allows the removal of an override on an occurrence that is not linked", () => {
    expect(() =>
      validateOccurrenceOverrideRemoval(
        "2026-02-05",
        contextOf({ settledNominalDates: ["2026-03-05"] }),
      ),
    ).not.toThrow();
  });
});
