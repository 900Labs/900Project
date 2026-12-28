import { describe, expect, it } from "vitest";
import { dateIssue } from "./task-dates";

describe("task dates", () => {
  it.each([
    ["", ""],
    ["", "2026-03-01"],
    ["2026-03-01", ""],
    ["0096-02-29", "2000-02-29"],
    ["2024-02-29", "2024-02-29"],
    ["0001-01-01", "9999-12-31"],
  ])("accepts start '%s' and due '%s'", (start, due) => {
    expect(dateIssue(start, due)).toBeNull();
  });

  it.each([
    "2026-2-03",
    "2026-02-3",
    "2026-02-29",
    "1900-02-29",
    "2026-04-31",
    "2026-01-32",
    "2026-01-00",
    "2026-00-01",
    "2026-13-01",
    "0000-01-01",
    "10000-01-01",
    "2026-01-01T00:00:00Z",
    "2026-01-01\n",
    " 2026-01-01",
    "२०२६-०१-०१",
  ])("rejects '%s' in either field", (invalid) => {
    expect(dateIssue(invalid, "")).toBe("invalid_date");
    expect(dateIssue("", invalid)).toBe("invalid_date");
  });

  it("rejects a due date before the start date", () => {
    expect(dateIssue("2026-10-01", "2026-09-30")).toBe("date_order");
  });
});
