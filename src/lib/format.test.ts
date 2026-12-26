import { describe, expect, it } from "vitest";
import { formatDate, formatDateTime, formatDueDate, formatDuration, formatNumber, parseIntegerInput } from "./format";

describe("formatNumber", () => {
  it.each([
    ["en", "123,456"],
    ["fr", "123\u202f456"],
    ["es", "123.456"],
    ["ar", "١٢٣٬٤٥٦"],
    ["sw", "123,456"],
    ["hi", "1,23,456"],
  ])("formats regional digit grouping for %s", (locale, expected) => {
    expect(formatNumber(123456, locale)).toBe(expected);
  });
});

describe("date formatting", () => {
  it.each([
    ["en", "Jul 4, 2026", "Not available"],
    ["fr", "4 juil. 2026", "Non disponible"],
    ["es", "4 jul 2026", "No disponible"],
    ["ar", "٠٤\u200f/٠٧\u200f/٢٠٢٦", "غير متاح"],
    ["sw", "4 Jul 2026", "Haipatikani"],
    ["hi", "4 जुल॰ 2026", "उपलब्ध नहीं"],
  ])("formats ISO and missing dates for %s", (locale, date, missing) => {
    expect(formatDate("2026-07-04", locale)).toBe(date);
    expect(formatDueDate("2026-07-04", locale)).toContain(date);
    expect(formatDueDate(null, locale) === "No due date").toBe(locale === "en");
    expect(formatDate(null, locale)).toBe(missing);
    expect(formatDateTime(null, locale)).toBe(missing);
  });

  it("preserves invalid ISO text and treats unavailable timestamps as missing", () => {
    expect(formatDate("not-a-date")).toBe("not-a-date");
    expect(formatDate("2026-02-30", "fr")).toBe("2026-02-30");
    expect(formatDateTime(NaN, "fr")).toBe("Non disponible");
    expect(formatDateTime(0, "fr")).toBe("Non disponible");
  });

  it("keeps ISO dates Gregorian when a regional locale uses another calendar", () => {
    expect(formatDate("2026-07-04", "ar-SA")).toContain("٢٠٢٦");
  });
});

describe("formatDuration", () => {
  it.each([
    ["en", "1 hr 5 min"],
    ["fr", "1 h 5 min"],
    ["es", "1 h 5 min"],
    ["ar", "١ س و٥ د"],
    ["sw", "saa 1 na dakika 5"],
    ["hi", "1 घं॰ 5 मि॰"],
  ])("formats elapsed hours and minutes for %s", (locale, expected) => {
    expect(formatDuration(65 * 60_000 + 59_999, locale).replace(/\s/gu, " ")).toBe(expected);
  });

  it("keeps whole-minute and nonnegative timer display", () => {
    expect(formatDuration(59_999)).toBe("0 min");
    expect(formatDuration(-60_000, "ar")).toBe("٠ د");
    expect(formatDuration(3_600_000)).toBe("1h 0m");
  });
});

describe("parseIntegerInput", () => {
  it.each(["", " ", "12.5", "1,000", "١٬٠٠٠", "1\u202f000", "1e2", "0x10", "9007199254740992"])(
    "rejects input outside the whole-number format: %j",
    (value) => expect(parseIntegerInput(value)).toBeNull(),
  );

  it.each([
    ["0", 0],
    [" -12 ", -12],
    ["+42", 42],
    ["١٢", 12],
    ["۱۲", 12],
    ["४२", 42],
    ["9007199254740991", Number.MAX_SAFE_INTEGER],
  ])("parses %j", (value, expected) => {
    expect(parseIntegerInput(value)).toBe(expected);
  });
});
