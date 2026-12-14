export const AMOUNTS_COOKIE = "amounts";
export const AMOUNTS_HIDDEN = "hidden";

/** Shown is the default, so a missing or unknown cookie shows the amounts. */
export function areAmountsHidden(cookieValue: string | undefined): boolean {
  return cookieValue === AMOUNTS_HIDDEN;
}
