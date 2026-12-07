import { CaretLeft } from "@phosphor-icons/react/ssr";
import { useTranslations } from "next-intl";
import { getTimeZone, getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { createElement, Suspense, type ReactNode } from "react";

import { Icon } from "../../../components/icon";
import { SkeletonFields, SkeletonLine, SkeletonRegion } from "../../../components/skeleton";
import type { ModificationType, SavingsGoal } from "../../../domain/modification";
import { todayIn } from "../../../i18n/dates";
import { withDatabase } from "../../../storage/with-database";
import { requireSession } from "../../auth/session";
import {
  loadGoalPreview,
  loadLineEstimates,
  loadScenarioPage,
  type ScenarioPageData,
} from "../data";
import { scenarioPath } from "../scenario-name";
import {
  addModificationAction,
  previewSavingsGoalAction,
  updateModificationAction,
} from "./modification-actions";
import { ModificationForm } from "./modification-form";
import { formOf, type FieldsProps } from "./modification-registry";

// The pages of the modification forms (DESIGN section 19): the frame of section 17, a card of at
// most 720 px, the back link named after the scenario.

// D13: interest and budget changes stay estimates, so their label names nothing real.
const CREATES_NO_PLANNED_ITEM: ReadonlySet<ModificationType> = new Set([
  "interest_projection",
  "category_budget_change",
]);

export type FormPageTarget =
  { kind: "new"; type: string } | { kind: "edit"; modificationId: number };

/** The frame shows at once; the back link and the form wait for the database. */
export function ModificationFormPage({ children }: { children: ReactNode }) {
  return (
    <main className="@container mx-auto flex max-w-196 flex-col p-4 sm:p-8">
      <Suspense fallback={<ModificationFormLoading />}>{children}</Suspense>
    </main>
  );
}

function ModificationFormLoading() {
  const loading = useTranslations("loading");

  return (
    <SkeletonRegion label={loading("form")} className="flex flex-col gap-4">
      <SkeletonLine size="heading" width="1/3" />
      <SkeletonFields count={4} />
    </SkeletonRegion>
  );
}

/** Reads the scenario after the session; an unknown one, or a type without a form, is not found. */
export async function ModificationFormContent({
  scenarioId: rawScenarioId,
  target,
}: {
  scenarioId: string;
  target: FormPageTarget;
}) {
  await requireSession();
  const scenarioId = Number(rawScenarioId);
  if (!Number.isSafeInteger(scenarioId)) notFound();
  // The page reads the database: it must run per request, never at build time.
  await connection();
  // The read of one record for a form stays uncached (ADR-023).
  const data: ScenarioPageData | null = withDatabase((db) => loadScenarioPage(db, scenarioId));
  if (data === null) notFound();
  const { scenario } = data;
  // A validated scenario is read only (D14): its page says so.
  if (scenario.status !== "draft") redirect(scenarioPath(scenarioId));

  const t = await getTranslations("simulations.editor");
  // The keys of a type exist once its form does, which the registry checked above.
  const typed = (key: string) => t(key as "metaTitle");
  const stored =
    target.kind === "edit"
      ? scenario.modifications.find(({ id }) => id === target.modificationId)
      : undefined;
  const type = target.kind === "new" ? target.type : stored?.type;
  const form = type === undefined ? undefined : formOf(type);
  if (form === undefined || (target.kind === "edit" && stored === undefined)) notFound();
  const typeKey = type as ModificationType;
  const lookups = { accounts: data.accounts, categories: data.categories, targets: data.targets };
  const today = todayIn(await getTimeZone(), new Date());

  const isNew = stored === undefined;
  const initialValues =
    isNew || !stored.valid
      ? { ...form.emptyValues(lookups, today), label: stored?.label ?? "" }
      : { ...form.valuesOf(stored.parameters, lookups), label: stored.label };
  const action = isNew
    ? addModificationAction.bind(null, scenarioId, typeKey)
    : updateModificationAction.bind(null, scenarioId, stored.id);
  const fieldsProps: FieldsProps = { lookups, today };
  const parentId = stored?.parentId ?? null;
  if (typeKey === "category_budget_change")
    fieldsProps.estimates = withDatabase((db) => loadLineEstimates(db, today));
  if (typeKey === "savings_goal") {
    const modificationId = stored?.id ?? null;
    fieldsProps.previewGoal = previewSavingsGoalAction.bind(
      null,
      scenarioId,
      modificationId,
      parentId,
    );
    // Computed here too, so that the page shows it without JavaScript.
    fieldsProps.goalPreview =
      stored?.valid === true
        ? withDatabase((db) =>
            // A valid stored goal has passed its schema.
            loadGoalPreview(
              db,
              scenarioId,
              modificationId,
              parentId,
              stored.parameters as SavingsGoal["parameters"],
              data.accounts,
              today,
            ),
          )
        : { kind: "incomplete" };
  }

  return (
    <>
      <div className="mb-2 -ml-2">
        <Link
          href={scenarioPath(scenarioId)}
          className="inline-flex min-h-11 items-center gap-1 rounded-pill px-2 font-medium underline underline-offset-3 hover:decoration-2"
        >
          <Icon icon={CaretLeft} />
          {scenario.name}
        </Link>
      </div>
      <h1 className="mb-4 text-heading font-medium @min-[640px]:mb-6">
        {isNew ? typed(`types.${typeKey}.newTitle`) : t("form.editTitle", { label: stored.label })}
      </h1>
      <ModificationForm
        action={action}
        initialValues={initialValues}
        submitLabel={typed(`types.${typeKey}.${isNew ? "add" : "save"}`)}
        pendingLabel={t(isNew ? "form.adding" : "form.saving")}
        cancelHref={scenarioPath(scenarioId)}
        labelHint={CREATES_NO_PLANNED_ITEM.has(typeKey) ? t("form.labelHintScenario") : undefined}
      >
        {createElement(form.Fields, fieldsProps)}
      </ModificationForm>
    </>
  );
}
