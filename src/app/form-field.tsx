import { WarningCircle } from "@phosphor-icons/react/ssr";
import { useTranslations } from "next-intl";
import { cloneElement, type AriaAttributes, type ReactElement, type ReactNode } from "react";

import { Button, type ButtonVariant } from "../components/button";
import { Icon } from "../components/icon";

// The hover and focus borders skip an invalid control: their selectors are more specific than
// the invalid one and would otherwise turn the red border ink while the pointer is on it.
// Read-only uses the attribute, not `read-only:`, which also matches every select, file input
// and disabled input.
// The box leaves the right padding out: a field with something inside it (the password button, a
// currency) sets its own. The invalid border, 1 px thicker, takes that pixel from the padding.
export const CONTROL_BOX_CLASS =
  "min-h-12 w-full rounded-control border border-border-control bg-control pl-4 text-body text-text placeholder:text-text-muted " +
  "not-aria-[invalid=true]:enabled:hover-fine:border-text not-aria-[invalid=true]:focus-visible:border-text " +
  "aria-[invalid=true]:border-2 aria-[invalid=true]:border-negative aria-[invalid=true]:pl-3.75 " +
  "[&[readonly]]:bg-transparent " +
  "disabled:cursor-not-allowed disabled:border-border-glass disabled:bg-transparent disabled:text-text-muted";
export const CONTROL_CLASS = `${CONTROL_BOX_CLASS} pr-4 aria-[invalid=true]:pr-3.75`;
/** The field of an amount: its figures line up on the right. */
export const AMOUNT_CONTROL_CLASS = `${CONTROL_CLASS} text-right`;

/** A decorative + or − drawn in an amount field, whose left padding is then 40 px. */
export const FIELD_SIGN_CLASS =
  "pointer-events-none absolute top-0 left-4 h-12 items-center text-[1.25rem] leading-none";

/** The currency at the right of an amount field, decorative too. */
export const FIELD_SUFFIX_CLASS =
  "pointer-events-none absolute top-0 right-4 flex h-12 items-center text-text-muted";

/** The label of a field, or the legend of a group of radios. */
export const FIELD_LABEL_CLASS = "text-label text-text";
export const FIELD_ERROR_CLASS = "flex items-start gap-1.5 text-caption text-negative";

interface ControlProps {
  "aria-describedby"?: string;
  "aria-invalid"?: AriaAttributes["aria-invalid"];
}

interface FormFieldProps {
  id: string;
  label: string;
  /** The label stays for assistive technology only: the control says what it is by its look. */
  hideLabel?: boolean;
  /** Marks the field as optional, in muted text after the label. */
  optional?: boolean;
  /** What the user needs before typing: a format, a unit, a consequence. Never a substitute for the label. */
  hint?: string;
  error?: string | undefined;
  /** The one control of the field: FormField links the hint and the error to it. */
  children: ReactElement<ControlProps>;
}

/** The icon and the words of a field error, for a live region that is already in the page. */
export function FieldErrorContent({ message }: { message: string }) {
  const t = useTranslations("common");

  return (
    <>
      {/* 1 px down: 16 px centred on the 18 px line. */}
      <span className="mt-px shrink-0">
        <Icon icon={WarningCircle} size={16} />
      </span>
      <span>{t("error", { message })}</span>
    </>
  );
}

/** The error line of a field or a group, "Error: ...", linked to its control by `id`. */
export function FieldError({ id, message }: { id?: string; message: string }) {
  return (
    <p id={id} role="alert" className={FIELD_ERROR_CLASS}>
      <FieldErrorContent message={message} />
    </p>
  );
}

/** The column of fields of a page form, 640 px at most: a `FormRow` in it can be two columns. */
export const FORM_CLASS = "@container flex max-w-160 flex-col gap-5";

/**
 * Two short fields side by side from a 640 px card (DESIGN.md section 25, "Sections"). Their
 * controls line up at the bottom, under hints of any height; an error goes under its own control,
 * so the fields then line up at the top.
 */
export function FormRow({ children }: { children: ReactNode }) {
  return (
    <div className="grid items-end gap-x-6 gap-y-5 has-[[role=alert]]:items-start @min-[584px]:grid-cols-2">
      {children}
    </div>
  );
}

/** A field across the two columns of a `FormRow`. */
export const FORM_ROW_FULL_CLASS = "@min-[584px]:col-span-2";

interface FormFooterProps {
  /** A refusal that no control shows, such as a failed save. */
  error: string | undefined;
  isPending: boolean;
  variant?: ButtonVariant;
  /** The words of the submit button. */
  children: ReactNode;
}

/** The end of a page form: the general error, then the submit button. */
export function FormFooter({ error, isPending, variant = "primary", children }: FormFooterProps) {
  const t = useTranslations("common");

  return (
    <>
      {error === undefined ? null : <FieldError message={error} />}
      <Button
        type="submit"
        variant={variant}
        pending={isPending}
        pendingLabel={t("pending")}
        className="self-start"
      >
        {children}
      </Button>
    </>
  );
}

function joinIds(...ids: (string | undefined)[]): string | undefined {
  const unique = new Set(ids.flatMap((value) => value?.split(" ") ?? []).filter(Boolean));
  return unique.size === 0 ? undefined : [...unique].join(" ");
}

/**
 * A labelled control with an optional hint above it and an error under it. The hint and
 * the error are linked to the control through `aria-describedby`, so a caller never
 * builds that attribute by hand.
 */
export function FormField({
  id,
  label,
  hideLabel = false,
  optional = false,
  hint,
  error,
  children,
}: FormFieldProps) {
  const t = useTranslations("common");
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = joinIds(
    children.props["aria-describedby"],
    hint ? hintId : undefined,
    error ? errorId : undefined,
  );

  // Only the attributes that apply are set: an explicit `undefined` would erase the caller's own.
  const control = cloneElement(children, {
    ...(describedBy ? { "aria-describedby": describedBy } : {}),
    ...(error ? { "aria-invalid": true } : {}),
  });

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className={hideLabel ? "sr-only" : FIELD_LABEL_CLASS}>
        {label}
        {optional ? <span className="text-text-muted"> {t("optional")}</span> : null}
      </label>
      {hint ? (
        <p id={hintId} className="text-caption text-text-muted">
          {hint}
        </p>
      ) : null}
      {control}
      {error ? <FieldError id={errorId} message={error} /> : null}
    </div>
  );
}
