import { getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { BalanceSkeleton, HeroBalance, HeroOutlook, OutlookSkeleton } from "../home/balance";
import { HomeShortcuts, ShortcutsSkeleton } from "../home/shortcuts";
import { TimeMark } from "../home/time-mark";
import styles from "./dashboard.module.css";

export async function BalanceCard() {
  const [t, tHome, tChart, tLoading] = await Promise.all([
    getTranslations("dashboard"),
    getTranslations("home"),
    getTranslations("monthEndChart"),
    getTranslations("loading"),
  ]);

  return (
    <section className={`${styles.card} ${styles.balanceCard}`} aria-labelledby="balance-title">
      <div className={styles.mist} aria-hidden="true" />
      <div className={styles.balanceMain}>
        <h2 id="balance-title" className="sr-only">
          {t("balance")}
        </h2>
        <TimeMark variant="overview" today={tChart("today")} monthEnd={tHome("monthEnd")} />
        <p className={styles.eyebrow}>{tHome("available")}</p>
        <Suspense fallback={<BalanceSkeleton variant="overview" label={tLoading("figures")} />}>
          <HeroBalance variant="overview" />
        </Suspense>
        <Suspense fallback={<OutlookSkeleton variant="overview" label={tLoading("figures")} />}>
          <HeroOutlook variant="overview" />
        </Suspense>
      </div>
      <div className={styles.shortcuts}>
        <Suspense fallback={<ShortcutsSkeleton variant="overview" label={tLoading("figures")} />}>
          <HomeShortcuts variant="overview" />
        </Suspense>
      </div>
    </section>
  );
}
