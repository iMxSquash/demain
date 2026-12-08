"use client";

import { useTranslations } from "next-intl";
import { useFormStatus } from "react-dom";

import { Button } from "../../../../components/button";

/** The one primary of the confirmation (DESIGN section 20): 52 px, full width on a phone. */
export function ValidateButton({ name }: { name: string }) {
  const t = useTranslations("simulations.validate");
  const { pending } = useFormStatus();

  return (
    <Button
      type="submit"
      pending={pending}
      pendingLabel={t("pending")}
      className="min-h-13 w-full @min-[640px]:w-auto"
    >
      {t("submit", { name })}
    </Button>
  );
}
