import { Amount } from "../components/amount";
import type { TextPart } from "./trajectory-types";

/** Renders text parts, each amount in `Amount` so Hide amounts blurs it and silences it. */
export function TextParts({ parts }: { parts: readonly TextPart[] }) {
  return parts.map((part, position) =>
    typeof part === "string" ? part : <Amount key={position}>{part.amount}</Amount>,
  );
}

/** The hint of a chart's plot and the polite live region that reads the month out. */
export function ReadingStatus({
  hintId,
  hint,
  announced,
}: {
  hintId: string;
  hint: string;
  announced: TextPart[];
}) {
  return (
    <>
      <p id={hintId} className="sr-only">
        {hint}
      </p>
      <p aria-live="polite" className="sr-only">
        <TextParts parts={announced} />
      </p>
    </>
  );
}
