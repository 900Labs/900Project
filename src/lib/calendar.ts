import { matchesTaskFilters, type TaskFilters } from "./task-board";
import { isHolidayForCalendar, isWorkingDayForCalendar } from "./schedule";
import type {
  CalendarEventSummary,
  MilestoneSummary,
  ProjectWorkCalendarSummary,
  TaskSummary,
  TeamMemberSummary
} from "./types";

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
  weeks: CalendarDayCell[][];
}

export function buildCalendarMonth(
  tasks: TaskSummary[],
  milestones: MilestoneSummary[],
  teamMembers: TeamMemberSummary[],
  filters: TaskFilters,
  anchorMonth: string,
  workCalendar?: ProjectWorkCalendarSummary | null,
  locale?: string
): CalendarMonthModel {
  const monthStart = parseMonthAnchor(anchorMonth);
  const monthEnd = new Date(Date.UTC(monthStart.getUTCFullYear(), monthStart.getUTCMonth() + 1, 0));
  const gridStart = new Date(monthStart);
  gridStart.setUTCDate(monthStart.getUTCDate() - mondayOffset(monthStart));
  const gridEnd = new Date(monthEnd);
  gridEnd.setUTCDate(monthEnd.getUTCDate() + (6 - mondayOffset(monthEnd)));
  const todayIso = toIsoDate(new Date());
  const memberLookup = new Map(teamMembers.map((member) => [member.id, member.name]));
  const eventsByDate = buildCalendarEventMap(tasks, milestones, memberLookup, filters);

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
    anchorMonth,
    monthLabel: new Intl.DateTimeFormat(locale, {
      month: "long",
      year: "numeric",
      timeZone: "UTC"
    }).format(monthStart),
    weeks: chunk(days, 7)
  };
}

export function shiftCalendarMonth(anchorMonth: string, deltaMonths: number): string {
  const monthStart = parseMonthAnchor(anchorMonth);
  const next = new Date(Date.UTC(monthStart.getUTCFullYear(), monthStart.getUTCMonth() + deltaMonths, 1));
  return `${next.getUTCFullYear()}-${String(next.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function currentCalendarMonthAnchor(): string {
  const today = new Date();
  return `${today.getUTCFullYear()}-${String(today.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function buildCalendarWeekdayLabels(locale?: string): string[] {
  const formatter = new Intl.DateTimeFormat(locale, {
    weekday: "short",
    timeZone: "UTC"
  });

  return Array.from({ length: 7 }, (_, index) =>
    formatter.format(new Date(Date.UTC(2024, 0, 1 + index)))
  );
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
    if (task.start_date) {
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
    if (task.due_date) {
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
    if (!milestone.due_date) {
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
  const match = /^(\d{4})-(\d{2})$/.exec(anchorMonth);
  if (!match) {
    return new Date(Date.UTC(2000, 0, 1));
  }
  const [, year, month] = match;
  return new Date(Date.UTC(Number(year), Number(month) - 1, 1));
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
  return date.toISOString().slice(0, 10);
}

function chunk<T>(items: T[], size: number): T[][] {
  const groups: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    groups.push(items.slice(index, index + size));
  }
  return groups;
}
