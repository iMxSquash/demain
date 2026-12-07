import { formatAmount } from "../../../domain/money";
import type { PlannedItem, PlannedItemVersion } from "../../../ledger/planned-items";

// The planned items a subscription change or an income change targets (D7, types 1 and 4). Shared
// by the server, which reads the forms, and the fields, which list them: no directive here.

/** The value of the target Select that stands for a new subscription or a new income. */
export const NEW_TARGET = "new";

export interface PlannedItemLookup extends Pick<
  PlannedItem,
  "id" | "name" | "kind" | "accountId" | "startDate" | "endDate" | "cancelled"
> {
  versions: readonly Pick<
    PlannedItemVersion,
    "effectiveFrom" | "repetitionKind" | "repetitionValue" | "amount"
  >[];
}

/**
 * Offered by the forms: neither cancelled nor ended before today (owner, 7 Dec 2026), on an active
 * account, since a change of an item on an archived account applies nothing (D6).
 */
export function isTargetOffered(
  item: PlannedItemLookup,
  today: string,
  accounts: readonly { id: number; archived: boolean }[],
): boolean {
  return (
    !item.cancelled &&
    (item.endDate === null || item.endDate >= today) &&
    accounts.some((account) => account.id === item.accountId && !account.archived)
  );
}

/** A figure with its sign, as DESIGN section 19 shows it once saved: "-€9.99", "+€2,450.00". */
export function signedAmount(minorUnits: number, currency: string, locale: string): string {
  return `${minorUnits > 0 ? "+" : ""}${formatAmount(minorUnits, currency, locale)}`;
}
