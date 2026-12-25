"use client";

import { Check } from "@phosphor-icons/react/ssr";
import { useTranslations } from "next-intl";
import {
  startTransition,
  useEffect,
  useEffectEvent,
  useOptimistic,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { Icon } from "../components/icon";
import { Notice } from "../components/notice";

/** How long "Saved" stays (DESIGN section 29, "Saving on change"). */
export const SAVED_STATUS_MS = 4000;

type Status = { kind: "saving" | "error" } | { kind: "saved"; value: string };

interface SavedChoiceProps {
  stored: string;
  save: (value: string) => Promise<{ saved: boolean }>;
  /** Replaces "Saved." when the outcome has more to say. */
  savedText?: (value: string) => string;
  /** Replaces the general error. */
  errorText?: string;
  /**
   * The controlled radios, select or single checkbox ("true" or "false"): the value to show, and
   * what to call with a new one.
   */
  children: (chosen: string, choose: (value: string) => void) => ReactNode;
}

/**
 * One choice saved as soon as it is made, without a button (DESIGN section 29). The optimistic value
 * goes back to the stored one by itself when the save is refused, so the control never shows a
 * choice that was not saved. The control is never remounted: it keeps the focus. Give it
 * `autoComplete="off"`: a value restored by the browser on reload would be saved as a choice.
 */
export function SavedChoice({ stored, save, savedText, errorText, children }: SavedChoiceProps) {
  const t = useTranslations("common");
  const [chosen, setChosen] = useOptimistic(stored);
  const [status, setStatus] = useState<Status | null>(null);
  const controlRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (status?.kind !== "saved") return;
    const timer = setTimeout(() => setStatus(null), SAVED_STATUS_MS);
    return () => clearTimeout(timer);
  }, [status]);

  // Next keeps the state of a page that was left: an old outcome must not be there on the way back.
  useEffect(() => () => setStatus(null), []);

  function choose(value: string) {
    const saving: Status = { kind: "saving" };
    setStatus(saving);
    startTransition(async () => {
      setChosen(value);
      let saved = false;
      try {
        ({ saved } = await save(value));
      } catch (error) {
        console.error("Saving a choice failed", error);
      }
      const outcome: Status = saved ? { kind: "saved", value } : { kind: "error" };
      // A later choice has its own status.
      startTransition(() => setStatus((current) => (current === saving ? outcome : current)));
    });
  }

  const saveEarlyChoice = useEffectEvent(() => {
    // Unchecked, a checkbox has no `:checked` element to read.
    const checkbox = controlRef.current?.querySelector<HTMLInputElement>("input[type=checkbox]");
    if (checkbox) {
      if (String(checkbox.checked) !== stored) choose(String(checkbox.checked));
      return;
    }
    const checked = controlRef.current?.querySelector<HTMLInputElement | HTMLOptionElement>(
      "input:checked, option:checked",
    );
    if (checked && checked.value !== stored) choose(checked.value);
  });
  // React keeps a choice made before hydration, without a change event: that choice is saved here.
  useEffect(() => saveEarlyChoice(), []);

  return (
    <div>
      <div ref={controlRef}>{children(chosen, choose)}</div>
      {/* Present and of one height from the first render: its text is announced, and nothing moves. */}
      <p
        role="status"
        className="mt-1.5 flex min-h-5 items-center gap-1.5 text-caption text-text-muted"
      >
        {status?.kind === "saving" ? t("choiceSaving") : null}
        {status?.kind === "saved" ? (
          <>
            <Icon icon={Check} size={16} />
            {savedText ? savedText(status.value) : t("choiceSaved")}
          </>
        ) : null}
      </p>
      {status?.kind === "error" ? (
        <Notice tone="error" className="mt-1.5">
          {errorText ?? t("choiceError")}
        </Notice>
      ) : null}
    </div>
  );
}
