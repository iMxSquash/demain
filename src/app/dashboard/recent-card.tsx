import { getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { CategoryDot, HollowDot } from "../../components/category-dot";
import { EmptyBlock } from "../home/empty-block";
import { EventListSkeleton, EventRow } from "../home/event-row";
import { readHomeFigures } from "../home-figures-data";
import home from "../home/home.module.css";
import { readRequestDay } from "../home/request-day";
import { readMonthOverview } from "../month-figures-data";
import { AddTransactionLink } from "../transactions/add-transaction-link";
import { CardHeading } from "./card-heading";
import styles from "./dashboard.module.css";
import { isToCategorize } from "./view";

async function RecentList() {
  const { locale, today } = await readRequestDay();
  const [t, tHome, overview] = await Promise.all([
    getTranslations("dashboard"),
    getTranslations("home"),
    readMonthOverview(today),
  ]);

  if (overview.recentTransactions.length === 0) {
    const { accounts } = await readHomeFigures(today);
    return (
      // Without an account, the card of the accounts already asks for one.
      <EmptyBlock action={accounts.length === 0 ? null : <AddTransactionLink />}>
        {t("recentEmpty")}
      </EmptyBlock>
    );
  }

  return (
    <ul className={home.eventList}>
      {overview.recentTransactions.map((row) => (
        <EventRow
          key={row.id}
          variant="overview"
          event={row}
          locale={locale}
          dot={
            isToCategorize(row) ? (
              <HollowDot />
            ) : (
              <CategoryDot colorKey={row.category?.colorKey ?? "neutral"} />
            )
          }
        >
          {isToCategorize(row) ? (
            <span className={styles.tag}>{t("toCategorize")}</span>
          ) : (
            <p className={styles.eventDetail}>{row.category?.name ?? tHome("transfer")}</p>
          )}
        </EventRow>
      ))}
    </ul>
  );
}

export async function RecentCard() {
  const [t, tLoading] = await Promise.all([
    getTranslations("dashboard"),
    getTranslations("loading"),
  ]);

  return (
    <section className={`${styles.card} ${styles.recentCard}`} aria-labelledby="recent-title">
      <CardHeading
        titleId="recent-title"
        link={{ href: "/transactions", label: t("seeTransactions") }}
      >
        {t("recent")}
      </CardHeading>
      <Suspense
        fallback={<EventListSkeleton variant="overview" rows={6} label={tLoading("list")} />}
      >
        <RecentList />
      </Suspense>
    </section>
  );
}
