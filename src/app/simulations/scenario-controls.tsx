"use client";

import type { Icon as PhosphorIcon } from "@phosphor-icons/react";
import { Copy, PencilSimple, Trash } from "@phosphor-icons/react/ssr";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useActionState, useState, type ComponentPropsWithoutRef } from "react";
import { useFormStatus } from "react-dom";

import { Button, buttonClass } from "../../components/button";
import { Icon } from "../../components/icon";
import { roundButtonClass } from "../../components/round-button";
import { MAX_LABEL_LENGTH } from "../../domain/modification-label";
import { CONTROL_CLASS, FormField } from "../form-field";
import { afterSubmit, ConfirmationBody, Modal } from "../modal";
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
    <form ref={formRef} action={formAction} noValidate className="group @container">
      <div className="grid gap-4 @min-[520px]:grid-cols-[minmax(0,1fr)_auto] @min-[520px]:items-end">
        <FormField
          id="new-scenario"
          label={t("newName")}
          hint={t("newHint")}
          error={state?.field === "name" ? state.message : undefined}
        >
          <NameInput id="new-scenario" defaultValue={state?.name ?? ""} />
        </FormField>
        <Button
          type="submit"
          pending={isPending}
          pendingLabel={common("pending")}
          // Centred on the 48 px field, above the line of an error when there is one.
          className="@min-[520px]:mb-0.5 @min-[520px]:group-has-[[role=alert]]:mb-6.5"
        >
          {t("create")}
        </Button>
      </div>
    </form>
  );
}

// Full width on a phone, stacked above the icon buttons (DESIGN 29).
const PAGE_BUTTON_CLASS = `${buttonClass("secondary")} max-[761px]:w-full`;

type IconButtonProps = Omit<ComponentPropsWithoutRef<"button">, "className" | "children"> & {
  icon: PhosphorIcon;
  /** Its name: the action and what it acts on. */
  label: string;
  /** The verb alone. */
  tip: string;
  tone?: "neutral" | "negative";
};

/** A plain round icon button with its tooltip (DESIGN section 25, "Row actions"). */
export function IconButton({ icon, label, tip, tone = "neutral", ...rest }: IconButtonProps) {
  return (
    <button {...rest} aria-label={label} data-tip={tip} className={roundButtonClass("plain", tone)}>
      <Icon icon={icon} />
    </button>
  );
}

/** Ignores a second click while the duplicate runs, so one press makes one copy. */
function DuplicateButton({ name }: { name: string }) {
  const t = useTranslations("simulations");
  const { pending } = useFormStatus();

  return (
    <IconButton
      type="submit"
      icon={Copy}
      label={t("duplicateLabel", { name })}
      tip={t("duplicate")}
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
    <form ref={formRef} action={formAction} noValidate className="flex flex-col gap-5">
      <FormField
        id={fieldId}
        label={t("renameField")}
        error={state?.field === "name" ? state.message : undefined}
      >
        <NameInput id={fieldId} defaultValue={state?.name ?? name} />
      </FormField>
      <div className="flex flex-wrap justify-end gap-3">
        <KeepItButton onClick={onDone} />
        <Button type="submit" pending={isPending} pendingLabel={common("pending")}>
          {t("rename")}
        </Button>
      </div>
    </form>
  );
}

interface ScenarioActionsProps {
  id: number;
  name: string;
  isDraft: boolean;
  /** The sentence of the delete dialog, written on the server with the counts. */
  deleteMessage: string;
  /** On the page of the scenario: its buttons and layout, and a delete goes back to the list. */
  leaveOnDelete?: boolean;
}

type OpenDialog = "rename" | "delete" | null;

/**
 * "Compare" (drafts only, D11), "Validate" on the draft page, then Rename (drafts only), Duplicate
 * and Delete. "Compare" is a link button in the list and a secondary button in the title row of the
 * scenario page (DESIGN 29). In the table, the place of Rename stays empty on a validated row, so
 * the other icons keep their column from row to row.
 */
export function ScenarioActions({
  id,
  name,
  isDraft,
  deleteMessage,
  leaveOnDelete = false,
}: ScenarioActionsProps) {
  const t = useTranslations("simulations");
  const [open, setOpen] = useState<OpenDialog>(null);
  const close = () => setOpen(null);

  const icons = (
    <>
      {isDraft ? (
        <IconButton
          type="button"
          icon={PencilSimple}
          label={t("renameLabel", { name })}
          tip={t("rename")}
          onClick={() => setOpen("rename")}
        />
      ) : leaveOnDelete ? null : (
        <span aria-hidden="true" className="size-11 flex-none @max-[561px]:hidden" />
      )}
      <form action={duplicateScenarioAction.bind(null, id)}>
        <DuplicateButton name={name} />
      </form>
      <IconButton
        type="button"
        icon={Trash}
        tone="negative"
        label={t("deleteLabel", { name })}
        tip={t("delete")}
        onClick={() => setOpen("delete")}
      />
    </>
  );
  const compareLink = isDraft ? (
    <Link
      href={`${COMPARE_PATH}?s=${id}`}
      aria-label={t("compareLabel", { name })}
      className={
        leaveOnDelete
          ? PAGE_BUTTON_CLASS
          : // 12 px on the left once stacked: the cell is pulled by the padding of an icon button.
            `${buttonClass("link")} mr-2 @max-[561px]:ml-3`
      }
    >
      {t("compareAction")}
    </Link>
  ) : null;

  return (
    <>
      {leaveOnDelete ? (
        <>
          {compareLink}
          {isDraft ? (
            // On the draft page only: the list leads to the comparison first (DESIGN section 20).
            <Link
              href={validatePath(id)}
              aria-label={t("validateLabel", { name })}
              className={PAGE_BUTTON_CLASS}
            >
              {t("validateAction")}
            </Link>
          ) : null}
          {/* On a phone the first icon lines up with the text: 12 px of its 44 px are around it. */}
          <div className="row-actions max-[761px]:-ml-3">{icons}</div>
        </>
      ) : (
        <div className="row-actions items-center">
          {compareLink}
          {icons}
        </div>
      )}

      <Modal isOpen={open === "rename"} onClose={close} title={t("renameLabel", { name })}>
        <RenameForm id={id} name={name} onDone={close} />
      </Modal>
      <Modal isOpen={open === "delete"} onClose={close} title={t("deleteTitle", { name })}>
        <form action={deleteScenarioAction.bind(null, id, leaveOnDelete)}>
          <ConfirmationBody message={deleteMessage}>
            <KeepItButton onClick={close} />
            <Button type="submit" variant="destructive" onClick={afterSubmit(close)}>
              {t("delete")}
            </Button>
          </ConfirmationBody>
        </form>
      </Modal>
    </>
  );
}
