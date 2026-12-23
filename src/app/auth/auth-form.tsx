"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";

import { Button } from "../../components/button";
import { CONTROL_CLASS, FormField } from "../form-field";
import { PasswordInput } from "../password-input";
import type { AuthFormAction } from "./auth-form-data";

export interface AuthFormField {
  name: string;
  label: string;
  /** `password` gets a show or hide button; `masked` is hidden input without one (a setup token). */
  type: "text" | "password" | "masked";
  autoComplete: string;
}

interface AuthFormProps {
  action: AuthFormAction;
  fields: AuthFormField[];
  submitLabel: string;
  /** The submit button takes the width of the form, as on the sign-in card. */
  fullWidthSubmit?: boolean;
  /** Values the form must send back unchanged, such as a secret being enrolled. */
  hidden?: Record<string, string>;
}

/**
 * One form for every credential screen. Errors are deliberately not tied to a
 * field: the server never says which part of a credential was wrong, and tells
 * the refusal in a toast.
 */
export function AuthForm({
  action,
  fields,
  submitLabel,
  fullWidthSubmit = false,
  hidden = {},
}: AuthFormProps) {
  const common = useTranslations("common");
  const [, formAction, isPending] = useActionState(action, null);

  return (
    <form action={formAction} className="flex max-w-md flex-col gap-5" noValidate>
      {Object.entries(hidden).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}

      {fields.map((field, index) => (
        <FormField key={field.name} id={field.name} label={field.label}>
          {field.type === "password" ? (
            <PasswordInput
              id={field.name}
              name={field.name}
              required
              autoComplete={field.autoComplete}
              autoFocus={index === 0}
            />
          ) : (
            <input
              id={field.name}
              name={field.name}
              type={field.type === "masked" ? "password" : field.type}
              required
              // The values are credentials: never kept across a failed submit.
              defaultValue=""
              autoComplete={field.autoComplete}
              autoFocus={index === 0}
              spellCheck={false}
              className={CONTROL_CLASS}
            />
          )}
        </FormField>
      ))}

      <Button
        type="submit"
        pending={isPending}
        pendingLabel={common("pending")}
        className={fullWidthSubmit ? "w-full" : "self-start"}
      >
        {submitLabel}
      </Button>
    </form>
  );
}
