import { Amount } from "../components/amount";
import type { TextPart } from "./trajectory-types";

/** Renders text parts, each amount in `Amount` so Hide amounts blurs it and silences it. */
export function TextParts({ parts }: { parts: readonly TextPart[] }) {
  return parts.map((part, position) =>
    typeof part === "string" ? part : <Amount key={position}>{part.amount}</Amount>,
  );
}
