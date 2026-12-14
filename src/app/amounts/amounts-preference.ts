export const AMOUNTS_COOKIE = "amounts";

/** Shown is the default, so a missing or unknown cookie shows the amounts. */
export function areAmountsHidden(cookieValue: string | undefined): boolean {
  return cookieValue === "hidden";
}
