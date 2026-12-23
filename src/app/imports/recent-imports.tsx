"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";

import { formatCalendarDate } from "../../i18n/dates";
import { FocusKeeper } from "../../components/focus-keeper";
import { PageSection } from "../../components/page-section";
import type { RecentImport } from "../../ledger/import-history";
import { UndoImportButton } from "./undo-import-button";

const HEADING_ID = "recent-imports-heading";

/** The files recorded last, each with its undo: nothing is drawn before the first import. */
export function RecentImports({ imports }: { imports: readonly RecentImport[] }) {
  const t = useTranslations("imports.recent");
  const undoT = useTranslations("imports.staged.undo");
  const locale = useLocale();
  const [message, setMessage] = useState<string | null>(null);

  if (imports.length === 0 && message === null) return null;

  return (
    <PageSection id={HEADING_ID} heading={t("heading")} takesFocus card>
      <p role="status" className="empty:-mb-5">
        {message}
      </p>
      <FocusKeeper ids={imports.map(({ batchId }) => String(batchId))} headingId={HEADING_ID}>
        <ul className="@container">
          {imports.map((item) => (
            <li
              key={item.batchId}
              className="flex min-h-16 items-center justify-between gap-x-4 gap-y-2 border-divider py-2.5 not-first:border-t @max-[560px]:flex-col @max-[560px]:items-start"
            >
              <span className="flex min-w-0 flex-col gap-0.5">
                <span className="wrap-anywhere">{item.fileName}</span>
                <span className="text-caption text-text-muted">
                  {t("facts", {
                    account: item.accountName,
                    count: item.movementCount,
                    from: formatCalendarDate(item.firstDate, locale),
                    to: formatCalendarDate(item.lastDate, locale),
                  })}
                </span>
              </span>
              <UndoImportButton
                batchId={item.batchId}
                fileName={item.fileName}
                replacedNote={undoT("replacedMaybe")}
                onUndone={setMessage}
              />
            </li>
          ))}
        </ul>
      </FocusKeeper>
    </PageSection>
  );
}
