"use client";

import { X } from "@phosphor-icons/react/ssr";
import { usePathname, useRouter } from "next/navigation";
import {
  createContext,
  useContext,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { Icon } from "../../components/icon";
import { roundButtonClass } from "../../components/round-button";
import styles from "../modal.module.css";
import { ADD_TRANSACTION_PATH } from "./add-transaction-layout";

/** From this viewport the dialog holds the wide layout: 888 px leaves the 760 px of content. */
const WIDE_DIALOG_QUERY = "(min-width: 888px)";

interface FlowDialog {
  /** The form is in view: the focus goes to where the flow starts. */
  onFormShown: () => void;
  /** A save went through: the dialog closes, so its toast is seen. */
  onSaved: () => void;
}

const FlowDialogContext = createContext<FlowDialog | null>(null);

/** The dialog around the form, or null on the page `/transactions/new`. */
export function useFlowDialog(): FlowDialog | null {
  return useContext(FlowDialogContext);
}

// The form streams in after the dialog opens, so it asks for its first focus once shown: the wide
// layout starts at the amount, the steps at their first heading (DESIGN section 27, focus order).
function focusFlowStart(dialog: HTMLDialogElement | null) {
  const target = window.matchMedia(WIDE_DIALOG_QUERY).matches
    ? dialog?.querySelector<HTMLElement>('input[name="amount"]')
    : dialog?.querySelector<HTMLElement>("h3");
  target?.focus();
}

// Under 761 px a full-screen sheet; to 887 px a centred dialog of 480 px; then the wide layout,
// 920 px at most (DESIGN section 27, "Opening the flow from the top bar").
const DIALOG_CLASS =
  `${styles.dialog} ${styles.flow} m-auto max-h-[calc(100dvh-48px)] w-[min(920px,calc(100vw-64px))] max-w-none ` +
  "overflow-y-auto overscroll-contain rounded-card bg-surface p-0 text-left text-text backdrop:bg-backdrop " +
  "max-[888px]:w-[min(480px,calc(100vw-64px))] " +
  "max-[761px]:m-0 max-[761px]:h-full max-[761px]:max-h-none max-[761px]:w-full max-[761px]:rounded-none";
const HEAD_CLASS =
  "sticky top-0 z-10 flex items-center justify-between gap-3 bg-surface pt-5 pr-5 pl-8 " +
  "max-[888px]:pt-4 max-[888px]:pr-4 max-[888px]:pl-7 " +
  "max-[761px]:min-h-16 max-[761px]:pt-2.5 max-[761px]:pr-2 max-[761px]:pl-4";
const BODY_CLASS =
  "px-8 pt-5 pb-8 max-[888px]:px-7 max-[888px]:pt-4 max-[888px]:pb-7 " +
  "max-[761px]:px-4 max-[761px]:pt-2 max-[761px]:pb-6";
// Under the button, at its right edge: above it the tooltip would leave the scrolling dialog.
const CLOSE_TIP_CLASS =
  "[--tip-x:0] before:top-[calc(100%+6px)] before:right-0 before:bottom-auto before:left-auto";

/**
 * The add-transaction flow over the current page: the route `/transactions/new` intercepted by the
 * `@modal` slot. The page under it stays as it was. Close, Escape and Back all go back in the
 * history; the native dialog then gives the focus back to the control that opened it.
 */
export function AddTransactionDialog({
  title,
  closeLabel,
  children,
}: {
  title: string;
  closeLabel: string;
  children: ReactNode;
}) {
  const router = useRouter();
  // A link inside the flow leaves the slot active on the next page: the dialog then stays shut.
  const isOpen = usePathname() === ADD_TRANSACTION_PATH;
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  // Next.js keeps a page it leaves, with its state: each opening starts a fresh form.
  const [openCount, setOpenCount] = useState(0);
  const hasOpened = useRef(false);

  // A layout effect: it runs before the form asks for its first focus, which `showModal` would move.
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (dialog === null) return;
    if (!isOpen) {
      dialog.close();
      return;
    }
    if (hasOpened.current) setOpenCount((count) => count + 1);
    hasOpened.current = true;
    if (!dialog.open) dialog.showModal();
  }, [isOpen]);

  // A page Next.js hides is not unmounted: a modal dialog left open in it would keep the next one inert.
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    return () => dialog?.close();
  }, []);

  const close = () => router.back();
  const flow = useMemo(
    () => ({ onFormShown: () => focusFlowStart(dialogRef.current), onSaved: () => router.back() }),
    [router],
  );

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={(event) => {
        // React bubbles the cancel of the new-category dialog, which sits inside: it is not ours.
        if (event.target !== event.currentTarget) return;
        event.preventDefault();
        close();
      }}
      className={DIALOG_CLASS}
    >
      {isOpen ? (
        <>
          <div className={HEAD_CLASS}>
            <h2 id={titleId} className="text-title font-regular">
              {title}
            </h2>
            <button
              type="button"
              aria-label={closeLabel}
              data-tip={closeLabel}
              onClick={close}
              className={`${roundButtonClass("plain")} ${CLOSE_TIP_CLASS}`}
            >
              <Icon icon={X} />
            </button>
          </div>
          <div key={openCount} className={BODY_CLASS}>
            <FlowDialogContext value={flow}>{children}</FlowDialogContext>
          </div>
        </>
      ) : null}
    </dialog>
  );
}
