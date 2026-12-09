import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import type { SavingsGoal } from "../../src/domain/modification";
import { createAccount } from "../../src/ledger/accounts";
import { getCalendarMonth } from "../../src/ledger/calendar";
import { archiveCategory, createCategory } from "../../src/ledger/categories";
import {
  createPlannedItem,
  deletePlannedItem,
  getPlannedItem,
  listPlannedItems,
  saveOccurrenceOverride,
  updatePlannedItemDetails,
} from "../../src/ledger/planned-items";
import { linkTransactionToOccurrence } from "../../src/ledger/planned-matching";
import { getPlannedTrajectory } from "../../src/ledger/projection";
import {
  addModification,
  createScenario,
  duplicateScenario,
  getScenario,
  type ModificationInput,
  ScenarioValidationError,
} from "../../src/ledger/scenarios";
import { previewScenarioValidation, validateScenario } from "../../src/ledger/scenario-validation";
import {
  getSimulationSettings,
  removeEstimateOverride,
  setEstimateOverride,
} from "../../src/ledger/simulation-settings";
import { createTransaction, listTransactions } from "../../src/ledger/transactions";
import { type AppDatabase, migrateDatabase, openDatabase } from "../../src/storage/database";
import { modifications, scenarios } from "../../src/storage/schema";

const TODAY = "2026-12-10";
const ACCOUNT_DETAILS = { currency: "EUR", openingDate: "2026-01-01" } as const;
const MONTHLY_STREAMING = 1_299;
const YEARLY_STREAMING = 12_990;

