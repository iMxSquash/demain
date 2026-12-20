import { getTranslations } from "next-intl/server";

import { Meter } from "../../components/meter";
import { Amount } from "../../components/amount";
import { CategoryDot } from "../../components/category-dot";
import { formatDisplayAmount } from "../../domain/money";
import { readMonthOverview } from "../month-figures-data";
import { EventRow } from "./event-row";
import home from "./home.module.css";
import { readRequestDay } from "./request-day";
import { VARIANT_STYLES, type HomeVariant } from "./variant";
import { upcomingPreview } from "./view";

export async function UpcomingList({ variant }: { variant: HomeVariant }) {
  const styles = VARIANT_STYLES[variant];
  const { locale, today } = await readRequestDay();
  const [t, overview] = await Promise.all([getTranslations("home"), readMonthOverview(today)]);

  if (overview.upcomingToMonthEnd.length === 0) {
    return <p className={home.emptyText}>{t("upcomingEmpty")}</p>;
  }
  const { rows, more } =
    variant === "overview"
      ? upcomingPreview(overview.upcomingToMonthEnd)
      : { rows: overview.upcomingToMonthEnd, more: 0 };

  return (
    <>
      <ul className={home.eventList}>
        {rows.map((row) => (
          <EventRow
            key={`${row.plannedItemId}-${row.nominalDate}`}
            variant={variant}
            event={row}
            locale={locale}
            dot={<CategoryDot colorKey={row.category?.colorKey ?? "neutral"} />}
          >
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
          </EventRow>
        ))}
      </ul>
      {more > 0 ? <p className={styles.eventsMore}>{t("upcomingMore", { count: more })}</p> : null}
    </>
  );
}
