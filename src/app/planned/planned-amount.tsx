import { Amount } from "../../components/amount";
import { formatDisplayAmount } from "../../domain/money";
import { TRANSFER_KIND } from "./planned-item-form-data";

/** The amount of a planned item, uncoloured: its sign is the direction, and a transfer has none. */
export function PlannedAmount({
  kind,
  amount,
  currency,
  locale,
}: {
  kind: string;
  amount: number;
  currency: string;
  locale: string;
}) {
  return (
    <Amount>
      {kind === TRANSFER_KIND
        ? formatDisplayAmount(Math.abs(amount), currency, locale)
        : formatDisplayAmount(amount, currency, locale, "exceptZero")}
    </Amount>
  );
}
