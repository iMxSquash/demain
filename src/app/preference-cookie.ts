/** The options of every preference cookie (language, theme, Hide amounts): one year, whole app. */
export const PREFERENCE_COOKIE_OPTIONS = {
  path: "/",
  maxAge: 60 * 60 * 24 * 365,
  sameSite: "lax",
} as const;
