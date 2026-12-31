import { UploadSimple } from "@phosphor-icons/react/ssr";
import { useTranslations } from "next-intl";
import Link from "next/link";

import { buttonClass } from "../../components/button-class";
import { SURFACE_CARD_CLASS } from "../../components/card-class";
import { EmptyState } from "../../components/data-display";

/** The review or the sorting without files: the page was reloaded, or opened from its address. */
export function NothingToReview() {
  const t = useTranslations("imports.staged");

  return (
    <div className={SURFACE_CARD_CLASS}>
      <EmptyState
        icon={UploadSimple}
        action={
          <Link href="/imports" className={buttonClass("secondary")}>
            {t("backToImport")}
          </Link>
        }
      >
        {t("nothingToReview")}
      </EmptyState>
    </div>
  );
}
