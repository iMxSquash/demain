import type { Icon as PhosphorIcon } from "@phosphor-icons/react";
import { CircleNotch } from "@phosphor-icons/react/ssr";
import type { ComponentPropsWithRef } from "react";

import { Button } from "./button";
import { Icon } from "./icon";
import { RowActions } from "./row-actions";

/**
 * A submit button with only an icon (DESIGN.md section 26, "Owner adjustments"): `label` is its
 * tooltip, which ends at its right edge, and its name unless `accessibleName` says more. While it runs
 * with a `pendingLabel`, it takes that name and the waiting icon.
 */
export function IconSubmit({
  icon,
  label,
  accessibleName = label,
  pending = false,
  pendingLabel,
  ...rest
}: Pick<ComponentPropsWithRef<typeof Button>, "ref" | "id" | "onClick" | "pending"> & {
  icon: PhosphorIcon;
  label: string;
  accessibleName?: string;
  pendingLabel?: string | undefined;
}) {
  const isShownPending = pending && pendingLabel !== undefined;

  return (
    <RowActions>
      <Button {...rest} type="submit" variant="icon" pending={pending} data-tip={label}>
        <Icon icon={isShownPending ? CircleNotch : icon} />
        <span className="sr-only">{isShownPending ? pendingLabel : accessibleName}</span>
      </Button>
    </RowActions>
  );
}
