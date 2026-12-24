import { expect, it } from "vitest";

import { listCookies } from "../../../src/app/about/cookies";

it("lists every cookie with the name and the durations the code uses", () => {
  expect(listCookies("en")).toEqual([
    {
      key: "session",
      name: "demain_session",
      durations: { active: "30 days", idle: "7 days", pending: "5 minutes" },
    },
    { key: "locale", name: "locale", durations: { lifetime: "1 year" } },
    { key: "theme", name: "theme", durations: { lifetime: "1 year" } },
    { key: "amounts", name: "amounts", durations: { lifetime: "1 year" } },
    { key: "flash", name: "demain_flash", durations: { lifetime: "1 minute" } },
  ]);
});

it("writes the durations in the language of the page", () => {
  const [session, locale] = listCookies("fr");

  expect(session?.durations).toEqual({
    active: "30\u00a0jours",
    idle: "7\u00a0jours",
    pending: "5 minutes",
  });
  expect(locale?.durations).toEqual({ lifetime: "1\u00a0an" });
});
