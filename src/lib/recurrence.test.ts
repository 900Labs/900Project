import { describe, expect, it } from "vitest";

import { describeRecurringRule, formatDayOffset } from "./recurrence";

describe("formatDayOffset", () => {
  it("formats positive and negative offsets", () => {
    expect(formatDayOffset(3)).toBe("+3d");
    expect(formatDayOffset(-2)).toBe("-2d");
    expect(formatDayOffset(null)).toBe("none");
  });
});

describe("describeRecurringRule", () => {
  it("describes the cadence and offsets", () => {
    expect(
      describeRecurringRule({
        frequency: "weekly",
        interval_count: 2,
        start_date_offset_days: 0,
        due_date_offset_days: 5
      })
    ).toBe("Every 2 weeks · start 0d · due +5d");
  });
});
