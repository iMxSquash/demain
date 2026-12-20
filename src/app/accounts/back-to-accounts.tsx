import { useTranslations } from "next-intl";

import { BackLink } from "../../components/back-link";

/** The way back from the pages of one account. */
export function BackToAccounts() {
  const t = useTranslations("accounts");

  return <BackLink href="/accounts">{t("backToAccounts")}</BackLink>;
}
