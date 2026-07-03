import type { ProjectWorkCalendarSummary } from "./types";

export const DEFAULT_WORK_CALENDAR_WEEKDAYS = [0, 1, 2, 3, 4];

const WEEKDAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function formatWorkingWeekdayLabels(weekdays: number[]): string {
  return normalizeWorkingWeekdays(weekdays)
    .map((day) => WEEKDAY_LABELS[day] ?? `Day ${day}`)
    .join(", ");
}

export function normalizeWorkingWeekdays(weekdays: number[]): number[] {
  return Array.from(
    new Set(weekdays.filter((value) => Number.isInteger(value) && value >= 0 && value <= 6))
  ).sort((left, right) => left - right);
}

export function parseHolidayDateList(input: string): {
  dates: string[];
  invalidEntries: string[];
} {
  const dates: string[] = [];
  const invalidEntries: string[] = [];
  const seen = new Set<string>();

  for (const part of input.split(/[\n,]+/)) {
    const trimmed = part.trim();
    if (!trimmed) {
      continue;
    }
    if (!isIsoDate(trimmed)) {
      invalidEntries.push(trimmed);
      continue;
    }
    if (!seen.has(trimmed)) {
      seen.add(trimmed);
      dates.push(trimmed);
    }
  }

  dates.sort();
  return { dates, invalidEntries };
}

export function serializeHolidayDates(dates: string[]): string {
  return [...dates].sort().join("\n");
}

export function isWorkingDayForCalendar(
  dateIso: string,
  workCalendar?: ProjectWorkCalendarSummary | null
): boolean {
  const date = parseIsoDate(dateIso);
  if (!date) {
    return true;
  }
  const weekdays = normalizeWorkingWeekdays(
    workCalendar?.working_weekdays?.length
      ? workCalendar.working_weekdays
      : DEFAULT_WORK_CALENDAR_WEEKDAYS
  );
  const weekday = mondayBasedWeekday(date);
  if (!weekdays.includes(weekday)) {
    return false;
  }
  return !(workCalendar?.holiday_dates ?? []).includes(dateIso);
}

export function isHolidayForCalendar(
  dateIso: string,
  workCalendar?: ProjectWorkCalendarSummary | null
): boolean {
  return (workCalendar?.holiday_dates ?? []).includes(dateIso);
}

export function formatCapacityMinutes(minutes: number): string {
  const safeMinutes = Number.isFinite(minutes) ? Math.max(0, Math.trunc(minutes)) : 0;
  const hours = Math.floor(safeMinutes / 60);
  const remainder = safeMinutes % 60;
  if (hours === 0) {
    return `${remainder}m`;
  }
  if (remainder === 0) {
    return `${hours}h`;
  }
  return `${hours}h ${String(remainder).padStart(2, "0")}m`;
}

function isIsoDate(value: string): boolean {
  return parseIsoDate(value) !== null;
}

function parseIsoDate(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) {
    return null;
  }
  const [, year, month, day] = match;
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  const normalized = date.toISOString().slice(0, 10);
  return normalized === value ? date : null;
}

function mondayBasedWeekday(date: Date): number {
  return (date.getUTCDay() + 6) % 7;
}
