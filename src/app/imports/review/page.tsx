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
import { ReviewHeading, ReviewIntro } from "./review-heading";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("imports.staged");
  return { title: t("metaTitle") };
}

export default function ImportReviewPage() {
  return (
    <Page width="wide">
      <ReviewHeading>
        <ReviewIntro />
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
    <SkeletonRegion label={loading("form")} className="max-w-[960px]">
      <SkeletonFields count={2} />
    </SkeletonRegion>
  );
}

async function ReviewSection() {
  await requireSession();
  // The page reads the database: it must run per request, never at build time.
  await connection();
  const { view, assertionSnapshot, enteredPayments } = await readImportContext();

  return (
    <ImportReview
      {...view}
      assertionSnapshot={assertionSnapshot}
      enteredPayments={enteredPayments}
    />
  );
}
