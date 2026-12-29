/**
 * Finds who was paid, or who paid, in the operation text of a bank statement, where the name sits
 * among card numbers, references and mandates. The same merchant then keeps the same label from one
 * month to the next, which the rules and the duplicate detection rely on. Pure functions.
 */

import type { PaymentMode } from "./transaction";

export interface BankLabel {
  label: string;
  /** What the operation text says of the payment; null for a bank fee or a deposit. */
  paymentMode: PaymentMode | null;
}

const CARD = /^CARTE X\d{4} (?:TRANSF )?(REMBT |RETRAIT DAB )?\d{2}\/\d{2} (?:\d{2}H\d{2} )?(.+)$/;
// What follows the merchant: the amount in the currency of the shop, or the online payment mention.
const CARD_DETAILS = / (?:\d[\d.]*,\d{2} [A-Z]{3} |COMMERCE ELECTRONIQUE).*$/;
// A terminal, shop or operation number: never a word, since it holds five digits in a row.
const TRAILING_REFERENCES = /(?: \S*\d{5}\S*)+$/;
/** Fees and deposits: what they are, before the card, the amount or the numbers they carry. */
const BANK_OPERATION = /^(FRAIS .+?(?= CARTE X\d{4} | DE \d)|VRST GAB(?= )|REMISE CHEQUES?(?= ))/;
const DIRECT_DEBIT = /^PRELEVEMENT /;
const TRANSFER = /^(?:\d+ )?VIR /;
const OTHER_PARTY =
  / (?:DE|POUR|POUR CPTE DE): ?(.+?)(?= (?:ID|MOTIF|REF|DATE|CHEZ|IBAN):| MANDAT | \d{2} \d{2} (?:SG|BQ) |$)/;
// The reference sits right after the word on the side that receives, after "REF:" on the side that sends.
const RECEIVED_REFERENCE = /\bVIR (?:INST )?RE(?:CU)? (\d{10,})\b/;
const SENT_REFERENCE = /\bREF: ?(\d{10,})\b/;

const singleSpaced = (text: string) => text.trim().replace(/\s+/g, " ");

/** Null when the text is not one of the operation texts known here: it is then kept as it is. */
export function readBankLabel(text: string): BankLabel | null {
  const raw = singleSpaced(text);

  const [, operation = "", details] = CARD.exec(raw) ?? [];
  if (details !== undefined) {
    const merchant = details.replace(CARD_DETAILS, "").replace(TRAILING_REFERENCES, "");
    return { label: operation + merchant, paymentMode: "card" };
  }

  const operationName = BANK_OPERATION.exec(raw)?.[1];
  if (operationName !== undefined) return { label: operationName, paymentMode: null };

  const paymentMode = DIRECT_DEBIT.test(raw)
    ? "direct_debit"
    : TRANSFER.test(raw)
      ? "transfer"
      : null;
  const party = OTHER_PARTY.exec(raw)?.[1];
  return paymentMode === null || party === undefined ? null : { label: party, paymentMode };
}

/**
 * The bank reference of a transfer, the same in the statements of both accounts; null when there is
 * none. A standing order repeats it every month: it never identifies a transfer on its own.
 */
export function readTransferReference(text: string): string | null {
  const raw = singleSpaced(text);
  if (!TRANSFER.test(raw)) return null;
  return (RECEIVED_REFERENCE.exec(raw) ?? SENT_REFERENCE.exec(raw))?.[1] ?? null;
}

/** The reference of a movement: the operation text is its description when the label was shortened. */
export function transferReferenceOf(movement: {
  label: string;
  description?: string | null;
}): string | null {
  return readTransferReference(movement.description ?? "") ?? readTransferReference(movement.label);
}
