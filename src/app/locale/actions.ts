"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";

import { listLocales } from "../../i18n/message-files";
import { LOCALE_COOKIE } from "../../i18n/negotiate";
import { PREFERENCE_COOKIE_OPTIONS } from "../preference-cookie";

export async function saveLocaleAction(requested: unknown): Promise<{ saved: boolean }> {
  // The value comes from the client: only a language that ships is accepted.
  if (typeof requested !== "string" || !listLocales().includes(requested)) {
    return { saved: false };
  }
  (await cookies()).set(LOCALE_COOKIE, requested, PREFERENCE_COOKIE_OPTIONS);
  revalidatePath("/", "layout");
  return { saved: true };
}
