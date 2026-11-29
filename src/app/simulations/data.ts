import type { HorizonChoice } from "../../domain/horizon";
import { getComparison, getEstimateLines } from "../../ledger/simulation";
import { withDatabase } from "../../storage/with-database";
import { tagDataRead } from "../data-cache";

// The cached readers of the simulation pages (ADR-023). Today is an argument, so the entry of
// yesterday is not served once the day changes. The real months drawn before today are those of
// the real chart: `readChartMonths` of `../real-chart-data`.

export async function readComparison(options: {
  scenarioIds: readonly number[];
  choice: HorizonChoice;
  today: string;
  savingsDate?: string;
}) {
  "use cache";
  tagDataRead();
  return withDatabase((db) => getComparison(db, options));
}

export async function readEstimateLines(today: string) {
  "use cache";
  tagDataRead();
  return withDatabase((db) => getEstimateLines(db, today));
}
