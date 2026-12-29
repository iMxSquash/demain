"use client";

import { Eye, File as FileIcon, X } from "@phosphor-icons/react/ssr";
import { useLocale, useTranslations } from "next-intl";
import {
  useRef,
  useState,
  type ChangeEvent,
  type ComponentPropsWithoutRef,
  type DragEvent,
} from "react";

import { formatFileSize } from "../i18n/file-size";
import { Button } from "./button";
import { buttonClass } from "./button-class";
import { addFiles, fileKey } from "./chosen-files";
import { FocusKeeper } from "./focus-keeper";
import { Icon } from "./icon";
import { IconButton } from "./icon-button";
import { RowActions } from "./row-actions";
import { TwoLines } from "./two-lines";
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
  /** For a field that takes several: a file was added or removed, or all of them were. */
  onFilesChange?: () => void;
  /** For a field that takes several: opens a preview of one chosen file. */
  onPreview?: (file: File) => void;
};

const DROP_ZONE_CLASS =
  "rounded-control border border-dashed border-border-control p-4 data-dragging:border-text data-dragging:bg-control-hover";

/**
 * A field of one file, or of several with `multiple`: then each choice adds to the files already
 * there, listed under the field with a button to remove them. The native input always holds the
 * whole list, so a form reads it as any file field.
 */
export function FileInput({
  onChange,
  onFilesChange,
  onPreview,
  isDropZone = false,
  "aria-describedby": describedBy,
  ...rest
}: FileInputProps) {
  const t = useTranslations("common");
  const locale = useLocale();
  const nameId = `${rest.id}-name`;
  const inputRef = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [isDragging, setIsDragging] = useState(false);

  // A form reset (the action of a form resets it) clears the files without a change event.
  useFormReset(inputRef, () => setFiles([]));

  // Setting `files` fires no change event, and none must be sent for a removal: `handleChange`
  // would add the earlier files back.
  function writeFiles(next: File[]) {
    const input = inputRef.current;
    if (input === null) return;
    const transfer = new DataTransfer();
    for (const file of next) transfer.items.add(file);
    input.files = transfer.files;
    // Files already there or a closed picker: what the page knows of the files still holds.
    if (next.length === files.length && next.every((file, index) => file === files[index])) return;
    setFiles(next);
    onFilesChange?.();
  }

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    const chosen = [...(event.currentTarget.files ?? [])];
    if (rest.multiple) writeFiles(addFiles(files, chosen));
    else setFiles(chosen);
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

  const summary = rest.multiple
    ? files.length > 0 && t("filesChosen", { count: files.length })
    : files[0]?.name;

  const field = (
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
        {t(rest.multiple ? (files.length > 0 ? "addFiles" : "chooseFiles") : "chooseFile")}
      </label>
      <span
        id={nameId}
        aria-live={rest.multiple ? "polite" : undefined}
        className={`max-w-full min-w-0 truncate text-caption ${summary ? "text-text" : "text-text-muted"}`}
      >
        {summary || t(isDropZone ? "dropFiles" : "noFileChosen")}
      </span>
    </div>
  );
  if (!rest.multiple) return field;

  const rows = files.map((file) => {
    const key = fileKey(file);
    // Encoded: a file name can hold spaces, an id cannot.
    return { file, key, removeId: `${rest.id}-remove-${encodeURIComponent(key)}` };
  });

  return (
    <div className="flex min-w-0 flex-col gap-3">
      {field}
      <FocusKeeper ids={rows.map(({ removeId }) => removeId)} headingId={rest.id} toNextRow>
        {rows.length === 0 ? null : (
          <ul role="list" aria-label={t("chosenFiles")} className="divide-y divide-divider">
            {rows.map(({ file, key, removeId }) => (
              <li key={key} className="flex min-h-16 items-center justify-between gap-4 py-2.5">
                <TwoLines title={file.name} facts={formatFileSize(file.size, locale)} />
                <RowActions>
                  {onPreview === undefined ? null : (
                    <IconButton
                      type="button"
                      aria-haspopup="dialog"
                      icon={Eye}
                      label={t("previewFile", { name: file.name })}
                      tip={t("previewFileTip")}
                      onClick={() => onPreview(file)}
                    />
                  )}
                  <IconButton
                    id={removeId}
                    type="button"
                    icon={X}
                    label={t("removeFile", { name: file.name })}
                    tip={t("removeFileTip")}
                    onClick={() => writeFiles(files.filter((other) => other !== file))}
                  />
                </RowActions>
              </li>
            ))}
          </ul>
        )}
      </FocusKeeper>
      {files.length < 2 ? null : (
        <Button
          type="button"
          variant="secondary"
          className="self-start"
          onClick={() => writeFiles([])}
        >
          {t("removeAllFiles")}
        </Button>
      )}
    </div>
  );
}
