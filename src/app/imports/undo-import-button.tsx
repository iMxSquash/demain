"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import { WRAPPING_LABEL_CLASS } from "../../components/button-class";
import { Notice } from "../../components/notice";
import { ConfirmActionButton } from "../confirm-action-button";
import { undoImportBatchAction } from "./checks-actions";

/** Removes a recorded file as a whole, after a confirmation that says what goes. */
export function UndoImportButton({
  batchId,
  fileName,
  replacedNote,
  onUndone,
}: {
  batchId: number;
  fileName: string;
  /** Says that the entries the file replaced do not come back. */
  replacedNote?: string | undefined;
  /** Called with what was removed: this button leaves with the import. */
  onUndone: (message: string) => void;
}) {
  const t = useTranslations("imports.staged.undo");
  const [error, setError] = useState<string | null>(null);

  async function undo() {
    setError(null);
    try {
      const result = await undoImportBatchAction(batchId);
      if (result.status === "undone") onUndone(result.message);
      else setError(result.message);
    } catch (failure) {
      console.error("Undoing an import failed", failure);
      setError(t("failed"));
    }
  }

  return (
    <div className="flex flex-col items-start gap-3">
      <ConfirmActionButton
        action={undo}
        label={t("open")}
        subject={t("subject", { name: fileName })}
        title={t("title", { name: fileName })}
        message={[t("message"), replacedNote].filter(Boolean).join(" ")}
        confirmLabel={t("confirm")}
        variant="secondary"
        className={WRAPPING_LABEL_CLASS}
      />
      {error === null ? null : <Notice tone="error">{error}</Notice>}
    </div>
  );
}
