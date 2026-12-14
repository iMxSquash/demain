"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";

import { AMOUNTS_COOKIE } from "./amounts-preference";

const ONE_YEAR_IN_SECONDS = 60 * 60 * 24 * 365;

/** Same shape as setThemeAction: a plain form post, so it works without JavaScript. */
export async function setAmountsHiddenAction(formData: FormData): Promise<void> {
  const requested = formData.get("hidden");
  // The value comes from the client: anything but "true" or "false" changes nothing.
  if (requested !== "true" && requested !== "false") return;
  const cookieStore = await cookies();
  if (requested === "true") {
    cookieStore.set(AMOUNTS_COOKIE, "hidden", {
      path: "/",
      maxAge: ONE_YEAR_IN_SECONDS,
      sameSite: "lax",
    });
  } else {
    cookieStore.delete(AMOUNTS_COOKIE);
  }
  revalidatePath("/", "layout");
}
