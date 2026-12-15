import { ArrowsLeftRight } from "@phosphor-icons/react/ssr";
import { getTranslations } from "next-intl/server";

import { Amount } from "../../components/amount";
import { CATEGORY_COLOR_CLASS } from "../../components/category-colors";
import { Icon } from "../../components/icon";
import { SkeletonLine, SkeletonRegion } from "../../components/skeleton";
import { formatDisplayAmount } from "../../domain/money";
import { formatDayMonth } from "../../i18n/dates";
import { readMonthOverview } from "../month-figures-data";
import styles from "./home.module.css";
import { Meter } from "./meter";
import { readRequestDay } from "./request-day";

export async function UpcomingList({ variant }: { variant: "home" }) {
  const { locale, today } = await readRequestDay();
  const [t, overview] = await Promise.all([getTranslations("home"), readMonthOverview(today)]);

  if (overview.upcomingToMonthEnd.length === 0) {
    return <p className={styles.emptyText}>{t("upcomingEmpty")}</p>;
  }

  return (
    <ul className={variant === "home" ? styles.upcomingList : undefined}>
      {overview.upcomingToMonthEnd.map((row) => (
        <li key={`${row.plannedItemId}-${row.nominalDate}`} className={styles.event}>
          <time dateTime={row.date} className={styles.eventDate}>
            {formatDayMonth(row.date, locale)}
          </time>
          <span
            className={`${styles.catDot} ${CATEGORY_COLOR_CLASS[row.category?.colorKey ?? "neutral"]}`}
            aria-hidden="true"
          />
          <div className={styles.eventInfo}>
            <p className={styles.eventLabel}>{row.label}</p>
            {row.isTransfer ? (
              <p className={styles.eventDetail}>{t("transfer")}</p>
            ) : row.provision !== null ? (
              <div className={`${styles.eventDetail} ${styles.provisionDetail}`}>
                <span>
                  {t.rich("provision", {
                    remaining: formatDisplayAmount(
                      Math.abs(row.provision.remaining),
                      row.currency,
                      locale,
                    ),
                    planned: formatDisplayAmount(
                      Math.abs(row.provision.planned),
                      row.currency,
                      locale,
                    ),
                    money: (chunks) => <Amount>{chunks}</Amount>,
                  })}
                </span>
                <Meter
                  percent={row.provision.percentLeft}
                  label={t("provisionLeft", { percent: row.provision.percentLeft })}
                  className={styles.provisionMeter}
                />
                <span className={styles.provisionLeft}>
                  {t("provisionLeft", { percent: row.provision.percentLeft })}
                </span>
              </div>
            ) : row.category !== null ? (
              <p className={styles.eventDetail}>{row.category.name}</p>
            ) : null}
          </div>
          <span className={styles.eventAmount}>
            {row.isTransfer ? (
              <span className={styles.transferIcon} aria-hidden="true">
                <Icon icon={ArrowsLeftRight} size={19} />
              </span>
            ) : null}
            <Amount>
              {formatDisplayAmount(
                row.isTransfer ? Math.abs(row.amount) : row.amount,
                row.currency,
                locale,
                row.isTransfer ? "auto" : "exceptZero",
              )}
            </Amount>
          </span>
        </li>
      ))}
    </ul>
  );
}

const SKELETON_ROWS = [0, 1, 2, 3];

export function UpcomingListSkeleton({ label }: { label: string }) {
  return (
    <SkeletonRegion label={label} className={styles.upcomingList}>
      {SKELETON_ROWS.map((row) => (
        <div key={row} className={styles.event}>
          <SkeletonLine size="caption" width="3/4" />
          <span aria-hidden="true" />
          <div className={styles.eventInfo}>
            <SkeletonLine size="body" width="1/2" />
            <SkeletonLine size="caption" width="1/3" />
          </div>
          <SkeletonLine size="body" width="full" align="end" />
        </div>
      ))}
    </SkeletonRegion>
  );
}
