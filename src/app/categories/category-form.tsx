"use client";

import { useTranslations } from "next-intl";
import { useActionState, useId, useState } from "react";

import { Button } from "../../components/button";
import { CATEGORY_COLOR_CLASS } from "../../components/category-colors";
import { categoryIconOf } from "../../components/category-icons";
import { ChoiceChips, type ChipOption } from "../../components/choice-chips";
import { CATEGORY_COLORS, CATEGORY_ICONS, categoryColorOf } from "../../domain/category";
import { useSavedAction } from "../add-dialog";
import { CONTROL_CLASS, FORM_CLASS, FieldError, FormField } from "../form-field";
import { useFocusFirstError } from "../use-focus-first-error";
import type { CategoryFormState } from "./category-form-data";

interface CategoryFormProps {
  action: (
    previous: CategoryFormState | null,
    formData: FormData,
  ) => Promise<CategoryFormState | null>;
  initialName: string;
  initialIcon: string;
  initialColor: string;
  submitLabel: string;
  /** Adds a Cancel button next to the submit one, for a form shown in a modal. */
  onCancel?: () => void;
}

/** A category has a name, an icon and a colour: the icon and the colour come from closed sets. */
export function CategoryForm({
  action,
  initialName,
  initialIcon,
  initialColor,
  submitLabel,
  onCancel,
}: CategoryFormProps) {
  const t = useTranslations("categories");
  const common = useTranslations("common");
  const [state, formAction, isPending] = useActionState(useSavedAction(action), null);
  const formRef = useFocusFirstError(state);
  const [icon, setIcon] = useState(initialIcon);
  const [color, setColor] = useState(categoryColorOf(initialColor));
  const [seenState, setSeenState] = useState(state);
  // The key remounts the radios after a result: the automatic form reset sends them back to
  // their first checked state and React does not re-apply an unchanged `checked`.
  const [resultCount, setResultCount] = useState(0);
  if (state !== seenState) {
    setSeenState(state);
    setResultCount((count) => count + 1);
    if (state !== null) {
      setIcon(state.icon);
      setColor(categoryColorOf(state.color));
    }
  }
  const name = state?.name ?? initialName;
  const nameError = state?.field === "name" ? state.message : undefined;
  const iconError = state?.field === "icon" ? state.message : undefined;
  const colorError = state?.field === "color" ? state.message : undefined;
  const iconOptions: ChipOption[] = CATEGORY_ICONS.map((key) => ({
    value: key,
    label: t(`icons.${key}`),
    icon: categoryIconOf(key),
  }));
  const colorOptions: ChipOption[] = CATEGORY_COLORS.map((key) => ({
    value: key,
    label: t(`colors.${key}`),
    swatch: CATEGORY_COLOR_CLASS[key],
  }));

  // Unique ids: the form also opens in a dialog over a page that can hold its own `name` field.
  const id = useId();

  return (
    <form ref={formRef} action={formAction} className={FORM_CLASS} noValidate>
      <FormField id={`${id}name`} label={t("name")} error={nameError}>
        <input
          id={`${id}name`}
          name="name"
          type="text"
          defaultValue={name}
          required
          autoComplete="off"
          className={CONTROL_CLASS}
        />
      </FormField>

      {/* Five icons a row in the modal. */}
      <div className={onCancel ? "max-w-63" : undefined}>
        <ChoiceChips
          key={resultCount}
          id={`${id}icon`}
          legend={t("icon")}
          name="icon"
          value={icon}
          onChange={setIcon}
          options={iconOptions}
          layout="icons"
          error={iconError}
        />
      </div>

      <ChoiceChips
        key={`color-${resultCount}`}
        id={`${id}color`}
        legend={
          <>
            {/* The chosen name is written out, so the colour never carries the choice alone. */}
            {t.rich("color", {
              color: t(`colors.${color}`),
              chosen: (chunks) => (
                <span aria-hidden="true" className="text-text-muted">
                  {chunks}
                </span>
              ),
            })}
          </>
        }
        name="color"
        value={color}
        onChange={(value) => setColor(categoryColorOf(value))}
        options={colorOptions}
        layout="swatches"
        error={colorError}
      />

      {state !== null && state.field === undefined ? <FieldError message={state.message} /> : null}
      <div className="flex gap-2">
        <Button type="submit" pending={isPending} pendingLabel={common("pending")}>
          {submitLabel}
        </Button>
        {onCancel ? (
          <Button type="button" variant="secondary" onClick={onCancel}>
            {common("cancel")}
          </Button>
        ) : null}
      </div>
    </form>
  );
}
