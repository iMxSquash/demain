"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useCallback, useLayoutEffect, useState } from "react";

import { Button } from "../../components/button";
import { WRAPPING_LINK_CLASS } from "../../components/button-class";
import { Modal } from "../modal";
import { deleteAllDataAction } from "./actions";
import { PasswordConfirmForm } from "./password-confirm-form";

const ERASED_ITEMS = ["movements", "plans", "lists", "settings", "copies"] as const;

/** Button and confirmation dialog for erasing all application data while keeping the sign-in. */
export function DeleteAllData() {
  const t = useTranslations("settings.danger");
  const [isOpen, setIsOpen] = useState(false);
  const close = useCallback(() => setIsOpen(false), []);

  // Next.js hides a page it leaves with its state: coming back must not open the dialog again.
  useLayoutEffect(() => close, [close]);

  return (
    <>
      <Button
        type="button"
        variant="secondary"
        aria-haspopup="dialog"
        onClick={() => setIsOpen(true)}
        className="self-start"
      >
        {t("open")}
      </Button>
      <Modal isOpen={isOpen} onClose={close} title={t("title")}>
        <div className="flex flex-col gap-6">
          <div className="flex flex-col gap-2 text-text-muted">
            <p>{t("erased")}</p>
            <ul className="flex list-disc flex-col gap-1 pl-5">
              {ERASED_ITEMS.map((item) => (
                <li key={item}>{t(`items.${item}`)}</li>
              ))}
            </ul>
          </div>
          <p className="text-text-muted">{t("kept")}</p>
          <p className="text-text-muted">{t("outside")}</p>
          <div className="flex flex-col gap-2">
            <p className="text-text-muted">{t("exportFirst")}</p>
            <Link href="/backup" className={`-ml-0.75 self-start ${WRAPPING_LINK_CLASS}`}>
              {t("exportLink")}
            </Link>
          </div>
          <PasswordConfirmForm
            action={deleteAllDataAction}
            submitLabel={t("confirm")}
            variant="destructive"
            onClose={close}
          />
        </div>
      </Modal>
    </>
  );
}
