import { matchesTaskFilters, sortTasksByPosition, type TaskFilters } from "./task-board";
import { normalizeLocale, type SupportedLocale } from "./i18n";
import type { MilestoneSummary, TaskSummary } from "./types";

export const GANTT_ZOOM_LEVELS = ["day", "week", "month"] as const;

const DAY_MS = 24 * 60 * 60 * 1000;
const HEADER_HEIGHT = 56;
const ROW_HEIGHT = 44;
const MILESTONE_ROW_HEIGHT = 28;
const LEFT_PADDING = 12;

export type GanttZoom = (typeof GANTT_ZOOM_LEVELS)[number];

export interface GanttHeaderCell {
  key: string;
  label: string;
  x: number;
  width: number;
}

export interface GanttTaskBar {
  id: string;
  title: string;
  status: string;
  x: number;
  width: number;
  y: number;
  startLabel: string;
  endLabel: string;
}

export interface GanttMilestoneMarker {
  id: string;
  title: string;
  x: number;
  y: number;
  dateLabel: string;
}

export interface GanttModel {
  width: number;
  height: number;
  rowHeight: number;
  headerHeight: number;
  milestoneHeight: number;
  headers: GanttHeaderCell[];
  rows: GanttTaskBar[];
  milestones: GanttMilestoneMarker[];
  unscheduledCount: number;
}

interface ScheduledTask {
  task: TaskSummary;
  start: Date;
  end: Date;
}

export function buildGanttModel(
  tasks: TaskSummary[],
  milestones: MilestoneSummary[],
  filters: TaskFilters,
  zoom: GanttZoom,
  locale: SupportedLocale = "en"
): GanttModel {
  const visibleTasks = sortTasksByPosition(tasks).filter((task) => matchesTaskFilters(task, filters));
  const scheduledTasks = visibleTasks.flatMap((task) => {
    const scheduled = toScheduledTask(task);
    return scheduled ? [scheduled] : [];
  });
  const scheduledMilestones = milestones.flatMap((milestone) => {
    const date = milestone.due_date ? parseIsoDate(milestone.due_date) : null;
    return date ? [{ milestone, date }] : [];
  });

  if (scheduledTasks.length === 0 && scheduledMilestones.length === 0) {
    return {
      width: 0,
      height: 0,
      rowHeight: ROW_HEIGHT,
      headerHeight: HEADER_HEIGHT,
      milestoneHeight: 0,
      headers: [],
      rows: [],
      milestones: [],
      unscheduledCount: visibleTasks.length
    };
  }

  const earliestDate = minDate([
    ...scheduledTasks.map((entry) => entry.start),
    ...scheduledMilestones.map((entry) => entry.date)
  ]);
  const latestDate = maxDate([
    ...scheduledTasks.map((entry) => entry.end),
    ...scheduledMilestones.map((entry) => entry.date)
  ]);
  const rangeStart = clampRangeStart(earliestDate, zoom);
  const rangeEnd = clampRangeEnd(latestDate, zoom);
  const headers = buildHeaders(rangeStart, rangeEnd, zoom, locale);
  const milestoneHeight =
    scheduledMilestones.length > 0 ? scheduledMilestones.length * MILESTONE_ROW_HEIGHT : 0;
  const rows = scheduledTasks.map((entry, index) => ({
    id: entry.task.id,
    title: entry.task.title,
    status: entry.task.status,
    x: LEFT_PADDING + unitOffset(rangeStart, entry.start, zoom) * cellWidth(zoom),
    width: Math.max(18, spanUnits(entry.start, entry.end, zoom) * cellWidth(zoom)),
    y: HEADER_HEIGHT + milestoneHeight + index * ROW_HEIGHT + 8,
    startLabel: toIsoDate(entry.start),
    endLabel: toIsoDate(entry.end)
  }));
  const milestonesForRender = scheduledMilestones.map((entry, index) => ({
    id: entry.milestone.id,
    title: entry.milestone.title,
    x: LEFT_PADDING + unitOffset(rangeStart, entry.date, zoom) * cellWidth(zoom) + cellWidth(zoom) / 2,
    y: HEADER_HEIGHT + 14 + index * MILESTONE_ROW_HEIGHT,
    dateLabel: toIsoDate(entry.date)
  }));

  return {
    width: headers.length * cellWidth(zoom) + LEFT_PADDING * 2,
    height: HEADER_HEIGHT + milestoneHeight + rows.length * ROW_HEIGHT + 20,
    rowHeight: ROW_HEIGHT,
    headerHeight: HEADER_HEIGHT,
    milestoneHeight,
    headers,
    rows,
    milestones: milestonesForRender,
    unscheduledCount: visibleTasks.length - scheduledTasks.length
  };
}

