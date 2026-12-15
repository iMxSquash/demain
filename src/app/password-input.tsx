"use client";

import { Eye, EyeSlash } from "@phosphor-icons/react/ssr";
import { useTranslations } from "next-intl";
import { useState, type AriaAttributes } from "react";

import { Icon } from "../components/icon";
import { roundButtonClass } from "../components/round-button";
import { CONTROL_BOX_CLASS } from "./form-field";

// The 44 px button sits 2 px inside the 48 px control (DESIGN.md section 25, "Fields"): 52 px on the
// right keeps the text clear of it, 1 px less on each side under the thicker invalid border.
const PADDING_CLASS = "pl-4 pr-13 aria-[invalid=true]:pl-3.75 aria-[invalid=true]:pr-12.75";

interface PasswordInputProps {
  id: string;
  name: string;
  autoComplete: string;
  required?: boolean;
  autoFocus?: boolean;
  /** Set by FormField, which clones its one child. */
  "aria-describedby"?: string;
  "aria-invalid"?: AriaAttributes["aria-invalid"];
}

/**
 * A password field with a button that shows or hides what is typed. It stays a real
 * `input` with its own name and autocomplete, so paste and password managers keep working.
 * The label never changes: the state is carried by `aria-pressed`.
 */
export function PasswordInput({ id, ...inputProps }: PasswordInputProps) {
  const t = useTranslations("common");
  const [isVisible, setIsVisible] = useState(false);

  return (
    <div className="relative">
      <input
        id={id}
        type={isVisible ? "text" : "password"}
        // The value is a credential: never kept across a failed submit.
        defaultValue=""
        spellCheck={false}
        className={`${CONTROL_BOX_CLASS} ${PADDING_CLASS}`}
        {...inputProps}
      />
      <button
        type="button"
        aria-label={t("showPassword")}
        aria-controls={id}
        aria-pressed={isVisible}
        onClick={() => setIsVisible((visible) => !visible)}
        // Plain round button inside the field, at its right (DESIGN.md section 25, "Fields").
        className={`absolute top-0.5 right-0.5 ${roundButtonClass("plain")}`}
      >
        <Icon icon={isVisible ? EyeSlash : Eye} />
      </button>
    </div>
  );
}
