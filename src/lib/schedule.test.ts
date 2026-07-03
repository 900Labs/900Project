import { describe, expect, it } from "vitest";

import {
  formatCapacityMinutes,
  formatWorkingWeekdayLabels,
  isHolidayForCalendar,
  isWorkingDayForCalendar,
  parseHolidayDateList,
  serializeHolidayDates,
} from "./schedule";

describe("schedule helpers", () => {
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
});
