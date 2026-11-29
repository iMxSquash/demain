// The server side of simulations (DOMAIN, Scenario evaluation pipeline): everything the engine
// needs, read once through the readers the real views use, then a comparison evaluated on it.
// Estimation stays inside the simulations (ADR-011): nothing here is read by the real views.

import type { ExchangeRate } from "../domain/exchange-rate";
import { horizonRange, type HorizonChoice } from "../domain/horizon";
import type { ModificationContext } from "../domain/modification";
import type { PlannedSchedule } from "../domain/occurrences";
import type { SimulatedFlow, SimulationInput } from "../domain/simulation";
import {
  compareSimulations,
  indicatorAccounts,
  type ComparedScenario,
  type Comparison,
} from "../domain/simulation-comparison";
import type { IndicatorAccount } from "../domain/simulation-indicators";
import {
  estimatedFlows,
  estimateLines,
  type EstimateLine,
  type EstimateTransaction,
} from "../domain/variable-estimate";
import type { AppDatabase } from "../storage/database";
import { listAccounts } from "./accounts";
import { listCategories } from "./categories";
import { getReferenceCurrency, listExchangeRates } from "./exchange-rates";
import { listPlannedItems, toPlannedSchedule } from "./planned-items";
import { linksByItem, resolveItem, toProjectionAccount } from "./projection";
import { listScenarios, loadScenarioModifications } from "./scenarios";
import { getSimulationSettings } from "./simulation-settings";
import { listTransactions } from "./transactions";

type Reader = Pick<AppDatabase, "select">;

export interface SimulationData {
  input: Omit<SimulationInput, "range">;
  context: Omit<ModificationContext, "range">;
  indicatorAccounts: IndicatorAccount[];
  /** The schedule of each planned item read, for the validation of a scenario. */
  schedules: Map<number, PlannedSchedule>;
  referenceCurrency: string;
  rates: ExchangeRate[];
}

// The estimate reads the same transactions as the real flows; a transaction settles an occurrence
// when it carries the link that `linksByItem` reads.
function readEstimate(db: Reader, today: string) {
  const accounts = listAccounts(db, { includeArchived: true });
  const transactions = listTransactions(db);
  const estimateTransactions: EstimateTransaction[] = transactions.map((transaction) => ({
    accountId: transaction.accountId,
    categoryId: transaction.categoryId,
    date: transaction.date,
    amount: transaction.amount,
    type: transaction.kind,
    linkedToPlannedItem: transaction.plannedItemId !== null && transaction.occurrenceDate !== null,
  }));
  const { window, overrides } = getSimulationSettings(db);
  const lines = estimateLines(accounts, estimateTransactions, overrides, window, today);
  return { accounts, transactions, estimateInputs: { lines, transactions: estimateTransactions } };
}

export function getEstimateLines(db: Reader, today: string): EstimateLine[] {
  return readEstimate(db, today).estimateInputs.lines;
}

/** Everything the engine needs, read once. `horizonEnd` bounds the occurrences read. */
export function loadSimulationData(db: Reader, today: string, horizonEnd: string): SimulationData {
  const { accounts, transactions, estimateInputs } = readEstimate(db, today);
  const projectionAccounts = accounts.map(toProjectionAccount);
  // Real flows stop at today: a transaction booked ahead is not real yet. Every leg of a transfer
  // is a transaction of its own, between the user's accounts.
  const realFlows: SimulatedFlow[] = transactions
    .filter((transaction) => transaction.date <= today)
    .map((transaction) => ({
      accountId: transaction.accountId,
      date: transaction.date,
      amount: transaction.amount,
      source: { kind: "transaction", transactionId: transaction.id },
      categoryId: transaction.categoryId,
      external: transaction.kind !== "transfer",
    }));

  // The planned items as the real chart reads them (`getPlannedTrajectory`). A link to a
  // transaction booked after today is left out with that transaction, so that the occurrence it
  // settles is still expected instead of vanishing from both the real and the planned flows.
  const plannedItems = listPlannedItems(db, { includeCancelled: false });
  const links = linksByItem(
    db,
    plannedItems.map((item) => item.id),
  );
  const items = plannedItems.map((item) =>
    resolveItem(
      item,
      (links.get(item.id) ?? []).filter((link) => link.date <= today),
      today,
      horizonEnd,
    ),
  );
  const itemCategories = new Map(plannedItems.map((item) => [item.id, item.categoryId]));
  const categoryIds = new Set(listCategories(db, { includeArchived: true }).map(({ id }) => id));
  const accountKinds = new Map(accounts.map((account) => [account.id, account.kind]));

  const input: Omit<SimulationInput, "range"> = {
    accounts: projectionAccounts,
    realFlows,
    items,
    itemCategories,
    categoryIds,
    accountKinds,
    estimates: estimatedFlows(
      estimateInputs.lines,
      estimateInputs.transactions,
      { from: today, to: horizonEnd },
      today,
    ),
    estimateInputs,
    today,
  };
  return {
    input,
    context: {
      accounts: projectionAccounts,
      items,
      itemCategories,
      categoryIds,
      accountKinds,
      estimates: estimateInputs,
      today,
    },
    indicatorAccounts: indicatorAccounts(input),
    schedules: new Map(plannedItems.map((item) => [item.id, toPlannedSchedule(item)])),
    referenceCurrency: getReferenceCurrency(db),
    rates: listExchangeRates(db),
  };
}

/**
 * The constant-pace simulation and the given scenarios over the horizon (D11). An unknown id is
 * refused; a stored modification whose parameters no longer pass joins the problems of its
 * simulation (D6).
 */
export function getComparison(
  db: Reader,
  {
    scenarioIds,
    choice,
    today,
    savingsDate,
  }: { scenarioIds: readonly number[]; choice: HorizonChoice; today: string; savingsDate?: string },
): Comparison {
  const summaries = new Map(listScenarios(db).map((scenario) => [scenario.id, scenario]));
  // Loading the modifications refuses an unknown id, so its summary exists below.
  const loaded = scenarioIds.map((id) => {
    const stored = loadScenarioModifications(db, id);
    return { summary: summaries.get(id)!, ...stored };
  });
  const scenarios: ComparedScenario[] = loaded.map(({ summary, modifications }) => ({
    id: summary.id,
    name: summary.name,
    status: summary.status,
    modifications,
  }));
  const invalidById = new Map(loaded.map(({ summary, invalid }) => [summary.id, invalid]));

  const data = loadSimulationData(db, today, horizonRange(choice, today).to);
  const comparison = compareSimulations(data.input, scenarios, choice, {
    referenceCurrency: data.referenceCurrency,
    rates: data.rates,
    today,
    savingsDate,
  });
  return {
    ...comparison,
    simulations: comparison.simulations.map((simulation) => {
      const invalid =
        simulation.scenarioId === null ? [] : (invalidById.get(simulation.scenarioId) ?? []);
      return { ...simulation, problems: [...invalid, ...simulation.problems] };
    }),
  };
}
