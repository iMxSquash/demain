import type { Icon as PhosphorIcon } from "@phosphor-icons/react";
import { CircleNotch } from "@phosphor-icons/react/ssr";
import type { ComponentPropsWithRef } from "react";

import { Button } from "./button";
import { Icon } from "./icon";

/**
 * A submit button with only an icon (DESIGN.md section 26, "Owner adjustments"): `label` is its
 * tooltip, which ends at its right edge, and its name unless `aria-label` says more. While it runs
 * with a `pendingLabel`, it takes that name and the waiting icon.
 */
export function IconSubmit({
  icon,
  label,
  "aria-label": name = label,
  pending = false,
  pendingLabel,
  ...rest
}: Pick<ComponentPropsWithRef<typeof Button>, "ref" | "id" | "onClick" | "pending"> & {
  icon: PhosphorIcon;
  label: string;
  "aria-label"?: string;
  pendingLabel?: string | undefined;
}) {
  const isShownPending = pending && pendingLabel !== undefined;

  return (
    <div className="row-actions">
      <Button
        {...rest}
        type="submit"
        variant="icon"
        pending={pending}
        aria-label={isShownPending ? pendingLabel : name}
        data-tip={label}
      >
        <Icon icon={isShownPending ? CircleNotch : icon} />
      </Button>
    </div>
  );
}
