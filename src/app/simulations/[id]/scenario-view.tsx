import { useTranslations } from "next-intl";
import Link from "next/link";

import type { ModificationProblem } from "../../../domain/modification";
import { MAX_LIFE_EVENT_CHILDREN } from "../../../domain/modification-parameters";
import { formatCalendarDate } from "../../../i18n/dates";
import type { ScenarioDetail, StoredModification } from "../../../ledger/scenarios";
import { scenarioPath } from "../scenario-name";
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

/** The planned items a validated scenario created, each a link to its edit page (D14). */
export function PlannedItemsCreated({ items }: { items: readonly CreatedItem[] }) {
  const t = useTranslations("simulations.editor");

  return (
    <section aria-labelledby="planned-created" className={CARD_CLASS}>
      <h2 id="planned-created" className="mb-2 text-title font-medium">
        {t("plannedHeading")}
      </h2>
      {items.length === 0 ? (
        <p className="text-text-muted">{t("plannedNone")}</p>
      ) : (
        <ul>
          {items.map((item) => (
            <li key={item.id} className="border-t border-divider first:border-t-0">
              <Link
                href={`/planned/${item.id}/edit`}
                className="flex min-h-11 flex-col justify-center py-3 underline-offset-3 hover:underline"
              >
                <span className="font-medium">{item.name}</span>
                <span className="text-caption text-text-muted">{item.detail}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
