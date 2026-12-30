import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { connection } from "next/server";
import { Suspense } from "react";

import { Page } from "../../../components/page";
import { INTRO_CLASS } from "../../../components/page-header";
import { AddAccount } from "../../accounts/add-account";
import { requireSession } from "../../auth/session";
import { FormLoading } from "../../form-loading";
import { FileSorting } from "../file-sorting";
import { readImportContext } from "../import-context";
import { ReviewHeading } from "../review-heading";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("imports.sort");
  return { title: t("metaTitle") };
}

export default function ImportSortPage() {
  const t = useTranslations("imports.sort");
  const staged = useTranslations("imports.staged");

  return (
    <Page>
      <ReviewHeading title={t("title")} back={staged("backToImport")}>
        <p className={INTRO_CLASS}>{t("intro")}</p>
      </ReviewHeading>
      <Suspense fallback={<FormLoading count={2} />}>
        <SortSection />
      </Suspense>
    </Page>
  );
}

async function SortSection() {
  await requireSession();
  // The page reads the database: it must run per request, never at build time.
  await connection();
  const { view, ledger } = await readImportContext();

  return (
    <FileSorting
      accounts={view.accounts}
      {...ledger}
      addAccount={<AddAccount variant="secondary" />}
    />
  );
}
