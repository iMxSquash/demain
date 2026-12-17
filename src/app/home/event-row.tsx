import { ArrowsLeftRight } from "@phosphor-icons/react/ssr";
import type { ReactNode } from "react";

import { Amount } from "../../components/amount";
import { Icon } from "../../components/icon";
import { SkeletonLine, SkeletonRegion } from "../../components/skeleton";
import { formatDisplayAmount } from "../../domain/money";
import { formatDayMonth } from "../../i18n/dates";
import home from "./home.module.css";
import { VARIANT_STYLES, type HomeVariant } from "./variant";

/** A dated line of Upcoming or Recent transactions. A transfer shows its arrows and no sign. */
export function EventRow({
  variant,
  event,
  locale,
  dot,
  children,
}: {
  variant: HomeVariant;
  event: { date: string; label: string; amount: number; currency: string; isTransfer: boolean };
  locale: string;
  dot: ReactNode;
  /** The detail under the label. */
  children: ReactNode;
}) {
  const styles = VARIANT_STYLES[variant];

  return (
    <li className={styles.event}>
      <time dateTime={event.date} className={styles.eventDate}>
        {formatDayMonth(event.date, locale)}
      </time>
      {dot}
      <div className={styles.eventInfo}>
        <p className={styles.eventLabel}>{event.label}</p>
        {children}
      </div>
      <span className={styles.eventAmount}>
        {event.isTransfer ? (
          <span className={home.transferIcon} aria-hidden="true">
            <Icon icon={ArrowsLeftRight} size={19} />
          </span>
        ) : null}
        <Amount>
          {formatDisplayAmount(
            event.isTransfer ? Math.abs(event.amount) : event.amount,
            event.currency,
            locale,
            event.isTransfer ? "auto" : "exceptZero",
          )}
        </Amount>
      </span>
    </li>
  );
}

export function EventListSkeleton({
  variant,
  rows,
  label,
}: {
  variant: HomeVariant;
  rows: number;
  label: string;
}) {
  const styles = VARIANT_STYLES[variant];

  return (
    <SkeletonRegion label={label} className={styles.eventList}>
      {Array.from({ length: rows }, (_, row) => (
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
