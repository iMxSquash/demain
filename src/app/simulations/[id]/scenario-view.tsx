import { useTranslations } from "next-intl";
import Link from "next/link";
import type { ReactNode } from "react";

import { Pill } from "../../../components/data-display";
import { PageSection } from "../../../components/page-section";
import type { ModificationProblem } from "../../../domain/modification";
import { MAX_LIFE_EVENT_CHILDREN } from "../../../domain/modification-parameters";
import { formatAmount } from "../../../domain/money";
import type { ValidationRecord } from "../../../domain/scenario-validation";
import { formatCalendarDate } from "../../../i18n/dates";
import type { ScenarioDetail, StoredModification } from "../../../ledger/scenarios";
import { scenarioPath } from "../scenario-name";
import { signedAmount } from "./modification-targets";
import {
  FORM_TYPES,
  formOf,
  type EditorTranslate,
  type FormLookups,
} from "./modification-registry";

export type { EditorTranslate } from "./modification-registry";

// What the scenario page shows, worded on the server in the language of the request.

const newModificationPath = (scenarioId: number, type: string, parentId: number | null) =>
  `${scenarioPath(scenarioId)}/modifications/new?type=${type}${parentId === null ? "" : `&parent=${parentId}`}`;
const editModificationPath = (scenarioId: number, modificationId: number) =>
  `${scenarioPath(scenarioId)}/modifications/${modificationId}/edit`;

export interface ModificationRow {
  id: number;
  label: string;
  /** The type in words: "One-off purchase". */
  typeText: string;
  summary: string | null;
  /** The currencies the amounts of the summary can be in. */
  currencies: readonly string[];
  /** The text after "Problem:" of each problem (D6). */
  problems: string[];
  /** Null while the type has no form. */
  editHref: string | null;
  deleteMessage: string;
  children: ModificationRow[];
  /** "Add to this event": a life event below its 20 children, null for any other row. */
  addItems: MenuItem[] | null;
}

function problemText(
  { reason, date }: ModificationProblem,
  modification: StoredModification,
  childCount: number,
  t: EditorTranslate,
  locale: string,
): string {
  if (reason === "parametersInvalid" && modification.type === "life_event" && childCount === 0)
    return t("problems.lifeEventEmpty");
  // The start of a category budget change is a month, which may be the month of today (D7).
  if (reason === "dateNotAfterToday" && modification.type === "category_budget_change")
    return t("problems.startMonthPassed");
  return t(
    `problems.${reason}`,
    date === undefined ? undefined : { date: formatCalendarDate(date, locale) },
  );
}

/** Each currency once. */
export const distinctCurrencies = (items: readonly { currency: string }[]): string[] => [
  ...new Set(items.map(({ currency }) => currency)),
];

/** The rows of the scenario's list by position, the children of a life event under it. */
export function modificationRows({
  scenario,
  problems,
  accounts,
  categories,
  targets,
  t,
  locale,
}: FormLookups & {
  scenario: ScenarioDetail;
  problems: readonly ModificationProblem[];
  t: EditorTranslate;
  locale: string;
}): ModificationRow[] {
  const context = {
    accounts: new Map(accounts.map((account) => [account.id, account])),
    categories: new Map(categories.map((category) => [category.id, category])),
    targets: new Map(targets.map((item) => [item.id, item])),
    t,
    locale,
  };
  const currencies = distinctCurrencies(accounts);
  const childrenOf = Map.groupBy(
    scenario.modifications.filter(({ parentId }) => parentId !== null),
    ({ parentId }) => parentId,
  );

  const toRow = (modification: StoredModification): ModificationRow => {
    const form = formOf(modification.type);
    const children = childrenOf.get(modification.id) ?? [];
    const isEvent = modification.type === "life_event";
    return {
      id: modification.id,
      label: modification.label,
      typeText: t(`types.${modification.type}.name`),
      summary:
        isEvent && children.length > 0
          ? t("lifeEventSummary", { count: children.length })
          : form === undefined || !modification.valid
            ? null
            : form.summary(modification.parameters, context),
      currencies,
      problems: problems
        .filter(({ modificationId }) => modificationId === modification.id)
        .map((problem) => problemText(problem, modification, children.length, t, locale)),
      editHref: form === undefined ? null : editModificationPath(scenario.id, modification.id),
      deleteMessage: isEvent
        ? t("deleteLifeEvent", { count: children.length, scenario: scenario.name })
        : t("deleteMessage", { scenario: scenario.name }),
      children: children.map(toRow),
      addItems:
        isEvent && children.length < MAX_LIFE_EVENT_CHILDREN
          ? addMenuItems(scenario.id, t, modification.id)
          : null,
    };
  };
  return scenario.modifications.filter(({ parentId }) => parentId === null).map(toRow);
}

