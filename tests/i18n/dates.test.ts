import { describe, expect, it } from "vitest";

import {
  capitalizeFirst,
  formatCalendarDate,
  formatDateTime,
  formatDayHeading,
  formatDayMonth,
  formatDuration,
  formatFullCalendarDate,
  formatMonth,
  formatRowDate,
  formatMonthName,
  formatShortMonth,
  formatWeekday,
  formatWeekdayFullDate,
  todayIn,
} from "../../src/i18n/dates";

describe("formatCalendarDate", () => {
  it("writes the same day in every locale", () => {
    expect(formatCalendarDate("2026-03-01", "fr")).toBe("1 mars 2026");
    expect(formatCalendarDate("2026-03-01", "en")).toBe("Mar 1, 2026");
  });
});

describe("formatMonth", () => {
  it("writes the month name and the year", () => {
    expect(formatMonth("2026-03", "fr")).toBe("mars 2026");
    expect(formatMonth("2026-03", "en")).toBe("March 2026");
  });
});

describe("formatMonthName", () => {
  it("writes the month name alone, without the year", () => {
    expect(formatMonthName("2026-11", "fr")).toBe("novembre");
    expect(formatMonthName("2026-11", "en")).toBe("November");
  });
});

describe("formatShortMonth", () => {
  it("abbreviates the month and the year for an axis label", () => {
    expect(formatShortMonth("2026-01", "fr")).toBe("janv. 26");
    expect(formatShortMonth("2026-01", "en")).toBe("Jan 26");
  });
});

describe("formatDayMonth", () => {
  it("writes the day and the short month, without the year", () => {
    expect(formatDayMonth("2026-11-29", "fr")).toBe("29 nov.");
    expect(formatDayMonth("2026-11-29", "en")).toBe("Nov 29");
  });
});

describe("todayIn", () => {
  const JUST_AFTER_MIDNIGHT_IN_PARIS = new Date("2026-03-14T23:30:00Z");

  it("reads the calendar date in the given time zone", () => {
    expect(todayIn("Europe/Paris", JUST_AFTER_MIDNIGHT_IN_PARIS)).toBe("2026-03-15");
    expect(todayIn("UTC", JUST_AFTER_MIDNIGHT_IN_PARIS)).toBe("2026-03-14");
  });
});

describe("formatDateTime", () => {
  const INSTANT = new Date("2026-12-24T09:30:00.000Z");

  it("writes the date and time in the given time zone and locale", () => {
    expect(formatDateTime(INSTANT, "Europe/Paris", "en")).toBe("Dec 24, 2026, 10:30 AM");
    expect(formatDateTime(INSTANT, "Europe/Paris", "fr")).toBe("24 déc. 2026, 10:30");
    expect(formatDateTime(INSTANT, "UTC", "en")).toBe("Dec 24, 2026, 9:30 AM");
  });
});

describe("formatFullCalendarDate", () => {
  it("writes the weekday with the day, whatever the zone of the viewer", () => {
    expect(formatFullCalendarDate("2026-11-17", "fr")).toBe("mardi 17 novembre 2026");
    expect(formatFullCalendarDate("2026-11-17", "en")).toBe("Tuesday, November 17, 2026");
  });
});

describe("formatWeekdayFullDate", () => {
  it("writes the short weekday, the day and the year", () => {
    expect(formatWeekdayFullDate("2026-12-08", "fr")).toBe("mar. 8 déc. 2026");
    expect(formatWeekdayFullDate("2026-12-08", "en")).toBe("Tue, Dec 8, 2026");
  });
});

describe("formatWeekday", () => {
  it("names a weekday from 0 (Sunday) to 6, short or long", () => {
    expect(formatWeekday(0, "fr", "long")).toBe("dimanche");
    expect(formatWeekday(1, "fr", "short")).toBe("lun.");
    expect(formatWeekday(6, "en", "long")).toBe("Saturday");
    expect(formatWeekday(3, "en", "short")).toBe("Wed");
  });
});

describe("capitalizeFirst", () => {
  it("starts a French date with a capital", () => {
    expect(capitalizeFirst("jeudi 10 décembre 2026", "fr")).toBe("Jeudi 10 décembre 2026");
  });
});

describe("formatRowDate", () => {
  it("leaves the year out only when it is that of today", () => {
    expect(formatRowDate("2026-11-29", "2026-12-20", "en")).toBe("Nov 29");
    expect(formatRowDate("2025-11-29", "2026-12-20", "en")).toBe("Nov 29, 2025");
  });
});

describe("formatDayHeading", () => {
  it("starts with a capital and leaves the year out only when it is that of today", () => {
    expect(formatDayHeading("2026-12-11", "2026-12-20", "en")).toBe("Friday, December 11");
    expect(formatDayHeading("2026-12-11", "2026-12-20", "fr")).toBe("Vendredi 11 décembre");
    expect(formatDayHeading("2025-12-11", "2026-12-20", "en")).toBe("Thursday, December 11, 2025");
  });
});

describe("formatDuration", () => {
  it("uses the largest unit that divides the duration exactly", () => {
    expect(formatDuration(31_536_000, "en")).toBe("1 year");
    expect(formatDuration(2_592_000, "en")).toBe("30 days");
    expect(formatDuration(7200, "en")).toBe("2 hours");
    expect(formatDuration(300, "en")).toBe("5 minutes");
    expect(formatDuration(90, "en")).toBe("90 seconds");
  });
});
