import { describe, expect, it } from "vitest";

import { normalizeLocale, translate } from "./i18n";

describe("i18n", () => {
  it("normalizes unsupported locales to english", () => {
    expect(normalizeLocale("sw")).toBe("en");
  });

  it("returns translated copy for supported locales", () => {
    expect(translate("fr", "status.open")).toContain("ouvert");
    expect(translate("en", "status.open")).toBe("Workspace open");
  });
});
