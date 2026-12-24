import { IDLE_LIFETIME_MS } from "../../auth/sessions";
import { formatDuration } from "../../i18n/dates";
import { LOCALE_COOKIE } from "../../i18n/negotiate";
import { AMOUNTS_COOKIE } from "../amounts/amounts-preference";
import { ACTIVE_COOKIE_MAX_AGE, PENDING_COOKIE_MAX_AGE, SESSION_COOKIE } from "../auth/session";
import { FLASH_MAX_AGE_SECONDS } from "../feedback/flash";
import { FLASH_COOKIE } from "../feedback/flash-codec";
import { PREFERENCE_COOKIE_OPTIONS } from "../preference-cookie";
import { THEME_COOKIE } from "../theme/theme-preference";

/** Every cookie the app sets, for the "About and privacy" page. Names and durations come from the code that sets them. */
export function listCookies(locale: string) {
  const preference = { lifetime: formatDuration(PREFERENCE_COOKIE_OPTIONS.maxAge, locale) };

  return [
    {
      key: "session",
      name: SESSION_COOKIE,
      durations: {
        active: formatDuration(ACTIVE_COOKIE_MAX_AGE, locale),
        idle: formatDuration(IDLE_LIFETIME_MS / 1000, locale),
        pending: formatDuration(PENDING_COOKIE_MAX_AGE, locale),
      },
    },
    { key: "locale", name: LOCALE_COOKIE, durations: preference },
    { key: "theme", name: THEME_COOKIE, durations: preference },
    { key: "amounts", name: AMOUNTS_COOKIE, durations: preference },
    {
      key: "flash",
      name: FLASH_COOKIE,
      durations: { lifetime: formatDuration(FLASH_MAX_AGE_SECONDS, locale) },
    },
  ] as const;
}
