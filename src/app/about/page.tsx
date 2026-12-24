import { Archive, Export } from "@phosphor-icons/react/ssr";
import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import Link from "next/link";
import { connection } from "next/server";
import { cache, Suspense } from "react";

import { APP_LICENCE, APP_VERSION } from "../../app-version";
import { BackLink } from "../../components/back-link";
import { WRAPPING_LINK_CLASS } from "../../components/button-class";
import { Pill } from "../../components/data-display";
import { LinkRow } from "../../components/link-row";
import { Page } from "../../components/page";
import { PageHeader } from "../../components/page-header";
import { CARD_INTRO_CLASS, PageSection } from "../../components/page-section";
import { placeholders, SkeletonLine, SkeletonRegion } from "../../components/skeleton";
import { listOutboundCalls } from "../../ledger/outbound-calls";
import { parseEnv } from "../../storage/env";
import { withDatabase } from "../../storage/with-database";
import { requireSession } from "../auth/session";
import { tagDataRead } from "../data-cache";
import { listCookies } from "./cookies";

const ROWS_CLASS = "divide-y divide-divider";
const ROW_CLASS = "py-4 first:pt-0 last:pb-0";
const PARAGRAPH_CLASS = "max-w-[60ch]";
const DATA_ITEMS = [
  "accounts",
  "plans",
  "imports",
  "settings",
  "password",
  "twoFactor",
  "sessions",
] as const;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("about");
  return { title: t("metaTitle") };
}

// One check for the whole request. Always inside a `Suspense`, so the page joins the prefetched
// App Shell (ADR-023); what reads the environment or the database after it never runs at build time.
const readSessionOnce = cache(async () => {
  await requireSession();
  await connection();
});

async function readOutboundCalls() {
  "use cache";
  tagDataRead();
  return withDatabase(listOutboundCalls);
}

// Sends an anonymous visitor the proxy let through to the login page while the page awaits nothing.
async function SessionCheck() {
  await readSessionOnce();
  return null;
}

async function SourceLinks() {
  const t = await getTranslations("about");
  await readSessionOnce();
  const sourceUrl = parseEnv(process.env).DEMAIN_SOURCE_URL;
  const links = [
    { key: "source", href: sourceUrl },
    { key: "licenceText", href: `${sourceUrl}/blob/HEAD/LICENSE` },
    { key: "thirdParty", href: `${sourceUrl}/blob/HEAD/THIRD_PARTY_NOTICES` },
  ] as const;

  return (
    <ul className="flex flex-col items-start">
      {links.map(({ key, href }) => (
        <li key={key}>
          <a href={href} rel="noreferrer" className={WRAPPING_LINK_CLASS}>
            {t(`links.${key}`)}
          </a>
        </li>
      ))}
    </ul>
  );
}

// Three rows of 44 px, the height of the three links.
function SourceLinksLoading() {
  const loading = useTranslations("loading");

  return (
    <SkeletonRegion label={loading("list")}>
      {placeholders(3).map((row) => (
        <div key={row} className="flex h-11 items-center">
          <SkeletonLine width="1/3" />
        </div>
      ))}
    </SkeletonRegion>
  );
}

async function OutboundCalls() {
  const t = await getTranslations("about.outbound");
  await readSessionOnce();
  const calls = await readOutboundCalls();

  return (
    <ul className={ROWS_CLASS}>
      {calls.map(({ key, isEnabled }) => (
        <li key={key} className={`flex flex-col gap-1 ${ROW_CLASS}`}>
          <div className="flex items-center justify-between gap-4">
            <span>{t(`calls.${key}.label`)}</span>
            <Pill tone={isEnabled ? "neutral" : "muted"}>{t(isEnabled ? "on" : "off")}</Pill>
          </div>
          <p className={`${PARAGRAPH_CLASS} text-text-muted`}>{t(`calls.${key}.description`)}</p>
        </li>
      ))}
    </ul>
  );
}

