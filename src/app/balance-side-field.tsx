import { useTranslations } from "next-intl";

import { BALANCE_SIDES, type BalanceSide } from "../domain/amount-syntax";
import { FIELD_LABEL_CLASS, FieldError } from "./form-field";

interface BalanceSideFieldProps {
  /** The name of the radios, posted with the form. */
  name: string;
  /** What the form last held: anything but "debit" shows credit, the server's default. */
  value: string;
  /** Only a tampered form can refuse a side: the radios offer no other. */
  error?: string | undefined;
}

const SIGN: Record<BalanceSide, string> = { credit: "+", debit: "\u2212" };

/**
 * The sign of a balance (DESIGN section 25, "Sign control"): + for Credit, − for Debit, the words
 * being the names and the tooltips. The amount is typed without a sign and the server turns Debit
 * into a negative amount. Native radios, so it posts without JavaScript.
 */
export function BalanceSideField({ name, value, error }: BalanceSideFieldProps) {
  const t = useTranslations("common.balanceSide");
  const errorId = `${name}-error`;
  const current: BalanceSide = value === "debit" ? "debit" : "credit";

  return (
    // The key remounts the radios: React does not re-apply a changed defaultChecked after the
    // form reset that follows an action (same reason as ThemeSwitcher).
    <fieldset key={current} className="flex flex-col gap-1.5">
      <legend className={`mb-1.5 ${FIELD_LABEL_CLASS}`}>{t("legend")}</legend>
      {/* A utility class, not an inline style: the CSP forbids style attributes. */}
      <div className="segmented sign self-start [--n:2]">
        {BALANCE_SIDES.map((side) => (
          <label key={side} data-tip={t(side)}>
            <input
              type="radio"
              name={name}
              value={side}
              defaultChecked={side === current}
              aria-describedby={error ? errorId : undefined}
              aria-invalid={error && side === current ? true : undefined}
            />
            <span aria-hidden="true">{SIGN[side]}</span>
            <span className="sr-only">{t(side)}</span>
          </label>
        ))}
      </div>
      {error ? <FieldError id={errorId} message={error} /> : null}
    </fieldset>
  );
}
