import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { PillLink } from "../components/pill-link";
import { SkeletonLine } from "../components/skeleton";
import { AccountList, AccountListSkeleton } from "./home/account-list";
import {
  BalanceSkeleton,
  HeroBalance,
  HeroDate,
  HeroDateSkeleton,
  HeroOutlook,
  OutlookSkeleton,
} from "./home/balance";
import { EventListSkeleton } from "./home/event-row";
import { HomeChart, HomeChartSkeleton } from "./home/home-chart";
import styles from "./home/home.module.css";
import { MonthFigures, MonthFiguresSkeleton, MonthTitle } from "./home/month-figures";
import { HomeShortcuts, ShortcutsSkeleton } from "./home/shortcuts";
import { TimeMark } from "./home/time-mark";
import { UpcomingList } from "./home/upcoming-list";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("home");
  return { title: t("metaTitle") };
}

export default async function HomePage() {
  const [t, tChart, tLoading] = await Promise.all([
    getTranslations("home"),
    getTranslations("monthEndChart"),
    getTranslations("loading"),
  ]);

  return (
    <main className={styles.page}>
      <section className={styles.hero} aria-labelledby="home-title">
        <div className={styles.mist} aria-hidden="true" />
        <div className={styles.heroMeta}>
          <Suspense fallback={<HeroDateSkeleton label={tLoading("figures")} />}>
            <HeroDate />
          </Suspense>
          <span className={styles.dot} aria-hidden="true">
            ·
          </span>
          <h1 id="home-title">{t("title")}</h1>
        </div>
        <div className={styles.heroMain}>
          <TimeMark variant="home" today={tChart("today")} monthEnd={t("monthEnd")} />
          <p className={styles.eyebrow}>{t("available")}</p>
          <Suspense fallback={<BalanceSkeleton variant="home" label={tLoading("figures")} />}>
            <HeroBalance variant="home" />
          </Suspense>
        </div>
        <div className={styles.heroBottom}>
          <Suspense fallback={<OutlookSkeleton variant="home" label={tLoading("figures")} />}>
            <HeroOutlook variant="home" />
          </Suspense>
        </div>
        <div className={styles.shortcuts}>
          <Suspense fallback={<ShortcutsSkeleton variant="home" label={tLoading("figures")} />}>
            <HomeShortcuts variant="home" />
          </Suspense>
        </div>
      </section>

      <section className={styles.section} aria-labelledby="accounts-title">
        <h2 id="accounts-title" className={`section-title ${styles.sectionTitle}`}>
          {t("accounts")}
        </h2>
        <Suspense fallback={<AccountListSkeleton variant="home" label={tLoading("list")} />}>
          <AccountList variant="home" />
        </Suspense>
      </section>

      <section className={`${styles.section} ${styles.chartCard}`} aria-labelledby="chart-title">
        <Suspense
          fallback={
            <HomeChartSkeleton
              variant="home"
              title={tChart("title")}
              titleId="chart-title"
              label={tLoading("chart")}
            />
          }
        >
          <HomeChart variant="home" titleId="chart-title" />
        </Suspense>
      </section>

      <div className={styles.lowerGrid}>
        <section className={styles.section} aria-labelledby="upcoming-title">
          <h2 id="upcoming-title" className={`section-title ${styles.sectionTitle}`}>
            {t("upcoming")}
          </h2>
          <Suspense
            fallback={<EventListSkeleton variant="home" rows={4} label={tLoading("list")} />}
          >
            <UpcomingList variant="home" />
          </Suspense>
          <div className={styles.calendarLink}>
            <PillLink href="/calendar">{t("seeCalendar")}</PillLink>
          </div>
        </section>

        <section className={styles.section} aria-labelledby="month-title">
          <Suspense
            fallback={
              <>
                <SkeletonLine size="heading" width="1/2" className={styles.sectionTitle} />
                <MonthFiguresSkeleton variant="home" label={tLoading("figures")} />
              </>
            }
          >
            <h2 id="month-title" className={`section-title ${styles.sectionTitle}`}>
              <MonthTitle />
            </h2>
            <MonthFigures variant="home" />
          </Suspense>
        </section>
      </div>
    </main>
  );
}
