import { describe, expect, it } from "vitest";

import { describeRecurringRule, formatDayOffset } from "./recurrence";

describe("formatDayOffset", () => {
  it("formats positive and negative offsets", () => {
    expect(formatDayOffset(3)).toBe("+3d");
    expect(formatDayOffset(-2)).toBe("-2d");
    expect(formatDayOffset(null)).toBe("none");
  });

  it("retains the direction of signed offsets in Arabic, including dual forms", () => {
    expect(formatDayOffset(2, "ar")).toContain("+٢");
    expect(formatDayOffset(-2, "ar")).toContain("-٢");
    expect(formatDayOffset(null, "ar")).toBe("لا يوجد");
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

  it.each([
    ["en", "Every 3 weeks", "no due date"],
    ["fr", "Intervalle de 3 semaines", "sans échéance"],
    ["es", "Cada 3 semanas", "sin fecha de vencimiento"],
    ["ar", "فترة التكرار ٣ أسابيع", "دون تاريخ استحقاق"],
    ["sw", "Kila wiki 3", "hakuna tarehe ya mwisho"],
    ["hi", "हर 3 सप्ताह", "कोई नियत तारीख नहीं"],
  ])("localizes the recurrence and missing deadline for %s", (locale, cadence, noDueDate) => {
    const description = describeRecurringRule({
      frequency: "weekly",
      interval_count: 3,
      start_date_offset_days: 0,
      due_date_offset_days: null
    }, locale);

    const [cadenceDisplay, , dueDisplay] = description.split(" · ");
    expect(cadenceDisplay.replace(/\s/gu, " ")).toBe(cadence);
    expect(dueDisplay).toBe(noDueDate);
  });
});
