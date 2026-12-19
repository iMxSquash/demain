import { getTranslations } from "next-intl/server";
import Link from "next/link";

import { buttonClass } from "../components/button-class";
import { SystemPage } from "./system-page";

export default async function NotFoundPage() {
  const [t, common] = await Promise.all([getTranslations("errors"), getTranslations("common")]);

  return (
    <SystemPage
      kind={<span className="text-text-muted">{t("notFoundKind")}</span>}
      title={t("notFoundTitle")}
      body={t("notFoundBody")}
    >
      <Link href="/" className={buttonClass("secondary")}>
        {common("backToHome")}
      </Link>
    </SystemPage>
  );
}
