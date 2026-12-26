import { describe, expect, it } from "vitest";

import {
  formatCapacityMinutes,
  formatDailyCapacity,
  formatWorkingWeekdayLabels,
  isHolidayForCalendar,
  isWorkingDayForCalendar,
  parseHolidayDateList,
  serializeHolidayDates,
} from "./schedule";

describe("schedule helpers", () => {
  it("uses the chosen language for daily capacity units", () => {
    expect(formatDailyCapacity(60, "en")).toBe("1 hr/day");
    expect(formatDailyCapacity(60, "sw")).toBe("saa 1 kwa siku");
    expect(formatDailyCapacity(60, "ar")).toBe("١ س يوميًا");
  });

  it("parses, sorts, and deduplicates holiday dates", () => {
    const parsed = parseHolidayDateList("2026-07-10\n2026-07-01, 2026-07-10");

    expect(parsed.invalidEntries).toEqual([]);
    expect(parsed.dates).toEqual(["2026-07-01", "2026-07-10"]);
    expect(serializeHolidayDates(parsed.dates)).toBe("2026-07-01\n2026-07-10");
  });

  it("reports invalid holiday entries", () => {
    const parsed = parseHolidayDateList("2026-07-10\n2026-13-01\nnope");

    expect(parsed.dates).toEqual(["2026-07-10"]);
    expect(parsed.invalidEntries).toEqual(["2026-13-01", "nope"]);
  });

  it("marks holidays and non-working weekdays correctly", () => {
    const workCalendar = {
      id: "calendar-1",
      project_id: "project-1",
      name: "Field calendar",
      working_weekdays: [0, 1, 2, 3, 4, 5],
      holiday_dates: ["2026-07-10"],
      default_daily_capacity_minutes: 420,
      is_default: false,
      created_at: 0,
      updated_at: 0,
    };

    expect(isWorkingDayForCalendar("2026-07-06", workCalendar)).toBe(true);
    expect(isWorkingDayForCalendar("2026-07-10", workCalendar)).toBe(false);
    expect(isHolidayForCalendar("2026-07-10", workCalendar)).toBe(true);
    expect(isWorkingDayForCalendar("2026-07-12", workCalendar)).toBe(false);
  });

  it("formats weekdays and capacity minutes for display", () => {
    expect(formatWorkingWeekdayLabels([0, 2, 4])).toBe("Mon, Wed, Fri");
    expect(formatCapacityMinutes(480)).toBe("8h");
    expect(formatCapacityMinutes(450)).toBe("7h 30m");
  });

  it.each([
    ["en", "Mon, Wed, Sat"],
    ["fr", "lun., mer. et sam."],
    ["es", "lun, mié, sáb"],
    ["ar", "الاثنين، والأربعاء، والسبت"],
    ["sw", "Jumatatu, Jumatano na Jumamosi"],
    ["hi", "सोम, बुध, शनि"],
  ])("formats working weekdays in Monday-first order for %s", (locale, expected) => {
    expect(formatWorkingWeekdayLabels([5, 0, 0, -1, 2, 7], locale)).toBe(expected);
  });

  it("formats capacity units and keeps zero capacity explicit", () => {
    expect(formatCapacityMinutes(65, "sw")).toBe("saa 1 na dakika 5");
    expect(formatCapacityMinutes(60, "ar")).toBe("١ س");
    expect(formatCapacityMinutes(0, "ar")).toBe("٠ د");
    expect(formatCapacityMinutes(Infinity, "ar")).toBe("٠ د");
  });
});
