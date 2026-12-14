"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";

import { PREFERENCE_COOKIE_OPTIONS } from "../preference-cookie";
import { AMOUNTS_COOKIE, AMOUNTS_HIDDEN } from "./amounts-preference";

/** Same shape as setThemeAction: a plain form post, so it works without JavaScript. */
export async function setAmountsHiddenAction(formData: FormData): Promise<void> {
  const requested = formData.get("hidden");
  // The value comes from the client: anything but "true" or "false" changes nothing.
  if (requested !== "true" && requested !== "false") return;
  const cookieStore = await cookies();
  if (requested === "true") {
    cookieStore.set(AMOUNTS_COOKIE, AMOUNTS_HIDDEN, PREFERENCE_COOKIE_OPTIONS);
  } else {
    cookieStore.delete(AMOUNTS_COOKIE);
  }
  revalidatePath("/", "layout");
}
