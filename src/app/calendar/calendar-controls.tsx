"use client";

import { CalendarDots, CaretLeft, CaretRight, List } from "@phosphor-icons/react/ssr";
import { useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import type { ComponentProps } from "react";

import { Icon } from "../../components/icon";
import { PILL_LINK_CLASS } from "../../components/pill-link";
import { roundButtonClass } from "../../components/round-button";
import { addMonths } from "../../domain/calendar-date";
import { monthOf } from "../../domain/synthesis";
import { capitalizeFirst, formatMonth } from "../../i18n/dates";
import type { Found } from "../search/found";
import { SearchFilters } from "../search/search-filters";
import { usePageQuery, type PageQuery } from "../search/use-page-query";
import { AccountFilter } from "./account-filter";
import { MONTH_HEADING_ID } from "./focus-targets";
import {
  CHECKING_KEY,
  ENTRY_KINDS,
  viewHref,
  type CalendarQuery,
  type SelectableAccount,
} from "./lines/calendar-lines-params";
import { rememberDay } from "./remembered-day";

const VIEW_ICONS = { grid: CalendarDots, lines: List } as const;
// 36 px seen and a 44 px hit area, 44 px seen in the column of a narrow page.
const VIEW_LINK_CLASS =
  "inline-flex min-h-11 items-center justify-center rounded-pill after:absolute after:inset-x-0 after:-inset-y-1 after:content-[''] @min-[640px]:min-h-9 @min-[640px]:w-14";

const monthOffset = (month: string, offset: number) => monthOf(addMonths(`${month}-01`, offset));

interface QueryLinkProps extends Omit<ComponentProps<typeof Link>, "href"> {
  query: PageQuery<CalendarQuery>;
  change: Partial<CalendarQuery>;
}

/** A link that keeps what the other controls are still applying when it is followed. */
function QueryLink({ query, change, onNavigate, ...link }: QueryLinkProps) {
  return (
    <Link
      {...link}
      href={query.hrefOf(change)}
      onNavigate={(event) => {
        onNavigate?.(event);
        event.preventDefault();
        query.apply(change, { push: true });
      }}
    />
  );
}

interface CalendarControlsProps {
  /** What the address holds, the account being the one the page shows. */
  query: CalendarQuery;
  today: string;
  selectable: readonly SelectableAccount[];
  referenceCurrency: string;
  categories: readonly { id: number; name: string }[];
  /** False when no account can be shown: there is nothing to search. */
  hasMonth: boolean;
  found: Found | null;
}

/**
 * The month navigation, the way back to today, the switch between the views, the account and the
 * search. They change the same address, so they share one query.
 */
export function CalendarControls({
  query: values,
  today,
  selectable,
  referenceCurrency,
  categories,
  hasMonth,
  found,
}: CalendarControlsProps) {
  const t = useTranslations("calendar");
  const search = useTranslations("search");
  const transactions = useTranslations("transactions");
  const locale = useLocale();
  const query = usePageQuery(values, viewHref);
  const { view, account } = query.shown;
  const currentMonth = monthOf(today);
  const month = query.shown.month || currentMonth;
  const previous = monthOffset(month, -1);
  const next = monthOffset(month, 1);

  return (
    <div className="flex flex-col gap-4">
      {/* The navigator and the switch sit on the line of the select, under its label. */}
      <div className="flex flex-col gap-3 @min-[640px]:flex-row @min-[640px]:flex-wrap @min-[640px]:items-start @min-[640px]:gap-4">
        <div className="flex items-center gap-1 @min-[640px]:mt-7">
          <QueryLink
            query={query}
            change={{ month: previous }}
            aria-label={t("previousMonth", { month: formatMonth(previous, locale) })}
            className={roundButtonClass("plain")}
          >
            <Icon icon={CaretLeft} />
          </QueryLink>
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
          <QueryLink
            query={query}
            change={{ month: next }}
            aria-label={t("nextMonth", { month: formatMonth(next, locale) })}
            className={roundButtonClass("plain")}
          >
            <Icon icon={CaretRight} />
          </QueryLink>
        </div>
        <div className="flex items-center gap-3 @min-[640px]:mt-6.75 @min-[640px]:gap-4">
          {/* The current month in the same view, with today selected. No month in the address: the
              server knows the current one, even in a tab left open overnight. */}
          <QueryLink
            query={query}
            change={{ month: "" }}
            // Only in the current month: a day kept in another one does not show there, and dropping
            // it now would move the selection of the month that is still on screen.
            onNavigate={() => {
              if (month === currentMonth) rememberDay(today, today);
            }}
            className={PILL_LINK_CLASS}
          >
            {t("grid.today")}
          </QueryLink>
          <nav
            aria-label={t("viewLabel")}
            className="glass grid flex-1 grid-cols-2 rounded-pill p-1 @min-[640px]:flex-none"
          >
            {(["grid", "lines"] as const).map((target) => (
              <QueryLink
                key={target}
                query={query}
                change={{ view: target }}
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
              </QueryLink>
            ))}
          </nav>
        </div>
        <AccountFilter
          value={account}
          onChange={(key) => query.apply({ account: key })}
          options={[
            { key: CHECKING_KEY, label: t("checkingOption", { currency: referenceCurrency }) },
            ...selectable.map(({ id, name, currency }) => ({
              key: String(id),
              label: t("accountOption", { name, currency }),
            })),
          ]}
        />
      </div>
      {hasMonth ? (
        <SearchFilters
          label={t("searchLabel")}
          query={query}
          found={found}
          filters={[
            {
              name: "kind",
              label: t("lines.columns.kind"),
              choice: {
                all: search("allKinds"),
                options: ENTRY_KINDS.map((kind) => ({ id: kind, name: t(`lines.kinds.${kind}`) })),
              },
            },
            {
              name: "category",
              label: transactions("columns.category"),
              choice: { all: search("allCategories"), options: categories },
            },
          ]}
        />
      ) : null}
    </div>
  );
}
