import type { Metadata } from "next";
import { getLocale, getTimeZone, getTranslations } from "next-intl/server";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { cache, Suspense } from "react";
import {
  Archive,
  ArrowsDownUp,
  Bank,
  CurrencyEur,
  Funnel,
  Info,
  Receipt,
  Scales,
  ShieldCheck,
  Tag,
  TrayArrowDown,
} from "@phosphor-icons/react/ssr";

import { APP_VERSION } from "../../app-version";
import { Button } from "../../components/button";
import { CountBadge } from "../../components/data-display";
import { LinkRow } from "../../components/link-row";
import { Page } from "../../components/page";
import { PageHeader } from "../../components/page-header";
import { CARD_INTRO_CLASS, PageSection } from "../../components/page-section";
import { formatDateTime, todayIn } from "../../i18n/dates";
import { listLocales } from "../../i18n/message-files";
import { getDefaultPaymentMode } from "../../ledger/default-payment-mode";
import { parseEnv } from "../../storage/env";
import { withDatabase } from "../../storage/with-database";
import { requireRequest } from "../auth/require-request";
import { requireSession } from "../auth/session";
import { tagDataRead } from "../data-cache";
import { logoutAction } from "../login/actions";
import { readDueCount } from "../planned/due-count";
import { TO_PAY_ROUTE } from "../planned/routes";
import { LocaleSwitcher } from "../locale/locale-switcher";
import { THEME_COOKIE, themeAttribute } from "../theme/theme-preference";
import { ThemeSwitcher } from "../theme/theme-switcher";
import { describeLastUpdate, readUpdater, readUpdateStatus } from "../updates/update-status";
import { DefaultPaymentModeForm } from "./default-payment-mode-form";
import { DeleteAllData } from "./delete-all-data";
import { FormLoading } from "../form-loading";
import { UpdatesPanel } from "./updates-panel";

const MORE_LINKS = [
  { href: "/imports", key: "imports", icon: TrayArrowDown },
  { href: "/bank", key: "bank", icon: Bank },
  { href: "/transactions", key: "transactions", icon: ArrowsDownUp },
  { href: TO_PAY_ROUTE, key: "toPay", icon: Receipt },
  { href: "/balances", key: "balances", icon: Scales },
  { href: "/categories", key: "categories", icon: Tag },
  { href: "/rules", key: "rules", icon: Funnel },
  { href: "/currencies", key: "currencies", icon: CurrencyEur },
  { href: "/backup", key: "backup", icon: Archive },
  { href: "/security", key: "security", icon: ShieldCheck },
  { href: "/about", key: "about", icon: Info },
] as const;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("settings");
  return { title: t("metaTitle") };
}

// One read for the whole request: the session check and the section below share it.
const readStoredPaymentMode = cache(async () => {
  // Inside a `Suspense`, so the page itself joins the prefetched App Shell (ADR-023).
  await requireSession();
  // The page reads the database: it must run per request, never at build time.
  await connection();
  return readDefaultPaymentModeFromDatabase();
});

async function readDefaultPaymentModeFromDatabase() {
  "use cache";
  tagDataRead();
  return withDatabase(getDefaultPaymentMode);
}

// Sends an anonymous visitor the proxy let through to the login page while the page itself awaits
// nothing (ADR-023). The read is shared with the payment mode section, so it costs no second query.
async function SessionCheck() {
  await readStoredPaymentMode();
  return null;
}

async function Theme() {
  const stored = themeAttribute((await cookies()).get(THEME_COOKIE)?.value) ?? "system";

  return <ThemeSwitcher stored={stored} />;
}

async function Language() {
  const current = await getLocale();
  const names = new Intl.DisplayNames([current], { type: "language" });
  const locales = listLocales().map((locale) => ({ locale, name: names.of(locale) ?? locale }));

  return <LocaleSwitcher stored={current} locales={locales} />;
}

async function DefaultPaymentMode() {
  const stored = await readStoredPaymentMode();

  return <DefaultPaymentModeForm stored={stored} />;
}

async function Updates() {
  const [locale, timeZone] = await Promise.all([getLocale(), getTimeZone(), requireRequest()]);
  const status = readUpdateStatus();
  const updater = readUpdater();
  const lastUpdate = describeLastUpdate(updater, {
    installed: APP_VERSION,
    offered: status.update?.version ?? null,
    now: new Date(),
  });
  const lastCheck =
    status.checkedAt === null
      ? null
      : {
          iso: status.checkedAt.toISOString(),
          label: formatDateTime(status.checkedAt, timeZone, locale),
        };

  return (
    <UpdatesPanel
      install={parseEnv(process.env).DEMAIN_INSTALL}
      version={APP_VERSION}
      isDaily={status.isDaily}
      lastCheck={lastCheck}
      outcome={status.outcome}
      update={status.update}
      updater={updater}
      lastUpdate={lastUpdate}
    />
  );
}

// The count of the To pay row (DESIGN section 18).
async function ToPayCount() {
  const [t, timeZone] = await Promise.all([
    getTranslations("navigation"),
    getTimeZone(),
    readStoredPaymentMode(),
  ]);
  const count = await readDueCount(todayIn(timeZone, new Date()));

  return (
    <>
      <CountBadge decorative count={count} className="ml-auto" />
      <span className="sr-only">, {t("dueCount", { count })}</span>
    </>
  );
}

export default async function SettingsPage() {
  const [t, tAuth] = await Promise.all([getTranslations("settings"), getTranslations("auth")]);

  return (
    <Page width="narrow">
      <Suspense fallback={null}>
        <SessionCheck />
      </Suspense>
      <PageHeader title={t("title")} />
      <PageSection id="appearance-heading" heading={t("appearance")} card>
        <Theme />
      </PageSection>
      <PageSection id="language-heading" heading={t("language")} card>
        <Language />
      </PageSection>
      <PageSection id="payment-mode-heading" heading={t("defaultPaymentMode")} card>
        <Suspense fallback={<FormLoading count={1} />}>
          <DefaultPaymentMode />
        </Suspense>
      </PageSection>
      <PageSection id="updates-heading" heading={t("updates.heading")} card>
        <Suspense fallback={<FormLoading count={1} />}>
          <Updates />
        </Suspense>
      </PageSection>
      <PageSection id="more-heading" heading={t("more")} card>
        <nav aria-label={t("moreLabel")}>
          <ul className="divide-y divide-divider">
            {MORE_LINKS.map(({ href, key, icon }) => (
              <li key={href}>
                <LinkRow href={href} icon={icon}>
                  {t(`links.${key}`)}
                  {key === "toPay" ? (
                    <Suspense fallback={null}>
                      <ToPayCount />
                    </Suspense>
                  ) : null}
                </LinkRow>
              </li>
            ))}
          </ul>
        </nav>
      </PageSection>
      <PageSection id="danger-heading" heading={t("danger.heading")} card>
        <p className={CARD_INTRO_CLASS}>{t("danger.intro")}</p>
        <DeleteAllData />
      </PageSection>
      {/* Interim place of sign out, reachable on every width, until the owner decides one. */}
      <form action={logoutAction}>
        <Button type="submit" variant="secondary">
          {tAuth("signOut")}
        </Button>
      </form>
    </Page>
  );
}
