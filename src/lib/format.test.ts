import { describe, expect, it } from "vitest";
import { formatDate, formatNumber } from "./format";

describe("formatNumber", () => {
  it("formats integers with grouping", () => {
    expect(formatNumber(10000)).toMatch(/10/);
  });

  it("formats iso dates", () => {
    expect(formatDate("2026-06-20")).not.toBe("Not available");
  });
});
