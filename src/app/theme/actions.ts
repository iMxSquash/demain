"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";

import { PREFERENCE_COOKIE_OPTIONS } from "../preference-cookie";
import { isThemePreference, THEME_COOKIE } from "./theme-preference";

/** The choice of the settings, saved as soon as it is made. */
export async function saveThemeAction(requested: unknown): Promise<{ saved: boolean }> {
  // The value comes from the client: only a known preference is stored.
  if (!isThemePreference(requested)) return { saved: false };
  (await cookies()).set(THEME_COOKIE, requested, PREFERENCE_COOKIE_OPTIONS);
  revalidatePath("/", "layout");
  return { saved: true };
}

/** The button of the top bar: a plain form post, so it works without JavaScript. */
export async function setThemeAction(formData: FormData): Promise<void> {
  await saveThemeAction(formData.get("theme"));
}
