import { Eye, EyeSlash } from "@phosphor-icons/react/ssr";

import { Icon } from "../../components/icon";
import { roundButtonClass } from "../../components/round-button";
import { setAmountsHiddenAction } from "./actions";

/**
 * The Hide amounts button of the top bar (DESIGN.md section 22, "Hide amounts"): one submit that
 * posts the opposite state, so it works without JavaScript. The root layout reads the cookie and
 * passes the state down; the name changes with `aria-pressed`, as the spec asks.
 */
export function AmountsToggle({
  hidden,
  hideLabel,
  showLabel,
}: {
  hidden: boolean;
  hideLabel: string;
  showLabel: string;
}) {
  return (
    <form action={setAmountsHiddenAction} className="contents">
      <button
        type="submit"
        name="hidden"
        value={hidden ? "false" : "true"}
        aria-pressed={hidden}
        aria-label={hidden ? showLabel : hideLabel}
        className={roundButtonClass("glass")}
      >
        <Icon icon={hidden ? EyeSlash : Eye} />
      </button>
    </form>
  );
}
