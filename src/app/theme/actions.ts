"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";

import { PREFERENCE_COOKIE_OPTIONS } from "../preference-cookie";
import { isThemePreference, THEME_COOKIE } from "./theme-preference";

/** Same shape as setLocaleAction: a plain form post, so it works without JavaScript. */
export async function setThemeAction(formData: FormData): Promise<void> {
  const requested = formData.get("theme");
  // The value comes from the client: only a known preference is stored.
  if (!isThemePreference(requested)) return;
  (await cookies()).set(THEME_COOKIE, requested, PREFERENCE_COOKIE_OPTIONS);
  revalidatePath("/", "layout");
}
