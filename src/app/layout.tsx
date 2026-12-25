import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { cookies } from "next/headers";
import localFont from "next/font/local";
import type { ReactNode } from "react";

import { AmountsProvider } from "../components/amount";
import { AMOUNTS_COOKIE, areAmountsHidden } from "./amounts/amounts-preference";
import { readSession } from "./auth/session";
import { CONTENT_ID } from "./content-focus";
import { readFlash } from "./feedback/flash";
import { ToastProvider, type Notice } from "./feedback/toast-provider";
import { MotionProvider } from "./motion-provider";
import { AppShell } from "./navigation/app-shell";
import { THEME_COOKIE, themeAttribute } from "./theme/theme-preference";
import { getTranslator } from "./translator";
import { scheduleDailyUpdateCheck } from "./updates/daily-check";
import { readUpdateStatus } from "./updates/update-status";

import "./globals.css";

// A direct visit renders per request: the scripts need the nonce of the request (src/proxy.ts), and
// this layout reads the session for the navigation and the cookies for `lang` and `data-theme`
// (ADR-014). This opt-out covers only that page load. Client navigations into each page are still
// validated, so a page that awaits uncached work outside a `Suspense` is reported (ADR-023).
export const instant = false;

// Self-hosted, never fetched from a CDN. The WOFF2 is a subset built by scripts/fonts/build-outfit.py
// that maps U+202F (the French thousands separator) to the no-break space U+00A0 glyph
// (DESIGN.md section 22). next/font preloads it and adds a size-adjusted Arial fallback by default.
const outfit = localFont({
  src: "./fonts/Outfit-Variable.woff2",
  weight: "300 500",
  variable: "--font-outfit",
});

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("home");
  return { title: "Demain", description: t("metaDescription") };
}

async function readNotice(): Promise<Notice | null> {
  const flash = await readFlash();
  if (flash === null) return null;
  const translate = await getTranslator();
  return { id: flash.id, kind: flash.kind, message: translate(flash.ref) };
}

export default async function RootLayout({
  children,
  modal,
}: {
  children: ReactNode;
  /** The `@modal` slot: the add-transaction flow over the current page, or nothing. */
  modal: ReactNode;
}) {
  const [locale, session, tCommon, notice, cookieStore] = await Promise.all([
    getLocale(),
    readSession(),
    getTranslations("common"),
    readNotice(),
    cookies(),
  ]);
  const isSignedIn = session !== null && !session.mfaPending;
  if (isSignedIn) scheduleDailyUpdateCheck(new Date());
  const amountsHidden = areAmountsHidden(cookieStore.get(AMOUNTS_COOKIE)?.value);
  // Focus target of the skip link; each page renders its own <main>.
  const content = (
    <div id={CONTENT_ID} tabIndex={-1}>
      {children}
    </div>
  );

  return (
    <html
      lang={locale}
      className={outfit.variable}
      data-theme={themeAttribute(cookieStore.get(THEME_COOKIE)?.value)}
    >
      <body>
        <NextIntlClientProvider>
          <MotionProvider>
            <AmountsProvider hidden={amountsHidden}>
              <ToastProvider notice={notice}>
                <a
                  href={`#${CONTENT_ID}`}
                  className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-30 focus:glass focus:rounded-pill focus:px-4 focus:py-3 focus:text-text"
                >
                  {tCommon("skipToContent")}
                </a>
                {isSignedIn ? (
                  <>
                    <AppShell
                      amountsHidden={amountsHidden}
                      hasUpdate={readUpdateStatus().update !== null}
                    >
                      {content}
                    </AppShell>
                    {modal}
                  </>
                ) : (
                  content
                )}
              </ToastProvider>
            </AmountsProvider>
          </MotionProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
