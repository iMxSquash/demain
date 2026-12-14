import { CaretLeft } from "@phosphor-icons/react/ssr";
import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import { getLocale, getTimeZone, getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";

import { Pill } from "../../../../components/data-display";
import { buttonClass } from "../../../../components/button-class";
import { Icon } from "../../../../components/icon";
import { Notice } from "../../../../components/notice";
import { SkeletonLine, SkeletonRegion, SkeletonRows } from "../../../../components/skeleton";
import { todayIn } from "../../../../i18n/dates";
import { requireSession } from "../../../auth/session";
import { FieldError } from "../../../form-field";
import { validateScenarioAction } from "../../actions";
import { readScenarioPage, readValidationPreview } from "../../data";
import { scenarioPath } from "../../scenario-name";
import { CARD_CLASS } from "../scenario-view";
import { ValidateButton } from "./validate-button";
import { changeRows, looseTranslator, noteTexts, refusalRows } from "./validation-view";

// A static title, as on the scenario page: the name would need the database before the session
// is checked. DESIGN section 20 names it "Validate <name>".
export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("simulations.validate");
  return { title: t("metaTitle") };
}

const BACK_LINK_CLASS =
  "inline-flex min-h-11 items-center gap-1 rounded-pill px-2 font-medium underline underline-offset-3 hover:decoration-2";
const LINK_BUTTON_CLASS =
  "inline-flex min-h-11 items-center rounded-pill px-2 font-medium underline underline-offset-3 hover:decoration-2";
const LIST_ITEM_CLASS = "border-t border-divider py-3 first:border-t-0 first:pt-0 last:pb-0";

interface PageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ refused?: string | string[] }>;
}

/** The confirmation of a draft's validation (DESIGN section 20): it reads the plan, writes nothing. */
export default function ValidatePage(props: PageProps) {
  return (
    <main className="@container mx-auto flex max-w-224 flex-col p-4 sm:p-8">
      <Suspense fallback={<ValidateLoading />}>
        <Validation {...props} />
      </Suspense>
    </main>
  );
}

function ValidateLoading() {
  const loading = useTranslations("loading");

  return (
    <SkeletonRegion label={loading("table")} className="flex flex-col gap-4">
      <SkeletonLine size="heading" width="1/3" />
      <div className={`skeleton-card ${CARD_CLASS} max-w-180`}>
        <SkeletonRows columns={2} rows={2} rowClassName="h-16 border-t border-divider" />
      </div>
    </SkeletonRegion>
  );
}

