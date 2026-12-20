import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { headers } from "next/headers";
import { Suspense } from "react";

import { Page } from "../../../components/page";
import { PageHeader } from "../../../components/page-header";
import { AddTransactionEntry, AddTransactionLoading } from "../add-transaction-entry";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("transactions");
  return { title: t("newMetaTitle") };
}

/**
 * The add-transaction flow as a page: a reload, a shared link or a browser without JavaScript land
 * here, and the form still posts. From a page of the app the `@modal` slot opens it in a dialog.
 */
export default async function NewTransactionPage() {
  const [t, requestHeaders] = await Promise.all([getTranslations("transactions"), headers()]);
  // Only a script replaces the fallback of a `Suspense`: without one, the form is in a `noscript`.
  const isDocument = requestHeaders.get("accept")?.includes("text/html") ?? false;

  return (
    <Page>
      <PageHeader title={t("addHeading")} />
      <div className="rounded-card bg-surface p-8 max-[761px]:rounded-card-compact max-[761px]:p-4">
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
