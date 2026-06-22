import type {
  AvailableUpdateSummary,
  UpdaterDisabledReason,
  UpdaterStatusSummary,
} from "./types";

export type UpdaterPhase =
  | "idle"
  | "checking"
  | "install_ready"
  | "installing"
  | "installed";

export type UpdaterDisabledReasonKey =
  | "updater.disabledMissingPublicKey"
  | "updater.disabledMissingEndpoints"
  | "updater.disabledWindowsOfflineVariant";

export function updaterCanCheck(
  status: UpdaterStatusSummary | null | undefined,
): boolean {
  return Boolean(status?.enabled);
}

export function updaterDisabledReasonKey(
  reason: UpdaterDisabledReason | null | undefined,
): UpdaterDisabledReasonKey | null {
  switch (reason) {
    case "missing_public_key":
      return "updater.disabledMissingPublicKey";
    case "missing_endpoints":
      return "updater.disabledMissingEndpoints";
    case "windows_offline_variant":
      return "updater.disabledWindowsOfflineVariant";
    default:
      return null;
  }
}

export function updaterPublishedAtTimestamp(
  update: Pick<AvailableUpdateSummary, "published_at"> | null | undefined,
): number | null {
  if (!update?.published_at) {
    return null;
  }

  const timestamp = Date.parse(update.published_at);
  return Number.isNaN(timestamp) ? null : timestamp;
}
