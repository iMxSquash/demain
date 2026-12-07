// The query of `/simulations/compare` (DESIGN.md section 20): `s` (repeated), `h`, `end` and `at`.
// Everything the comparison would refuse with an exception is refused here first, as data, so the
// page shows the form with its errors and never a partial comparison or a crash (DOMAIN, #220).
// Pure: "today" and the scenarios are arguments.

import { isCalendarDate } from "../../../domain/account";
import {
  customEndBounds,
  DEFAULT_PRESET,
  horizonRange,
  parseHorizon,
  type HorizonChoice,
} from "../../../domain/horizon";
import { MAX_COMPARED_SCENARIOS } from "../../../domain/simulation-comparison";
import { formatCalendarDate } from "../../../i18n/dates";
import type { ScenarioRow } from "../data";

export type CompareQuery = Record<string, string | string[] | undefined>;

export type CompareScenario = Pick<ScenarioRow, "id" | "name" | "status">;

/** What the form shows back: the values as they were sent, a refused one included. */
export interface CompareFormValues {
  /** The known drafts that were ticked. */
  scenarioIds: number[];
  h: string;
  end: string;
  at: string;
}

export type CompareError =
  | { field: "scenarios"; kind: "size" }
  | { field: "scenarios"; kind: "unknown" }
  | { field: "scenarios"; kind: "notDraft"; name: string }
  | { field: "horizon"; kind: "horizon"; min: string; max: string }
  | { field: "end"; kind: "end"; min: string; max: string }
  | { field: "at"; kind: "at"; from: string; to: string }
  | { field: "at"; kind: "atInvalid" };

export type CompareErrorField = CompareError["field"];

export interface CompareRequest {
  scenarioIds: number[];
  choice: HorizonChoice;
  savingsDate?: string;
}

export interface ParsedCompare {
  form: CompareFormValues;
  errors: CompareError[];
  /** Null while anything is refused, or before the form is first sent. */
  request: CompareRequest | null;
}

const DEFAULT_HORIZON = String(DEFAULT_PRESET);
const POSITIVE_INTEGER = /^[1-9]\d*$/;

/** The first value of a parameter; the empty string a GET form sends for an empty field is absent. */
function single(value: string | string[] | undefined): string | undefined {
  const first = Array.isArray(value) ? value[0] : value;
  return first === "" ? undefined : first;
}

function list(value: string | string[] | undefined): string[] {
  if (value === undefined) return [];
  return Array.isArray(value) ? value : [value];
}

function parseScenarios(
  values: readonly string[],
  scenarios: readonly CompareScenario[],
  isSubmitted: boolean,
): { ids: number[]; errors: CompareError[] } {
  const byId = new Map(scenarios.map((scenario) => [scenario.id, scenario]));
  const wanted = new Set<number>();
  const errors: CompareError[] = [];
  let isUnknown = false;
  for (const value of values) {
    const scenario = POSITIVE_INTEGER.test(value) ? byId.get(Number(value)) : undefined;
    if (scenario === undefined) isUnknown = true;
    else if (scenario.status !== "draft")
      errors.push({ field: "scenarios", kind: "notDraft", name: scenario.name });
    else wanted.add(scenario.id);
  }
  if (isUnknown) errors.unshift({ field: "scenarios", kind: "unknown" });
  // The order of the list, newest first, which is also the order a GET form sends the boxes in.
  const ids = scenarios.filter(({ id }) => wanted.has(id)).map(({ id }) => id);
  if (
    errors.length === 0 &&
    isSubmitted &&
    (ids.length === 0 || ids.length > MAX_COMPARED_SCENARIOS)
  )
    errors.push({ field: "scenarios", kind: "size" });
  return { ids, errors };
}

export function parseCompareQuery(
  query: CompareQuery,
  today: string,
  scenarios: readonly CompareScenario[],
): ParsedCompare {
  const h = single(query.h);
  const end = single(query.end);
  const at = single(query.at);
  const isSubmitted = ["s", "h", "end", "at"].some((key) => query[key] !== undefined);
  const scenarioPart = parseScenarios(list(query.s), scenarios, isSubmitted);
  const errors = [...scenarioPart.errors];
  const form = {
    scenarioIds: scenarioPart.ids,
    h: h ?? DEFAULT_HORIZON,
    end: end ?? "",
    at: at ?? "",
  };

  const horizon = parseHorizon({ h, end }, today);
  if (!horizon.ok) {
    const bounds = customEndBounds(today);
    errors.push(
      h === "custom"
        ? { field: "end", kind: "end", ...bounds }
        : { field: "horizon", kind: "horizon", ...bounds },
    );
  }
  if (at !== undefined && !isCalendarDate(at)) errors.push({ field: "at", kind: "atInvalid" });
  else if (at !== undefined && horizon.ok) {
    const range = horizonRange(horizon.choice, today);
    // Refused, never moved into the new horizon (DOMAIN, #220).
    if (at < range.from || at > range.to) errors.push({ field: "at", kind: "at", ...range });
  }

  if (errors.length > 0 || !horizon.ok || scenarioPart.ids.length === 0)
    return { form, errors, request: null };
  return {
    form,
    errors,
    request: {
      scenarioIds: scenarioPart.ids,
      choice: horizon.choice,
      ...(at === undefined ? {} : { savingsDate: at }),
    },
  };
}

/** The text after "Error:", in the language of the translator. */
export function compareErrorText(
  error: CompareError,
  t: (key: `errors.${CompareError["kind"]}`, values?: Record<string, string>) => string,
  locale: string,
): string {
  const date = (value: string) => formatCalendarDate(value, locale);
  switch (error.kind) {
    case "size":
      return t("errors.size");
    case "unknown":
      return t("errors.unknown");
    case "notDraft":
      return t("errors.notDraft", { name: error.name });
    case "horizon":
      return t("errors.horizon", { min: date(error.min), max: date(error.max) });
    case "end":
      return t("errors.end", { min: date(error.min), max: date(error.max) });
    case "at":
      return t("errors.at", { from: date(error.from), to: date(error.to) });
    case "atInvalid":
      return t("errors.atInvalid");
  }
}
