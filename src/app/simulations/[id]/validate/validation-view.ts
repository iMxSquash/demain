import { addDays } from "../../../../domain/calendar-date";
import type { InterestProjection } from "../../../../domain/modification";
import { formatAmount } from "../../../../domain/money";
import type { Repetition } from "../../../../domain/recurrence";
import type { PlannedItemChange, ValidationPlan } from "../../../../domain/scenario-validation";
import { formatCalendarDate, formatDayMonth, formatMonth } from "../../../../i18n/dates";
import { repetitionText, type ScheduleTranslate } from "../../../planned/planned-item-view";
import type { ScenarioPageData } from "../../data";
import { flattenRows, modificationRows, type EditorTranslate } from "../scenario-view";

// The confirmation of a validation in words (DESIGN section 20, "Validate a draft"), written on the
// server in the language of the request from the plan of `previewScenarioValidation`.

export type ValidationTranslate = (key: string, values?: Record<string, string | number>) => string;

/** A typed `next-intl` translator, for keys built at run time ("toast.first.ended"). */
export function looseTranslator(
  translate: (key: never, values?: never) => string,
): ValidationTranslate {
  return (key, values) => translate(key as never, values as never);
}

export interface ChangeRow {
  /** "End Music streaming on 4 Jan 2027", in medium. */
  title: string;
  /** The details, then "From <label>, a <type>." */
  detail: string;
}

type Lookups = Pick<ScenarioPageData, "scenario" | "accounts" | "categories" | "targets">;

/** Income carries a plus, an expense its minus (DESIGN section 20, "Signs in words and symbols"). */
function signedAmount(amount: number, currency: string, locale: string): string {
  const text = formatAmount(amount, currency, locale);
  return amount > 0 ? `+${text}` : text;
}

/** "monthly on day 15", "yearly on 5 Jan": inside a sentence, so in lower case. */
function repetitionWords(
  repetition: Repetition,
  startDate: string,
  t: ValidationTranslate,
  locale: string,
): string {
  switch (repetition.kind) {
    case "monthly_on_day":
      return t("repetition.monthlyOnDay", { day: repetition.day });
    case "monthly_on_last_day":
      return t("repetition.monthlyOnLastDay");
    case "every_n_months":
      return t("repetition.everyNMonths", { months: repetition.months });
    case "quarterly":
      return t("repetition.quarterly");
    case "yearly":
      return t("repetition.yearly", { date: formatDayMonth(startDate, locale) });
    case "every_n_weeks":
      return t("repetition.everyNWeeks", { weeks: repetition.weeks });
  }
}

/** The changes of the plan in its order (D5), each with the modification it comes from. */
export function changeRows(
  plan: ValidationPlan,
  { scenario, accounts, categories, targets }: Lookups,
  t: ValidationTranslate,
  planned: ScheduleTranslate,
  locale: string,
): ChangeRow[] {
  const accountsById = new Map(accounts.map((account) => [account.id, account]));
  const categoryNames = new Map(categories.map(({ id, name }) => [id, name]));
  const targetsById = new Map(targets.map((item) => [item.id, item]));
  const modifications = new Map(scenario.modifications.map((m) => [m.id, m]));
  const date = (value: string) => formatCalendarDate(value, locale);
  const currencyOf = (accountId: number) => accountsById.get(accountId)?.currency ?? "";
  const accountName = (accountId: number) => accountsById.get(accountId)?.name ?? "";
  const targetName = (plannedItemId: number) => targetsById.get(plannedItemId)?.name ?? "";

  // Every change comes from a modification of the scenario, never from a life event itself.
  const origin = (modificationId: number) => {
    const modification = modifications.get(modificationId);
    return modification === undefined
      ? ""
      : t(`origin.${modification.type}`, { label: modification.label });
  };

  const created = (change: Extract<PlannedItemChange, { kind: "create" }>): ChangeRow => {
    const { input, lastOccurrenceAmount } = change;
    const currency = currencyOf(input.accountId);
    const account =
      input.destinationAccountId == null
        ? accountName(input.accountId)
        : t("transfer", {
            from: accountName(input.accountId),
            to: accountName(input.destinationAccountId),
          });
    const category = input.categoryId == null ? undefined : categoryNames.get(input.categoryId);
    const place = category === undefined ? account : t("place", { account, category });
    const amount = signedAmount(input.amount, currency, locale);
    const end =
      lastOccurrenceAmount !== null
        ? t("lastPayment", {
            amount: signedAmount(lastOccurrenceAmount.amount, currency, locale),
            date: date(lastOccurrenceAmount.nominalDate),
          })
        : input.repetition !== null && input.endDate != null
          ? t("until", { date: date(input.endDate) })
          : "";
    const main =
      input.repetition === null
        ? t("createOnce", { amount, date: date(input.startDate), place, end })
        : t("createRepeating", {
            amount,
            repetition: repetitionWords(input.repetition, input.startDate, t, locale),
            date: date(input.startDate),
            place,
            end,
          });
    return {
      title: t("create", { name: input.name }),
      detail: `${main} ${origin(change.modificationId)}`,
    };
  };

  return plan.changes.map((change) => {
    if (change.kind === "create") return created(change);
    if (change.kind === "end")
      return {
        title: t("end", { name: targetName(change.plannedItemId), date: date(change.endDate) }),
        detail: `${t("endDetail", { date: date(addDays(change.endDate, 1)) })} ${origin(change.modificationId)}`,
      };
    const { input } = change;
    const target = targetsById.get(change.plannedItemId);
    const schedule =
      input.repetition === null
        ? planned("schedule.once", { date: date(input.effectiveFrom) })
        : repetitionText(planned, input.repetition);
    return {
      title: t("version", {
        name: target?.name ?? "",
        amount: signedAmount(input.amount, currencyOf(target?.accountId ?? 0), locale),
        date: date(input.effectiveFrom),
      }),
      detail: `${t("versionDetail", { schedule })} ${origin(change.modificationId)}`,
    };
  });
}

