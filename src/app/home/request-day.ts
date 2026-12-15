import { getLocale, getTimeZone } from "next-intl/server";
import { connection } from "next/server";

import { todayIn } from "../../i18n/dates";
import { requireSession } from "../auth/session";

/** Opens each block of Home and Overview: the session is checked, then the clock is read per request. */
export async function readRequestDay(): Promise<{ locale: string; today: string }> {
  await requireSession();
  await connection();
  const [locale, timeZone] = await Promise.all([getLocale(), getTimeZone()]);
  return { locale, today: todayIn(timeZone, new Date()) };
}
