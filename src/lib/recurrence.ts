import type { RecurringTaskRuleSummary } from "./types";

function cadenceLabel(frequency: string, count: number): string {
  switch (frequency) {
    case "daily":
      return count === 1 ? "day" : "days";
    case "weekly":
      return count === 1 ? "week" : "weeks";
    case "monthly":
      return count === 1 ? "month" : "months";
    default:
      return count === 1 ? frequency : `${frequency}s`;
  }
}

export function formatDayOffset(offset: number | null): string {
  if (offset === null) {
    return "none";
  }

  if (offset > 0) {
    return `+${offset}d`;
  }

  return `${offset}d`;
}

export function describeRecurringRule(
  rule: Pick<
    RecurringTaskRuleSummary,
    "frequency" | "interval_count" | "start_date_offset_days" | "due_date_offset_days"
  >
): string {
  const cadence = `Every ${rule.interval_count} ${cadenceLabel(rule.frequency, rule.interval_count)}`;
  const start = `start ${formatDayOffset(rule.start_date_offset_days)}`;
  const due =
    rule.due_date_offset_days === null
      ? "no due date"
      : `due ${formatDayOffset(rule.due_date_offset_days)}`;

  return `${cadence} · ${start} · ${due}`;
}
