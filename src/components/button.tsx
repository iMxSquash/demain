"use client";

import type { ComponentPropsWithRef, MouseEvent } from "react";

import { BLOCKED_CLASS, buttonClass, type ButtonVariant } from "./button-class";

export { buttonClass, type ButtonVariant };

type ButtonProps = Omit<ComponentPropsWithRef<"button">, "type" | "className"> & {
  // No default: a button that submits a form by accident is worse than a missing prop.
  type: "button" | "submit" | "reset";
  variant?: ButtonVariant;
  /** Layout only (for example `self-start`): a class that sets colour or shape would fight the variant. */
  className?: string;
  /** The action is running: the fill stays, further clicks are ignored and `aria-busy` is announced. */
  pending?: boolean;
  /**
   * Refused for now: it looks disabled but stays focusable, so `aria-describedby` can say why
   * (DESIGN.md section 28). A click does nothing.
   */
  blocked?: boolean;
  /** The ongoing verb shown while pending ("Adding..."). */
  pendingLabel?: string;
};

/**
 * The shared button. `pending` is not `disabled`: the button keeps its fill and its
 * focus (a native `disabled` would drop the focus in the middle of a submit), and the
 * click is cancelled instead, which also stops a second submit from the Enter key.
 */
export function Button({
  variant = "primary",
  className,
  pending = false,
  blocked = false,
  pendingLabel,
  onClick,
  children,
  ...rest
}: ButtonProps) {
  function handleClick(event: MouseEvent<HTMLButtonElement>) {
    if (pending || blocked) {
      event.preventDefault();
      return;
    }
    onClick?.(event);
  }

  return (
    <button
      {...rest}
      onClick={handleClick}
      aria-busy={pending ? true : undefined}
      aria-disabled={pending || blocked ? true : undefined}
      className={[buttonClass(variant), blocked && !pending && BLOCKED_CLASS, className]
        .filter(Boolean)
        .join(" ")}
    >
      {pending && pendingLabel ? pendingLabel : children}
    </button>
  );
}
