import { getTranslations } from "next-intl/server";

import { Amount } from "../../components/amount";
import { Meter } from "../../components/meter";
import { PillLink } from "../../components/pill-link";
import { SkeletonBlock, SkeletonLine, SkeletonRegion } from "../../components/skeleton";
import { formatDisplayAmount } from "../../domain/money";
import type { SavingsFill } from "../../domain/month-figures";
import { readHomeFigures } from "../home-figures-data";
import { readMonthOverview } from "../month-figures-data";
import home from "./home.module.css";
import { readRequestDay } from "./request-day";
import { VARIANT_STYLES, type HomeVariant } from "./variant";
import { accountRows, type AccountDetail } from "./view";

type HomeTranslator = Awaited<ReturnType<typeof getTranslations<"home">>>;

export function formatAccountDetail(
  detail: AccountDetail,
  currency: string,
  locale: string,
  t: HomeTranslator,
) {
  switch (detail.kind) {
    case "monthEnd":
      return t.rich("accountMonthEnd", {
        amount: formatDisplayAmount(detail.amount, currency, locale),
        money: (chunks) => <Amount>{chunks}</Amount>,
      });
    case "ceiling":
      return t.rich("accountCeiling", {
        amount: formatDisplayAmount(detail.ceiling, currency, locale),
        percent: detail.percent,
        money: (chunks) => <Amount>{chunks}</Amount>,
      });
    case "full":
      return detail.target !== null
        ? t("accountOverflows", { target: detail.target })
        : t("accountFull");
    case "noCeiling":
      return t("accountNoCeiling");
  }
}

/** The fill of a deposit ceiling, said in words by its name. */
export function FillMeter({
  fill,
  t,
  className,
}: {
  fill: SavingsFill;
  t: HomeTranslator;
  className?: string;
}) {
  return (
    <Meter
      percent={fill.percent}
      label={fill.isFull ? t("accountFull") : t("meterCeiling", { percent: fill.percent })}
      className={className}
    />
  );
}

export async function AccountList({ variant }: { variant: HomeVariant }) {
  const styles = VARIANT_STYLES[variant];
  const { locale, today } = await readRequestDay();
  const [t, tAccounts, figures, overview] = await Promise.all([
    getTranslations("home"),
    getTranslations("accounts"),
    readHomeFigures(today),
    readMonthOverview(today),
  ]);
  const rows = accountRows(figures.accounts, overview.savingsFill);

  if (rows.length === 0) {
    return (
      <div className={home.emptyBlock}>
        <p className={home.emptyText}>{t("noAccount")}</p>
        <PillLink href="/accounts">{tAccounts("emptyAction")}</PillLink>
      </div>
    );
  }

  return (
    <ul className={styles.accountList}>
      {rows.map(({ account, detail, fill }) => (
        <li key={account.id} className={styles.account}>
          <div className={styles.accountInfo}>
            <p className={styles.accountName}>{account.name}</p>
            <p className={home.accountDetail}>
              {formatAccountDetail(detail, account.currency, locale, t)}
            </p>
          </div>
          {fill !== null ? (
            <div className={styles.meterWrap}>
              <FillMeter fill={fill} t={t} className={styles.accountMeter} />
              {/* Overview already says it in the detail, right above. */}
              {variant === "home" && fill.isFull ? (
                <span className={home.meterWord}>{t("accountFull")}</span>
              ) : null}
            </div>
          ) : null}
          <p className={styles.accountAmount}>
            <Amount>{formatDisplayAmount(account.balanceToday, account.currency, locale)}</Amount>
          </p>
        </li>
      ))}
    </ul>
  );
}

const SKELETON_ROWS = [0, 1, 2];

export function AccountListSkeleton({ variant, label }: { variant: HomeVariant; label: string }) {
  const styles = VARIANT_STYLES[variant];
  return (
    <SkeletonRegion label={label} className={styles.accountList}>
      {SKELETON_ROWS.map((row) => (
        <div key={row} className={styles.account}>
          <div className={styles.accountInfo}>
            <SkeletonLine size="body" width="1/2" />
            <SkeletonLine size="caption" width="3/4" />
          </div>
          <SkeletonBlock
            className={`rounded-control ${styles.accountAmount} ${styles.accountAmountSkeleton}`}
          />
        </div>
      ))}
    </SkeletonRegion>
  );
}
