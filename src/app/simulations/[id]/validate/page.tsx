import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import { getLocale, getTimeZone, getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";

import { TextWithAmounts } from "../../../../components/amount";
import { BackLink } from "../../../../components/back-link";
import { buttonClass, WRAPPING_LABEL_CLASS } from "../../../../components/button-class";
import { SURFACE_CARD_CLASS } from "../../../../components/card-class";
import { Notice } from "../../../../components/notice";
import { Page } from "../../../../components/page";
import { INTRO_CLASS, PageHeader, PageHeaderSkeleton } from "../../../../components/page-header";
import { PageSection } from "../../../../components/page-section";
import { SkeletonLine, SkeletonRegion, SkeletonRows } from "../../../../components/skeleton";
import { todayIn } from "../../../../i18n/dates";
import { requireSession } from "../../../auth/session";
import { validateScenarioAction } from "../../actions";
import { readScenarioPage, readValidationPreview } from "../../data";
import { scenarioPath } from "../../scenario-name";
import { ModificationName } from "../modification-name";
import { distinctCurrencies, ScenarioMeta, SideNotes } from "../scenario-view";
import { ValidateButton } from "./validate-button";
import { changeRows, looseTranslator, noteTexts, refusalRows } from "./validation-view";

// A static title, as on the scenario page: the name would need the database before the session
// is checked. DESIGN section 20 names it "Validate <name>".
export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("simulations.validate");
  return { title: t("metaTitle") };
}

/** Closer to its heading than the 20 px between the blocks of a card. */
const CARD_INTRO_CLASS = `-mt-3 ${INTRO_CLASS}`;
const LIST_CLASS = "divide-y divide-divider";
/** The name of the modification is in the link: it wraps instead of leaving the card. */
const TEXT_LINK_CLASS = `${buttonClass("link")} justify-self-start whitespace-normal!`;

interface PageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ refused?: string | string[] }>;
}

/** The confirmation of a draft's validation (DESIGN section 20): it reads the plan, writes nothing. */
export default function ValidatePage(props: PageProps) {
  return (
    <Page width="narrow">
      <Suspense fallback={<ValidateLoading />}>
        <Validation {...props} />
      </Suspense>
    </Page>
  );
}

function ValidateLoading() {
  const loading = useTranslations("loading");

  return (
    <>
      {/* The back link is the name of the scenario: it waits for the data too. */}
      <PageHeaderSkeleton
        back={
          <div className="flex min-h-11 items-center">
            <SkeletonLine width="1/4" className="w-full" />
          </div>
        }
      />
      <div className={`skeleton-card ${SURFACE_CARD_CLASS}`}>
        <SkeletonRegion label={loading("table")}>
          <SkeletonRows columns={2} rows={2} rowClassName="h-16 border-t border-divider" />
        </SkeletonRegion>
      </div>
    </>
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

  const currencies = distinctCurrencies(data.accounts);

  return (
    <>
      <PageHeader
        title={t("title", { name })}
        back={<BackLink href={scenarioPath(id)}>{name}</BackLink>}
      >
        <ScenarioMeta status={simulations("status.draft")}>
          {isRefused
            ? null
            : simulations("modificationSummary", { count: data.scenario.modifications.length })}
        </ScenarioMeta>
      </PageHeader>

      {refused === undefined ? null : (
        <Notice id="validate-refused" tone="error">
          {t("writeRefused", { name })}
        </Notice>
      )}
      {isRefused ? (
        <PageSection id="validate-refusal" heading={t("refusedHeading", { name })} card>
          <p className={CARD_INTRO_CLASS}>{t("refusedIntro")}</p>
          <ol className={LIST_CLASS}>
            {refusalRows(plan, data, looseTranslator(editor), locale).map((row) => (
              <li key={row.id} className="grid gap-2 py-4 first:pt-0 last:pb-0">
                <ModificationName label={row.label} typeText={row.typeText} />
                {row.problems.map((problem) => (
                  <Notice key={problem} tone="error" label={editor("problemLabel")}>
                    {problem} {editor("problemEffect")}
                  </Notice>
                ))}
                {row.editHref === null ? null : (
                  <Link href={row.editHref} className={TEXT_LINK_CLASS}>
                    {editor("edit", { label: row.label })}
                  </Link>
                )}
              </li>
            ))}
          </ol>
          <div className="@container">
            <Link
              href={scenarioPath(id)}
              className={`${buttonClass("secondary")} ${WRAPPING_LABEL_CLASS} w-full @min-[520px]:w-auto`}
            >
              {t("backTo", { name })}
            </Link>
          </div>
        </PageSection>
      ) : (
        <Confirmation
          id={id}
          name={name}
          changes={changeRows(plan, data, validateT, looseTranslator(planned), locale)}
          notes={noteTexts(plan, data, validateT, locale)}
          currencies={currencies}
          t={validateT}
        />
      )}
    </>
  );
}

function Confirmation({
  id,
  name,
  changes,
  notes,
  currencies,
  t,
}: {
  id: number;
  name: string;
  changes: ReturnType<typeof changeRows>;
  notes: string[];
  /** The amounts of the sentences are in one of them. */
  currencies: readonly string[];
  t: (key: string, values?: Record<string, string | number>) => string;
}) {
  const amounts = (text: string) => <TextWithAmounts text={text} currency={currencies} />;

  return (
    <PageSection id="validate-changes" heading={t("changesHeading")} card>
      <p className={CARD_INTRO_CLASS}>{t("changesIntro")}</p>
      {changes.length === 0 && notes.length === 0 ? <p>{t("nothing", { name })}</p> : null}
      {changes.length === 0 ? null : (
        <ol className={LIST_CLASS}>
          {changes.map((change, index) => (
            <li key={index} className="grid gap-1 py-3 break-words first:pt-0 last:pb-0">
              <p>{amounts(change.title)}</p>
              <p className="text-caption text-text-muted">{amounts(change.detail)}</p>
            </li>
          ))}
        </ol>
      )}
      {notes.length === 0 ? null : (
        <SideNotes heading={t("notesHeading")} notes={notes.map(amounts)} />
      )}
      <form
        action={validateScenarioAction.bind(null, id)}
        className="@container grid justify-items-start gap-3"
      >
        <ValidateButton name={name} />
        <p className="text-caption text-text-muted">{t("after", { name })}</p>
        <Link href={scenarioPath(id)} className={buttonClass("link")}>
          {t("keepDraft")}
        </Link>
      </form>
    </PageSection>
  );
}
