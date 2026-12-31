import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { dayShownIn } from "../../../src/app/calendar/day-shown";
import {
  onDayRemembered,
  readRememberedDay,
  rememberDay,
  rememberedCalendarHref,
} from "../../../src/app/calendar/remembered-day";

const TODAY = "2026-12-31";

describe("the day a month opens on", () => {
  it("is today in the current month", () => {
    expect(dayShownIn("2026-12", TODAY, null)).toBe(TODAY);
  });

  it("is the remembered day when it is in the month", () => {
    expect(dayShownIn("2026-12", TODAY, "2026-12-08")).toBe("2026-12-08");
    expect(dayShownIn("2026-11", TODAY, "2026-11-30")).toBe("2026-11-30");
  });

  it("is the first day of another month when the remembered day is elsewhere", () => {
    expect(dayShownIn("2027-01", TODAY, null)).toBe("2027-01-01");
    expect(dayShownIn("2027-01", TODAY, "2026-11-08")).toBe("2027-01-01");
  });
});

describe("the remembered day", () => {
  let stored: Map<string, string>;

  beforeEach(() => {
    stored = new Map();
    vi.stubGlobal("sessionStorage", {
      getItem: (key: string) => stored.get(key) ?? null,
      setItem: (key: string, value: string) => stored.set(key, value),
      removeItem: (key: string) => stored.delete(key),
    });
  });

  afterEach(() => vi.unstubAllGlobals());

  it("comes back as it was chosen", () => {
    rememberDay("2026-11-08", TODAY);

    expect(readRememberedDay()).toBe("2026-11-08");
  });

  it("is not frozen when it is today, so that the next day opens on itself", () => {
    rememberDay("2026-11-08", TODAY);
    rememberDay(TODAY, TODAY);

    expect(readRememberedDay()).toBeNull();
  });

  it("tells what shows it, until that stops listening", () => {
    const heard: (string | null)[] = [];
    const stop = onDayRemembered(() => heard.push(readRememberedDay()));

    rememberDay("2026-11-08", TODAY);
    rememberDay(TODAY, TODAY);
    stop();
    rememberDay("2026-11-09", TODAY);

    expect(heard).toEqual(["2026-11-08", null]);
  });

  it("ignores a stored value that is not a date", () => {
    stored.set("calendar-day", "2026-13-45");

    expect(readRememberedDay()).toBeNull();
  });

  it("leads the navigation back to its month, and to today without one", () => {
    expect(rememberedCalendarHref("2026-11-08")).toBe("/calendar?month=2026-11");
    expect(rememberedCalendarHref(null)).toBe("/calendar");
  });
});
