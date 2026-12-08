"use client";

import type { Icon as PhosphorIcon } from "@phosphor-icons/react";
import { Copy, PencilSimple, Trash } from "@phosphor-icons/react/ssr";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useActionState, useState, type ComponentPropsWithoutRef } from "react";
import { useFormStatus } from "react-dom";

import { Button } from "../../components/button";
import { SECONDARY_LINK_CLASS } from "../../components/data-display";
import { Icon } from "../../components/icon";
import { MAX_LABEL_LENGTH } from "../../domain/modification-label";
import { CONTROL_CLASS, FormField } from "../form-field";
import { Modal } from "../modal";
import { useFocusFirstError } from "../use-focus-first-error";
import {
  createScenarioAction,
  deleteScenarioAction,
  duplicateScenarioAction,
  renameScenarioAction,
} from "./actions";
import { COMPARE_PATH } from "./compare/compare-form";
import { validatePath, type ScenarioNameState } from "./scenario-name";

/**
 * The name field, with the rule of the server: 1 to 80 characters once trimmed. The other props
 * are the hint and error links that `FormField` adds.
 */
function NameInput(props: Omit<ComponentPropsWithoutRef<"input">, "name" | "className">) {
  return (
    <input
      {...props}
      name="name"
      type="text"
      required
      maxLength={MAX_LABEL_LENGTH}
      autoComplete="off"
      className={CONTROL_CLASS}
    />
  );
}

/** The one primary of the page (DESIGN 19). Creating opens the new draft. */
export function NewScenarioForm() {
  const t = useTranslations("simulations");
  const common = useTranslations("common");
  const [state, formAction, isPending] = useActionState(createScenarioAction, null);
  const formRef = useFocusFirstError(state);

  return (
    <form
      ref={formRef}
      action={formAction}
      noValidate
      className="grid gap-4 rounded-card bg-surface p-4 @min-[640px]:grid-cols-[minmax(0,1fr)_auto] @min-[640px]:items-end @min-[640px]:p-6"
    >
      <FormField
        id="new-scenario"
        label={t("newName")}
        hint={t("newHint")}
        error={state?.field === "name" ? state.message : undefined}
      >
        <NameInput id="new-scenario" defaultValue={state?.name ?? ""} />
      </FormField>
      <Button type="submit" pending={isPending} pendingLabel={common("pending")}>
        {t("create")}
      </Button>
    </form>
  );
}

const LINK_CLASS =
  "inline-flex min-h-11 items-center rounded-pill px-2 font-medium underline underline-offset-3 hover:decoration-2";
// Full width on a phone, stacked above the icon buttons (DESIGN 19).
const PAGE_BUTTON_CLASS = "w-full @min-[640px]:mr-2 @min-[640px]:w-auto";

export const ICON_BUTTON_CLASS =
  "inline-grid size-11 flex-none place-items-center rounded-full transition-colors";
export const ICON_TONE_CLASS = {
  neutral: "text-text hover:bg-control",
  negative: "text-negative hover:bg-negative-tint",
} as const;

type IconButtonProps = Omit<ComponentPropsWithoutRef<"button">, "className" | "children"> & {
  icon: PhosphorIcon;
  label: string;
  tone?: keyof typeof ICON_TONE_CLASS;
};

/** A 44 px icon button of DESIGN section 8; its label names the action and the scenario. */
export function IconButton({ icon, label, tone = "neutral", ...rest }: IconButtonProps) {
  return (
    <button
      {...rest}
      aria-label={label}
      className={`${ICON_BUTTON_CLASS} ${ICON_TONE_CLASS[tone]}`}
    >
      <Icon icon={icon} />
    </button>
  );
}

/** Ignores a second click while the duplicate runs, so one press makes one copy. */
function DuplicateButton({ label }: { label: string }) {
  const { pending } = useFormStatus();

  return (
    <IconButton
      type="submit"
      icon={Copy}
      label={label}
      aria-busy={pending ? true : undefined}
      onClick={(event) => {
        if (pending) event.preventDefault();
      }}
    />
  );
}

/** "Keep it" takes the first focus: the safe answer comes first (DESIGN 8). */
export function KeepItButton({ onClick }: { onClick: () => void }) {
  const t = useTranslations("simulations");

  return (
    <Button
      type="button"
      variant="secondary"
      // The native attribute: `showModal()` runs after React's own autoFocus and would otherwise
      // focus the first control, the name field of the rename dialog.
      ref={(node) => node?.setAttribute("autofocus", "")}
      onClick={onClick}
    >
      {t("keepIt")}
    </Button>
  );
}

