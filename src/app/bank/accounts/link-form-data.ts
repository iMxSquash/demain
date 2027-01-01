import { z } from "zod";

import type { BankLink } from "../../../ledger/bank-connections";
import { ID_PATTERN } from "../../search/search-params";

/** The value of "Do not synchronise". An empty value is a choice left to make. */
export const IGNORE_CHOICE = "ignore";

const FIELD_PREFIX = "account-";

export const linkFieldName = (bankAccountId: number) => `${FIELD_PREFIX}${bankAccountId}`;

/** One bank account of the form. Holds no IBAN, `uid` nor hash: it goes to the browser. */
export interface LinkField {
  bankAccountId: number;
  /** The name given by the bank. */
  name: string;
  /** Its name and its last characters, as shown. */
  title: string;
  /** The last 4 characters of its number. */
  digits: string | null;
  /** Null when every account has the same one. */
  currency: string | null;
  /** The id of an account of Demain, `IGNORE_CHOICE`, or empty when nothing is chosen. */
  value: string;
  options: {
    id: number;
    name: string;
    /** The first day whose movements are received, ready to show. */
    from: string;
  }[];
}

export interface LinkFormState {
  /** What was sent, by field name: React resets the form after its action. */
  values: Record<string, string>;
  /** The error of each refused field, by field name. */
  errors: Record<string, string>;
  /** A refusal that no field explains. */
  message?: string;
}

const idSchema = z.string().regex(ID_PATTERN).transform(Number);
const choiceSchema = z.union([z.literal(IGNORE_CHOICE).transform(() => null), idSchema]);

export function readSubmittedLinks(formData: FormData): Record<string, string> {
  return Object.fromEntries(
    [...formData].filter(
      (entry): entry is [string, string] =>
        entry[0].startsWith(FIELD_PREFIX) && typeof entry[1] === "string",
    ),
  );
}

/** The links of the form, without the choices left to make. Null when a value is not one of ours. */
export function parseLinks(values: Record<string, string>): BankLink[] | null {
  const links = Object.entries(values)
    .filter(([, choice]) => choice !== "")
    .map(([name, choice]) => ({
      bankAccountId: idSchema.safeParse(name.slice(FIELD_PREFIX.length)),
      accountId: choiceSchema.safeParse(choice),
    }));
  const valid = links.flatMap(({ bankAccountId, accountId }) =>
    bankAccountId.success && accountId.success
      ? [{ bankAccountId: bankAccountId.data, accountId: accountId.data }]
      : [],
  );
  return valid.length === links.length ? valid : null;
}
