import { BACKUP_REMINDERS } from "../../src/lib/i18n/backup-reminders";
import { COMPLETION } from "../../src/lib/i18n/completion";
import { DRAFT_SAFETY_COPY } from "../../src/lib/i18n/draft-safety";
import { FILTERS } from "../../src/lib/i18n/filters";
import { MESSAGES } from "../../src/lib/i18n/messages";
import { displayError } from "../../src/lib/i18n/native-errors";
import { PROJECTS } from "../../src/lib/i18n/projects";
import { RECOVERY_COPY } from "../../src/lib/i18n/recovery";
import { REPORTS } from "../../src/lib/i18n/reports";
import { SCHEDULING } from "../../src/lib/i18n/scheduling";
import { SHARING } from "../../src/lib/i18n/sharing";
import { TASKS } from "../../src/lib/i18n/tasks";
import { TIMER } from "../../src/lib/i18n/timer";
import type { MessageKey, SupportedLocale } from "../../src/lib/i18n/types";
import { bindCatalog, type Catalog } from "../../src/lib/i18n/ui";

// Select rendered controls by the accessible name in the active language.
export function labels(locale: SupportedLocale) {
  const catalogs: Record<string, Catalog> = {
    COMPLETION, FILTERS, PROJECTS, REPORTS, SCHEDULING, SHARING, TASKS, TIMER,
  };
  const direct: Record<string, Record<string, unknown>> = {
    BACKUP_REMINDERS: BACKUP_REMINDERS[locale],
    DRAFT_SAFETY_COPY: DRAFT_SAFETY_COPY[locale],
    RECOVERY_COPY: RECOVERY_COPY[locale],
  };
  return {
    t: (key: MessageKey) => MESSAGES[locale][key],
    copy(group: string, key: string) {
      if (group === "NATIVE_ERRORS") return displayError(key, locale);
      if (catalogs[group]) return bindCatalog(catalogs[group], locale)(key);
      const text = direct[group]?.[key];
      if (typeof text !== "string") throw new Error("Missing UI label");
      return text;
    },
  };
}
