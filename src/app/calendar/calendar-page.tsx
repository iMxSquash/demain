import { Wallet } from "@phosphor-icons/react/ssr";
import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import { getLocale, getTimeZone, getTranslations } from "next-intl/server";
import { cookies } from "next/headers";
import { Suspense, type ReactNode } from "react";

import { SURFACE_CARD_CLASS } from "../../components/card-class";
import { EmptyState } from "../../components/data-display";
import { Page } from "../../components/page";
import { PageHeader } from "../../components/page-header";
import { PillLink } from "../../components/pill-link";
import { categoryColorOf } from "../../domain/category";
import { monthOf } from "../../domain/synthesis";
import { formatMonth, todayIn } from "../../i18n/dates";
import { listAccounts } from "../../ledger/accounts";
import { getCalendarMonth } from "../../ledger/calendar";
import { listCategories } from "../../ledger/categories";
import { getReferenceCurrency } from "../../ledger/exchange-rates";
import { withDatabase } from "../../storage/with-database";
import { AddAccount } from "../accounts/add-account";
import { AMOUNTS_COOKIE, areAmountsHidden } from "../amounts/amounts-preference";
import { requireRequest } from "../auth/require-request";
import { tagDataRead } from "../data-cache";
import { readDueCount } from "../planned/due-count";
import { TO_PAY_ROUTE } from "../planned/routes";
import type { SearchParams } from "../search/search-params";
import { CalendarControls } from "./calendar-controls";
import { searchCalendarMonth } from "./calendar-search";
import { MONTH_HEADING_ID } from "./focus-targets";
import { KeepMonth } from "./keep-month";
import {
  parseAccountParam,
  parseEntrySearch,
  parseMonthParam,
  selectAccounts,
  type CalendarQuery,
  type CalendarView,
  type SelectableAccount,
} from "./lines/calendar-lines-params";

// What the two views of a month share: the data they read, the heading and the controls above them.

const META_KEYS = {
  grid: { title: "gridMetaTitle", titleMonth: "gridMetaTitleMonth" },
  lines: { title: "metaTitle", titleMonth: "metaTitleMonth" },
} as const satisfies Record<CalendarView, { title: string; titleMonth: string }>;

// The month depends on `searchParams`, which Cache Components only allows at request time: the
// title is the static one when the month is missing or invalid, so that it never needs the clock.
export async function calendarMetadata(
  searchParams: SearchParams,
  view: CalendarView,
): Promise<Metadata> {
  const [t, locale, params] = await Promise.all([
    getTranslations("calendar"),
    getLocale(),
    searchParams,
  ]);
  const month = parseMonthParam(params.month, "");
  const { title, titleMonth } = META_KEYS[view];
  return { title: month === "" ? t(title) : t(titleMonth, { month: formatMonth(month, locale) }) };
}

// Only serialisable arguments: they are the cache key. Plain data comes out, never JSX or text.
async function readCalendar(month: string, today: string, accountKey: string) {
  "use cache";
  tagDataRead();
  return withDatabase((db) => {
    const accounts = listAccounts(db, { includeArchived: true });
    const categories = listCategories(db, { includeArchived: true });
    const selectable: SelectableAccount[] = accounts
      .filter((account) => !account.archived)
      .map(({ id, name, kind, currency }) => ({ id, name, kind, currency }));
    const referenceCurrency = getReferenceCurrency(db);
    const selection = selectAccounts(accountKey, selectable, referenceCurrency);
    return {
      calendar:
        selection.accountIds.length === 0
          ? null
          : getCalendarMonth(db, {
              month,
              today,
              accountIds: selection.accountIds,
              currency: selection.currency,
            }),
      selectable,
      accountNames: accounts.map(({ id, name }) => ({ id, name })),
      categories: categories.map(({ id, name }) => ({ id, name })),
      categoryColors: Object.fromEntries(
        categories.map(({ id, color }) => [id, categoryColorOf(color)]),
      ),
      referenceCurrency,
      selectedKey: selection.key,
    };
  });
}

