import type { StatementAccount } from "../../domain/account-match";
import { digestAccountNumber } from "../../domain/import-digest";
import { readOfxAccount } from "../../domain/import-ofx";
import {
  accountAboveTable,
  accountInHeading,
  type WrittenAccount,
} from "../../domain/statement-account";
import { rowsAboveTable, type ImportFileText } from "./read-file";

function readWrittenAccount({ format, text, heading }: ImportFileText): WrittenAccount | null {
  if (format === "pdf") return accountInHeading(heading);
  if (format === "ofx") return readOfxAccount(text);
  return accountAboveTable(rowsAboveTable(text, format));
}

/** The account a file is about, as the browser may know it: the number itself stays here. */
export function readStatementAccount(file: ImportFileText): StatementAccount | null {
  const written = readWrittenAccount(file);
  return written === null
    ? null
    : { fingerprint: digestAccountNumber(written.number), title: written.title };
}
