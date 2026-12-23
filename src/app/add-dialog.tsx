"use client";

import { Plus } from "@phosphor-icons/react/ssr";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { Button } from "../components/button";
import { Icon } from "../components/icon";
import { focusContentIfLost } from "./content-focus";
import { Modal } from "./modal";

const SavedContext = createContext<(() => void) | null>(null);

type FormAction<State> = (previous: State | null, formData: FormData) => Promise<State | null>;

/**
 * The action of an add form, which closes the `AddDialog` around it once saved (a null state).
 * Outside a dialog it is the action itself, so an edit page still posts before hydration.
 */
export function useSavedAction<State>(action: FormAction<State>): FormAction<State> {
  const onSaved = useContext(SavedContext);
  if (onSaved === null) return action;
  return async (previous, formData) => {
    const state = await action(previous, formData);
    if (state === null) onSaved();
    return state;
  };
}

/** `primary` in the title row of a page, `secondary` in an empty state or a card. */
export type AddDialogVariant = "primary" | "secondary";

interface AddDialogProps {
  /** The words of the button, which are the title of the dialog too. */
  label: string;
  variant?: AddDialogVariant;
  /** The add form. It is mounted when the dialog opens, so each opening starts afresh. */
  children: ReactNode;
}

/** The button that adds something and the form it opens (DESIGN.md section 25, "Add dialog"). */
export function AddDialog({ label, variant = "secondary", children }: AddDialogProps) {
  // Which opening is in view: a save answered after its dialog was closed must not close the next one.
  const [opening, setOpening] = useState<number | null>(null);
  const openCount = useRef(0);
  const wasSaved = useRef(false);
  const close = useCallback(() => setOpening(null), []);
  const handleSaved = useCallback(() => {
    wasSaved.current = true;
    setOpening((current) => (current === opening ? null : current));
  }, [opening]);

  // Next.js hides a page it leaves with its state: coming back must not open the dialog again.
  useLayoutEffect(() => close, [close]);

  // The first item replaces the empty state, and this button with it.
  useEffect(
    () => () => {
      if (wasSaved.current) focusContentIfLost();
    },
    [],
  );

  return (
    <>
      <Button
        type="button"
        variant={variant}
        aria-haspopup="dialog"
        onClick={() => {
          wasSaved.current = false;
          openCount.current += 1;
          setOpening(openCount.current);
        }}
      >
        <Icon icon={Plus} />
        {label}
      </Button>
      <Modal isOpen={opening !== null} onClose={close} title={label} isForm>
        <SavedContext value={handleSaved}>{children}</SavedContext>
      </Modal>
    </>
  );
}
