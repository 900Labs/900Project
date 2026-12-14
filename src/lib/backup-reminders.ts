import type { AppSettingEntry } from "./types";

export const BACKUP_INTERVAL = "backup.reminder_days";
export const LAST_BACKUP = "backup.last_success_ms";
export const REMINDER_OPTIONS = ["1", "7", "30", "0"] as const;

export function backupReminder(settings: AppSettingEntry[], now: number) {
  const value = (key: string) => settings.find((entry) => entry.key === key)?.value;
  const interval = REMINDER_OPTIONS.find((days) => days === value(BACKUP_INTERVAL)) ?? "7";
  const timestamp = Number(value(LAST_BACKUP));
  // Older workspaces have no timestamp. A clock rollback must not silence reminders indefinitely.
  const last = Number.isSafeInteger(timestamp) && timestamp > 0 && timestamp <= now
    ? timestamp
    : null;
  return {
    interval,
    last,
    due: interval !== "0" && (last === null || now - last >= Number(interval) * 86_400_000),
  };
}
