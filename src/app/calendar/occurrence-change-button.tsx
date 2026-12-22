"use client";

import { ArrowCounterClockwise, PencilSimple } from "@phosphor-icons/react/ssr";
import { useTranslations } from "next-intl";
import { useActionState, useEffect, useId, useRef, useState } from "react";

import { Button } from "../../components/button";
import { Icon } from "../../components/icon";
import { DatePicker } from "../../components/date-picker";
import { AmountInput } from "../amount-input";
import { FieldError, FormField } from "../form-field";
import { Modal } from "../modal";
import { useFocusFirstError } from "../use-focus-first-error";
import { deleteOccurrenceOverrideAction, saveOccurrenceOverrideAction } from "./actions";
import { focusFallbackIfLost } from "./focus-targets";
import {
  SAVE_INTENT,
  SKIP_INTENT,
  type OccurrenceOverrideFormField,
  type OccurrenceOverrideFormValues,
} from "./occurrence-override-form-data";

export interface OccurrenceChangeButtonProps {
  itemId: number;
  /** YYYY-MM-DD: the date the schedule gives the occurrence, which names it. */
  nominalDate: string;
  /** The word of the button, "Change": a skipped occurrence says "Restore as planned" instead. */
  label: string;
  /** The item and the date, for assistive technology only: "Rent, 5 March 2026". */
  subject: string;
  /** The heading of the dialog, which names the occurrence. */
  title: string;
  /** Restore is only offered when the occurrence has an override. */
  hasOverride: boolean;
  isSkipped: boolean;
  /** What the override already stores, so that saving again keeps it; blank keeps the computed value. */
  initialValues: OccurrenceOverrideFormValues;
}

/** The icon button of one planned occurrence, and the dialog that skips, moves or restores it. */
export function OccurrenceChangeButton(props: OccurrenceChangeButtonProps) {
  const { subject, title, isSkipped } = props;
  const t = useTranslations("calendar.occurrenceForm");
  const label = isSkipped ? t("restore") : props.label;
  const [isOpen, setIsOpen] = useState(false);
  // True from the opening until the native dialog has closed, the exit motion included.
  const isEngagedRef = useRef(false);

  useEffect(
    () => () => {
      if (isEngagedRef.current) focusFallbackIfLost();
    },
    [],
  );

  return (
    <>
      <Button
        type="button"
        variant="icon"
        data-tip={label}
        onClick={() => {
          isEngagedRef.current = true;
          setIsOpen(true);
        }}
      >
        <Icon icon={isSkipped ? ArrowCounterClockwise : PencilSimple} />
        <span className="sr-only">{`${label} ${subject}`}</span>
      </Button>
      <Modal
        isOpen={isOpen}
        onClose={() => {
          isEngagedRef.current = false;
          setIsOpen(false);
        }}
        title={title}
      >
        <OccurrenceChangeForms {...props} onClose={() => setIsOpen(false)} />
      </Modal>
    </>
  );
}

type OccurrenceChangeFormsProps = OccurrenceChangeButtonProps & {
  /** Asked for by Cancel and by a saved change. */
  onClose: () => void;
};

function OccurrenceChangeForms({
  itemId,
  nominalDate,
  hasOverride,
  isSkipped,
  initialValues,
  onClose,
}: OccurrenceChangeFormsProps) {
  const t = useTranslations("calendar.occurrenceForm");
  const common = useTranslations("common");
  const baseId = useId();
  const [state, formAction, isPending] = useActionState(
    async (...args: Parameters<typeof saveOccurrenceOverrideAction>) => {
      const result = await saveOccurrenceOverrideAction(...args);
      if (result === null) onClose();
      return result;
    },
    null,
  );
  const [restoreState, restoreAction, isRestoring] = useActionState(
    async (...args: Parameters<typeof deleteOccurrenceOverrideAction>) => {
      const result = await deleteOccurrenceOverrideAction(...args);
      if (result === null) onClose();
      return result;
    },
    null,
  );
  // Either form running holds every submit button; only the button that was clicked says so.
  const isBusy = isPending || isRestoring;
  const [submittedIntent, setSubmittedIntent] = useState<typeof SAVE_INTENT | typeof SKIP_INTENT>(
    SAVE_INTENT,
  );
  const pendingLabelWhile = (isRunning: boolean) => (isRunning ? common("pending") : undefined);
  const formRef = useFocusFirstError(state);
  const values = state?.values ?? initialValues;
  const idOf = (field: OccurrenceOverrideFormField) => `${baseId}-${field}`;
  const errorOf = (field: OccurrenceOverrideFormField) =>
    state?.field === field ? state.message : undefined;
  const target = (
    <>
      <input type="hidden" name="itemId" value={itemId} />
      <input type="hidden" name="nominalDate" value={nominalDate} />
    </>
  );

  return (
    <>
      <p className="text-text-muted">{t("onlyThis")}</p>
      {isSkipped ? <p className="text-text-muted">{t("skipped")}</p> : null}

      <form ref={formRef} action={formAction} noValidate className="flex flex-col gap-5">
        {target}
        <FormField
          id={idOf("overrideDate")}
          label={t("newDate")}
          optional
          hint={t("newDateHint")}
          error={errorOf("overrideDate")}
        >
          <DatePicker
            id={idOf("overrideDate")}
            name="overrideDate"
            defaultValue={values.overrideDate}
          />
        </FormField>
        <FormField
          id={idOf("overrideAmount")}
          label={t("newAmount")}
          optional
          hint={t("newAmountHint")}
          error={errorOf("overrideAmount")}
        >
          <AmountInput
            id={idOf("overrideAmount")}
            name="overrideAmount"
            defaultValue={values.overrideAmount}
          />
        </FormField>

        {/* A refusal about the occurrence itself, such as a linked one, has no field to sit on. */}
        {state !== null && state.field === undefined ? (
          <FieldError message={state.message} />
        ) : null}

        {/* Save comes first: Enter in a field submits with the first button, never with Skip. */}
        <div className="flex flex-wrap gap-3">
          <Button
            type="submit"
            name="intent"
            value={SAVE_INTENT}
            pending={isBusy}
            pendingLabel={pendingLabelWhile(isPending && submittedIntent === SAVE_INTENT)}
            onClick={() => setSubmittedIntent(SAVE_INTENT)}
          >
            {t("save")}
          </Button>
          <Button
            type="submit"
            name="intent"
            value={SKIP_INTENT}
            variant="secondary"
            pending={isBusy}
            pendingLabel={pendingLabelWhile(isPending && submittedIntent === SKIP_INTENT)}
            onClick={() => setSubmittedIntent(SKIP_INTENT)}
          >
            {t("skip")}
          </Button>
          <Button type="button" variant="link" onClick={onClose}>
            {common("cancel")}
          </Button>
        </div>
      </form>

      {hasOverride ? (
        <form action={restoreAction} className="flex flex-col gap-2 border-t border-divider pt-4">
          {target}
          {restoreState === null ? null : <FieldError message={restoreState.message} />}
          <Button
            type="submit"
            variant="secondary"
            pending={isBusy}
            pendingLabel={pendingLabelWhile(isRestoring)}
            className="self-start"
          >
            {t("restore")}
          </Button>
        </form>
      ) : null}
    </>
  );
}
