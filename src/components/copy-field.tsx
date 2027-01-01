"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, type ReactNode } from "react";

import { FIELD_LABEL_CLASS } from "../app/form-field";
import { Button } from "./button";
import { CONTROL_PANEL_CLASS } from "./notice";

const COPIED_MS = 2000;

/** A value to copy elsewhere: its label, the value, and a button that copies it. */
export function CopyField({ label, value }: { label: ReactNode; value: string }) {
  const t = useTranslations("common");
  const [outcome, setOutcome] = useState<"copied" | "byHand" | null>(null);
  const valueRef = useRef<HTMLElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const isCopied = outcome === "copied";

  useEffect(
    () => () => {
      clearTimeout(timer.current);
      setOutcome(null);
    },
    [],
  );

  async function copy() {
    clearTimeout(timer.current);
    try {
      // Absent outside a secure address: the read throws and lands below too.
      await navigator.clipboard.writeText(value);
      setOutcome("copied");
      timer.current = setTimeout(() => setOutcome(null), COPIED_MS);
    } catch {
      if (valueRef.current) window.getSelection()?.selectAllChildren(valueRef.current);
      setOutcome("byHand");
    }
  }

  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <p className={FIELD_LABEL_CLASS}>{label}</p>
      <div className="flex items-center gap-3 max-[520px]:flex-col max-[520px]:items-start">
        <code
          ref={valueRef}
          className={`block min-w-0 flex-1 wrap-anywhere select-all max-[520px]:flex-none max-[520px]:self-stretch ${CONTROL_PANEL_CLASS}`}
        >
          {value}
        </code>
        <Button type="button" variant="secondary" onClick={copy}>
          {/* Both words share one cell, so the button keeps its width. */}
          <span className="grid">
            <span
              aria-hidden={isCopied || undefined}
              className={`col-start-1 row-start-1 ${isCopied ? "invisible" : ""}`}
            >
              {t("copy")}
            </span>
            <span
              aria-hidden={!isCopied || undefined}
              className={`col-start-1 row-start-1 ${isCopied ? "" : "invisible"}`}
            >
              {t("copied")}
            </span>
          </span>
          <span className="sr-only"> {label}</span>
        </Button>
      </div>
      <p
        role="status"
        className={outcome === "byHand" ? "text-caption text-text-muted" : "sr-only"}
      >
        {isCopied ? t("copied") : outcome === "byHand" ? t("copyByHand") : ""}
      </p>
    </div>
  );
}
