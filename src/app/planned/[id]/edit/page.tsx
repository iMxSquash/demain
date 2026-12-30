import type { Metadata } from "next";
import { getLocale, getTimeZone, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";

import { BackLink } from "../../../../components/back-link";
import { DataTable, Pill } from "../../../../components/data-display";
import { Page } from "../../../../components/page";
import { PageHeader } from "../../../../components/page-header";
import { PageSection } from "../../../../components/page-section";
import { formatEditableAmount } from "../../../../domain/money";
import {
  formatTolerancePercent,
  isOneOff,
  versionInEffectAt,
} from "../../../../domain/planned-item";
import { formatCalendarDate, todayIn } from "../../../../i18n/dates";
import { listAccounts } from "../../../../ledger/accounts";
import { listCategories } from "../../../../ledger/categories";
import {
  getPlannedItem,
  hasLinkedTransactions,
  PlannedItemNotFoundError,
  toPlannedSchedule,
} from "../../../../ledger/planned-items";
import { withDatabase } from "../../../../storage/with-database";
import { requireSession } from "../../../auth/session";
import { ConfirmActionButton } from "../../../confirm-action-button";
import { EditPageLoading } from "../../../edit-page-loading";
import { categoryOptionsOf } from "../../../entity-options";
import {
  addPlannedItemVersionAction,
  cancelPlannedItemAction,
  deletePlannedItemAction,
  setPlannedItemEndAction,
  updatePlannedItemAction,
} from "../../actions";
import { PlannedAmount } from "../../planned-amount";
import { DEFAULT_REPETITION, TRANSFER_KIND } from "../../planned-item-form-data";
import { PlannedItemDetailsForm } from "../../planned-item-details-form";
import { PlannedItemEndDateForm } from "../../planned-item-end-date-form";
import { PlannedItemVersionForm } from "../../planned-item-version-form";
import { accountTextOf, scheduleText, versionScheduleText } from "../../planned-item-view";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("planned");
  return { title: t("editMetaTitle") };
}

async function BackToPlanned() {
  const t = await getTranslations("planned");

  return <BackLink href="/planned">{t("backToPlanned")}</BackLink>;
}

// The back link shows at once; the title holds the name of the item, so it waits for the database
// with the form.
export default function EditPlannedItemPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Page>
      <Suspense fallback={<EditPageLoading back={<BackToPlanned />} fieldCount={3} />}>
        <EditPlannedItem params={params} />
      </Suspense>
    </Page>
  );
}

