import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

import { SURFACE_CARD_CLASS } from "../components/card-class";
import { PageHeaderSkeleton } from "../components/page-header";
import { SkeletonFields, SkeletonRegion } from "../components/skeleton";

/** An edit page while its title and its form wait for the database. */
export function EditPageLoading({ back, fieldCount }: { back: ReactNode; fieldCount: number }) {
  const t = useTranslations("loading");

  return (
    <>
      <PageHeaderSkeleton back={back} />
      <div className={`skeleton-card ${SURFACE_CARD_CLASS}`}>
        <SkeletonRegion label={t("form")}>
          <SkeletonFields count={fieldCount} />
        </SkeletonRegion>
      </div>
    </>
  );
}