async function Validation({ params, searchParams }: PageProps) {
  // Inside the `Suspense`, so the page itself joins the prefetched App Shell (ADR-023).
  await requireSession();
  const id = Number((await params).id);
  if (!Number.isSafeInteger(id)) notFound();
  // The page reads the database: it must run per request, never at build time.
  await connection();
  const today = todayIn(await getTimeZone(), new Date());
  const [data, plan] = await Promise.all([readScenarioPage(id), readValidationPreview(id, today)]);
  if (data === null) notFound();
  // Already validated (a second tab, the back button): its page says so (D14).
  if (data.scenario.status !== "draft" || plan === null) redirect(scenarioPath(id));
  const { refused } = await searchParams;
  const [t, simulations, editor, planned, locale] = await Promise.all([
    getTranslations("simulations.validate"),
    getTranslations("simulations"),
    getTranslations("simulations.editor"),
    getTranslations("planned"),
    getLocale(),
  ]);
  const validateT = looseTranslator(t);
  const { name } = data.scenario;
  const isRefused = plan.problems.length > 0;

  return (
    <div className="flex flex-col gap-4">
      <div className="-ml-2">
        <Link href={scenarioPath(id)} className={BACK_LINK_CLASS}>
          <Icon icon={CaretLeft} />
          {name}
        </Link>
      </div>
      <header className="flex flex-col gap-2">
        <h1 className="text-heading font-medium">{t("title", { name })}</h1>
        <p className="flex flex-wrap items-center gap-2">
          <Pill>{simulations("status.draft")}</Pill>
          {isRefused ? null : (
            <span className="text-caption text-text-muted">
              {simulations("modificationSummary", { count: data.scenario.modifications.length })}
            </span>
          )}
        </p>
      </header>

      <div className="grid max-w-180 grid-cols-[minmax(0,1fr)] gap-4">
        {refused === undefined ? null : (
          <FieldError id="validate-refused" message={t("writeRefused", { name })} />
        )}
        {isRefused ? (
          <>
            <section aria-labelledby="validate-refusal" className={CARD_CLASS}>
              <h2 id="validate-refusal" className="mb-4 text-title font-medium">
                {t("refusedHeading", { name })}
              </h2>
              <p className="-mt-2 mb-4 text-text-muted">{t("refusedIntro")}</p>
              <ol>
                {refusalRows(plan, data, looseTranslator(editor), locale).map((row) => (
                  <li key={row.id} className={LIST_ITEM_CLASS}>
                    <p>
                      <span className="font-medium">{row.label}</span>{" "}
                      <span className="text-text-muted">{row.typeText}</span>
                    </p>
                    {row.problems.map((problem) => (
                      <Notice
                        key={problem}
                        label={editor("problemLabel")}
                        className="mt-2 text-caption"
                      >
                        {problem} {editor("problemEffect")}
                      </Notice>
                    ))}
                    {row.editHref === null ? null : (
                      <p className="mt-2 -ml-2">
                        <Link href={row.editHref} className={LINK_BUTTON_CLASS}>
                          {editor("edit", { label: row.label })}
                        </Link>
                      </p>
                    )}
                  </li>
                ))}
              </ol>
            </section>
            <div className="mt-4">
              <Link href={scenarioPath(id)} className={buttonClass("secondary")}>
                {t("backTo", { name })}
              </Link>
            </div>
          </>
        ) : (
          <Confirmation
            id={id}
            name={name}
            changes={changeRows(plan, data, validateT, looseTranslator(planned), locale)}
            notes={noteTexts(plan, data, validateT, locale)}
            t={validateT}
          />
        )}
      </div>
    </div>
  );
}

function Confirmation({
  id,
  name,
  changes,
  notes,
  t,
}: {
  id: number;
  name: string;
  changes: ReturnType<typeof changeRows>;
  notes: string[];
  t: (key: string, values?: Record<string, string | number>) => string;
}) {
  return (
    <>
      <section aria-labelledby="validate-changes" className={CARD_CLASS}>
        <h2 id="validate-changes" className="mb-4 text-title font-medium">
          {t("changesHeading")}
        </h2>
        <p className="-mt-2 mb-4 text-text-muted">{t("changesIntro")}</p>
        {changes.length === 0 && notes.length === 0 ? <p>{t("nothing", { name })}</p> : null}
        {changes.length === 0 ? null : (
          <ol>
            {changes.map((change, index) => (
              <li key={index} className={LIST_ITEM_CLASS}>
                <p className="font-medium">{change.title}</p>
                <p className="text-caption text-text-muted">{change.detail}</p>
              </li>
            ))}
          </ol>
        )}
        {notes.length === 0 ? null : (
          <div
            className={`text-caption ${changes.length === 0 ? "" : "mt-4 border-t border-divider pt-4"}`}
          >
            <h3 className="text-body font-medium">{t("notesHeading")}</h3>
            {notes.map((note) => (
              <p key={note} className="mb-1">
                {note}
              </p>
            ))}
          </div>
        )}
      </section>
      <form
        action={validateScenarioAction.bind(null, id)}
        className="mt-4 grid gap-3 @min-[640px]:justify-items-start"
      >
        <ValidateButton name={name} />
        <p className="text-caption text-text-muted">{t("after", { name })}</p>
        <div className="-ml-2">
          <Link href={scenarioPath(id)} className={LINK_BUTTON_CLASS}>
            {t("keepDraft")}
          </Link>
        </div>
      </form>
    </>
  );
}
