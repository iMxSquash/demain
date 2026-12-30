import { getTranslations } from "next-intl/server";

import { ImportParseError } from "../../domain/import-row";
import { messageRef } from "../../domain/message";
import { BYTES_PER_MEGABYTE } from "../../i18n/file-size";
import { AccountNotFoundError } from "../../ledger/accounts";
import { getTranslator } from "../translator";
import { MAX_FILE_NAME_LENGTH } from "./commit-request";
import { MAX_IMPORT_FILE_BYTES } from "./import-form-data";
import { readImportFile, type ImportFileText } from "./read-file";

/**
 * Checks and reads the one file of a request, then hands it to `read`. Whatever stops it there or
 * in `read` goes to `fail`, translated: a file that cannot be read never stops the next ones.
 */
export async function readUpload<T>(
  formData: FormData,
  read: (fileName: string, content: ImportFileText) => T,
  fail: (fileName: string, message: string) => T,
): Promise<T> {
  const [t, translate] = await Promise.all([getTranslations("imports"), getTranslator()]);
  const file = formData.get("file");
  if (!(file instanceof File)) return fail("", t("fileEmpty"));
  const fileName = file.name.slice(0, MAX_FILE_NAME_LENGTH);
  if (file.size === 0) return fail(fileName, t("fileEmpty"));
  if (file.size > MAX_IMPORT_FILE_BYTES) {
    return fail(fileName, t("fileTooLarge", { max: MAX_IMPORT_FILE_BYTES / BYTES_PER_MEGABYTE }));
  }

  try {
    return read(fileName, await readImportFile(await file.arrayBuffer()));
  } catch (error) {
    if (error instanceof ImportParseError) {
      const message = translate(error.ref);
      return fail(
        fileName,
        error.line === null ? message : t("problemAtLine", { line: error.line, message }),
      );
    }
    if (error instanceof AccountNotFoundError) {
      return fail(fileName, translate({ key: "accountGone" }));
    }
    // Unexpected failures are logged with their detail, the user sees a generic message.
    console.error("Reading an uploaded statement failed", error);
    return fail(fileName, translate(messageRef("importFailed")));
  }
}
