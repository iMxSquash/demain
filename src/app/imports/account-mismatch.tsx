"use client";

import { useTranslations } from "next-intl";
import { useId } from "react";

import { Button } from "../../components/button";
import { WRAPPING_LABEL_CLASS } from "../../components/button-class";
import { Checkbox } from "../../components/checkbox";
import { Notice } from "../../components/notice";
import type { AccountMismatch } from "../../domain/account-match";
import { isFileToImport } from "../../domain/import-review";
import type { ReviewFile } from "./review-state";

interface AccountMismatchNoticesProps {
  mismatches: readonly AccountMismatch[];
  /** The files of the review: a mismatch points at them by position. */
  files: readonly ReviewFile[];
  accountNames: ReadonlyMap<number, string>;
  receivingName: string;
  /** False once a file is recorded: the files then stay in the chosen account. */
  canChangeAccount: boolean;
  isConfirmed: boolean;
  isBusy: boolean;
  onAccountChange: (accountId: number) => void;
  onLeaveOut: (files: readonly number[]) => void;
  onConfirmedChange: (isConfirmed: boolean) => void;
}

/**
 * Warnings for files that belong to another account than the receiving one, with one action per
 * group and one confirmation checkbox that releases the import button.
 */
export function AccountMismatchNotices({
  mismatches,
  files,
  accountNames,
  receivingName,
  canChangeAccount,
  isConfirmed,
  isBusy,
  onAccountChange,
  onLeaveOut,
  onConfirmedChange,
}: AccountMismatchNoticesProps) {
  const t = useTranslations("imports.staged.accountMismatch");
  const tStaged = useTranslations("imports.staged");
  const noticeId = useId();
  const filesToImportCount = files.filter(isFileToImport).length;

  return (
    <div aria-live="polite" className="flex flex-col gap-5 empty:-mb-5">
      {mismatches.length === 0 ? null : (
        <>
          {mismatches.map((mismatch) => {
            const { accountId } = mismatch;
            const count = mismatch.files.length;
            const firstIndex = mismatch.files[0];
            const firstName = firstIndex === undefined ? "" : (files[firstIndex]?.fileName ?? "");
            const account = accountId === null ? "" : (accountNames.get(accountId) ?? "");
            const sentence =
              accountId === null
                ? count === 1
                  ? t("unknownOne", { name: firstName, receiving: receivingName })
                  : t("unknownMany", { count, receiving: receivingName })
                : count === 1
                  ? t("otherOne", { name: firstName, account, receiving: receivingName })
                  : t("otherMany", { count, account, receiving: receivingName });
            // Mismatch files are all still to import, so equal lengths mean every remaining file.
            const canSwitch =
              accountId !== null && canChangeAccount && count === filesToImportCount;

            return (
              <div key={accountId ?? "unknown"} className="flex flex-col gap-3">
                <Notice id={`${noticeId}-${accountId}`}>
                  <span className="wrap-anywhere">{sentence}</span>
                </Notice>
                <Button
                  type="button"
                  variant="secondary"
                  disabled={isBusy}
                  // Two groups can have the same button: the notice says whose files it is about.
                  aria-describedby={`${noticeId}-${accountId}`}
                  className={`self-start ${WRAPPING_LABEL_CLASS}`}
                  onClick={
                    canSwitch ? () => onAccountChange(accountId) : () => onLeaveOut(mismatch.files)
                  }
                >
                  {canSwitch
                    ? t("switch", { account })
                    : count === 1
                      ? tStaged("leaveOut")
                      : t("leaveOutMany")}
                </Button>
              </div>
            );
          })}
          <Checkbox
            checked={isConfirmed}
            disabled={isBusy}
            onChange={(event) => onConfirmedChange(event.currentTarget.checked)}
            label={
              <span className="wrap-anywhere">{t("confirm", { receiving: receivingName })}</span>
            }
          />
        </>
      )}
    </div>
  );
}
