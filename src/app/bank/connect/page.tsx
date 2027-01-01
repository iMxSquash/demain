import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import Link from "next/link";
import { Suspense } from "react";

import { BackLink } from "../../../components/back-link";
import { WRAPPING_LINK_CLASS } from "../../../components/button-class";
import { SURFACE_CARD_CLASS } from "../../../components/card-class";
import { LinkRow } from "../../../components/link-row";
import { Page } from "../../../components/page";
import { PageHeader } from "../../../components/page-header";
import { TwoLines } from "../../../components/two-lines";
import { SUPPORTED_BANKS } from "../../../domain/bank-registry";
import { SessionCheck } from "../../auth/session-check";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("bank.choose");
  return { title: t("metaTitle") };
}

export default async function ConnectPage() {
  const [t, locale] = await Promise.all([getTranslations("bank"), getLocale()]);
  const countries = new Intl.DisplayNames([locale], { type: "region" });

  return (
    <Page width="narrow">
      <Suspense fallback={null}>
        <SessionCheck />
      </Suspense>
      <PageHeader title={t("choose.title")} back={<BackLink href="/bank">{t("title")}</BackLink>} />
      <div className={`flex flex-col gap-5 ${SURFACE_CARD_CLASS}`}>
        <ul className="divide-y divide-divider">
          {SUPPORTED_BANKS.map(({ key, name, initials, country }) => (
            <li key={key}>
              <LinkRow href={`/bank/connect/${key}`} initials={initials}>
                <TwoLines title={name} facts={countries.of(country)} />
              </LinkRow>
            </li>
          ))}
        </ul>
        <p className="max-w-[60ch] text-text-muted">
          {t.rich("choose.others", {
            link: (chunks) => (
              // Without its padding and border, the full stop would stand apart.
              <Link href="/imports" className={`-mx-0.75 ${WRAPPING_LINK_CLASS}`}>
                {chunks}
              </Link>
            ),
          })}
        </p>
      </div>
    </Page>
  );
}
