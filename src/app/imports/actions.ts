"use server";

import { getTranslations } from "next-intl/server";

import { ImportParseError } from "../../domain/import-row";
import { messageRef } from "../../domain/message";
import { BYTES_PER_MEGABYTE } from "../../i18n/file-size";
import { AccountNotFoundError, getAccount } from "../../ledger/accounts";
import { withDatabase } from "../../storage/with-database";
import { requireSession } from "../auth/session";
import { flashError } from "../feedback/flash";
import { getTranslator } from "../translator";
import { MAX_IMPORT_FILE_BYTES, readMappingFields, type ImportFormState } from "./import-form-data";
import { readImportFile } from "./read-file";
import { readCsv } from "./read-statement";

/**
 * Reads a lone CSV file whose columns were not found, for the mapping form:
 * its first rows and the fields to start from. Records nothing: once mapped,
 * the file is read again and goes through the review like any other (ADR-016).
 */
export async function readMappingAction(formData: FormData): Promise<ImportFormState> {
  await requireSession();
  const [t, translate] = await Promise.all([getTranslations("imports"), getTranslator()]);
  const accountText = String(formData.get("accountId") ?? "");
  const fail = (message: string): ImportFormState => ({
    status: "error",
    message,
    mapping: null,
    rawRows: [],
  });

  // The file first: the account can be read from it, the reverse is not true.
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return fail(file instanceof File ? t("fileEmpty") : t("fileRequired"));
  }
  if (file.size > MAX_IMPORT_FILE_BYTES) {
    return fail(t("fileTooLarge", { max: MAX_IMPORT_FILE_BYTES / BYTES_PER_MEGABYTE }));
  }
  const accountId = Number(accountText);
  if (!Number.isInteger(accountId) || accountId < 1) {
    return fail(t("accountRequired"));
  }

  try {
    const account = withDatabase((db) => getAccount(db, accountId));
    const { format, text } = await readImportFile(await file.arrayBuffer());
    // An OFX statement has no columns to map: the review reads it.
    if (format === "ofx") {
      return fail(translate(messageRef("importFailed")));
    }
    // A mapping sent back read no row: it is shown again as typed, with the rows its separator gives.
    const submitted = readMappingFields(formData);
    const { mapping, rawRows } = readCsv(text, submitted, accountId, account.currency);
    return {
      status: submitted === null ? "mapping" : "error",
      message: submitted === null ? t("mappingNeeded") : t("mappingUnreadable"),
      mapping,
      rawRows,
    };
  } catch (error) {
    if (error instanceof ImportParseError) {
      const message = translate(error.ref);
      return fail(
        error.line === null ? message : t("problemAtLine", { line: error.line, message }),
      );
    }
    if (error instanceof AccountNotFoundError) return fail(translate({ key: "accountGone" }));
    // Unexpected failures are logged with their detail, the user sees a generic message.
    console.error("Reading the file for its mapping failed", error);
    const ref = messageRef("importFailed");
    await flashError(ref);
    return fail(translate(ref));
  }
}
