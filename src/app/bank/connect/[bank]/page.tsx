import { Eye, LockSimple, ShareNetwork } from "@phosphor-icons/react/ssr";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";

import { BackLink } from "../../../../components/back-link";
import { SURFACE_CARD_CLASS } from "../../../../components/card-class";
import { Icon } from "../../../../components/icon";
import { Page } from "../../../../components/page";
import { PageHeader } from "../../../../components/page-header";
import { findSupportedBank } from "../../../../domain/bank-registry";
import { requireRequest } from "../../../auth/require-request";
import { EditPageLoading } from "../../../edit-page-loading";
import { ConnectButton } from "../../connect-button";
import { readCallbackAddress } from "../../public-address";

const BLOCKS = [
  { key: "receives", icon: Eye },
  { key: "sees", icon: ShareNetwork },
  { key: "cannot", icon: LockSimple },
] as const;

interface ConsentPageProps {
  params: Promise<{ bank: string }>;
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("bank.consent");
  return { title: t("metaTitle") };
}

export default async function ConsentPage({ params }: ConsentPageProps) {
  const t = await getTranslations("bank.choose");
  const back = <BackLink href="/bank/connect">{t("title")}</BackLink>;

  return (
    <Page width="narrow">
      <Suspense fallback={<EditPageLoading back={back} fieldCount={3} />}>
        <Consent params={params} back={back} />
      </Suspense>
    </Page>
  );
}

async function Consent({ params, back }: ConsentPageProps & { back: ReactNode }) {
  await requireRequest();
  const bank = findSupportedBank((await params).bank);
  if (bank === null) notFound();
  const [t, address] = await Promise.all([getTranslations("bank.consent"), readCallbackAddress()]);

  return (
    <>
      <PageHeader title={bank.name} back={back} />
      <div className={`flex flex-col gap-5 ${SURFACE_CARD_CLASS}`}>
        {BLOCKS.map(({ key, icon }) => (
          <div key={key} className="flex items-start gap-3">
            <span className="mt-px shrink-0">
              <Icon icon={icon} />
            </span>
            <div className="flex min-w-0 flex-col gap-1">
              <h2 className="text-body font-medium">{t(`${key}.heading`)}</h2>
              <p className="max-w-[60ch] text-text-muted">
                {t(`${key}.text`, { bank: bank.name })}
              </p>
            </div>
          </div>
        ))}
        <p className="max-w-[60ch]">{t("savings")}</p>
        <ConnectButton
          bankKey={bank.key}
          bankName={bank.name}
          isLocalhost={address.kind === "localhost"}
        />
      </div>
    </>
  );
}
