"use client";

import { X } from "@phosphor-icons/react/ssr";
import { AnimatePresence, m } from "motion/react";
import { useTranslations } from "next-intl";
import { useEffect, useId, useLayoutEffect, useRef, type ReactNode } from "react";

import { Icon } from "../components/icon";
import { roundButtonClass } from "../components/round-button";
import styles from "./modal.module.css";
import { overlayMotion } from "./motion";
import { useMotion } from "./motion-provider";

interface ModalProps {
  isOpen: boolean;
  /** Asked for by Escape, the native close and the caller's own buttons: the caller sets `isOpen` to false. */
  onClose: () => void;
  /** The heading, which names the dialog. */
  title: string;
  /**
   * Holds an add form (DESIGN section 25, "Add dialog"): wide enough for two columns of fields, a full
   * sheet on a phone, with a close button that stays in view, and the focus on the first field.
   */
  isForm?: boolean;
  children: ReactNode;
}

// Under the button, at its right edge: above it the tooltip would leave the scrolling dialog.
const CLOSE_TIP_CLASS =
  "[--tip-x:0] before:top-[calc(100%+6px)] before:right-0 before:bottom-auto before:left-auto";

/** The close button at the top right corner of a dialog that holds a form. */
export function DialogCloseButton({ onClick }: { onClick: () => void }) {
  const t = useTranslations("common");

  return (
    <button
      type="button"
      aria-label={t("close")}
      data-tip={t("close")}
      onClick={onClick}
      className={`${roundButtonClass("plain")} ${CLOSE_TIP_CLASS}`}
    >
      <Icon icon={X} />
    </button>
  );
}

const FORM_DIALOG_CLASS =
  "max-w-174 max-[761px]:m-0 max-[761px]:h-full max-[761px]:max-h-none max-[761px]:w-full max-[761px]:max-w-none";
// The scroll padding keeps a focused field out from under the sticky header.
const FORM_PANEL_CLASS =
  "max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain scroll-pt-20 rounded-card bg-surface max-[761px]:h-full max-[761px]:max-h-none max-[761px]:rounded-none";
const CONFIRMATION_PANEL_CLASS =
  "max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-card bg-surface p-7 max-[761px]:rounded-card-compact";

// `showModal()` would stop at the close button, which comes first. A native select or date hidden
// behind its picker is skipped.
export function focusFirstField(container: HTMLElement) {
  const fields = container.querySelectorAll<HTMLElement>(
    "form :is(input, textarea, select, button)",
  );
  [...fields].find((field) => field.checkVisibility())?.focus();
}

/**
 * The modal of the app (DESIGN section 25, "Confirmation dialog"): a native dialog, which traps the focus and
 * gives it back to the control that opened it. It stays open until the exit motion ends, then
 * `close()` runs; its content is only mounted while open, so the page never carries a hidden
 * Motion state. The caller keeps `isOpen`; the dialog is closed on the server.
 */
export function Modal({ isOpen, onClose, title, isForm = false, children }: ModalProps) {
  const motion = useMotion();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  // After the commit, so that the content is mounted when the dialog looks for its first focus.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!isOpen || dialog === null || dialog.open) return;
    dialog.showModal();
    if (isForm) focusFirstField(dialog);
  }, [isOpen, isForm]);

  // Next.js hides a page it leaves instead of unmounting it, which can stop the exit motion before its
  // end: a modal dialog left open in that page would keep the next one inert.
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      data-closing={isOpen ? undefined : ""}
      // Escape would close at once: the exit motion runs first.
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      // The close event is queued: a dialog opened again before it fires stays open.
      onClose={(event) => {
        if (!event.currentTarget.open) onClose();
      }}
      // The dialog may be mounted inside a table cell: it resets the text layout it would inherit.
      className={`${styles.dialog} m-auto w-[calc(100%-2rem)] ${isForm ? FORM_DIALOG_CLASS : "max-w-105"} overflow-visible bg-transparent p-0 text-left font-regular whitespace-normal text-text backdrop:bg-backdrop`}
    >
      <AnimatePresence onExitComplete={() => dialogRef.current?.close()}>
        {isOpen ? (
          <m.div
            initial={{ opacity: 0, y: motion.offset.rise }}
            {...overlayMotion(motion)}
            className={isForm ? FORM_PANEL_CLASS : CONFIRMATION_PANEL_CLASS}
          >
            {isForm ? (
              <>
                <div className="sticky top-0 z-10 flex items-center justify-between gap-3 bg-surface py-4 pr-4 pl-7 max-[761px]:pl-4">
                  <h2 id={titleId} className="min-w-0 text-title wrap-anywhere">
                    {title}
                  </h2>
                  <DialogCloseButton onClick={onClose} />
                </div>
                <div className="px-7 pt-1 pb-7 max-[761px]:px-4 max-[761px]:pb-6">{children}</div>
              </>
            ) : (
              <div className="flex flex-col gap-3">
                <h2 id={titleId} className="text-title">
                  {title}
                </h2>
                {children}
              </div>
            )}
          </m.div>
        ) : null}
      </AnimatePresence>
    </dialog>
  );
}

/** What a confirmation says, then its buttons: the safe answer first, then the destructive one. */
export function ConfirmationBody({ message, children }: { message: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-6">
      <p className="text-text-muted">{message}</p>
      <div className="flex flex-wrap justify-end gap-3">{children}</div>
    </div>
  );
}

/**
 * The click handler of a button that submits and closes its dialog. It closes after the submit:
 * under reduced motion the content leaves at once, and a form out of the page is never sent.
 */
export function afterSubmit(close: () => void): () => void {
  return () => {
    setTimeout(close);
  };
}
