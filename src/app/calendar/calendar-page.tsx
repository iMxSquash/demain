import { CalendarDots, CaretLeft, CaretRight, List, Wallet } from "@phosphor-icons/react/ssr";
import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import { getLocale, getTimeZone, getTranslations } from "next-intl/server";
import { cookies } from "next/headers";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";

import { SURFACE_CARD_CLASS } from "../../components/card-class";
import { EmptyState } from "../../components/data-display";
import { Icon } from "../../components/icon";
import { Page } from "../../components/page";
import { PageHeader } from "../../components/page-header";
import { PillLink } from "../../components/pill-link";
import { roundButtonClass } from "../../components/round-button";
import { addMonths } from "../../domain/calendar-date";
import { categoryColorOf } from "../../domain/category";
import { monthOf } from "../../domain/synthesis";
import { capitalizeFirst, formatMonth, todayIn } from "../../i18n/dates";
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
import { AccountFilter } from "./account-filter";
import { KeepMonth } from "./keep-month";
import {
  CHECKING_KEY,
  parseAccountParam,
  parseMonthParam,
  selectAccounts,
  viewHref,
  type CalendarView,
  type SelectableAccount,
} from "./lines/calendar-lines-params";
import { TodayLink } from "./today-link";

// What the two views of a month share: the data they read, the heading and the controls above them.

export type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const MONTH_HEADING_ID = "calendar-month";
const VIEW_ICONS = { grid: CalendarDots, lines: List } as const;
// 36 px seen and a 44 px hit area, 44 px seen in the column of a narrow page.
const VIEW_LINK_CLASS =
  "inline-flex min-h-11 items-center justify-center rounded-pill after:absolute after:inset-x-0 after:-inset-y-1 after:content-[''] @min-[640px]:min-h-9 @min-[640px]:w-14";

const META_KEYS = {
  grid: { title: "gridMetaTitle", titleMonth: "gridMetaTitleMonth" },
  lines: { title: "metaTitle", titleMonth: "metaTitleMonth" },
} as const satisfies Record<CalendarView, { title: string; titleMonth: string }>;

const monthOffset = (month: string, offset: number) => monthOf(addMonths(`${month}-01`, offset));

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
      categoryColors: Object.fromEntries(
        listCategories(db, { includeArchived: true }).map(({ id, color }) => [
          id,
          categoryColorOf(color),
        ]),
      ),
      referenceCurrency,
      selectedKey: selection.key,
    };
  });
}

/** The month, the account and the data of the page, once the request is known. */
async function loadCalendarPage(searchParams: SearchParams) {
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
  const data = await readCalendar(month, today, parseAccountParam(params.account));
  const amountsHidden = areAmountsHidden(cookieStore.get(AMOUNTS_COOKIE)?.value);
  return { ...data, locale, today, month, amountsHidden };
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

interface CalendarControlsProps {
  view: CalendarView;
  month: string;
  today: string;
  locale: string;
  selectedKey: string;
  selectable: readonly SelectableAccount[];
  referenceCurrency: string;
}

/** The month navigation, the way back to today, the switch between the views and the account form. */
function CalendarControls({
  view,
  month,
  today,
  locale,
  selectedKey,
  selectable,
  referenceCurrency,
}: CalendarControlsProps) {
  const t = useTranslations("calendar");
  const previous = monthOffset(month, -1);
  const next = monthOffset(month, 1);

  return (
    // The navigator and the switch sit on the line of the select, under its label.
    <div className="flex flex-col gap-3 @min-[640px]:flex-row @min-[640px]:flex-wrap @min-[640px]:items-start @min-[640px]:gap-4">
      <div className="flex items-center gap-1 @min-[640px]:mt-7">
        <Link
          href={viewHref(view, previous, selectedKey)}
          aria-label={t("previousMonth", { month: formatMonth(previous, locale) })}
          className={roundButtonClass("plain")}
        >
          <Icon icon={CaretLeft} />
        </Link>
        {/* The focus lands here when a changed occurrence leaves the page with its dialog. */}
        <h2
          id={MONTH_HEADING_ID}
          tabIndex={-1}
          data-focus-fallback=""
          aria-live="polite"
          className="min-w-40 flex-1 text-center text-title"
        >
          {capitalizeFirst(formatMonth(month, locale), locale)}
        </h2>
        <Link
          href={viewHref(view, next, selectedKey)}
          aria-label={t("nextMonth", { month: formatMonth(next, locale) })}
          className={roundButtonClass("plain")}
        >
          <Icon icon={CaretRight} />
        </Link>
      </div>
      <div className="flex items-center gap-3 @min-[640px]:mt-6.75 @min-[640px]:gap-4">
        <TodayLink
          href={viewHref(view, null, selectedKey)}
          month={month}
          today={today}
          label={t("grid.today")}
        />
        <nav
          aria-label={t("viewLabel")}
          className="glass grid flex-1 grid-cols-2 rounded-pill p-1 @min-[640px]:flex-none"
        >
          {(["grid", "lines"] as const).map((target) => (
            <Link
              key={target}
              href={viewHref(target, month, selectedKey)}
              aria-current={target === view ? "page" : undefined}
              data-tip={t(target === "grid" ? "viewGrid" : "viewLines")}
              className={`${VIEW_LINK_CLASS} ${
                target === view
                  ? "bg-primary text-on-primary"
                  : "text-text-muted hover-fine:text-text"
              }`}
            >
              <Icon icon={VIEW_ICONS[target]} />
              <span className="sr-only">{t(target === "grid" ? "viewGrid" : "viewLines")}</span>
            </Link>
          ))}
        </nav>
      </div>
      <AccountFilter
        view={view}
        month={month}
        selectedKey={selectedKey}
        options={[
          { key: CHECKING_KEY, label: t("checkingOption", { currency: referenceCurrency }) },
          ...selectable.map(({ id, name, currency }) => ({
            key: String(id),
            label: t("accountOption", { name, currency }),
          })),
        ]}
      />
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
  const data = await loadCalendarPage(searchParams);

  return (
    <section aria-labelledby={MONTH_HEADING_ID} className="@container flex flex-col gap-6">
      <CalendarControls view={view} {...data} />
      <KeepMonth month={data.month} today={data.today} />
      {data.calendar === null ? <NoCheckingAccount /> : children(data.calendar, data)}
    </section>
  );
}
