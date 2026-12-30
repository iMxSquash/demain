"use server";

import type { StatementAccount } from "../../domain/account-match";
import { requireSession } from "../auth/session";
import { failedIdentifiedFile } from "./file-groups";
import { readStatementAccount } from "./read-statement-account";
import { readUpload } from "./read-upload";

export interface IdentifiedFile {
  fileName: string;
  status: "ready" | "failed";
  /** Translated; why the file cannot be read when `status` is "failed". */
  message: string;
  /** The account the file is about; null when it gives no number. */
  account: StatementAccount | null;
}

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
