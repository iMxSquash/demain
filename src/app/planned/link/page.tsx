import { ArrowsLeftRight, MagnifyingGlass, Receipt } from "@phosphor-icons/react/ssr";
import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import { getLocale, getTimeZone, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { Amount } from "../../../components/amount";
import { BackLink } from "../../../components/back-link";
import { SURFACE_CARD_CLASS } from "../../../components/card-class";
import { EmptyState } from "../../../components/data-display";
import { DatePicker } from "../../../components/date-picker";
import { IconSubmit } from "../../../components/icon-submit";
import { Page } from "../../../components/page";
import { PageHeader } from "../../../components/page-header";
import { SkeletonBlock, SkeletonRegion } from "../../../components/skeleton";
import { formatDisplayAmount } from "../../../domain/money";
import { TransactionValidationError } from "../../../domain/transaction";
import { monthOf } from "../../../domain/synthesis";
import {
  formatCalendarDate,
  formatRowDate,
  formatWeekdayFullDate,
  todayIn,
} from "../../../i18n/dates";
import { getAccount } from "../../../ledger/accounts";
import {
  listOccurrenceLinkCandidates,
  PlannedLinkError,
  type LinkFilters,
  type OccurrenceRef,
} from "../../../ledger/planned-matching";
import { withDatabase } from "../../../storage/with-database";
import { requireRequest } from "../../auth/require-request";
import { tagDataRead } from "../../data-cache";
import { CONTROL_CLASS, FormField } from "../../form-field";
import {
  calendarHref,
  parseBackView,
  parseLinkFilters,
  parseOccurrenceRef,
  shownBound,
  type CalendarBackView,
} from "../link-params";
import { OCCURRENCE_CARD_CLASS } from "../occurrence-card-class";
import { OccurrenceSummary } from "../occurrence-summary";
import { LINK_ROUTE } from "../routes";
import { LinkTransactionList } from "./link-transaction-list";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("planned.link");
  return { title: t("metaTitle") };
}

// Plain data only: the arguments are the cache key. A refusal is data too, so it is cached with the rest.
async function readCandidates(ref: OccurrenceRef, today: string, filters: Required<LinkFilters>) {
  "use cache";
  tagDataRead();
  return withDatabase((db) => {
    try {
      const result = listOccurrenceLinkCandidates(db, ref, today, filters);
      const { name } = getAccount(db, result.occurrence.accountId);
      return { ...result, accountName: name };
    } catch (error) {
      // A settled, cancelled or unknown occurrence, or one of an archived account, takes no link.
      if (error instanceof PlannedLinkError || error instanceof TransactionValidationError)
        return null;
      throw error;
    }
  });
}

/** The back link and the heading come first, so that leaving never means crossing a long list. */
export default async function LinkTransactionPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const t = await getTranslations("planned.link");

  return (
    <Page width="wide">
      <PageHeader
        title={t("title")}
        back={
          <Suspense fallback={<span className="block h-11" />}>
            <BackToCalendar searchParams={searchParams} />
          </Suspense>
        }
      />
      <div className="@container">
        <Suspense fallback={<LinkLoading />}>
          <LinkContent searchParams={searchParams} />
        </Suspense>
      </div>
    </Page>
  );
}

function LinkLoading() {
  const t = useTranslations("planned.link");

  return (
    <SkeletonRegion label={t("loadingLabel")} className="flex flex-col gap-6">
      <SkeletonBlock className="h-25 rounded-card" />
      <SkeletonBlock className="h-64 rounded-card" />
    </SkeletonRegion>
  );
}

interface PageParams {
  ref: OccurrenceRef;
  back: CalendarBackView;
  filters: Required<LinkFilters>;
  params: Record<string, string | string[] | undefined>;
}

async function readParams(searchParams: SearchParams): Promise<PageParams> {
  const [params] = await Promise.all([searchParams, requireRequest()]);
  const ref = parseOccurrenceRef(params.item, params.date);
  if (ref === null) notFound();
  return { ref, back: parseBackView(params.back), filters: parseLinkFilters(params), params };
}

async function BackToCalendar({ searchParams }: { searchParams: SearchParams }) {
  const [t, { ref, back }] = await Promise.all([
    getTranslations("planned.link"),
    readParams(searchParams),
  ]);

  return <BackLink href={calendarHref(back, monthOf(ref.nominalDate))}>{t("back")}</BackLink>;
}

