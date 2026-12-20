import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";

import { BackLink } from "../../../../components/back-link";
import { SURFACE_CARD_CLASS } from "../../../../components/card-class";
import { Page } from "../../../../components/page";
import { PageHeader, PageHeaderSkeleton } from "../../../../components/page-header";
import { SkeletonFields, SkeletonRegion } from "../../../../components/skeleton";
import { CategoryNotFoundError, getCategory } from "../../../../ledger/categories";
import { withDatabase } from "../../../../storage/with-database";
import { updateCategoryAction } from "../../actions";
import { CategoryForm } from "../../category-form";
import { requireSession } from "../../../auth/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("categories");
  return { title: t("renameMetaTitle") };
}

// The back link shows at once; the title holds the name of the category, so it waits for the
// database with the form.
export default function RenameCategoryPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Page width="narrow">
      <Suspense fallback={<RenameCategoryLoading />}>
        <RenameCategory params={params} />
      </Suspense>
    </Page>
  );
}

function BackToCategories() {
  const t = useTranslations("categories");

  return <BackLink href="/categories">{t("backToCategories")}</BackLink>;
}

function RenameCategoryLoading() {
  const loading = useTranslations("loading");

  return (
    <>
      <PageHeaderSkeleton back={<BackToCategories />} />
      <div className={`skeleton-card ${SURFACE_CARD_CLASS}`}>
        <SkeletonRegion label={loading("form")}>
          <SkeletonFields count={3} />
        </SkeletonRegion>
      </div>
    </>
  );
}

async function RenameCategory({ params }: { params: Promise<{ id: string }> }) {
  await requireSession();
  // The id comes from the URL, which the shared App Shell cannot hold: it is read here.
  const { id: rawId } = await params;
  const id = Number(rawId);
  if (!Number.isSafeInteger(id)) notFound();
  // The page reads the database: it must run per request, never at build time.
  await connection();
  const [t, common] = await Promise.all([getTranslations("categories"), getTranslations("common")]);

  let category;
  try {
    category = withDatabase((db) => getCategory(db, id));
  } catch (error) {
    if (error instanceof CategoryNotFoundError) notFound();
    throw error;
  }
  // An archived category cannot be edited any more: it only keeps the history.
  if (category.archived) notFound();

  return (
    <>
      <PageHeader title={t("renameTitle", { name: category.name })} back={<BackToCategories />} />
      <div className={SURFACE_CARD_CLASS}>
        <CategoryForm
          action={updateCategoryAction.bind(null, category.id)}
          initialName={category.name}
          initialIcon={category.icon}
          initialColor={category.color}
          submitLabel={common("saveChanges")}
        />
      </div>
    </>
  );
}