/** The query and the data of the page, once the request is known. */
async function loadCalendarPage(view: CalendarView, searchParams: SearchParams) {
  const [locale, timeZone, params, cookieStore] = await Promise.all([
    getLocale(),
    getTimeZone(),
    searchParams,
    cookies(),
    requireRequest(),
  ]);
  // Read after the request is known, and outside the cached read: a cached "today" would go stale.
  const today = todayIn(timeZone, new Date());
  const month = parseMonthParam(params.month, monthOf(today));
  const { calendar, selectedKey, ...data } = await readCalendar(
    month,
    today,
    parseAccountParam(params.account),
  );
  const search = parseEntrySearch(params);
  const query: CalendarQuery = { view, month, account: selectedKey, ...search };
  const names = new Map(data.accountNames.map(({ id, name }) => [id, name]));
  return {
    ...data,
    // Searched here, not in the cached read: a letter typed does not compute the month again.
    ...(calendar === null
      ? { calendar, found: null }
      : searchCalendarMonth(calendar, search, (id) => names.get(id) ?? "")),
    query,
    locale,
    today,
    month,
    amountsHidden: areAmountsHidden(cookieStore.get(AMOUNTS_COOKIE)?.value),
  };
}

// The count of the "Due" section, on every width: a column without the sidebar still has it.
async function ToPayLink() {
  const [t, timeZone] = await Promise.all([
    getTranslations("calendar"),
    getTimeZone(),
    requireRequest(),
  ]);
  const count = await readDueCount(todayIn(timeZone, new Date()));

  return (
    <PillLink href={TO_PAY_ROUTE}>
      <span aria-hidden="true">{t("toPayLink", { count })}</span>
      <span className="sr-only">{t("toPayLinkLabel", { count })}</span>
    </PillLink>
  );
}

/** The `h1`, the way to the due occurrences and the way in to the planned items; both views have them. */
function CalendarHeading() {
  const t = useTranslations("calendar");
  const navigation = useTranslations("navigation");

  return (
    <PageHeader
      title={t("title")}
      actions={
        <>
          {/* The count needs the request: the link is drawn without it until it is known. */}
          <Suspense fallback={<PillLink href={TO_PAY_ROUTE}>{navigation("toPay")}</PillLink>}>
            <ToPayLink />
          </Suspense>
          <PillLink href="/planned">{t("plannedLink")}</PillLink>
        </>
      }
    />
  );
}

/** In place of the grid or the lines when no checking account is active. */
function NoCheckingAccount() {
  const t = useTranslations("calendar");

  return (
    <div className={SURFACE_CARD_CLASS}>
      <EmptyState icon={Wallet} action={<AddAccount />}>
        {t("noChecking")}
      </EmptyState>
    </div>
  );
}

export type CalendarPageData = Awaited<ReturnType<typeof loadCalendarPage>>;
export type CalendarMonthData = NonNullable<CalendarPageData["calendar"]>;

interface CalendarFrameProps {
  view: CalendarView;
  searchParams: SearchParams;
  loading: ReactNode;
  /** The month as the view draws it, when a checking account is active. */
  children: (calendar: CalendarMonthData, data: CalendarPageData) => ReactNode;
}

/** The page of a view: the heading first, then the controls and the month once the request is known. */
export function CalendarFrame({ loading, ...section }: CalendarFrameProps) {
  return (
    <Page width="wide">
      <CalendarHeading />
      <Suspense fallback={loading}>
        <CalendarMonthSection {...section} />
      </Suspense>
    </Page>
  );
}

async function CalendarMonthSection({
  view,
  searchParams,
  children,
}: Omit<CalendarFrameProps, "loading">) {
  const data = await loadCalendarPage(view, searchParams);

  return (
    <section aria-labelledby={MONTH_HEADING_ID} className="@container flex flex-col gap-6">
      <CalendarControls
        query={data.query}
        today={data.today}
        selectable={data.selectable}
        referenceCurrency={data.referenceCurrency}
        categories={data.categories}
        hasMonth={data.calendar !== null}
        found={data.found}
      />
      <KeepMonth month={data.month} today={data.today} />
      {data.calendar === null ? <NoCheckingAccount /> : children(data.calendar, data)}
    </section>
  );
}
