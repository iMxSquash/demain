"use client";

import { AnimatePresence, m } from "motion/react";
import { useEffect, useId, useLayoutEffect, useRef, type ReactNode } from "react";

import styles from "./modal.module.css";
import { overlayMotion } from "./motion";
import { useMotion } from "./motion-provider";

interface ModalProps {
  isOpen: boolean;
  /** Asked for by Escape, the native close and the caller's own buttons: the caller sets `isOpen` to false. */
  onClose: () => void;
  /** The heading, which names the dialog. */
  title: string;
  children: ReactNode;
}

/**
 * The modal of the app (DESIGN section 25, "Confirmation dialog"): a native dialog, which traps the focus and
 * gives it back to the control that opened it. It stays open until the exit motion ends, then
 * `close()` runs; its content is only mounted while open, so the page never carries a hidden
 * Motion state. The caller keeps `isOpen`; the dialog is closed on the server.
 */
export function Modal({ isOpen, onClose, title, children }: ModalProps) {
  const motion = useMotion();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  // After the commit, so that the content is mounted when the dialog looks for its first focus.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (isOpen && dialog !== null && !dialog.open) dialog.showModal();
  }, [isOpen]);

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
      className={`${styles.dialog} m-auto w-[calc(100%-2rem)] max-w-105 overflow-visible bg-transparent p-0 text-left font-regular whitespace-normal text-text backdrop:bg-backdrop`}
    >
      <AnimatePresence onExitComplete={() => dialogRef.current?.close()}>
        {isOpen ? (
          <m.div
            initial={{ opacity: 0, y: motion.offset.rise }}
            {...overlayMotion(motion)}
            className="max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-card bg-surface p-7 max-[761px]:rounded-card-compact"
          >
            <div className="flex flex-col gap-3">
              <h2 id={titleId} className="text-title">
                {title}
              </h2>
              {children}
            </div>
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
