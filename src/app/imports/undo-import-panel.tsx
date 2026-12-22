"use client";

import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState } from "react";

import { WRAPPING_LABEL_CLASS } from "../../components/button-class";
import { Notice } from "../../components/notice";
import { ConfirmActionButton } from "../confirm-action-button";
import { undoImportBatchAction } from "./checks-actions";
import type { UndoImportState } from "./import-form-data";

/** Offers to remove a recorded file as a whole, after a confirmation that says what goes. */
export function UndoImportPanel({
  batchId,
  fileName,
  replacedCount,
  onUndone,
}: {
  batchId: number;
  fileName: string;
  /** Entries marked as paid that the file replaced: undoing it does not bring them back. */
  replacedCount: number;
  /** Called once the movements are removed: the panels that work on them are no longer offered. */
  onUndone: () => void;
}) {
  const t = useTranslations("imports.staged.undo");
  const headingId = useId();
  const [result, setResult] = useState<UndoImportState | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const isUndone = result?.status === "undone";
  const replacedNote = t("replacedNote", { count: replacedCount });

  // The button that had the focus leaves with the import.
  useEffect(() => {
    if (isUndone) headingRef.current?.focus();
  }, [isUndone]);

  async function undo() {
    try {
      const state = await undoImportBatchAction(batchId);
      setResult(state);
      if (state.status === "undone") onUndone();
    } catch (error) {
      console.error("Undoing an import failed", error);
      setResult({ status: "error", message: t("failed") });
    }
  }

  return (
    <section aria-labelledby={headingId} className="flex flex-col items-start gap-4">
      <h3 id={headingId} ref={headingRef} tabIndex={-1} className="text-title outline-none">
        {t("heading")}
      </h3>
      {replacedCount > 0 && !isUndone ? (
        <p className="max-w-[72ch] text-text-muted">{replacedNote}</p>
      ) : null}
      {isUndone ? null : (
        <ConfirmActionButton
          action={undo}
          label={t("open")}
          subject={t("subject", { name: fileName })}
          title={t("title", { name: fileName })}
          message={replacedCount > 0 ? `${t("message")} ${replacedNote}` : t("message")}
          confirmLabel={t("confirm")}
          variant="secondary"
          className={WRAPPING_LABEL_CLASS}
        />
      )}
      <div role="status" className="empty:-mt-4">
        {result?.status === "undone" ? <p>{result.message}</p> : null}
      </div>
      {result?.status === "error" ? <Notice tone="error">{result.message}</Notice> : null}
    </section>
  );
}
