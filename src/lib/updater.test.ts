import { describe, expect, it } from "vitest";

import {
  updaterCanCheck,
  updaterDisabledReasonKey,
  updaterPublishedAtTimestamp,
} from "./updater";
import type { AvailableUpdateSummary, UpdaterStatusSummary } from "./types";

function buildUpdaterStatusSummary(
  overrides: Partial<UpdaterStatusSummary> = {},
): UpdaterStatusSummary {
  return {
    current_version: overrides.current_version ?? "0.1.0",
    platform: overrides.platform ?? "macos",
    enabled: overrides.enabled ?? true,
    disabled_reason: overrides.disabled_reason ?? null,
  };
}

function buildAvailableUpdateSummary(
  overrides: Partial<AvailableUpdateSummary> = {},
): AvailableUpdateSummary {
  return {
    version: overrides.version ?? "0.1.1",
    current_version: overrides.current_version ?? "0.1.0",
    notes: overrides.notes ?? "Bug fixes.",
    published_at: overrides.published_at ?? "2026-06-22T08:15:00Z",
  };
}

describe("updater helpers", () => {
  it("only allows update checks when the runtime config is enabled", () => {
    expect(updaterCanCheck(buildUpdaterStatusSummary())).toBe(true);
    expect(
      updaterCanCheck(
        buildUpdaterStatusSummary({
          enabled: false,
          disabled_reason: "missing_endpoints",
        }),
      ),
    ).toBe(false);
    expect(updaterCanCheck(null)).toBe(false);
  });

  it("maps backend disabled reasons to locale keys", () => {
    expect(updaterDisabledReasonKey("missing_public_key")).toBe(
      "updater.disabledMissingPublicKey",
    );
    expect(updaterDisabledReasonKey("missing_endpoints")).toBe(
      "updater.disabledMissingEndpoints",
    );
    expect(updaterDisabledReasonKey("windows_offline_variant")).toBe(
      "updater.disabledWindowsOfflineVariant",
    );
    expect(updaterDisabledReasonKey(null)).toBeNull();
  });

  it("parses updater publish timestamps and rejects invalid dates", () => {
    expect(
      updaterPublishedAtTimestamp(buildAvailableUpdateSummary()),
    ).toBeGreaterThan(0);
    expect(
      updaterPublishedAtTimestamp(
        buildAvailableUpdateSummary({
          published_at: "invalid-date",
        }),
      ),
    ).toBeNull();
    expect(
      updaterPublishedAtTimestamp(
        buildAvailableUpdateSummary({
          published_at: null,
        }),
      ),
    ).toBeNull();
  });
});
