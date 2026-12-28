import { regionalLocale } from "./format";
import { matchesTaskFilters, type TaskFilters } from "./task-board";
import { isHolidayForCalendar, isWorkingDayForCalendar } from "./schedule";
import { dateIssue } from "./task-dates";
import type {
  CalendarEventSummary,
  MilestoneSummary,
  ProjectWorkCalendarSummary,
  TaskSummary,
  TeamMemberSummary
} from "./types";

export { buildShortWeekdayLabels as buildCalendarWeekdayLabels } from "./format";

export interface CalendarDayCell {
  date: string;
  dayNumber: number;
  inMonth: boolean;
  isToday: boolean;
  isWorkingDay: boolean;
  isHoliday: boolean;
  events: CalendarEventSummary[];
}

export interface CalendarMonthModel {
  anchorMonth: string;
  monthLabel: string;
  hasEventsInMonth: boolean;
  previousScheduledMonth: string | null;
  nextScheduledMonth: string | null;
  weeks: CalendarDayCell[][];
}

export function buildCalendarMonth(
  tasks: TaskSummary[],
  milestones: MilestoneSummary[],
  teamMembers: TeamMemberSummary[],
  filters: TaskFilters,
  anchorMonth: string,
  workCalendar?: ProjectWorkCalendarSummary | null,
  locale?: string,
  todayIso = currentCalendarDate()
): CalendarMonthModel {
  const monthStart = parseMonthAnchor(anchorMonth);
  const month = toIsoDate(monthStart).slice(0, 7);
  const monthEnd = new Date(monthStart);
  monthEnd.setUTCMonth(monthStart.getUTCMonth() + 1, 0);
  const gridStart = new Date(monthStart);
  gridStart.setUTCDate(monthStart.getUTCDate() - mondayOffset(monthStart));
  const gridEnd = new Date(monthEnd);
  gridEnd.setUTCDate(monthEnd.getUTCDate() + (6 - mondayOffset(monthEnd)));
  const memberLookup = new Map(teamMembers.map((member) => [member.id, member.name]));
  const eventsByDate = buildCalendarEventMap(tasks, milestones, memberLookup, filters);
  let hasEventsInMonth = false;
  let previousScheduledMonth: string | null = null;
  let nextScheduledMonth: string | null = null;
  for (const date of eventsByDate.keys()) {
    const eventMonth = date.slice(0, 7);
    if (eventMonth === month) {
      hasEventsInMonth = true;
    } else if (eventMonth < month) {
      if (!previousScheduledMonth || eventMonth > previousScheduledMonth) {
        previousScheduledMonth = eventMonth;
      }
    } else if (!nextScheduledMonth || eventMonth < nextScheduledMonth) {
      nextScheduledMonth = eventMonth;
    }
  }

  const days: CalendarDayCell[] = [];
  for (let cursor = new Date(gridStart); cursor <= gridEnd; cursor = addUtcDays(cursor, 1)) {
    const isoDate = toIsoDate(cursor);
    days.push({
      date: isoDate,
      dayNumber: cursor.getUTCDate(),
      inMonth: cursor.getUTCMonth() === monthStart.getUTCMonth(),
      isToday: isoDate === todayIso,
      isWorkingDay: isWorkingDayForCalendar(isoDate, workCalendar),
      isHoliday: isHolidayForCalendar(isoDate, workCalendar),
      events: eventsByDate.get(isoDate) ?? []
    });
  }

  return {
    anchorMonth: month,
    monthLabel: new Intl.DateTimeFormat(regionalLocale(locale), {
      calendar: "gregory",
      month: "long",
      year: "numeric",
      timeZone: "UTC"
    }).format(monthStart),
    hasEventsInMonth,
    previousScheduledMonth,
    nextScheduledMonth,
    weeks: chunk(days, 7)
  };
}

export function shiftCalendarMonth(anchorMonth: string, deltaMonths: number): string {
  const next = parseMonthAnchor(anchorMonth);
  next.setUTCMonth(next.getUTCMonth() + deltaMonths);
  if (next.getUTCFullYear() < 1) return "0001-01";
  if (next.getUTCFullYear() > 9999) return "9999-12";
  return toIsoDate(next).slice(0, 7);
}

export function currentCalendarMonthAnchor(): string {
  return currentCalendarDate().slice(0, 7);
}

export function currentCalendarDate(today = new Date()): string {
  const year = String(today.getFullYear()).padStart(4, "0");
  const month = String(today.getMonth() + 1).padStart(2, "0");
  const day = String(today.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function buildCalendarEventMap(
  tasks: TaskSummary[],
  milestones: MilestoneSummary[],
  memberLookup: Map<string, string>,
  filters: TaskFilters
): Map<string, CalendarEventSummary[]> {
  const eventsByDate = new Map<string, CalendarEventSummary[]>();
  const visibleTasks = tasks.filter((task) => matchesTaskFilters(task, filters));

  for (const task of visibleTasks) {
    const assigneeName = task.assignee_id ? memberLookup.get(task.assignee_id) ?? null : null;
    if (task.start_date && !dateIssue(task.start_date, "")) {
      appendEvent(eventsByDate, {
        id: `${task.id}:start`,
        source_type: "task_start",
        source_id: task.id,
        title: task.title,
        date: task.start_date,
        status: task.status,
        assignee_name: assigneeName,
        priority: task.priority
      });
    }
    if (task.due_date && !dateIssue(task.due_date, "")) {
      appendEvent(eventsByDate, {
        id: `${task.id}:due`,
        source_type: "task_due",
        source_id: task.id,
        title: task.title,
        date: task.due_date,
        status: task.status,
        assignee_name: assigneeName,
        priority: task.priority
      });
    }
  }

  for (const milestone of milestones) {
    if (!milestone.due_date || dateIssue(milestone.due_date, "")) {
      continue;
    }
    appendEvent(eventsByDate, {
      id: `${milestone.id}:milestone`,
      source_type: "milestone",
      source_id: milestone.id,
      title: milestone.title,
      date: milestone.due_date,
      status: milestone.status,
      assignee_name: null,
      priority: null
    });
  }

  for (const events of eventsByDate.values()) {
    events.sort((left, right) => {
      return left.source_type.localeCompare(right.source_type) || left.title.localeCompare(right.title);
    });
  }

  return eventsByDate;
}

function appendEvent(
  eventsByDate: Map<string, CalendarEventSummary[]>,
  event: CalendarEventSummary
) {
  const current = eventsByDate.get(event.date) ?? [];
  current.push(event);
  eventsByDate.set(event.date, current);
}

function parseMonthAnchor(anchorMonth: string): Date {
  const date = `${anchorMonth}-01`;
  return new Date(`${dateIssue(date, "") ? "2000-01-01" : date}T00:00:00Z`);
}

function mondayOffset(date: Date): number {
  return (date.getUTCDay() + 6) % 7;
}

function addUtcDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

function toIsoDate(date: Date): string {
  return date.toISOString().split("T")[0];
}

function chunk<T>(items: T[], size: number): T[][] {
  const groups: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    groups.push(items.slice(index, index + size));
  }
  return groups;
}
