"use client";

import { useTranslations } from "next-intl";
import { useFormStatus } from "react-dom";

import { Button } from "../../../../components/button";
import { WRAPPING_LABEL_CLASS } from "../../../../components/button-class";

/** The one primary of the confirmation (DESIGN section 29), full width on a phone. */
export function ValidateButton({ name }: { name: string }) {
  const t = useTranslations("simulations.validate");
  const { pending } = useFormStatus();

  return (
    <Button
      type="submit"
      pending={pending}
      pendingLabel={t("pending")}
      className={`${WRAPPING_LABEL_CLASS} w-full @min-[520px]:w-auto`}
    >
      {t("submit", { name })}
    </Button>
  );
}
