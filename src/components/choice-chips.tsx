import type { Icon as PhosphorIcon } from "@phosphor-icons/react";
import type { ReactNode } from "react";

import {
  CHIP_DISC_CLASS,
  CHIP_FILL_CLASS,
  CHIP_ICON_ONLY_SHAPE,
  CHIP_LATER_CLASS,
  CHIP_PILL_SHAPE,
  CHIP_SWATCH_CLASS,
  CHIP_TILE_SHAPE,
  TODAY_MARK_CLASS,
} from "./chip";
import { FIELD_LABEL_CLASS, FieldError } from "../app/form-field";
import { Icon } from "./icon";

export interface ChipOption {
  value: string;
  label: string;
  /** Drawn before the word in a pill, in a 32 px disc above it in a tile, alone in an icon chip. */
  icon?: PhosphorIcon;
  /**
   * "later" (no date or no category yet) is transparent and dashed. "today" carries the today mark,
   * a short bar under its word.
   */
  tone?: "later" | "today";
  /** The background utility of the 24 px swatch drawn in the "swatches" layout. */
  swatch?: string;
  /** Not choosable: drawn dashed and muted, and skipped by the keyboard. */
  disabled?: boolean;
}

interface ChoiceChipsProps {
  id: string;
  legend: ReactNode;
  /** The name of the radios, posted with the form. */
  name: string;
  value: string;
  onChange: (value: string) => void;
  options: readonly ChipOption[];
  /**
   * "tiles" is the grid of 76 px chips of the categories, "row" the pills of the date and the
   * account, "icons" as many 44 px icon-only chips a row as fit, whose word is only read, "swatches" a row of
   * round colour swatches whose word is only read.
   */
  layout: "row" | "tiles" | "icons" | "swatches";
  /** Under the chips, linked to the whole group. */
  hint?: string | undefined;
  /** Another chip at the end of the row, such as the date picker. */
  trailing?: ReactNode;
  error?: string | undefined;
}

// The radio is visually hidden and the label is the chip: the ring goes on the label.
const FOCUS_CLASS =
  "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus";
// Variants, so they win over the resting tone whatever the stylesheet order.
const STATE_CLASS =
  "has-[:checked]:border-primary has-[:checked]:bg-primary has-[:checked]:text-on-primary " +
  "has-[:disabled]:cursor-not-allowed has-[:disabled]:border-dashed has-[:disabled]:border-border-glass has-[:disabled]:bg-transparent has-[:disabled]:text-text-muted";
const SHAPE_CLASS = {
  row: CHIP_PILL_SHAPE,
  tiles: CHIP_TILE_SHAPE,
  icons: CHIP_ICON_ONLY_SHAPE,
} as const;
const GROUP_CLASS = {
  row: "flex flex-wrap gap-2",
  tiles: "grid grid-cols-4 gap-2",
  icons: "grid grid-cols-[repeat(auto-fill,2.75rem)] gap-2",
  swatches: "flex flex-wrap gap-1",
} as const;

// The chosen swatch takes a 2 px ring in the text colour, 3 px away (DESIGN section 22).
const SWATCH_LABEL_CLASS = `group/chip ${CHIP_SWATCH_CLASS} ${FOCUS_CLASS} hover-fine:bg-control-hover`;
const SWATCH_DOT_CLASS =
  "size-6 rounded-pill group-has-[:checked]/chip:outline-2 group-has-[:checked]/chip:outline-offset-3 group-has-[:checked]/chip:outline-text";

/**
 * A group of native radios drawn as chips (DESIGN section 10): one tab stop, arrows to move, and
 * it posts without JavaScript. An error is linked to the group and given to the focus through
 * the checked radio, which is where `useFocusFirstError` looks.
 */
export function ChoiceChips({
  id,
  legend,
  name,
  value,
  onChange,
  options,
  layout,
  hint,
  trailing,
  error,
}: ChoiceChipsProps) {
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const invalidValue = options.find((option) => option.value === value)?.value ?? options[0]?.value;

  return (
    <fieldset aria-describedby={hint ? hintId : undefined} className="flex min-w-0 flex-col gap-3">
      <legend className={`mb-3 ${FIELD_LABEL_CLASS}`}>{legend}</legend>
      <div className={GROUP_CLASS[layout]}>
        {options.map((option) => {
          const { icon } = option;
          const radio = (
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={option.value === value}
              disabled={option.disabled}
              onChange={() => onChange(option.value)}
              // The value comes from the caller: a browser must not restore another one on reload.
              autoComplete="off"
              aria-describedby={error ? errorId : undefined}
              {...(error && option.value === invalidValue ? { "aria-invalid": true } : {})}
              className="sr-only"
            />
          );
          if (layout === "swatches") {
            return (
              <label key={option.value} title={option.label} className={SWATCH_LABEL_CLASS}>
                {radio}
                <span aria-hidden="true" className={`${SWATCH_DOT_CLASS} ${option.swatch ?? ""}`} />
                <span className="sr-only">{option.label}</span>
              </label>
            );
          }
          const isIconOnly = layout === "icons";
          // Written whole: Tailwind only compiles a class it finds as one literal.
          const tone =
            option.tone === "later"
              ? `${CHIP_LATER_CLASS} not-has-[:checked]:not-has-[:disabled]:hover-fine:bg-control-hover`
              : `${CHIP_FILL_CLASS} not-has-[:checked]:not-has-[:disabled]:hover-fine:bg-control-fill-hover`;
          return (
            <label
              key={option.value}
              title={isIconOnly ? option.label : undefined}
              className={`group/chip ${SHAPE_CLASS[layout]} ${tone} ${STATE_CLASS} ${FOCUS_CLASS} ${
                option.tone === "today" ? TODAY_MARK_CLASS : ""
              }`}
            >
              {radio}
              {icon && layout === "tiles" ? (
                <span
                  className={`${CHIP_DISC_CLASS} group-has-[:checked]/chip:border-on-primary/40`}
                >
                  <Icon icon={icon} size={18} />
                </span>
              ) : icon ? (
                <Icon icon={icon} />
              ) : null}
              {/* `wrap-anywhere`: a long word must break inside a narrow tile, whose centred grid sizes the label to it. */}
              <span className={isIconOnly ? "sr-only" : "max-w-full wrap-anywhere"}>
                {option.label}
              </span>
            </label>
          );
        })}
        {trailing}
      </div>
      {hint ? (
        <p id={hintId} className="-mt-1.5 text-caption text-text-muted">
          {hint}
        </p>
      ) : null}
      {error ? <FieldError id={errorId} message={error} /> : null}
    </fieldset>
  );
}
