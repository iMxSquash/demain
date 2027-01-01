"use client";

import { useTranslations } from "next-intl";
import { unstable_rethrow } from "next/navigation";
import { useActionState, useId } from "react";

import { Button } from "../../components/button";
import { CONTROL_CLASS, FormField } from "../form-field";
import { useFocusFirstError } from "../use-focus-first-error";
import { finishFromAddressAction } from "./actions";

/** The return from the bank on `localhost`, whose page cannot open: the user pastes its address. */
export function PasteAddressForm() {
  const t = useTranslations("bank.paste");
  const consent = useTranslations("bank.consent");
  const common = useTranslations("common");
  const introId = useId();
  const fieldId = useId();
  const [refusal, formAction, isPending] = useActionState(
    async (_previous: unknown, formData: FormData) => {
      const address = String(formData.get("address"));
      try {
        const { message } = await finishFromAddressAction(address);
        return { message, address };
      } catch (error) {
        // The connection is done: Next opens the next page.
        unstable_rethrow(error);
        console.error("Finishing the connection to a bank failed", error);
        return { message: consent("failed"), address };
      }
    },
    null,
  );
  const formRef = useFocusFirstError(refusal);

  return (
    <form ref={formRef} action={formAction} noValidate className="flex flex-col gap-5">
      <p id={introId} className="max-w-[60ch]">
        {t("intro")}
      </p>
      <FormField id={fieldId} label={t("field")} error={refusal?.message}>
        <input
          id={fieldId}
          name="address"
          className={CONTROL_CLASS}
          aria-describedby={introId}
          // React resets the form after its action: what was pasted stays.
          defaultValue={refusal?.address}
          autoComplete="off"
          spellCheck={false}
          required
        />
      </FormField>
      <Button
        type="submit"
        variant="secondary"
        className="self-start"
        pending={isPending}
        pendingLabel={common("pending")}
      >
        {t("submit")}
      </Button>
    </form>
  );
}