function RenameForm({ id, name, onDone }: { id: number; name: string; onDone: () => void }) {
  const t = useTranslations("simulations");
  const common = useTranslations("common");
  const [state, formAction, isPending] = useActionState(
    async (previous: ScenarioNameState | null, formData: FormData) => {
      const result = await renameScenarioAction(id, previous, formData);
      // Renamed, or refused for a reason told in a toast: the dialog has nothing left to say.
      if (result?.field === undefined) onDone();
      return result;
    },
    null,
  );
  const formRef = useFocusFirstError(state);
  const fieldId = `rename-scenario-${id}`;

  return (
    <form ref={formRef} action={formAction} noValidate className="flex flex-col gap-4">
      <FormField
        id={fieldId}
        label={t("renameField")}
        error={state?.field === "name" ? state.message : undefined}
      >
        <NameInput id={fieldId} defaultValue={state?.name ?? name} />
      </FormField>
      <div className="flex flex-wrap justify-end gap-2">
        <KeepItButton onClick={onDone} />
        <Button type="submit" pending={isPending} pendingLabel={common("pending")}>
          {t("rename")}
        </Button>
      </div>
    </form>
  );
}

export interface ScenarioActionsProps {
  id: number;
  name: string;
  isDraft: boolean;
  /** The sentence of the delete dialog, written on the server with the counts. */
  deleteMessage: string;
  /** Right-aligned in the table, left-aligned in the phone rows and on the scenario page. */
  align: "start" | "end";
  /** On the page of the scenario: a delete goes back to the list. */
  leaveOnDelete?: boolean;
}

type OpenDialog = "rename" | "delete" | null;

/**
 * "Compare" (drafts only, D11), "Validate" on the draft page, then Rename (drafts only), Duplicate and Delete. "Compare" is a
 * link button in the list and a secondary button on the scenario page (DESIGN 19). In the table, the place of Rename stays empty on a
 * validated row, so the other icons keep their column from row to row (DESIGN 19).
 */
export function ScenarioActions({
  id,
  name,
  isDraft,
  deleteMessage,
  align,
  leaveOnDelete = false,
}: ScenarioActionsProps) {
  const t = useTranslations("simulations");
  const [open, setOpen] = useState<OpenDialog>(null);
  const close = () => setOpen(null);

  return (
    // Only the page header wraps: in the table the actions stay on one line, so the rows keep their height.
    <div
      className={`flex gap-1 ${leaveOnDelete ? "flex-wrap" : ""} ${align === "end" ? "justify-end" : "justify-start"}`}
    >
      {isDraft ? (
        <Link
          href={`${COMPARE_PATH}?s=${id}`}
          aria-label={t("compareLabel", { name })}
          // Only the scenario page leaves on delete, and there "Compare" is a secondary button.
          className={leaveOnDelete ? `${SECONDARY_LINK_CLASS} ${PAGE_BUTTON_CLASS}` : LINK_CLASS}
        >
          {t("compareAction")}
        </Link>
      ) : null}
      {isDraft && leaveOnDelete ? (
        // On the draft page only: the list leads to the comparison first (DESIGN section 20).
        <Link
          href={validatePath(id)}
          aria-label={t("validateLabel", { name })}
          className={`${SECONDARY_LINK_CLASS} ${PAGE_BUTTON_CLASS}`}
        >
          {t("validateAction")}
        </Link>
      ) : null}
      {isDraft ? (
        <IconButton
          type="button"
          icon={PencilSimple}
          label={t("renameLabel", { name })}
          onClick={() => setOpen("rename")}
        />
      ) : align === "end" ? (
        // Only the table keeps the place, so the icons stay in their columns (DESIGN 19).
        <span aria-hidden="true" className="size-11 flex-none" />
      ) : null}
      <form action={duplicateScenarioAction.bind(null, id)}>
        <DuplicateButton label={t("duplicateLabel", { name })} />
      </form>
      <IconButton
        type="button"
        icon={Trash}
        tone="negative"
        label={t("deleteLabel", { name })}
        onClick={() => setOpen("delete")}
      />

      <Modal isOpen={open === "rename"} onClose={close} title={t("renameLabel", { name })}>
        <RenameForm id={id} name={name} onDone={close} />
      </Modal>
      <Modal isOpen={open === "delete"} onClose={close} title={t("deleteTitle", { name })}>
        <form
          action={deleteScenarioAction.bind(null, id, leaveOnDelete)}
          className="flex flex-col gap-4"
        >
          <p>{deleteMessage}</p>
          <div className="flex flex-wrap justify-end gap-2">
            <KeepItButton onClick={close} />
            <Button type="submit" variant="destructive" onClick={close}>
              {t("delete")}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
