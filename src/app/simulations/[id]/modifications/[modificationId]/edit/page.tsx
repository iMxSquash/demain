import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { ModificationFormContent, ModificationFormPage } from "../../../modification-page";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("simulations.editor.form");
  return { title: t("editMetaTitle") };
}

type Params = Promise<{ id: string; modificationId: string }>;

export default function EditModificationPage({ params }: { params: Params }) {
  return (
    <ModificationFormPage>
      <EditModification params={params} />
    </ModificationFormPage>
  );
}

// The URL is read inside the `Suspense` of the frame, as the shared App Shell cannot hold it.
async function EditModification({ params }: { params: Params }) {
  const { id, modificationId } = await params;
  return (
    <ModificationFormContent
      scenarioId={id}
      target={{ kind: "edit", modificationId: Number(modificationId) }}
    />
  );
}
