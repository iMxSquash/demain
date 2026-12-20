"use client";

import { ArrowsLeftRight } from "@phosphor-icons/react/ssr";
import { useLocale, useTranslations } from "next-intl";
import type { ComponentProps, PointerEvent } from "react";

import { Icon } from "../../components/icon";
import { currencySymbol } from "../../domain/money";
import { AmountInput } from "../amount-input";

type AmountDisplayInputProps = Omit<ComponentProps<typeof AmountInput>, "className"> & {
  /** An uncoloured minus (an expense), a green plus (money coming in), or the transfer icon. */
  direction: "out" | "in" | "neutral";
  currency: string;
};

// The sign, the figure and the symbol share one grid row, whatever the figure's width; the live
// message of the amount rule takes the row under. The input is the grid's own item: the wrapper
// of `AmountInput` is flattened with `contents`. A refused step draws a 2 px `negative` rule under
// the figure (DESIGN section 27, "Step error"); the focus ring is 4 px out, radius 12 px.
const GROUP_CLASS =
  "grid min-h-16 grid-cols-[auto_auto_auto] items-baseline justify-center gap-x-1.5 border-b-2 border-transparent pt-2 pb-2.5 " +
  "text-display font-light max-[761px]:text-display-compact " +
  "[&>div]:contents [&_input]:col-start-2 [&_input]:row-start-1 [&_p]:col-span-3 [&_p]:row-start-2 [&_p]:justify-center [&_p]:pt-2 [&_p]:text-caption [&_p]:tracking-[0] " +
  "focus-within:rounded-[12px] focus-within:outline-2 focus-within:outline-offset-4 focus-within:outline-focus " +
  "has-[[aria-invalid=true]]:border-negative";
const INPUT_CLASS =
  "field-sizing-content min-w-[1ch] border-0 bg-transparent p-0 text-center font-light [font-size:inherit] " +
  "[letter-spacing:inherit] leading-none text-inherit tabular-nums outline-none placeholder:text-text-muted " +
  // WCAG 2.5.8: on the phone layout the input is at least 44 px wide, even when empty.
  "@max-[759px]:min-w-11";

export const SIGN = { out: "\u2212", in: "+", neutral: "" } as const;
/** Money in is `positive`, sign and digits; money out and a transfer stay uncoloured (section 27). */
export const SIGN_TONE = { out: "", in: "text-positive", neutral: "" } as const;

// The figure grows with its content, so a press beside it (the sign, the symbol, the empty
// space of the row) would miss the input: it focuses the input instead, as a label would.
function focusInputOnAreaPress(event: PointerEvent<HTMLDivElement>) {
  const input = event.currentTarget.querySelector("input");
  if (input === null || event.target === input) return;
  event.preventDefault();
  input.focus();
}

/**
 * The amount in `display` (DESIGN sections 10 and 27): centred, no box, its sign drawn from the
 * type. It is a control, so Hide amounts leaves it readable.
 */
export function AmountDisplayInput({ direction, currency, ...input }: AmountDisplayInputProps) {
  const locale = useLocale();
  const t = useTranslations("transactions");

  return (
    <div className={`${GROUP_CLASS} ${SIGN_TONE[direction]}`} onPointerDown={focusInputOnAreaPress}>
      {direction === "neutral" ? (
        // Half the display size, muted, named for assistive technology (section 27).
        <span className="col-start-1 row-start-1 self-center text-text-muted [&_svg]:size-7 max-[761px]:[&_svg]:size-6">
          <Icon icon={ArrowsLeftRight} label={t("internalTransfer")} />
        </span>
      ) : (
        <span aria-hidden="true" className="col-start-1 row-start-1">
          {SIGN[direction]}
        </span>
      )}
      <AmountInput {...input} placeholder="0" className={INPUT_CLASS} />
      <span aria-hidden="true" className="col-start-3 row-start-1 text-[0.6em] text-text-muted">
        {currencySymbol(currency, locale)}
      </span>
    </div>
  );
}
