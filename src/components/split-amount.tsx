import { Fragment } from "react";

import type { splitAmount } from "../domain/money";
import { Amount } from "./amount";

/** A large balance whose decimals and symbol are dimmed (DESIGN.md section 22). */
export function SplitAmount({ parts }: { parts: ReturnType<typeof splitAmount> }) {
  return (
    <Amount>
      {parts.map((part, index) =>
        part.isMinor ? (
          <span key={index} className="text-text-dim">
            {part.text}
          </span>
        ) : (
          <Fragment key={index}>{part.text}</Fragment>
        ),
      )}
    </Amount>
  );
}