function OutboundCallsLoading() {
  const loading = useTranslations("loading");

  return (
    <SkeletonRegion label={loading("list")} className="flex flex-col gap-1">
      <SkeletonLine width="1/2" />
      <SkeletonLine />
      <SkeletonLine width="3/4" />
    </SkeletonRegion>
  );
}

export default async function AboutPage() {
  const [t, locale] = await Promise.all([getTranslations("about"), getLocale()]);

  return (
    <Page width="narrow">
      <Suspense fallback={null}>
        <SessionCheck />
      </Suspense>
      <PageHeader title={t("title")} back={<BackLink href="/settings">{t("back")}</BackLink>} />

      <PageSection id="about-heading" heading={t("heading")} card>
        <dl className={ROWS_CLASS}>
          {[
            [t("version"), APP_VERSION],
            [t("licence"), APP_LICENCE],
          ].map(([term, value]) => (
            <div key={term} className={`flex justify-between gap-4 ${ROW_CLASS}`}>
              <dt className="text-text-muted">{term}</dt>
              <dd className="text-right wrap-anywhere">{value}</dd>
            </div>
          ))}
        </dl>
        <p className={PARAGRAPH_CLASS}>{t("warranty")}</p>
        <Suspense fallback={<SourceLinksLoading />}>
          <SourceLinks />
        </Suspense>
      </PageSection>

      <PageSection id="data-heading" heading={t("data.heading")} card>
        <p className={PARAGRAPH_CLASS}>{t("data.where")}</p>
        <ul className={`flex list-disc flex-col gap-2 pl-5 ${PARAGRAPH_CLASS}`}>
          {DATA_ITEMS.map((item) => (
            <li key={item}>{t(`data.items.${item}`)}</li>
          ))}
        </ul>
        <p className={PARAGRAPH_CLASS}>
          {t("data.copies")} {t("data.author")}
        </p>
      </PageSection>

      <PageSection id="cookies-heading" heading={t("cookies.heading")} card>
        <p className={CARD_INTRO_CLASS}>{t("cookies.intro")}</p>
        <ul className={ROWS_CLASS}>
          {listCookies(locale).map((cookie) => (
            <li key={cookie.key} className={`flex flex-col gap-1 ${ROW_CLASS}`}>
              <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                <span>{t(`cookies.items.${cookie.key}.label`)}</span>
                <code className="ml-auto text-caption wrap-anywhere text-text-muted">
                  {cookie.name}
                </code>
              </div>
              <p className={`${PARAGRAPH_CLASS} text-text-muted`}>
                {t(`cookies.items.${cookie.key}.purpose`)}
              </p>
              <p className={`${PARAGRAPH_CLASS} text-caption text-text-muted`}>
                {cookie.key === "session"
                  ? t("cookies.sessionDuration", cookie.durations)
                  : cookie.durations.lifetime}
              </p>
            </li>
          ))}
        </ul>
      </PageSection>

      <PageSection id="outbound-heading" heading={t("outbound.heading")} card>
        <p className={CARD_INTRO_CLASS}>{t("outbound.intro")}</p>
        <Suspense fallback={<OutboundCallsLoading />}>
          <OutboundCalls />
        </Suspense>
        <Link href="/currencies" className={`self-start ${WRAPPING_LINK_CLASS}`}>
          {t("outbound.currencies")}
        </Link>
      </PageSection>

      <PageSection id="controls-heading" heading={t("controls.heading")} card>
        <p className={CARD_INTRO_CLASS}>{t("controls.intro")}</p>
        <nav aria-label={t("controls.navLabel")}>
          <ul className={ROWS_CLASS}>
            <li>
              <LinkRow href="/backup#json-heading" icon={Export}>
                {t("controls.export")}
              </LinkRow>
            </li>
            <li>
              <LinkRow href="/backup" icon={Archive}>
                {t("controls.backup")}
              </LinkRow>
            </li>
          </ul>
        </nav>
      </PageSection>
    </Page>
  );
}
