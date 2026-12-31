import { useEffect, useEffectEvent } from "react";

/**
 * Applies what was typed or chosen before the page was interactive: React keeps it in the control,
 * without a change event.
 */
export function useEarlyChange(
  readControl: () => string | undefined,
  shown: string,
  apply: (value: string) => void,
): void {
  const applyEarly = useEffectEvent(() => {
    const early = readControl();
    if (early !== undefined && early !== shown) apply(early);
  });
  useEffect(() => applyEarly(), []);
}
