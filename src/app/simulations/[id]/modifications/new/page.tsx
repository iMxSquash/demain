import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { ModificationFormContent, ModificationFormPage } from "../../modification-page";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("simulations.editor.form");
  return { title: t("newMetaTitle") };
}

export default function NewModificationPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ type?: string | string[] }>;
}) {
  return (
    <ModificationFormPage>
      <NewModification params={params} searchParams={searchParams} />
    </ModificationFormPage>
  );
}

// The URL is read inside the `Suspense` of the frame, as the shared App Shell cannot hold it.
async function NewModification({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ type?: string | string[] }>;
}) {
  const [{ id }, { type }] = await Promise.all([params, searchParams]);
  return (
    <ModificationFormContent
      scenarioId={id}
      target={{ kind: "new", type: typeof type === "string" ? type : "" }}
    />
  );
}
