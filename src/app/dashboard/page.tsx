import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { HeroDate, HeroDateSkeleton } from "../home/balance";
import { EventListSkeleton } from "../home/event-row";
import home from "../home/home.module.css";
import { HomeChart, HomeChartSkeleton } from "../home/home-chart";
import { UpcomingList } from "../home/upcoming-list";
import { AccountsCard } from "./accounts-card";
import { BalanceCard } from "./balance-card";
import { CardHeading } from "./card-heading";
import styles from "./dashboard.module.css";
import { MonthCard } from "./month-card";
import { RecentCard } from "./recent-card";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("dashboard");
  return { title: t("metaTitle") };
}

export default async function OverviewPage() {
  const [t, tHome, tChart, tLoading] = await Promise.all([
    getTranslations("dashboard"),
    getTranslations("home"),
    getTranslations("monthEndChart"),
    getTranslations("loading"),
  ]);

  return (
    <main className={styles.page}>
      <div className={styles.pageHeading}>
        <Suspense fallback={<HeroDateSkeleton label={tLoading("figures")} />}>
          <HeroDate />
        </Suspense>
        <span className={home.dot} aria-hidden="true">
          ·
        </span>
        <h1>{t("title")}</h1>
      </div>
      <div className={styles.grid}>
        <BalanceCard />
        <AccountsCard />
        <section className={`${styles.card} ${styles.chartCard}`} aria-labelledby="chart-title">
          <Suspense
            fallback={
              <HomeChartSkeleton
                variant="overview"
                title={tChart("title")}
                titleId="chart-title"
                label={tLoading("chart")}
              />
            }
          >
            <HomeChart variant="overview" titleId="chart-title" />
          </Suspense>
        </section>
        <section
          className={`${styles.card} ${styles.upcomingCard}`}
          aria-labelledby="upcoming-title"
        >
          <CardHeading
            titleId="upcoming-title"
            link={{ href: "/calendar", label: tHome("seeCalendar") }}
          >
            {tHome("upcoming")}
          </CardHeading>
          <Suspense
            fallback={<EventListSkeleton variant="overview" rows={5} label={tLoading("list")} />}
          >
            <UpcomingList variant="overview" />
          </Suspense>
        </section>
        <MonthCard />
        <RecentCard />
      </div>
    </main>
  );
}
