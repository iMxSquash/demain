import type { Icon as PhosphorIcon } from "@phosphor-icons/react";
import type { ComponentPropsWithoutRef } from "react";

import { Icon } from "./icon";
import { roundButtonClass } from "./round-button";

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

/** A 44 px place that keeps the icons in columns when a button is not drawn (DESIGN 19). */
export function IconButtonSlot() {
  return <span aria-hidden="true" className="size-11 flex-none" />;
}
