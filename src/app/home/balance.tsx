import { getTranslations } from "next-intl/server";
import { Fragment } from "react";

import { Amount } from "../../components/amount";
import { SkeletonBlock, SkeletonLine, SkeletonRegion } from "../../components/skeleton";
import { formatDisplayAmount, splitAmount } from "../../domain/money";
import { monthOf } from "../../domain/synthesis";
import {
  capitalizeFirst,
  formatDayMonth,
  formatFullCalendarDate,
  formatMonthName,
} from "../../i18n/dates";
import { readHomeFigures } from "../home-figures-data";
import home from "./home.module.css";
import { readRequestDay } from "./request-day";
import { UnconvertedNote } from "./unconverted-note";
import { VARIANT_STYLES, type HomeVariant } from "./variant";
import { isLongAmount } from "./view";

export async function HeroDate() {
  const { locale, today } = await readRequestDay();

  return (
    <time dateTime={today}>{capitalizeFirst(formatFullCalendarDate(today, locale), locale)}</time>
  );
}

export function HeroDateSkeleton({ label }: { label: string }) {
  return (
    <SkeletonRegion label={label}>
      <SkeletonLine size="body" className={home.dateSkeleton} />
    </SkeletonRegion>
  );
}

export async function HeroBalance({ variant }: { variant: HomeVariant }) {
  const styles = VARIANT_STYLES[variant];
  const { locale, today } = await readRequestDay();
  const figures = await readHomeFigures(today);
  const parts = splitAmount(figures.availableToday, figures.referenceCurrency, locale);

  const isLong = isLongAmount(parts.map((part) => part.text).join(""));

  return (
    <p className={isLong ? `${styles.balance} ${styles.balanceLong}` : styles.balance}>
      <Amount>
        {parts.map((part, index) =>
          part.isMinor ? (
            <span key={index} className={home.minor}>
              {part.text}
            </span>
          ) : (
            <Fragment key={index}>{part.text}</Fragment>
          ),
        )}
      </Amount>
    </p>
  );
}

export function BalanceSkeleton({ variant, label }: { variant: HomeVariant; label: string }) {
  const styles = VARIANT_STYLES[variant];
  return (
    <SkeletonRegion label={label}>
      <SkeletonBlock className={`rounded-control ${styles.balanceSkeleton}`} />
    </SkeletonRegion>
  );
}

export async function HeroOutlook({ variant }: { variant: HomeVariant }) {
  const styles = VARIANT_STYLES[variant];
  const { locale, today } = await readRequestDay();
  const [t, figures] = await Promise.all([getTranslations("home"), readHomeFigures(today)]);

  return (
    <>
      <p className={styles.monthOutlook}>
        {t.rich("outlook", {
          month: formatMonthName(monthOf(today), locale),
          amount: formatDisplayAmount(figures.plannedMonthEnd, figures.referenceCurrency, locale),
          dim: (chunks) => <span className={home.dim}>{chunks}</span>,
          money: (chunks) => <Amount>{chunks}</Amount>,
        })}
      </p>
      {figures.lowestCheckingPoint !== null ? (
        <p className={styles.lowpoint}>
          {t.rich("lowest", {
            amount: formatDisplayAmount(
              figures.lowestCheckingPoint.amount,
              figures.referenceCurrency,
              locale,
            ),
            date: formatDayMonth(figures.lowestCheckingPoint.date, locale),
            money: (chunks) => <Amount>{chunks}</Amount>,
            when: (chunks) => <span className={home.nowrap}>{chunks}</span>,
          })}
        </p>
      ) : null}
      <UnconvertedNote
        currencies={figures.unconvertedCurrencies}
        message={(currencies) => t("totalsUnconverted", { currencies })}
      />
    </>
  );
}

export function OutlookSkeleton({ variant, label }: { variant: HomeVariant; label: string }) {
  const styles = VARIANT_STYLES[variant];
  return (
    <SkeletonRegion label={label} className={styles.outlookSkeleton}>
      <SkeletonLine size="heading" width="3/4" />
      <SkeletonLine size="body" width="1/2" />
    </SkeletonRegion>
  );
}