describe("scenario validation", () => {
  let dataDir: string;
  let db: AppDatabase;
  let checkingId: number;
  let savingsId: number;
  let subscriptionsId: number;
  let groceriesId: number;

  beforeEach(() => {
    dataDir = mkdtempSync(path.join(tmpdir(), "demain-test-"));
    db = openDatabase(dataDir);
    migrateDatabase(db);
    checkingId = createAccount(db, {
      ...ACCOUNT_DETAILS,
      name: "Checking",
      kind: "checking",
      openingBalance: 300_000,
    }).id;
    savingsId = createAccount(db, {
      ...ACCOUNT_DETAILS,
      name: "Savings",
      kind: "savings",
      openingBalance: 50_000,
    }).id;
    subscriptionsId = createCategory(db, { name: "Subscriptions" }).id;
    groceriesId = createCategory(db, { name: "Groceries" }).id;
  });

  afterEach(() => {
    db.$client.close();
    rmSync(dataDir, { recursive: true, force: true });
  });

  function planMonthlyStreaming() {
    return createPlannedItem(db, {
      name: "Streaming",
      kind: "expense",
      accountId: checkingId,
      categoryId: subscriptionsId,
      startDate: "2026-01-05",
      repetition: { kind: "monthly_on_day", day: 5 },
      amount: -MONTHLY_STREAMING,
    });
  }

  function yearlyScenario(plannedItemId: number) {
    const scenario = createScenario(db, "Yearly", TODAY);
    addModification(db, scenario.id, {
      type: "subscription_change",
      label: "Streaming yearly",
      parameters: {
        target: { kind: "existing", plannedItemId },
        mode: "yearly",
        amount: YEARLY_STREAMING,
        startDate: "2027-01-05",
      },
    });
    return scenario.id;
  }

  function scenarioWith(...inputs: ModificationInput[]) {
    const scenario = createScenario(db, "Plan", TODAY);
    const ids = inputs.map((input) => addModification(db, scenario.id, input).id);
    return { scenarioId: scenario.id, modificationIds: ids };
  }

  function oneOffPurchase(date = "2027-02-01"): ModificationInput {
    return {
      type: "one_off_purchase",
      label: "Bike",
      parameters: { accountId: checkingId, date, amount: 50_000, categoryId: groceriesId },
    };
  }

  /** Everything a refused validation must leave as it was. */
  function writtenState(scenarioId: number) {
    const { status, validatedAt, plannedItemIds, validationRecord } = getScenario(db, scenarioId);
    return {
      plannedItems: listPlannedItems(db, { includeCancelled: true }),
      estimateOverrides: getSimulationSettings(db).overrides,
      scenario: { status, validatedAt, plannedItemIds, validationRecord },
    };
  }

  function refusalOf(action: () => unknown): ScenarioValidationError {
    try {
      action();
    } catch (error) {
      if (error instanceof ScenarioValidationError) return error;
      throw error;
    }
    throw new Error("The validation was not refused");
  }

  it("validating Yearly ends the monthly item and creates the yearly one with its source scenario", () => {
    const monthly = planMonthlyStreaming();
    const scenarioId = yearlyScenario(monthly.id);

    const { createdItemIds, endedCount, changedCount } = validateScenario(db, scenarioId, TODAY);

    expect(getPlannedItem(db, monthly.id).endDate).toBe("2027-01-04");
    expect({ endedCount, changedCount }).toEqual({ endedCount: 1, changedCount: 0 });
    expect(createdItemIds).toHaveLength(1);
    const yearly = getPlannedItem(db, createdItemIds[0]!);
    expect(yearly).toMatchObject({
      name: "Streaming yearly",
      kind: "expense",
      accountId: checkingId,
      categoryId: subscriptionsId,
      startDate: "2027-01-05",
      endDate: null,
      sourceScenarioId: scenarioId,
    });
    expect(yearly.versions).toMatchObject([
      {
        effectiveFrom: "2027-01-05",
        repetitionKind: "yearly",
        amount: -YEARLY_STREAMING,
        amountMode: "fixed",
        businessDayRule: "none",
      },
    ]);
    const scenario = getScenario(db, scenarioId);
    expect(scenario.status).toBe("validated");
    expect(scenario.validatedAt).toBe(TODAY);
    expect(scenario.plannedItemIds).toEqual(createdItemIds);
    expect(listPlannedItems(db, { includeCancelled: true })).toHaveLength(2);
  });

  it("counts a planned item given two versions once", () => {
    const salary = createPlannedItem(db, {
      name: "Salary",
      kind: "income",
      accountId: checkingId,
      startDate: "2026-01-28",
      repetition: { kind: "monthly_on_day", day: 28 },
      amount: 245_000,
    });
    const raise = (amount: number, effectiveDate: string): ModificationInput => ({
      type: "income_change",
      label: "Raise",
      parameters: {
        target: { kind: "existing", plannedItemId: salary.id },
        change: { kind: "amount", amount },
        effectiveDate,
      },
    });
    const { scenarioId } = scenarioWith(raise(250_000, "2027-02-01"), raise(260_000, "2027-06-01"));

    expect(validateScenario(db, scenarioId, TODAY)).toMatchObject({ changedCount: 1 });
  });

  it("the planned trajectory after validation shows the yearly payment on 2027-01-05", () => {
    const monthly = planMonthlyStreaming();
    const scenarioId = yearlyScenario(monthly.id);
    const options = { referenceCurrency: "EUR", today: TODAY, months: 2 };
    const before = getPlannedTrajectory(db, options);

    validateScenario(db, scenarioId, TODAY);

    const after = getPlannedTrajectory(db, options);
    expect(after[0]?.checking).toBe(before[0]?.checking);
    expect((after[1]?.checking ?? 0) - (before[1]?.checking ?? 0)).toBe(
      -(YEARLY_STREAMING - MONTHLY_STREAMING),
    );
    const january = getCalendarMonth(db, {
      month: "2027-01",
      today: TODAY,
      accountIds: [checkingId],
      currency: "EUR",
    });
    const fifth = january.days.find(({ date }) => date === "2027-01-05");
    expect(fifth?.entries.map(({ label, amount }) => [label, amount])).toEqual([
      ["Streaming yearly", -YEARLY_STREAMING],
    ]);
  });

  it("a loan creates its payments with the override on the last one", () => {
    const { scenarioId } = scenarioWith({
      type: "loan",
      label: "Car loan",
      parameters: {
        principal: 100_000,
        months: 12,
        annualRateBp: 0,
        receivedOn: "2027-01-31",
        paymentAccountId: checkingId,
        principalAccountId: checkingId,
        categoryId: null,
      },
    });

    const { createdItemIds } = validateScenario(db, scenarioId, TODAY);

    expect(createdItemIds).toHaveLength(2);
    const payments = getPlannedItem(db, createdItemIds[0]!);
    // 100000 over 12 months at 0%: 11 payments of 8333, the last one 8337.
    expect(payments).toMatchObject({
      name: "Car loan",
      startDate: "2027-02-28",
      endDate: "2028-01-31",
      sourceScenarioId: scenarioId,
    });
    expect(payments.versions).toMatchObject([
      { repetitionKind: "monthly_on_day", repetitionValue: 31, amount: -8_333 },
    ]);
    expect(payments.overrides).toMatchObject([
      {
        nominalDate: "2028-01-31",
        status: "modified",
        overrideDate: null,
        overrideAmount: -8_337,
      },
    ]);
    const principal = getPlannedItem(db, createdItemIds[1]!);
    expect(principal).toMatchObject({
      kind: "income",
      accountId: checkingId,
      categoryId: null,
      startDate: "2027-01-31",
      sourceScenarioId: scenarioId,
    });
    expect(principal.versions).toMatchObject([{ repetitionKind: null, amount: 100_000 }]);
  });

  it("a goal in target mode inside a life event transfers the amount the evaluation found, up to a target date past 24 months", () => {
    // Planned past the 24 months of an open-ended modification: only a range that reaches the
    // target date sees it.
    createPlannedItem(db, {
      name: "Roof",
      kind: "expense",
      accountId: savingsId,
      startDate: "2029-02-01",
      repetition: null,
      amount: -27_000,
    });
    const scenario = createScenario(db, "House", TODAY);
    const lifeEvent = addModification(db, scenario.id, {
      type: "life_event",
      label: "Move",
      parameters: {},
    });
    addModification(db, scenario.id, {
      type: "savings_goal",
      label: "House",
      parentId: lifeEvent.id,
      parameters: {
        sourceAccountId: checkingId,
        savingsAccountId: savingsId,
        firstTransferDate: "2027-01-15",
        mode: { kind: "target", targetAmount: 110_000, targetDate: "2029-03-31" },
      },
    });

    const { createdItemIds } = validateScenario(db, scenario.id, TODAY);

    // 50000 + 27 transfers from 2027-01-15 to 2029-03-15 - 27000 must reach 110000: 87000 / 27,
    // rounded up, is 3223.
    expect(createdItemIds).toHaveLength(1);
    const transfer = getPlannedItem(db, createdItemIds[0]!);
    expect(transfer).toMatchObject({
      kind: "transfer",
      accountId: checkingId,
      destinationAccountId: savingsId,
      startDate: "2027-01-15",
      endDate: "2029-03-15",
    });
    expect(transfer.versions).toMatchObject([{ amount: -3_223 }]);
  });

  it("a category budget change becomes the override of its line", () => {
    for (const month of ["2026-09", "2026-10", "2026-11"])
      createTransaction(db, {
        accountId: checkingId,
        date: `${month}-12`,
        amount: -30_000,
        kind: "expense",
        label: "SHOP",
        categoryId: groceriesId,
      });
    const { scenarioId } = scenarioWith({
      type: "category_budget_change",
      label: "Less groceries",
      parameters: {
        accountId: checkingId,
        categoryId: groceriesId,
        startMonth: "2027-01",
        change: { kind: "percent", basisPoints: -2_000 },
      },
    });

    const { createdItemIds } = validateScenario(db, scenarioId, TODAY);

    expect(createdItemIds).toEqual([]);
    expect(getSimulationSettings(db).overrides).toEqual([
      { accountId: checkingId, categoryId: groceriesId, monthlyAmount: 24_000 },
    ]);
  });

  it("interest creates nothing", () => {
    planMonthlyStreaming();
    const { scenarioId, modificationIds } = scenarioWith({
      type: "interest_projection",
      label: "Savings interest",
      parameters: {
        accountId: savingsId,
        annualRateBp: 300,
        frequency: "monthly",
        startDate: "2027-01-01",
      },
    });
    const before = writtenState(scenarioId);

    expect(previewScenarioValidation(db, scenarioId, TODAY)).toEqual({
      scenarioId,
      plan: {
        changes: [],
        notes: [{ kind: "interestNotConverted", modificationId: modificationIds[0] }],
        problems: [],
      },
    });
    expect(validateScenario(db, scenarioId, TODAY)).toEqual({
      name: "Plan",
      createdItemIds: [],
      endedCount: 0,
      changedCount: 0,
    });

    const after = writtenState(scenarioId);
    expect(after.plannedItems).toEqual(before.plannedItems);
    expect(after.estimateOverrides).toEqual([]);
    expect(after.scenario.status).toBe("validated");
  });

  it("a scenario with an invalid modification is refused and nothing is written", () => {
    const {
      scenarioId,
      modificationIds: [, corruptedId, missingTargetId],
    } = scenarioWith(oneOffPurchase(), oneOffPurchase(), {
      type: "subscription_change",
      label: "Gone",
      parameters: {
        target: { kind: "existing", plannedItemId: 999 },
        mode: "none",
        startDate: "2027-01-05",
      },
    });
    // Parameters stored by an earlier version that the schema no longer accepts (D6).
    db.update(modifications)
      .set({ parameters: "{}" })
      .where(eq(modifications.id, corruptedId!))
      .run();
    const before = writtenState(scenarioId);

    const refusal = refusalOf(() => validateScenario(db, scenarioId, TODAY));

    expect(refusal.messageRef.key).toBe("scenarioCannotBeValidated");
    expect(refusal.problems).toEqual([
      { modificationId: corruptedId, reason: "parametersInvalid" },
      { modificationId: missingTargetId, reason: "plannedItemMissing" },
    ]);
    expect(writtenState(scenarioId)).toEqual(before);
  });

  it("an unreachable goal is refused and nothing is written", () => {
    const cappedId = createAccount(db, {
      ...ACCOUNT_DETAILS,
      name: "Capped savings",
      kind: "savings",
      openingBalance: 50_000,
      depositCeiling: 100_000,
    }).id;
    const {
      scenarioId,
      modificationIds: [, goalId],
    } = scenarioWith(oneOffPurchase(), {
      type: "savings_goal",
      label: "House",
      parameters: {
        sourceAccountId: checkingId,
        savingsAccountId: cappedId,
        firstTransferDate: "2027-01-15",
        mode: { kind: "target", targetAmount: 200_000, targetDate: "2027-06-30" },
      },
    });
    const before = writtenState(scenarioId);

    const refusal = refusalOf(() => validateScenario(db, scenarioId, TODAY));

    expect(refusal.problems).toEqual([{ modificationId: goalId, reason: "goalUnreachable" }]);
    expect(writtenState(scenarioId)).toEqual(before);
  });

  it("a validated scenario cannot be validated again", () => {
    const { scenarioId } = scenarioWith(oneOffPurchase());
    validateScenario(db, scenarioId, TODAY);
    const before = writtenState(scenarioId);

    const refusal = refusalOf(() => validateScenario(db, scenarioId, "2026-12-11"));

    expect(refusal.messageRef.key).toBe("scenarioAlreadyValidated");
    expect(writtenState(scenarioId)).toEqual(before);
    expect(
      refusalOf(() => previewScenarioValidation(db, scenarioId, "2026-12-11")).messageRef.key,
    ).toBe("scenarioAlreadyValidated");
  });

  it("no transaction is created or changed", () => {
    const monthly = planMonthlyStreaming();
    const paid = createTransaction(db, {
      accountId: checkingId,
      date: "2026-12-05",
      amount: -MONTHLY_STREAMING,
      kind: "expense",
      label: "STREAMING",
      categoryId: subscriptionsId,
    });
    db.transaction((tx) =>
      linkTransactionToOccurrence(tx, {
        transactionId: paid.id,
        plannedItemId: monthly.id,
        nominalDate: "2026-12-05",
      }),
    );
    const scenarioId = yearlyScenario(monthly.id);
    const before = listTransactions(db);

    validateScenario(db, scenarioId, TODAY);

    expect(listTransactions(db)).toEqual(before);
  });

  it("a failure in the middle rolls everything back", () => {
    const monthly = planMonthlyStreaming();
    const {
      scenarioId,
      modificationIds: [, subscriptionId],
    } = scenarioWith(oneOffPurchase("2026-12-20"), {
      type: "subscription_change",
      label: "Streaming yearly",
      parameters: {
        target: { kind: "existing", plannedItemId: monthly.id },
        mode: "yearly",
        amount: YEARLY_STREAMING,
        startDate: "2027-01-05",
      },
    });
    // A blank label stored by hand: the plan names the item after it, and its creation is refused
    // after the end of the monthly item was written.
    db.update(modifications).set({ label: " " }).where(eq(modifications.id, subscriptionId!)).run();
    expect(
      previewScenarioValidation(db, scenarioId, TODAY).plan.changes.map(({ kind }) => kind),
    ).toEqual(["create", "end", "create"]);
    const before = writtenState(scenarioId);

    expect(() => validateScenario(db, scenarioId, TODAY)).toThrow(/name is required/);

    expect(writtenState(scenarioId)).toEqual(before);
    expect(
      listPlannedItems(db, { includeCancelled: true }).filter(
        ({ sourceScenarioId }) => sourceScenarioId !== null,
      ),
    ).toEqual([]);
  });

  describe("the refusals of the planned item writes are problems of the plan (owner, 8 Dec 2026, #275)", () => {
    /** The preview lists `problems`, and the validation refuses with them and writes nothing. */
    function expectRefused(scenarioId: number, problems: unknown[]) {
      expect(previewScenarioValidation(db, scenarioId, TODAY).plan.problems).toEqual(problems);
      const before = writtenState(scenarioId);

      const refusal = refusalOf(() => validateScenario(db, scenarioId, TODAY));

      expect(refusal.messageRef.key).toBe("scenarioCannotBeValidated");
      expect(refusal.problems).toEqual(problems);
      expect(writtenState(scenarioId)).toEqual(before);
    }

    function salaryFrom(startDate: string) {
      return createPlannedItem(db, {
        name: "Salary",
        kind: "income",
        accountId: checkingId,
        startDate,
        repetition: { kind: "monthly_on_day", day: Number(startDate.slice(8)) },
        amount: 245_000,
      });
    }

    function incomeChange(
      plannedItemId: number,
      change: { kind: "end" } | { kind: "amount"; amount: number },
      effectiveDate: string,
    ): ModificationInput {
      return {
        type: "income_change",
        label: "Salary change",
        parameters: { target: { kind: "existing", plannedItemId }, change, effectiveDate },
      };
    }

    it("an end over an overridden occurrence names the first date allowed", () => {
      const monthly = planMonthlyStreaming();
      saveOccurrenceOverride(db, monthly.id, {
        nominalDate: "2027-02-05",
        status: "cancelled",
        overrideDate: null,
        overrideAmount: null,
      });
      const {
        scenarioId,
        modificationIds: [, subscriptionId],
      } = scenarioWith(oneOffPurchase(), {
        type: "subscription_change",
        label: "Streaming yearly",
        parameters: {
          target: { kind: "existing", plannedItemId: monthly.id },
          mode: "yearly",
          amount: YEARLY_STREAMING,
          startDate: "2027-01-05",
        },
      });

      expectRefused(scenarioId, [
        {
          modificationId: subscriptionId,
          reason: "plannedItemChangedOccurrence",
          date: "2027-02-06",
        },
      ]);
    });

    it("a raise over an occurrence settled by a transaction dated after today names the first date allowed", () => {
      const salary = salaryFrom("2026-01-28");
      const booked = createTransaction(db, {
        accountId: checkingId,
        date: "2027-03-28",
        amount: 245_000,
        kind: "income",
        label: "SALARY",
        categoryId: null,
      });
      db.transaction((tx) =>
        linkTransactionToOccurrence(tx, {
          transactionId: booked.id,
          plannedItemId: salary.id,
          nominalDate: "2027-03-28",
        }),
      );
      const {
        scenarioId,
        modificationIds: [raiseId, endId],
      } = scenarioWith(
        incomeChange(salary.id, { kind: "amount", amount: 250_000 }, "2027-03-01"),
        incomeChange(salary.id, { kind: "end" }, "2027-03-28"),
      );

      expectRefused(scenarioId, [
        { modificationId: raiseId, reason: "plannedItemChangedOccurrence", date: "2027-03-29" },
        { modificationId: endId, reason: "plannedItemChangedOccurrence", date: "2027-03-29" },
      ]);
    });

    it("an archived category is refused on a created item, the one of the target included, not on an estimate override", () => {
      const monthly = planMonthlyStreaming();
      const {
        scenarioId,
        modificationIds: [subscriptionId],
      } = scenarioWith(
        {
          type: "subscription_change",
          label: "Streaming yearly",
          parameters: {
            target: { kind: "existing", plannedItemId: monthly.id },
            mode: "yearly",
            amount: YEARLY_STREAMING,
            startDate: "2027-01-05",
          },
        },
        {
          type: "category_budget_change",
          label: "Less subscriptions",
          parameters: {
            accountId: checkingId,
            categoryId: subscriptionsId,
            startMonth: "2027-01",
            change: { kind: "amount", monthlyAmount: 1_000 },
          },
        },
      );
      archiveCategory(db, subscriptionsId);

      expectRefused(scenarioId, [{ modificationId: subscriptionId, reason: "categoryArchived" }]);
    });

    it("a savings goal between two currencies is refused, unless it is already reached", () => {
      const dollarsId = createAccount(db, {
        currency: "USD",
        openingDate: "2026-01-01",
        name: "Dollar savings",
        kind: "savings",
        openingBalance: 100_000,
      }).id;
      const goal = (label: string, mode: SavingsGoal["parameters"]["mode"]): ModificationInput => ({
        type: "savings_goal",
        label,
        parameters: {
          sourceAccountId: checkingId,
          savingsAccountId: dollarsId,
          firstTransferDate: "2027-01-15",
          mode,
        },
      });
      const {
        scenarioId,
        modificationIds: [monthlyId],
      } = scenarioWith(
        goal("Trip", { kind: "monthly", amount: 5_000, endDate: null }),
        goal("Reached", { kind: "target", targetAmount: 50_000, targetDate: "2027-06-30" }),
      );

      expectRefused(scenarioId, [{ modificationId: monthlyId, reason: "transferCrossCurrency" }]);
    });

    it("an end on the start date of the item is refused, a raise on it is not", () => {
      const salary = salaryFrom("2027-03-01");
      const {
        scenarioId,
        modificationIds: [, endId],
      } = scenarioWith(
        incomeChange(salary.id, { kind: "amount", amount: 250_000 }, "2027-03-01"),
        incomeChange(salary.id, { kind: "end" }, "2027-03-01"),
      );

      expectRefused(scenarioId, [{ modificationId: endId, reason: "dateBeforeItemStart" }]);
    });

    it("a raise before the start date of the item is refused", () => {
      const salary = salaryFrom("2027-03-01");
      const {
        scenarioId,
        modificationIds: [raiseId],
      } = scenarioWith(incomeChange(salary.id, { kind: "amount", amount: 250_000 }, "2027-02-01"));

      expectRefused(scenarioId, [{ modificationId: raiseId, reason: "dateBeforeItemStart" }]);
    });

    describe("a subscription change on a one-off expense", () => {
      function oneOffOn(date: string) {
        return createPlannedItem(db, {
          name: "Concert",
          kind: "expense",
          accountId: checkingId,
          categoryId: subscriptionsId,
          startDate: date,
          repetition: null,
          amount: -8_000,
        });
      }

      function yearlyFrom(plannedItemId: number): ModificationInput {
        return {
          type: "subscription_change",
          label: "Concerts yearly",
          parameters: {
            target: { kind: "existing", plannedItemId },
            mode: "yearly",
            amount: 9_000,
            startDate: "2027-01-05",
          },
        };
      }

      it("dated before the change ends nothing and creates the new item", () => {
        const concert = oneOffOn("2027-01-04");
        const { scenarioId } = scenarioWith(yearlyFrom(concert.id));

        expect(validateScenario(db, scenarioId, TODAY)).toMatchObject({
          endedCount: 0,
          createdItemIds: [expect.any(Number)],
        });
        expect(getPlannedItem(db, concert.id).endDate).toBeNull();
      });

      it("dated on the day of the change is refused", () => {
        const concert = oneOffOn("2027-01-05");
        const {
          scenarioId,
          modificationIds: [changeId],
        } = scenarioWith(yearlyFrom(concert.id));

        expectRefused(scenarioId, [{ modificationId: changeId, reason: "plannedItemOneOff" }]);
      });
    });
  });

  describe("what the validation ended, changed and noted is recorded (#295)", () => {
    /** An end, a version, a category budget change and an interest projection. */
    function validateFourKinds() {
      const monthly = planMonthlyStreaming();
      const salary = createPlannedItem(db, {
        name: "Salary",
        kind: "income",
        accountId: checkingId,
        startDate: "2026-01-28",
        repetition: { kind: "monthly_on_day", day: 28 },
        amount: 245_000,
      });
      const { scenarioId } = scenarioWith(
        {
          type: "subscription_change",
          label: "Stop streaming",
          parameters: {
            target: { kind: "existing", plannedItemId: monthly.id },
            mode: "none",
            startDate: "2027-01-05",
          },
        },
        {
          type: "income_change",
          label: "Raise",
          parameters: {
            target: { kind: "existing", plannedItemId: salary.id },
            change: { kind: "amount", amount: 260_000 },
            effectiveDate: "2027-02-01",
          },
        },
        {
          type: "category_budget_change",
          label: "Groceries budget",
          parameters: {
            accountId: checkingId,
            categoryId: groceriesId,
            startMonth: "2027-01",
            change: { kind: "amount", monthlyAmount: 35_000 },
          },
        },
        {
          type: "interest_projection",
          label: "Savings interest",
          parameters: {
            accountId: savingsId,
            annualRateBp: 300,
            frequency: "monthly",
            startDate: "2027-01-01",
          },
        },
      );
      validateScenario(db, scenarioId, TODAY);
      return { scenarioId, monthlyId: monthly.id, salaryId: salary.id };
    }

    const FOUR_KINDS = [
      { kind: "ended", plannedItem: "Streaming", endDate: "2027-01-04" },
      {
        kind: "changed",
        plannedItem: "Salary",
        effectiveFrom: "2027-02-01",
        amount: 260_000,
        currency: "EUR",
      },
      {
        kind: "estimateOverride",
        account: "Checking",
        category: "Groceries",
        monthlyAmount: 35_000,
        currency: "EUR",
      },
      { kind: "interestNotConverted", account: "Savings" },
    ];

    it("records the end, the version and the two notes with the values of the validation", () => {
      const { scenarioId } = validateFourKinds();

      expect(getScenario(db, scenarioId).validationRecord).toEqual(FOUR_KINDS);
    });

    it("keeps the record when the planned items and the override change or go afterwards", () => {
      const { scenarioId, monthlyId, salaryId } = validateFourKinds();

      updatePlannedItemDetails(db, salaryId, { ...getPlannedItem(db, salaryId), name: "Wages" });
      deletePlannedItem(db, monthlyId);
      setEstimateOverride(db, { accountId: checkingId, categoryId: groceriesId, monthlyAmount: 1 });
      removeEstimateOverride(db, checkingId, groceriesId);

      expect(getScenario(db, scenarioId).validationRecord).toEqual(FOUR_KINDS);
    });

    it("records an empty list when the validation ends, changes and notes nothing", () => {
      const { scenarioId } = scenarioWith(oneOffPurchase());
      validateScenario(db, scenarioId, TODAY);

      expect(getScenario(db, scenarioId).validationRecord).toEqual([]);
    });

    it("keeps the last override of a line, the one the settings hold", () => {
      const budget = (monthlyAmount: number): ModificationInput => ({
        type: "category_budget_change",
        label: "Groceries budget",
        parameters: {
          accountId: checkingId,
          categoryId: null,
          startMonth: "2027-01",
          change: { kind: "amount", monthlyAmount },
        },
      });
      const { scenarioId } = scenarioWith(budget(30_000), budget(25_000));
      validateScenario(db, scenarioId, TODAY);

      expect(getScenario(db, scenarioId).validationRecord).toEqual([
        {
          kind: "estimateOverride",
          account: "Checking",
          category: null,
          monthlyAmount: 25_000,
          currency: "EUR",
        },
      ]);
    });

    it("a draft, a refused validation and the copy of a validated scenario have no record", () => {
      const { scenarioId } = validateFourKinds();
      const { scenarioId: refusedId, modificationIds } = scenarioWith(oneOffPurchase());
      db.update(modifications)
        .set({ parameters: "{}" })
        .where(eq(modifications.id, modificationIds[0]!))
        .run();

      expect(() => validateScenario(db, refusedId, TODAY)).toThrow(ScenarioValidationError);
      expect(getScenario(db, refusedId)).toMatchObject({ status: "draft", validationRecord: null });
      const copy = duplicateScenario(db, scenarioId, "Plan (copy)", TODAY);
      expect(getScenario(db, copy.id).validationRecord).toBeNull();
    });

    it("a stored record that no longer passes its schema reads as none", () => {
      const { scenarioId } = validateFourKinds();
      db.update(scenarios)
        .set({ validationRecord: '[{"kind":"ended"}]' })
        .where(eq(scenarios.id, scenarioId))
        .run();

      expect(getScenario(db, scenarioId).validationRecord).toBeNull();
    });
  });
});