async function EditPlannedItem({ params }: { params: Promise<{ id: string }> }) {
  await requireSession();
  // The id comes from the URL, which the shared App Shell cannot hold: it is read here.
  const { id: rawId } = await params;
  const id = Number(rawId);
  if (!Number.isSafeInteger(id)) notFound();
  // The page reads the database: it must run per request, never at build time.
  await connection();
  const [t, locale, timeZone] = await Promise.all([
    getTranslations("planned"),
    getLocale(),
    getTimeZone(),
  ]);
  const today = todayIn(timeZone, new Date());

  // The read of one record for a form stays uncached (ADR-023).
  let data;
  try {
    data = withDatabase((db) => ({
      item: getPlannedItem(db, id),
      isLinked: hasLinkedTransactions(db, id),
      accounts: listAccounts(db, { includeArchived: true }),
      categories: listCategories(db, { includeArchived: true }),
    }));
  } catch (error) {
    if (error instanceof PlannedItemNotFoundError) notFound();
    throw error;
  }
  const { item, isLinked, accounts, categories } = data;

  const accountNames = new Map(accounts.map((account) => [account.id, account.name]));
  const currency = accounts.find((account) => account.id === item.accountId)?.currency ?? "";
  const inEffect = versionInEffectAt(item.versions, today);
  const itemIsOneOff = isOneOff(toPlannedSchedule(item).versions);
  const scheduleOf = (version: (typeof item.versions)[number]) =>
    versionScheduleText((key, values) => t(key, values), locale, item.startDate, version);
  const facts = [
    { label: t("facts.kind"), value: t(`kinds.${item.kind}`) },
    {
      label: t("facts.account"),
      value: accountTextOf(item, accountNames, (names) => t("transferAccounts", names)),
    },
    { label: t("facts.startDate"), value: formatCalendarDate(item.startDate, locale) },
    {
      label: t("facts.schedule"),
      value: scheduleText((key, values) => t(key, values), locale, item, today),
    },
    ...(item.acceptsMultipleTransactions
      ? [{ label: t("facts.provision"), value: t("provisionValue") }]
      : []),
  ];
  // A repeating item whose version in effect is one-off still offers a repeating choice to start from.
  const versionFormValues = {
    effectiveFrom: "",
    repetition: inEffect.repetitionKind === null ? DEFAULT_REPETITION : inEffect.repetitionKind,
    repetitionValue: inEffect.repetitionValue === null ? "" : String(inEffect.repetitionValue),
    businessDayRule: inEffect.businessDayRule,
    amount: formatEditableAmount(Math.abs(inEffect.amount), currency),
    amountMode: inEffect.amountMode,
    averageWindow: String(inEffect.averageWindow),
  };
  // The key remounts a form when the data it is pre-filled from changes after a save.
  const versionFormKey = Object.values(versionFormValues).join("|");

  return (
    <>
      <PageHeader title={t("editTitle", { name: item.name })} back={<BackToPlanned />} />
      <PageSection id="summary-heading" heading={t("summaryHeading")} card>
        <dl className="grid max-w-md grid-cols-[max-content_1fr] gap-x-6 gap-y-1">
          {facts.map((fact) => (
            <div key={fact.label} className="contents">
              <dt className="text-text-muted">{fact.label}</dt>
              <dd>{fact.value}</dd>
            </div>
          ))}
        </dl>
        {item.cancelled ? (
          <p>
            <Pill tone="muted">{t("cancelled")}</Pill>
          </p>
        ) : null}
      </PageSection>

      <PageSection id="versions-heading" heading={t("versions.heading")} card>
        <DataTable caption={t("versions.caption")} stacks>
          <thead>
            <tr role="row">
              <th role="columnheader" scope="col">
                {t("versions.columns.effectiveFrom")}
              </th>
              <th role="columnheader" scope="col">
                {t("versions.columns.schedule")}
              </th>
              <th role="columnheader" scope="col">
                {t("versions.columns.businessDay")}
              </th>
              <th role="columnheader" scope="col" className="text-right">
                {t("versions.columns.amount")}
              </th>
              <th role="columnheader" scope="col">
                {t("versions.columns.status")}
              </th>
            </tr>
          </thead>
          <tbody>
            {item.versions.map((version) => (
              <tr key={version.effectiveFrom} role="row">
                <th role="rowheader" scope="row">
                  {formatCalendarDate(version.effectiveFrom, locale)}
                </th>
                <td role="cell" data-label={t("versions.columns.schedule")}>
                  {scheduleOf(version)}
                </td>
                <td role="cell" data-label={t("versions.columns.businessDay")}>
                  {t(`form.businessDayRules.${version.businessDayRule}`)}
                </td>
                <td role="cell" data-cell="figure" className="text-right">
                  <PlannedAmount
                    kind={item.kind}
                    amount={version.amount}
                    currency={currency}
                    locale={locale}
                  />
                </td>
                <td role="cell">
                  {version.effectiveFrom > today ? (
                    <Pill>{t("versions.upcoming")}</Pill>
                  ) : version === inEffect ? (
                    <Pill>{t("versions.inEffect")}</Pill>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </DataTable>
      </PageSection>

      {item.cancelled ? null : (
        <>
          <PageSection id="version-form-heading" heading={t("versionForm.heading")} card>
            <PlannedItemVersionForm
              key={versionFormKey}
              action={addPlannedItemVersionAction.bind(null, item.id)}
              initialValues={versionFormValues}
              isOneOff={itemIsOneOff}
            />
          </PageSection>

          {itemIsOneOff ? null : (
            <PageSection id="end-date-heading" heading={t("endDateForm.heading")} card>
              <PlannedItemEndDateForm
                key={item.endDate ?? "none"}
                action={setPlannedItemEndAction.bind(null, item.id)}
                initialValues={{ endDate: item.endDate ?? "" }}
              />
            </PageSection>
          )}
        </>
      )}

      <PageSection id="details-heading" heading={t("detailsHeading")} card>
        <PlannedItemDetailsForm
          action={updatePlannedItemAction.bind(null, item.id)}
          initialValues={{
            name: item.name,
            categoryId: item.categoryId === null ? "" : String(item.categoryId),
            provisionLabelFilter: item.provisionLabelFilter ?? "",
            matchWindowDays: String(item.matchWindowDays),
            matchTolerancePercent: formatTolerancePercent(item.matchAmountToleranceBp),
          }}
          categories={categoryOptionsOf(categories, item.categoryId, (name) =>
            t("categoryArchived", { name }),
          )}
          hasCategory={item.kind !== TRANSFER_KIND}
          isProvision={item.acceptsMultipleTransactions}
        />
      </PageSection>

      {item.cancelled ? null : (
        <PageSection id="cancel-heading" heading={t("cancel.heading")} card>
          <ConfirmActionButton
            action={cancelPlannedItemAction.bind(null, item.id)}
            label={t("cancel.label")}
            subject={item.name}
            title={t("cancel.title", { name: item.name })}
            message={t("cancel.message")}
            confirmLabel={t("cancel.confirm")}
            variant="secondary"
            className="self-start"
          />
        </PageSection>
      )}

      <PageSection id="delete-heading" heading={t("delete.heading")} card>
        {isLinked ? (
          <p className="text-text-muted">
            {t(item.cancelled ? "delete.blockedCancelled" : "delete.blocked")}
          </p>
        ) : (
          <>
            <p className="text-text-muted">{t("delete.description")}</p>
            <ConfirmActionButton
              action={deletePlannedItemAction.bind(null, item.id)}
              label={t("delete.label")}
              subject={item.name}
              title={t("delete.title", { name: item.name })}
              message={t("delete.message")}
              confirmLabel={t("delete.confirm")}
              variant="secondary"
              className="self-start"
            />
          </>
        )}
      </PageSection>
    </>
  );
}
