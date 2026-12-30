import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { connection } from "next/server";
import { Suspense } from "react";

import { Page } from "../../../components/page";
import { SkeletonFields, SkeletonRegion } from "../../../components/skeleton";
import { requireSession } from "../../auth/session";
import { readImportContext } from "../import-context";
import { ImportReview } from "../import-review";
import { QueueProgress } from "../queue-progress";
import { ReviewHeading } from "../review-heading";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("imports.staged");
  return { title: t("metaTitle") };
}

export default function ImportReviewPage() {
  const t = useTranslations("imports.staged");

  return (
    <Page>
      <ReviewHeading title={t("title")} back={t("backToImport")}>
        <Suspense fallback={null}>
          <ProgressSection />
        </Suspense>
      </ReviewHeading>
      <Suspense fallback={<ReviewLoading />}>
        <ReviewSection />
      </Suspense>
    </Page>
  );
}

function ReviewLoading() {
  const loading = useTranslations("loading");

  return (
    <SkeletonRegion label={loading("form")}>
      <SkeletonFields count={2} />
    </SkeletonRegion>
  );
}

async function ProgressSection() {
  await requireSession();
  await connection();
  const { view } = await readImportContext();
  return <QueueProgress accounts={view.accounts} />;
}

async function ReviewSection() {
  await requireSession();
  // The page reads the database: it must run per request, never at build time.
  await connection();
  const { view, ledger } = await readImportContext();

  return <ImportReview {...view} {...ledger} />;
}
