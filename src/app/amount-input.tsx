"use client";

import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useState, type ComponentPropsWithoutRef } from "react";

import { checkAmountSyntax, isAmountDraft, stripAmountSpaces } from "../domain/amount-syntax";
import { type MessageRef, messageRef } from "../domain/message";
import { currencySymbol } from "../domain/money";
import {
  AMOUNT_CONTROL_CLASS,
  CONTROL_BOX_CLASS,
  FIELD_ERROR_CLASS,
  FIELD_SUFFIX_CLASS,
  FieldErrorContent,
} from "./form-field";

type AmountInputProps = Omit<
  ComponentPropsWithoutRef<"input">,
  "type" | "inputMode" | "autoComplete" | "id"
> & { id: string; inputMode?: "decimal" | "none" };

const PASTE_INPUT_TYPES = new Set(["insertFromPaste", "insertFromDrop"]);

type Message = { kind: "refusal" | "invalid"; ref: MessageRef };

/** The first character of `incoming` that no amount can contain once typed at `start`. */
function refusedCharacter(value: string, incoming: string, start: number, end: number) {
  let next = value.slice(0, start);
  const rest = value.slice(end);
  for (const character of incoming) {
    next += character;
    if (!isAmountDraft(next + rest)) return character;
  }
  return null;
}

/**
 * The text field of an amount (DESIGN section 9, "Exact syntax"): it refuses at once any
 * character that no amount can hold, says why in a polite live region, and flags an
 * incomplete value when the field is left. The server applies the same rule from
 * `domain/amount-syntax` and stays the authority.
 */
export function AmountInput({
  id,
  inputMode = "decimal",
  className = AMOUNT_CONTROL_CLASS,
  onBlur,
  ...rest
}: AmountInputProps) {
  const t = useTranslations("feedback");
  const inputRef = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<Message | null>(null);
  const regionId = `${id}-syntax`;
  const describedBy = [rest["aria-describedby"], regionId].filter(Boolean).join(" ");
  const isInvalid = rest["aria-invalid"] === true || rest["aria-invalid"] === "true";
  const isFlagged = message?.kind === "invalid";

  useEffect(() => {
    const current = inputRef.current;
    if (current === null) return;
    // The narrowed type does not reach into `filter`: a constant that cannot be null does.
    const input: HTMLInputElement = current;

    // A native listener: the synthetic React event has no `inputType` and misses drops.
    function filter(event: InputEvent) {
      if (event.isComposing || /^(delete|history)/.test(event.inputType)) return;
      const isPaste = PASTE_INPUT_TYPES.has(event.inputType);
      const data = isPaste ? (event.dataTransfer?.getData("text/plain") ?? "") : (event.data ?? "");
      if (data === "") return;

      const incoming = isPaste ? stripAmountSpaces(data) : data;
      const start = input.selectionStart ?? input.value.length;
      const end = input.selectionEnd ?? start;
      const refused = refusedCharacter(input.value, incoming, start, end);

      if (refused !== null) {
        event.preventDefault();
        setMessage({
          kind: "refusal",
          ref: messageRef("amountCharacterRefused", { character: refused }),
        });
        return;
      }
      setMessage(null);
      if (incoming !== data) {
        event.preventDefault();
        input.setRangeText(incoming, start, end, "end");
        input.dispatchEvent(new Event("input", { bubbles: true }));
      }
    }

    input.addEventListener("beforeinput", filter);
    return () => input.removeEventListener("beforeinput", filter);
  }, []);

  return (
    <div className="flex flex-col">
      <input
        {...rest}
        ref={inputRef}
        id={id}
        className={className}
        type="text"
        inputMode={inputMode}
        autoComplete="off"
        aria-describedby={describedBy}
        aria-invalid={isInvalid || isFlagged ? true : undefined}
        onBlur={(event) => {
          onBlur?.(event);
          const check = checkAmountSyntax(event.currentTarget.value);
          setMessage(check.ok ? null : { kind: "invalid", ref: check.ref });
        }}
      />
      {/* Present and empty from the first render: a polite region created with its text is
          often not announced. */}
      <p
        id={regionId}
        aria-live="polite"
        className={`not-empty:mt-1.5 ${isFlagged ? FIELD_ERROR_CLASS : "text-caption text-text-muted"}`}
      >
        {message === null ? null : isFlagged ? (
          <FieldErrorContent message={t(message.ref.key, message.ref.values)} />
        ) : (
          t(message.ref.key, message.ref.values)
        )}
      </p>
    </div>
  );
}

/** `AmountInput` with the symbol of a known currency at its end (DESIGN.md section 25, "Fields"). */
export function CurrencyAmountInput({
  currency,
  ...input
}: Omit<AmountInputProps, "className"> & { currency: string }) {
  const symbol = currencySymbol(currency, useLocale());
  const paddingRight =
    symbol.length > 2 ? "pr-14 aria-[invalid=true]:pr-13.75" : "pr-11 aria-[invalid=true]:pr-10.75";

  return (
    <div className="relative">
      <AmountInput {...input} className={`${CONTROL_BOX_CLASS} ${paddingRight} text-right`} />
      <span aria-hidden="true" className={FIELD_SUFFIX_CLASS}>
        {symbol}
      </span>
    </div>
  );
}
