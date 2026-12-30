"use server";

import { requireSession } from "../auth/session";
import { failedIdentifiedFile, type IdentifiedFile } from "./file-groups";
import { readStatementAccount } from "./read-statement-account";
import { readUpload } from "./read-upload";

/** Reads which account one file belongs to. Records nothing and needs no account. */
export async function identifyFileAction(formData: FormData): Promise<IdentifiedFile> {
  await requireSession();
  return readUpload<IdentifiedFile>(
    formData,
    (fileName, content) => ({
      fileName,
      status: "ready",
      message: "",
      account: readStatementAccount(content),
    }),
    failedIdentifiedFile,
  );
}
