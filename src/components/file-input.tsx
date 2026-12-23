"use client";

import { File as FileIcon } from "@phosphor-icons/react/ssr";
import { useTranslations } from "next-intl";
import {
  useRef,
  useState,
  type ChangeEvent,
  type ComponentPropsWithoutRef,
  type DragEvent,
} from "react";

import { buttonClass } from "./button-class";
import { Icon } from "./icon";
import { useFormReset } from "./use-form-reset";

// The button is the label of the input, so a click or a tap opens the native picker without
// JavaScript. The input stays in the page, visually hidden, and the ring of its focus is drawn on
// the button (DESIGN.md section 25, "Fields").
const BUTTON_CLASS =
  `${buttonClass("secondary")} cursor-pointer shrink-0 ` +
  "peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-focus " +
  "peer-disabled:pointer-events-none peer-disabled:border-border-glass peer-disabled:bg-transparent peer-disabled:text-text-muted";

type FileInputProps = Omit<ComponentPropsWithoutRef<"input">, "type" | "className" | "children"> & {
  /** The same `id` as the field: FormField's label points at the input. */
  id: string;
  /** Also takes the files dropped on it, in a dashed box: for a field that takes several. */
  isDropZone?: boolean;
};

const DROP_ZONE_CLASS =
  "rounded-control border border-dashed border-border-control p-4 data-dragging:border-text data-dragging:bg-control-hover";

export function FileInput({
  onChange,
  isDropZone = false,
  "aria-describedby": describedBy,
  ...rest
}: FileInputProps) {
  const t = useTranslations("common");
  const nameId = `${rest.id}-name`;
  const inputRef = useRef<HTMLInputElement>(null);
  const [summary, setSummary] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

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

  function handleDrop(event: DragEvent) {
    event.preventDefault();
    setIsDragging(false);
    const input = inputRef.current;
    if (input === null || event.dataTransfer.files.length === 0) return;
    input.files = event.dataTransfer.files;
    // Setting the files says nothing: the caller hears of them as if they were picked.
    input.dispatchEvent(new Event("change", { bubbles: true }));
  }
  const dropProps = isDropZone
    ? {
        "data-dragging": isDragging ? "" : undefined,
        onDragOver: (event: DragEvent) => {
          event.preventDefault();
          setIsDragging(true);
        },
        onDragLeave: () => setIsDragging(false),
        onDrop: handleDrop,
      }
    : {};

  return (
    <div
      {...dropProps}
      className={`flex min-w-0 flex-wrap items-center gap-3 ${isDropZone ? DROP_ZONE_CLASS : ""}`}
    >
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
        {t(rest.multiple ? "chooseFiles" : "chooseFile")}
      </label>
      <span
        id={nameId}
        className={`max-w-full min-w-0 truncate text-caption ${summary === null ? "text-text-muted" : "text-text"}`}
      >
        {summary ?? t(isDropZone ? "dropFiles" : "noFileChosen")}
      </span>
    </div>
  );
}
