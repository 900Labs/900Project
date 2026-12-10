import { describe, expect, it } from "vitest";

import { formatErrorCause } from "./errors";

describe("formatErrorCause", () => {
  it("returns the message of Error instances", () => {
    expect(formatErrorCause(new Error("database error: no such table"))).toBe(
      "database error: no such table",
    );
  });

  it("returns the message of serialized ErrorPayload objects", () => {
    expect(formatErrorCause({ message: "workspace is locked" })).toBe(
      "workspace is locked",
    );
  });

  it("returns plain strings unchanged", () => {
    expect(formatErrorCause("io error: permission denied")).toBe(
      "io error: permission denied",
    );
  });

  it("falls back for null and undefined causes", () => {
    expect(formatErrorCause(null)).toBe("Unexpected error");
    expect(formatErrorCause(undefined)).toBe("Unexpected error");
  });

  it("falls back for objects with non-string messages", () => {
    expect(formatErrorCause({ message: 42 })).toBe("Unexpected error");
    expect(formatErrorCause({ message: null })).toBe("Unexpected error");
  });

  it("falls back for numbers, booleans, and empty objects", () => {
    expect(formatErrorCause(7)).toBe("Unexpected error");
    expect(formatErrorCause(false)).toBe("Unexpected error");
    expect(formatErrorCause({})).toBe("Unexpected error");
  });

  it("follows nested cause chains when the message is blank", () => {
    expect(
      formatErrorCause({ message: "", cause: { message: "state error: busy" } }),
    ).toBe("state error: busy");
  });

  it("follows Error cause chains when the message is blank", () => {
    expect(
      formatErrorCause(new Error("", { cause: new Error("io error: disk full") })),
    ).toBe("io error: disk full");
  });

  it("ignores blank messages", () => {
    expect(formatErrorCause({ message: "   " })).toBe("Unexpected error");
  });
});
