"use client";

import { useTranslations } from "next-intl";

import { INTRO_CLASS } from "../../components/page-header";
import type { ImportView } from "./import-form-data";
import { useReviewSession } from "./review-session";

/** Which account is under review, among those whose files were dropped together. */
export function QueueProgress({ accounts }: Pick<ImportView, "accounts">) {
  const t = useTranslations("imports.staged.queue");
  const { review, queue } = useReviewSession();
  if (review === null || queue === null || queue.steps.length < 2) return null;

  return (
    <p className={`${INTRO_CLASS} wrap-anywhere`}>
      {t("progress", {
        position: queue.position + 1,
        total: queue.steps.length,
        // The one of the review, which the user can change there.
        account: accounts.find(({ id }) => id === review.accountId)?.name ?? "",
      })}
    </p>
  );
}
