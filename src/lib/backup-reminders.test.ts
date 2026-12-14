import { describe, expect, it } from "vitest";
import { backupReminder, BACKUP_INTERVAL, LAST_BACKUP, REMINDER_OPTIONS } from "./backup-reminders";
import { BACKUP_REMINDERS } from "./i18n/backup-reminders";
import { LOCALE_OPTIONS } from "./i18n";

describe("backup reminders", () => {
  const now = Date.UTC(2026, 11, 14);
  it("uses a weekly default for workspaces without a recorded backup", () => {
    expect(backupReminder([], now)).toEqual({ interval: "7", last: null, due: true });
    expect(backupReminder([{ key: BACKUP_INTERVAL, value: "invalid" }], now).interval).toBe("7");
  });

  it.each(["1", "7", "30"])("is due after %s whole days", (days) => {
    const settings = [
      { key: BACKUP_INTERVAL, value: days },
      { key: LAST_BACKUP, value: String(now) },
    ];
    const due = now + Number(days) * 86_400_000;
    expect(backupReminder(settings, due - 1).due).toBe(false);
    expect(backupReminder(settings, due)).toEqual({ interval: days, last: now, due: true });
  });

  it("handles absent, invalid and future timestamps and honors off", () => {
    for (const value of ["", "NaN", "Infinity", "-1", String(now + 1)]) {
      const bad = { key: LAST_BACKUP, value };
      expect(backupReminder([bad], now).last).toBeNull();
      expect(backupReminder([bad], now).due).toBe(true);
      expect(backupReminder([bad, { key: BACKUP_INTERVAL, value: "0" }], now).due).toBe(false);
    }
  });

  it("has a label for every reminder option in every language", () => {
    for (const locale of LOCALE_OPTIONS) {
      const messages = BACKUP_REMINDERS[locale.value];
      for (const option of REMINDER_OPTIONS) expect(messages.options[option]).toBeTruthy();
    }
  });
});