async function LinkContent({ searchParams }: { searchParams: SearchParams }) {
  const [t, statuses, locale, timeZone, page] = await Promise.all([
    getTranslations("planned.link"),
    getTranslations("calendar.lines.statuses"),
    getLocale(),
    getTimeZone(),
    readParams(searchParams),
  ]);
  const today = todayIn(timeZone, new Date());
  const data = await readCandidates(page.ref, today, page.filters);
  if (data === null) {
    return (
      <div className={SURFACE_CARD_CLASS}>
        <EmptyState icon={Receipt}>{t("unavailable")}</EmptyState>
      </div>
    );
  }

  const { occurrence, range, transactions, accountName } = data;
  const format = (minorUnits: number) =>
    formatDisplayAmount(minorUnits, occurrence.currency, locale, "exceptZero");
  const due = formatCalendarDate(occurrence.date, locale);
  const rows = transactions.map((transaction) => {
    const date = formatCalendarDate(transaction.date, locale);
    const amount = format(transaction.amount);
    const named = { transaction: transaction.label, date, name: occurrence.name, due };
    return {
      id: transaction.id,
      date,
      shortDate: formatRowDate(transaction.date, today, locale),
      label: transaction.label,
      account: accountName,
      amount,
      buttonLabel: t("linkLabel", { ...named, amount }),
      buttonLabelAmountHidden: t("linkLabelAmountHidden", named),
    };
  });

  return (
    <>
      <div
        className={`flex flex-col gap-x-6 gap-y-3 border border-dashed border-border-control @min-[768px]:flex-row @min-[768px]:items-center @min-[768px]:justify-between ${OCCURRENCE_CARD_CLASS}`}
      >
        <OccurrenceSummary
          name={occurrence.name}
          status={occurrence.status}
          statusLabel={statuses(occurrence.status)}
        >
          {t("where", {
            account: accountName,
            planned: t("plannedFor", { date: formatWeekdayFullDate(occurrence.date, locale) }),
          })}
        </OccurrenceSummary>
        <p className="text-text-muted @min-[768px]:text-right">
          <span className="block text-caption">{t("planned")}</span>
          <span className="text-amount font-light">
            <Amount>{format(occurrence.amount)}</Amount>
          </span>
        </p>
      </div>

      <form
        method="get"
        action={LINK_ROUTE}
        role="search"
        aria-label={t("filtersLabel")}
        className="mt-6 grid grid-cols-1 items-end gap-4 @min-[768px]:grid-cols-[minmax(0,1fr)_176px_176px_auto]"
      >
        <input type="hidden" name="item" value={page.ref.plannedItemId} />
        <input type="hidden" name="date" value={page.ref.nominalDate} />
        <input type="hidden" name="back" value={page.back} />
        <FormField id="link-search" label={t("search")}>
          <input
            id="link-search"
            name="q"
            type="text"
            autoComplete="off"
            placeholder={t("searchPlaceholder")}
            defaultValue={page.filters.search}
            className={CONTROL_CLASS}
          />
        </FormField>
        <FormField id="link-from" label={t("from")}>
          <DatePicker id="link-from" name="from" defaultValue={shownBound(range.from)} />
        </FormField>
        <FormField id="link-to" label={t("to")}>
          <DatePicker id="link-to" name="to" defaultValue={shownBound(range.to)} />
        </FormField>
        <IconSubmit icon={MagnifyingGlass} label={t("show")} />
      </form>

      <p role="status" className="mt-6 mb-3 text-caption text-text-muted">
        {t("count", { count: rows.length })}
      </p>
      {rows.length === 0 ? (
        <div className={SURFACE_CARD_CLASS}>
          <EmptyState icon={ArrowsLeftRight}>{t("empty")}</EmptyState>
        </div>
      ) : (
        <LinkTransactionList
          itemId={page.ref.plannedItemId}
          nominalDate={page.ref.nominalDate}
          back={page.back}
          // The month the back link opens too: that of the nominal date, known before any read.
          month={monthOf(page.ref.nominalDate)}
          caption={t("caption", { account: accountName, currency: occurrence.currency })}
          rows={rows}
        />
      )}
    </>
  );
}
