"use client";

import { useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";

import { Button, type ButtonVariant } from "../components/button";
import { roundButtonClass } from "../components/round-button";
import { afterSubmit, ConfirmationBody, Modal } from "./modal";

type ConfirmTarget =
  | {
      /** The server action to run once the user confirms. */
      action: () => Promise<void>;
      formId?: undefined;
    }
  | {
      action?: undefined;
      /** Id of a form elsewhere on the page that the confirmation submits (a form with files or fields). */
      formId: string;
    };

type ConfirmActionButtonProps = ConfirmTarget & {
  /** Visible label of the button that opens the confirmation, e.g. "Archive". */
  label: string;
  /** What the action applies to: read after the label by screen readers. */
  subject: string;
  title: string;
  message: string;
  confirmLabel: string;
  /** Makes the opening button an icon in `negative` with a tooltip, for the actions of a row. */
  icon?: ReactNode;
  /** Look of the button that opens the confirmation: a link, unless it is the main action of its form. */
  variant?: ButtonVariant;
  /** Layout of the opening button (for example `self-start`). */
  className?: string;
};

/**
 * Asks before an action the user cannot undo from the app, so its confirm button
 * is always the destructive one, in the modal of the app.
 */
export function ConfirmActionButton({
  action,
  formId,
  label,
  subject,
  title,
  message,
  confirmLabel,
  icon,
  variant = "link",
  className,
}: ConfirmActionButtonProps) {
  const t = useTranslations("common");
  const [isOpen, setIsOpen] = useState(false);

  function requestClose() {
    setIsOpen(false);
  }

  const content = (
    <ConfirmationBody message={message}>
      {/* Cancel takes the initial focus: the safe answer comes first. */}
      <Button type="button" variant="secondary" autoFocus onClick={requestClose}>
        {t("cancel")}
      </Button>
      <Button type="submit" variant="destructive" form={formId} onClick={afterSubmit(requestClose)}>
        {confirmLabel}
      </Button>
    </ConfirmationBody>
  );

  return (
    <>
      {icon ? (
        <button
          type="button"
          data-tip={label}
          onClick={() => setIsOpen(true)}
          className={roundButtonClass("plain", "negative")}
        >
          {icon}
          <span className="sr-only">
            {label} {subject}
          </span>
        </button>
      ) : (
        <Button
          type="button"
          variant={variant}
          onClick={() => setIsOpen(true)}
          className={className}
        >
          {label}
          <span className="sr-only"> {subject}</span>
        </Button>
      )}
      <Modal isOpen={isOpen} onClose={requestClose} title={title}>
        {formId ? content : <form action={action}>{content}</form>}
      </Modal>
    </>
  );
}
