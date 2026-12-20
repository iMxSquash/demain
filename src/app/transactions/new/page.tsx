import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { Page } from "../../../components/page";
import { PageHeader } from "../../../components/page-header";
import { AddTransactionEntry, AddTransactionLoading } from "../add-transaction-entry";
import { SURFACE_CARD_CLASS } from "../../../components/card-class";
import { isDocumentRequest } from "../../document-request";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("transactions");
  return { title: t("newMetaTitle") };
}

/**
 * The add-transaction flow as a page: a reload, a shared link or a browser without JavaScript land
 * here, and the form still posts. From a page of the app the `@modal` slot opens it in a dialog.
 */
export default async function NewTransactionPage() {
  const [t, isDocument] = await Promise.all([getTranslations("transactions"), isDocumentRequest()]);

  return (
    <Page>
      <PageHeader title={t("addHeading")} />
      <div className={SURFACE_CARD_CLASS}>
        <Suspense
          fallback={
            <>
              <AddTransactionLoading />
              {isDocument ? (
                <noscript>
                  <AddTransactionEntry />
                </noscript>
              ) : null}
            </>
          }
        >
          <AddTransactionEntry />
        </Suspense>
      </div>
    </Page>
  );
}