/** Every row, the children of a life event after it, as the list shows them. */
export function flattenRows(rows: readonly ModificationRow[]): ModificationRow[] {
  return rows.flatMap((row) => [row, ...flattenRows(row.children)]);
}

export interface MenuItem {
  href: string;
  name: string;
  description: string;
}

/**
 * The types whose form exists, each a link to its form (DESIGN section 19). Inside a life event,
 * every type but another life event (D7).
 */
export function addMenuItems(
  scenarioId: number,
  t: EditorTranslate,
  parentId: number | null = null,
): MenuItem[] {
  const types = parentId === null ? FORM_TYPES : FORM_TYPES.filter((type) => type !== "life_event");
  return types.map((type) => ({
    href: newModificationPath(scenarioId, type, parentId),
    name: t(`types.${type}.name`),
    description: t(`types.${type}.description`),
  }));
}

interface CreatedItem {
  id: number;
  name: string;
  /** "Monthly on day 15, Current account". */
  detail: string;
}

export const CARD_CLASS = "rounded-card bg-surface p-4 @min-[640px]:p-6";

/** What the validation ended, changed and noted, one sentence each (DESIGN section 19). */
export function alsoChangedTexts(
  record: ValidationRecord | null,
  t: EditorTranslate,
  locale: string,
): string[] {
  const date = (value: string) => formatCalendarDate(value, locale);
  return (record ?? []).map((entry) => {
    switch (entry.kind) {
      case "ended":
        return t("alsoChanged.ended", { name: entry.plannedItem, date: date(entry.endDate) });
      case "changed":
        return t("alsoChanged.changed", {
          name: entry.plannedItem,
          amount: signedAmount(entry.amount, entry.currency, locale),
          date: date(entry.effectiveFrom),
        });
      case "estimateOverride":
        return t("alsoChanged.estimate", {
          category: entry.category ?? t("alsoChanged.uncategorized"),
          account: entry.account,
          amount: formatAmount(entry.monthlyAmount, entry.currency, locale),
        });
      case "interestNotConverted":
        return t("alsoChanged.interest", { account: entry.account });
    }
  });
}

/**
 * The planned items a validated scenario created, each a link to its edit page (D14), then what
 * else the validation changed, under a rule, when there is something.
 */
export function PlannedItemsCreated({
  items,
  alsoChanged,
}: {
  items: readonly CreatedItem[];
  alsoChanged: readonly ReactNode[];
}) {
  const t = useTranslations("simulations.editor");

  return (
    <PageSection id="planned-created" heading={t("plannedHeading")} card>
      {items.length === 0 ? (
        <p className="text-text-muted">{t("plannedNone")}</p>
      ) : (
        <ul>
          {items.map((item) => (
            <li key={item.id} className="border-t border-divider first:border-t-0">
              <Link
                href={`/planned/${item.id}/edit`}
                className="grid min-h-14 content-center gap-0.5 rounded-[4px] py-2.5 hover-fine:[&>span:first-child]:decoration-2"
              >
                <span className="underline decoration-1 underline-offset-4">{item.name}</span>
                <span className="text-caption text-text-muted">{item.detail}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {alsoChanged.length === 0 ? null : (
        <SideNotes heading={t("alsoChangedHeading")} notes={alsoChanged} />
      )}
    </PageSection>
  );
}

/** Sentences under a rule at the end of a card: what else a validation changes, or does not turn. */
export function SideNotes({ heading, notes }: { heading: string; notes: readonly ReactNode[] }) {
  return (
    <div className="grid gap-2 border-t border-divider pt-5">
      <h3 className="text-body">{heading}</h3>
      {notes.map((note, index) => (
        <p key={index} className="text-caption text-text-muted">
          {note}
        </p>
      ))}
    </div>
  );
}

/** The line under the name of a scenario: its status, then a detail in words. */
export function ScenarioMeta({ status, children }: { status: string; children?: ReactNode }) {
  return (
    <p className="flex flex-wrap items-center gap-x-3 gap-y-2 text-caption text-text-muted">
      <Pill>{status}</Pill>
      {children}
    </p>
  );
}