function buildHeaders(
  start: Date,
  end: Date,
  zoom: GanttZoom,
  locale: SupportedLocale
): GanttHeaderCell[] {
  const cells: GanttHeaderCell[] = [];
  let cursor = start;
  let index = 0;

  while (cursor <= end) {
    cells.push({
      key: `${zoom}-${toIsoDate(cursor)}-${index}`,
      label: formatHeaderLabel(cursor, zoom, locale),
      x: LEFT_PADDING + index * cellWidth(zoom),
      width: cellWidth(zoom)
    });
    cursor = addUnits(cursor, 1, zoom);
    index += 1;
  }

  return cells;
}

function toScheduledTask(task: TaskSummary): ScheduledTask | null {
  const start = task.start_date ? parseIsoDate(task.start_date) : null;
  const end = task.due_date ? parseIsoDate(task.due_date) : null;

  if (!start && !end) {
    return null;
  }

  const normalizedStart = start ?? end ?? parseIsoDate("1970-01-01");
  const normalizedEnd = end ?? start ?? normalizedStart;

  return {
    task,
    start: normalizedStart <= normalizedEnd ? normalizedStart : normalizedEnd,
    end: normalizedEnd >= normalizedStart ? normalizedEnd : normalizedStart
  };
}

function clampRangeStart(date: Date, zoom: GanttZoom): Date {
  const anchored = anchorDate(date, zoom);
  return addUnits(anchored, -1, zoom);
}

function clampRangeEnd(date: Date, zoom: GanttZoom): Date {
  const anchored = anchorDate(date, zoom);
  return addUnits(anchored, 1, zoom);
}

function spanUnits(start: Date, end: Date, zoom: GanttZoom): number {
  return unitOffset(anchorDate(start, zoom), anchorDate(end, zoom), zoom) + 1;
}

function unitOffset(start: Date, end: Date, zoom: GanttZoom): number {
  if (zoom === "day") {
    return Math.round((anchorDate(end, zoom).getTime() - anchorDate(start, zoom).getTime()) / DAY_MS);
  }

  if (zoom === "week") {
    return Math.round((anchorDate(end, zoom).getTime() - anchorDate(start, zoom).getTime()) / (DAY_MS * 7));
  }

  const startDate = anchorDate(start, zoom);
  const endDate = anchorDate(end, zoom);
  return (endDate.getUTCFullYear() - startDate.getUTCFullYear()) * 12 + endDate.getUTCMonth() - startDate.getUTCMonth();
}

function anchorDate(date: Date, zoom: GanttZoom): Date {
  if (zoom === "week") {
    const anchored = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
    const day = anchored.getUTCDay() || 7;
    anchored.setUTCDate(anchored.getUTCDate() - day + 1);
    return anchored;
  }

  if (zoom === "month") {
    return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1));
  }

  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

function addUnits(date: Date, amount: number, zoom: GanttZoom): Date {
  if (zoom === "month") {
    return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + amount, 1));
  }

  const delta = zoom === "week" ? amount * 7 : amount;
  return new Date(date.getTime() + delta * DAY_MS);
}

function cellWidth(zoom: GanttZoom): number {
  if (zoom === "day") {
    return 42;
  }

  if (zoom === "week") {
    return 88;
  }

  return 110;
}

function formatHeaderLabel(date: Date, zoom: GanttZoom, locale: SupportedLocale): string {
  const normalizedLocale = normalizeLocale(locale);
  if (zoom === "month") {
    return new Intl.DateTimeFormat(normalizedLocale, {
      month: "short",
      year: "numeric",
      timeZone: "UTC"
    }).format(date);
  }

  if (zoom === "week") {
    const prefix = normalizedLocale === "fr" ? "Semaine du" : "Week of";
    return `${prefix} ${new Intl.DateTimeFormat(normalizedLocale, {
      month: "short",
      day: "numeric",
      timeZone: "UTC"
    }).format(date)}`;
  }

  return new Intl.DateTimeFormat(normalizedLocale, {
    month: "short",
    day: "numeric",
    timeZone: "UTC"
  }).format(date);
}

function parseIsoDate(value: string): Date {
  return new Date(`${value}T00:00:00Z`);
}

function toIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function minDate(values: Date[]): Date {
  return values.reduce((earliest, current) => (current < earliest ? current : earliest));
}

function maxDate(values: Date[]): Date {
  return values.reduce((latest, current) => (current > latest ? current : latest));
}
