import { getLocale, getTimeZone } from "next-intl/server";
import { cache } from "react";

import { todayIn } from "../../i18n/dates";
import { requireRequest } from "../auth/require-request";

/** Opens each block of Home and Overview. Once per request, so no two blocks can read two days. */
export const readRequestDay = cache(async (): Promise<{ locale: string; today: string }> => {
  await requireRequest();
  const [locale, timeZone] = await Promise.all([getLocale(), getTimeZone()]);
  return { locale, today: todayIn(timeZone, new Date()) };
});
