"use client";

import { useTranslations } from "next-intl";
import { useActionState, useId, type ReactNode } from "react";

import { Button, type ButtonVariant } from "../../components/button";
import type { PasswordRefusal } from "../auth/confirm-password";
import { FieldError, FormField } from "../form-field";
import { PasswordInput } from "../password-input";
import { useFocusFirstError } from "../use-focus-first-error";

interface PasswordConfirmFormProps {
  action: (previous: PasswordRefusal | null, formData: FormData) => Promise<PasswordRefusal | null>;
  submitLabel: string;
  variant: ButtonVariant;
  onClose: () => void;
  /** Hidden fields sent with the password. */
  children?: ReactNode;
}

/** The end of a dialog whose action asks for the current password again. */
export function PasswordConfirmForm({
  action,
  submitLabel,
  variant,
  onClose,
  children,
}: PasswordConfirmFormProps) {
  const common = useTranslations("common");
  const passwordId = useId();
  const [state, formAction, isPending] = useActionState(action, null);
  const formRef = useFocusFirstError(state);
  const passwordError = state?.field === "password" ? state.message : undefined;

  return (
    <form ref={formRef} action={formAction} noValidate className="flex flex-col gap-6">
      {children}
      <FormField id={passwordId} label={common("accountPassword")} error={passwordError}>
        <PasswordInput id={passwordId} name="password" required autoComplete="current-password" />
      </FormField>
      {state !== null && state.field === undefined ? <FieldError message={state.message} /> : null}
      <div className="flex flex-wrap justify-end gap-3">
        <Button type="button" variant="secondary" onClick={onClose}>
          {common("cancel")}
        </Button>
        <Button
          type="submit"
          variant={variant}
          pending={isPending}
          pendingLabel={common("pending")}
        >
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
