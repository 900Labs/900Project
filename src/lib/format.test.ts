import { describe, expect, it } from "vitest";
import { formatDate, formatNumber, parseIntegerInput } from "./format";

describe("formatNumber", () => {
  it("formats integers with grouping", () => {
    expect(formatNumber(10000)).toMatch(/10/);
  });

  it("formats iso dates", () => {
    expect(formatDate("2026-06-20")).not.toBe("Not available");
  });

  it("returns the original value for invalid dates", () => {
    expect(formatDate("not-a-date")).toBe("not-a-date");
  });
});

describe("parseIntegerInput", () => {
  it.each(["", " ", "12.5", "1,000", "1e2", "0x10", "9007199254740992"])(
    "rejects input outside the whole-number format: %j",
    (value) => expect(parseIntegerInput(value)).toBeNull(),
  );

  it.each([
    ["0", 0],
    [" -12 ", -12],
    ["+42", 42],
    ["١٢", 12],
    ["४२", 42],
    ["9007199254740991", Number.MAX_SAFE_INTEGER],
  ])("parses %j", (value, expected) => {
    expect(parseIntegerInput(value)).toBe(expected);
  });
});