/** What the validation does without a planned item (DOMAIN, Validation): one sentence each. */
export function noteTexts(
  plan: ValidationPlan,
  { scenario, accounts, categories }: Lookups,
  t: ValidationTranslate,
  locale: string,
): string[] {
  const accountsById = new Map(accounts.map((account) => [account.id, account]));
  const categoryNames = new Map(categories.map(({ id, name }) => [id, name]));
  const modifications = new Map(scenario.modifications.map((m) => [m.id, m]));

  return plan.notes.map((note) => {
    if (note.kind === "interestNotConverted") {
      // A note is only planned for a modification that passed its checks, so it reads as its type.
      const { parameters } = modifications.get(note.modificationId) as unknown as Pick<
        InterestProjection,
        "parameters"
      >;
      return t("interestNote", { account: accountsById.get(parameters.accountId)?.name ?? "" });
    }
    const account = accountsById.get(note.accountId);
    return t("estimateNote", {
      category:
        note.categoryId === null ? t("uncategorized") : (categoryNames.get(note.categoryId) ?? ""),
      account: account?.name ?? "",
      amount: formatAmount(note.monthlyAmount, account?.currency ?? "", locale),
      month: formatMonth(note.startMonth, locale),
    });
  });
}

export type RefusalRow = Pick<
  ReturnType<typeof modificationRows>[number],
  "id" | "label" | "typeText" | "problems" | "editHref"
>;

/** Each modification with a problem, children of a life event included, with its sentences (D13). */
export function refusalRows(
  plan: ValidationPlan,
  data: ScenarioPageData,
  t: EditorTranslate,
  locale: string,
): RefusalRow[] {
  return flattenRows(modificationRows({ ...data, problems: plan.problems, t, locale }))
    .filter(({ problems }) => problems.length > 0)
    .map(({ id, label, typeText, problems, editHref }) => ({
      id,
      label,
      typeText,
      problems,
      editHref,
    }));
}

export interface ValidationCounts {
  ended: number;
  changed: number;
  created: number;
}

/**
 * "1 planned item ended, 1 created" for the toast: the counts that are not zero, "planned item"
 * on the first only (owner, #253). Null when nothing changed.
 */
export function validatedSummary(counts: ValidationCounts, t: ValidationTranslate): string | null {
  const parts = (["ended", "changed", "created"] as const)
    .filter((kind) => counts[kind] > 0)
    .map((kind, index) =>
      t(index === 0 ? `toast.first.${kind}` : `toast.next.${kind}`, { count: counts[kind] }),
    );
  return parts.length === 0 ? null : parts.join(", ");
}
