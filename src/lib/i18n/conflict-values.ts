import { formatDate, regionalLocale } from "../format";
import { formatDependencyType } from "../gantt";
import {
  localizeTemplateName,
  translate,
  translateTaskStatus,
  type SupportedLocale,
} from "../i18n";
import { formatWorkingWeekdayLabels } from "../schedule";
import { PLANNING } from "./planning";
import { enumLabel } from "./shared";
import { bindCatalog } from "./ui";

// Field names and weekday tokens come from the native conflict preview. Keep
// user text, IDs and unknown values intact, even when they resemble a code.
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const DEPENDENCIES = [
  "finish_to_start",
  "start_to_start",
  "finish_to_finish",
  "start_to_finish",
];
const QUANTITIES = new Set([
  "budget_amount",
  "amount_minor",
  "sort_order",
  "estimated_minutes",
  "lag_minutes",
  "daily_capacity_minutes",
  "default_daily_capacity_minutes",
  "started_at",
  "ended_at",
  "duration_ms",
  "byte_size",
]);

export function formatImportConflictFieldValue(
  locale: SupportedLocale,
  field: string,
  entity: string,
  value: string | null,
  operation: string | null,
): string {
  if (operation === "delete") return translate(locale, "transfer.deletedState");
  if (!value?.trim()) return translate(locale, "common.none");

  switch (field) {
    case "role":
    case "priority":
      return enumLabel(locale, field, value);
    case "status":
      if (entity === "projects")
        return enumLabel(locale, "projectStatus", value);
      if (entity === "milestones")
        return enumLabel(locale, "milestoneStatus", value);
      if (entity === "tasks") return translateTaskStatus(locale, value);
      return value;
    case "template_id":
      return localizeTemplateName(locale, value, value);
    case "frequency":
      return value === "daily" || value === "weekly" || value === "monthly"
        ? bindCatalog(PLANNING, locale)(value)
        : value;
    case "dependency_type":
      return DEPENDENCIES.includes(value)
        ? formatDependencyType(value, locale)
        : value;
    case "working_weekdays": {
      const days = value.split(", ").map((label) => WEEKDAYS.indexOf(label));
      return days.includes(-1)
        ? value
        : formatWorkingWeekdayLabels(days, locale);
    }
    case "start_date":
    case "due_date":
    case "next_run_date":
    case "spent_on":
      return formatDate(value, locale);
    case "holiday_dates":
      return new Intl.ListFormat(regionalLocale(locale), {
        type: "unit",
        style: "short",
      }).format(value.split(", ").map((day) => formatDate(day, locale)));
  }

  // The field labels specify the original units. Avoid rounding large integers
  // or guessing currency codes when comparing two different project versions.
  return QUANTITIES.has(field) && /^-?\d+$/.test(value)
    ? new Intl.NumberFormat(regionalLocale(locale)).format(BigInt(value))
    : value;
}
