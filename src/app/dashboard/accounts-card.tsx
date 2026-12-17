import { getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { AccountList, AccountListSkeleton } from "../home/account-list";
import { CardHeading } from "./card-heading";
import styles from "./dashboard.module.css";

export async function AccountsCard() {
  const [t, tHome, tLoading] = await Promise.all([
    getTranslations("dashboard"),
    getTranslations("home"),
    getTranslations("loading"),
  ]);

  return (
    <section className={`${styles.card} ${styles.accountsCard}`} aria-labelledby="accounts-title">
      <CardHeading titleId="accounts-title" link={{ href: "/accounts", label: t("seeAccounts") }}>
        {tHome("accounts")}
      </CardHeading>
      <Suspense fallback={<AccountListSkeleton variant="overview" label={tLoading("list")} />}>
        <AccountList variant="overview" />
      </Suspense>
    </section>
  );
}
