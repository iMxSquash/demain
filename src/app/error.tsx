"use client";

import { WarningCircle } from "@phosphor-icons/react/ssr";
import { useTranslations } from "next-intl";

import { Button } from "../components/button";
import { Icon } from "../components/icon";
import { SystemPage } from "./system-page";

/**
 * Fallback for an unexpected failure while rendering a page. It never shows
 * the error: the detail is in the server log, matched by the digest Next.js
 * prints there.
 */
export default function ErrorPage({ retry }: { retry: () => void }) {
  const t = useTranslations("errors");

  return (
    <SystemPage
      kind={
        <>
          <span className="text-negative">
            <Icon icon={WarningCircle} />
          </span>
          {t("errorKind")}
        </>
      }
      title={t("errorTitle")}
      body={t("errorBody")}
    >
      <Button type="button" onClick={() => retry()}>
        {t("errorRetry")}
      </Button>
    </SystemPage>
  );
}
