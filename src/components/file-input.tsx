"use client";

import { File as FileIcon } from "@phosphor-icons/react/ssr";
import { useTranslations } from "next-intl";
import { useRef, useState, type ChangeEvent, type ComponentPropsWithoutRef } from "react";

import { buttonClass } from "./button-class";
import { Icon } from "./icon";
import { useFormReset } from "./use-form-reset";

// The button is the label of the input, so a click or a tap opens the native picker without
// JavaScript. The input stays in the page, visually hidden, and the ring of its focus is drawn on
// the button (DESIGN.md section 25, "Fields").
const BUTTON_CLASS =
  `${buttonClass("secondary")} cursor-pointer shrink-0 ` +
  "peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-focus " +
  "peer-disabled:cursor-not-allowed peer-disabled:border-border-glass peer-disabled:bg-transparent peer-disabled:text-text-muted peer-disabled:hover-fine:bg-transparent";

type FileInputProps = Omit<ComponentPropsWithoutRef<"input">, "type" | "className" | "children"> & {
  /** The same `id` as the field: FormField's label points at the input. */
  id: string;
};

export function FileInput({ onChange, "aria-describedby": describedBy, ...rest }: FileInputProps) {
  const t = useTranslations("common");
  const nameId = `${rest.id}-name`;
  const inputRef = useRef<HTMLInputElement>(null);
  const [summary, setSummary] = useState<string | null>(null);

  // A form reset (the action of a form resets it) clears the files without a change event.
  useFormReset(inputRef, () => setSummary(null));

  function describeFiles(files: FileList | null): string | null {
    if (files === null || files.length === 0) return null;
    return files.length === 1
      ? (files[0]?.name ?? null)
      : t("filesChosen", { count: files.length });
  }

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    setSummary(describeFiles(event.currentTarget.files));
    onChange?.(event);
  }

  return (
    <div className="flex min-w-0 flex-wrap items-center gap-3">
      <input
        {...rest}
        ref={inputRef}
        type="file"
        aria-describedby={[describedBy, nameId].filter(Boolean).join(" ")}
        onChange={handleChange}
        className="peer sr-only"
      />
      <label htmlFor={rest.id} className={BUTTON_CLASS}>
        <Icon icon={FileIcon} />
        {t("chooseFile")}
      </label>
      <span
        id={nameId}
        className={`max-w-full min-w-0 truncate text-caption ${summary === null ? "text-text-muted" : "text-text"}`}
      >
        {summary ?? t("noFileChosen")}
      </span>
    </div>
  );
}
