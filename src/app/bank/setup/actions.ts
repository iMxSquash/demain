"use server";

import { z } from "zod";

import { type BankSource, BankSourceError } from "../../../domain/bank-source";
import {
  type BankCredentials,
  BankCredentialsError,
  parseBankCredentials,
  saveBankCredentials,
} from "../../../storage/bank-credentials";
import { parseEnv } from "../../../storage/env";
import { requireSession } from "../../auth/session";
import { refreshData } from "../../data-cache";
import { bankSourceOf, openBankSource } from "../bank-source";
import { readCallbackAddress } from "../public-address";
import { findApplicationId, MAX_APPLICATION_FILE_BYTES } from "./application-file";
import type { SetupCheck } from "./setup-check";

const uploadSchema = z.object({
  files: z.tuple([z.file().min(1).max(MAX_APPLICATION_FILE_BYTES)]),
  // Only typed when the name of the file no longer holds it.
  typedId: z.string().max(200),
});

/** Saves the file only once Enable Banking accepts it: a wrong one never replaces a good one. */
export async function saveBankApplicationAction(formData: FormData): Promise<SetupCheck> {
  await requireSession();
  const upload = uploadSchema.safeParse({
    files: formData.getAll("file"),
    typedId: formData.get("applicationId") ?? "",
  });
  if (!upload.success) return { status: "refused", problem: "keyInvalid" };
  const [file] = upload.data.files;

  let credentials: BankCredentials;
  try {
    credentials = parseBankCredentials({
      applicationId: findApplicationId(upload.data.typedId) ?? findApplicationId(file.name) ?? "",
      privateKeyPem: await file.text(),
    });
  } catch (error) {
    return refusedCredentials(error);
  }

  const check = await checkApplication(bankSourceOf(credentials));
  if (check.status === "refused") return check;
  const dataDir = parseEnv(process.env).DEMAIN_DATA_DIR;
  try {
    saveBankCredentials(dataDir, credentials);
  } catch {
    // The error of the file system holds the path, and Next logs what is thrown here.
    throw new Error("The Enable Banking application could not be saved");
  }
  refreshData();
  return check;
}

/** The same check, with the file already saved. */
export async function checkBankApplicationAction(): Promise<SetupCheck> {
  await requireSession();
  let source: BankSource | null;
  try {
    source = openBankSource();
  } catch (error) {
    return refusedCredentials(error);
  }
  return source === null ? { status: "refused", problem: "keyInvalid" } : checkApplication(source);
}

function refusedCredentials(error: unknown): SetupCheck {
  if (!(error instanceof BankCredentialsError)) throw error;
  return {
    status: "refused",
    problem: error.problem === "idInvalid" ? "idInvalid" : "keyInvalid",
  };
}

async function checkApplication(source: BankSource): Promise<SetupCheck> {
  try {
    const application = await source.getApplication();
    if (!application.isProduction) return { status: "refused", problem: "sandbox" };
    const address = await readCallbackAddress();
    if (address.kind === "blocked" || !application.redirectUrls.includes(address.url)) {
      return { status: "todo", problem: "redirectMissing" };
    }
    return application.isActive ? { status: "ready" } : { status: "todo", problem: "inactive" };
  } catch (error) {
    if (!(error instanceof BankSourceError)) throw error;
    return {
      status: "refused",
      problem: error.reason === "credentialsRefused" ? "credentialsRefused" : "unreachable",
    };
  }
}
