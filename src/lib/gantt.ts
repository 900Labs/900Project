import { formatUnit, regionalLocale } from "./format";
import { normalizeLocale } from "./i18n";
import { matchesTaskFilters, sortTasksByPosition, type TaskFilters } from "./task-board";
import { dateIssue } from "./task-dates";
import type { MilestoneSummary, TaskDependencySummary, TaskSummary } from "./types";

export const GANTT_ZOOM_LEVELS = ["day", "week", "month"] as const;

const DAY_MS = 24 * 60 * 60 * 1000;
const HEADER_HEIGHT = 56;
const ROW_HEIGHT = 44;
const MILESTONE_ROW_HEIGHT = 28;
const LEFT_PADDING = 12;
const RIGHT_PADDING = 24;
const MILESTONE_LABEL_SPACE = 240;
const MAX_TIMELINE_COLUMNS = 120;
const FIRST_SCHEDULE_DATE = new Date("0001-01-01T00:00:00Z");
const LAST_SCHEDULE_DATE = new Date("9999-12-31T00:00:00Z");

const GANTT_LABELS = {
  en: {
    weekOf: "Week of",
    noLag: "No lag",
    lag: "Lag",
    lead: "Lead",
    FS: "Finish to start",
    SS: "Start to start",
    FF: "Finish to finish",
    SF: "Start to finish"
  },
  fr: {
    weekOf: "Semaine du",
    noLag: "Sans décalage",
    lag: "Retard",
    lead: "Avance",
    FS: "Fin à début",
    SS: "Début à début",
    FF: "Fin à fin",
    SF: "Début à fin"
  },
  es: {
    weekOf: "Semana del",
    noLag: "Sin desfase",
    lag: "Retraso",
    lead: "Adelanto",
    FS: "Fin a comienzo",
    SS: "Comienzo a comienzo",
    FF: "Fin a fin",
    SF: "Comienzo a fin"
  },
  ar: {
    weekOf: "أسبوع",
    noLag: "بلا إزاحة",
    lag: "تأخير",
    lead: "تقديم",
    FS: "من النهاية إلى البداية",
    SS: "من البداية إلى البداية",
    FF: "من النهاية إلى النهاية",
    SF: "من البداية إلى النهاية"
  },
  sw: {
    weekOf: "Wiki ya",
    noLag: "Hakuna pengo",
    lag: "Ucheleweshaji",
    lead: "Utangulizi",
    FS: "Mwisho hadi mwanzo",
    SS: "Mwanzo hadi mwanzo",
    FF: "Mwisho hadi mwisho",
    SF: "Mwanzo hadi mwisho"
  },
  hi: {
    weekOf: "सप्ताह शुरू",
    noLag: "कोई अंतराल नहीं",
    lag: "विलंब",
    lead: "अग्रता",
    FS: "समाप्ति से शुरुआत",
    SS: "शुरुआत से शुरुआत",
    FF: "समाप्ति से समाप्ति",
    SF: "शुरुआत से समाप्ति"
  }
};

export type GanttZoom = (typeof GANTT_ZOOM_LEVELS)[number];
export type GanttDragMode = "move" | "resize-start" | "resize-end";

export interface GanttHeaderCell {
  key: string;
  label: string;
  lines: string[];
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
  isCritical: boolean;
}

export interface GanttMilestoneMarker {
  id: string;
  title: string;
  x: number;
  y: number;
  dateLabel: string;
}

export interface GanttDependencyLine {
  id: string;
  predecessor_id: string;
  predecessorTitle: string;
  successor_id: string;
  successorTitle: string;
  path: string;
  isCritical: boolean;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  dependencyType: string;
  dependencyTypeCode: string;
  dependencyTypeLabel: string;
  lagMinutes: number;
  lagLabel: string;
  strokeDasharray: string | null;
}

export interface GanttModel {
  width: number;
  height: number;
  rowHeight: number;
  headerHeight: number;
  milestoneHeight: number;
  unitWidth: number;
  isCompressed: boolean;
  headers: GanttHeaderCell[];
  rows: GanttTaskBar[];
  milestones: GanttMilestoneMarker[];
  dependencies: GanttDependencyLine[];
  unscheduledCount: number;
}

interface ScheduledTask {
  task: TaskSummary;
  start: Date;
  end: Date;
}

interface CriticalPath {
  taskIds: Set<string>;
  dependencyIds: Set<string>;
}

function dependencyAnchorPoints(
  dependency: TaskDependencySummary,
  predecessor: GanttTaskBar,
  successor: GanttTaskBar
): { startX: number; startY: number; endX: number; endY: number } {
  const normalizedType = dependency.dependency_type || "finish_to_start";
  const predecessorStartX = predecessor.x;
  const predecessorFinishX = predecessor.x + predecessor.width;
  const successorStartX = successor.x;
  const successorFinishX = successor.x + successor.width;

  const startX =
    normalizedType === "start_to_start" || normalizedType === "start_to_finish"
      ? predecessorStartX
      : predecessorFinishX;
  const endX =
    normalizedType === "finish_to_finish" || normalizedType === "start_to_finish"
      ? successorFinishX
      : successorStartX;

  return {
    startX,
    startY: predecessor.y + 14,
    endX,
    endY: successor.y + 14
  };
}

export function buildGanttModel(
  tasks: TaskSummary[],
  milestones: MilestoneSummary[],
  dependencies: TaskDependencySummary[],
  filters: TaskFilters,
  zoom: GanttZoom,
  locale?: string
): GanttModel {
  const visibleTasks = sortTasksByPosition(tasks).filter((task) => matchesTaskFilters(task, filters));
  const scheduledTasks = visibleTasks.flatMap((task) => {
    const scheduled = toScheduledTask(task);
    return scheduled ? [scheduled] : [];
  });
  const scheduledMilestones = toScheduledMilestones(milestones);
  const range = scheduledDateRange(scheduledTasks, scheduledMilestones);

  if (!range) {
    return {
      width: 0,
      height: 0,
      rowHeight: ROW_HEIGHT,
      headerHeight: HEADER_HEIGHT,
      milestoneHeight: 0,
      unitWidth: unitWidthForZoom(zoom),
      isCompressed: false,
      headers: [],
      rows: [],
      milestones: [],
      dependencies: [],
      unscheduledCount: visibleTasks.length
    };
  }

  const rangeStart = clampRangeStart(range.start, zoom);
  const rangeEnd = clampRangeEnd(range.end, zoom);
  const unitsPerColumn = Math.ceil(spanUnits(rangeStart, rangeEnd, zoom) / MAX_TIMELINE_COLUMNS);
  const isCompressed = unitsPerColumn > 1;
  const columnWidth = isCompressed ? Math.max(88, unitWidthForZoom(zoom)) : unitWidthForZoom(zoom);
  const unitWidth = columnWidth / unitsPerColumn;
  const headers = buildHeaders(rangeStart, rangeEnd, zoom, locale ?? "en", unitsPerColumn, columnWidth);
  const formatDateLabel = locale
    ? new Intl.DateTimeFormat(regionalLocale(locale), {
      calendar: "gregory",
      dateStyle: "medium",
      timeZone: "UTC"
    }).format
    : toIsoDate;
  const milestoneHeight =
    scheduledMilestones.length > 0 ? scheduledMilestones.length * MILESTONE_ROW_HEIGHT : 0;
  const criticalPath = computeCriticalPath(scheduledTasks, dependencies);
  const rows = scheduledTasks.map((entry, index) => ({
    id: entry.task.id,
    title: entry.task.title,
    status: entry.task.status,
    x: LEFT_PADDING + unitOffset(rangeStart, entry.start, zoom) * unitWidth,
    width: Math.max(18, spanUnits(entry.start, entry.end, zoom) * unitWidth),
    y: HEADER_HEIGHT + milestoneHeight + index * ROW_HEIGHT + 8,
    startLabel: formatDateLabel(entry.start),
    endLabel: formatDateLabel(entry.end),
    isCritical: criticalPath.taskIds.has(entry.task.id)
  }));
  const milestonesForRender = scheduledMilestones.map((entry, index) => ({
    id: entry.milestone.id,
    title: entry.milestone.title,
    x: LEFT_PADDING + unitOffset(rangeStart, entry.date, zoom) * unitWidth + unitWidth / 2,
    y: HEADER_HEIGHT + 14 + index * MILESTONE_ROW_HEIGHT,
    dateLabel: formatDateLabel(entry.date)
  }));
  const rowLookup = new Map(rows.map((row) => [row.id, row]));
  const dependencyLines = dependencies.flatMap((dependency) => {
    const predecessor = rowLookup.get(dependency.predecessor_id);
    const successor = rowLookup.get(dependency.successor_id);

    if (!predecessor || !successor) {
      return [];
    }

    const { startX, startY, endX, endY } = dependencyAnchorPoints(
      dependency,
      predecessor,
      successor
    );
    const controlOffset = Math.max(24, Math.abs(endX - startX) / 2);

    return [
      {
        id: dependency.id,
        predecessor_id: dependency.predecessor_id,
        predecessorTitle: dependency.predecessor_title,
        successor_id: dependency.successor_id,
        successorTitle: dependency.successor_title,
        path: `M ${startX} ${startY} C ${startX + controlOffset} ${startY}, ${endX - controlOffset} ${endY}, ${endX} ${endY}`,
        isCritical: criticalPath.dependencyIds.has(dependency.id),
        startX,
        startY,
        endX,
        endY,
        ...buildDependencyVisualMetadata(dependency, locale)
      }
    ];
  });

  return {
    width: milestonesForRender.reduce(
      (width, marker) => Math.max(width, marker.x + MILESTONE_LABEL_SPACE),
      headers.length * columnWidth + LEFT_PADDING + RIGHT_PADDING
    ),
    height: HEADER_HEIGHT + milestoneHeight + rows.length * ROW_HEIGHT + 20,
    rowHeight: ROW_HEIGHT,
    headerHeight: HEADER_HEIGHT,
    milestoneHeight,
    unitWidth,
    isCompressed,
    headers,
    rows,
    milestones: milestonesForRender,
    dependencies: dependencyLines,
    unscheduledCount: visibleTasks.length - scheduledTasks.length
  };
}

export function unitWidthForZoom(zoom: GanttZoom): number {
  if (zoom === "day") {
    return 42;
  }

  if (zoom === "week") {
    return 88;
  }

  return 110;
}

export function chooseZoomToFit(tasks: TaskSummary[], milestones: MilestoneSummary[] = []): GanttZoom {
  const scheduledTasks = tasks.flatMap((task) => {
    const scheduled = toScheduledTask(task);
    return scheduled ? [scheduled] : [];
  });

  const range = scheduledDateRange(scheduledTasks, toScheduledMilestones(milestones));
  if (!range) {
    return "week";
  }

  const duration = spanDays(range.start, range.end);

  if (duration > 121) {
    return "month";
  }

  if (duration > 36) {
    return "week";
  }

  return "day";
}

export function applyTaskDateDelta(
  task: TaskSummary,
  mode: GanttDragMode,
  deltaUnits: number,
  zoom: GanttZoom
): TaskSummary {
  if (deltaUnits === 0) {
    return task;
  }

  let start = parseIsoDate(task.start_date ?? task.due_date);
  let end = parseIsoDate(task.due_date ?? task.start_date);

  if (!start || !end) {
    return task;
  }

  if (mode === "move") {
    start = shiftDateByUnits(start, deltaUnits, zoom);
    end = shiftDateByUnits(end, deltaUnits, zoom);
  } else if (mode === "resize-start") {
    start = shiftDateByUnits(start, deltaUnits, zoom);
    if (start > end) {
      start = end;
    }
  } else {
    end = shiftDateByUnits(end, deltaUnits, zoom);
    if (end < start) {
      end = start;
    }
  }

  if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) ||
      start < FIRST_SCHEDULE_DATE || end > LAST_SCHEDULE_DATE) {
    return task;
  }

  return {
    ...task,
    start_date: toIsoDate(start),
    due_date: toIsoDate(end)
  };
}

function computeCriticalPath(
  scheduledTasks: ScheduledTask[],
  dependencies: TaskDependencySummary[]
): CriticalPath {
  const scheduledLookup = new Map(scheduledTasks.map((entry) => [entry.task.id, entry]));
  const nodes = scheduledTasks.map((entry) => entry.task.id);
  const indegree = new Map(nodes.map((id) => [id, 0]));
  const adjacency = new Map<string, TaskDependencySummary[]>();

  for (const dependency of dependencies) {
    if (!scheduledLookup.has(dependency.predecessor_id) || !scheduledLookup.has(dependency.successor_id)) {
      continue;
    }

    adjacency.set(dependency.predecessor_id, [
      ...(adjacency.get(dependency.predecessor_id) ?? []),
      dependency
    ]);
    indegree.set(
      dependency.successor_id,
      (indegree.get(dependency.successor_id) ?? 0) + 1
    );
  }

  const queue = nodes.filter((id) => (indegree.get(id) ?? 0) === 0);
  const topo: string[] = [];

  while (queue.length > 0) {
    const current = queue.shift();

    if (!current) {
      continue;
    }

    topo.push(current);
    for (const edge of adjacency.get(current) ?? []) {
      const next = edge.successor_id;
      indegree.set(next, (indegree.get(next) ?? 0) - 1);
      if ((indegree.get(next) ?? 0) === 0) {
        queue.push(next);
      }
    }
  }

  if (topo.length !== nodes.length) {
    return { taskIds: new Set(), dependencyIds: new Set() };
  }

  const finishScores = new Map<string, number>();
  const durationMinutes = new Map<string, number>();
  const controllingParents = new Map<
    string,
    Array<{ predecessorId: string; dependencyId: string }>
  >();

  for (const id of topo) {
    const scheduled = scheduledLookup.get(id);
    if (!scheduled) {
      continue;
    }

    const duration = Math.max(1, spanDays(scheduled.start, scheduled.end)) * 1440;
    durationMinutes.set(id, duration);
    finishScores.set(id, duration);
    controllingParents.set(id, []);
  }

  for (const id of topo) {
    for (const edge of adjacency.get(id) ?? []) {
      const predecessorFinish = finishScores.get(id);
      const predecessorDuration = durationMinutes.get(id);
      const successorDuration = durationMinutes.get(edge.successor_id);
      if (
        predecessorFinish === undefined ||
        predecessorDuration === undefined ||
        successorDuration === undefined
      ) {
        continue;
      }

      const predecessorStart = predecessorFinish - predecessorDuration;
      const candidate = (() => {
        switch (edge.dependency_type || "finish_to_start") {
          case "start_to_start":
            return predecessorStart + edge.lag_minutes + successorDuration;
          case "finish_to_finish":
            return predecessorFinish + edge.lag_minutes;
          case "start_to_finish":
            return predecessorStart + edge.lag_minutes;
          default:
            return predecessorFinish + edge.lag_minutes + successorDuration;
        }
      })();
      const currentScore = finishScores.get(edge.successor_id) ?? successorDuration;

      if (candidate > currentScore) {
        finishScores.set(edge.successor_id, candidate);
        controllingParents.set(edge.successor_id, [
          { predecessorId: id, dependencyId: edge.id }
        ]);
      } else if (candidate === currentScore) {
        controllingParents.set(edge.successor_id, [
          ...(controllingParents.get(edge.successor_id) ?? []),
          { predecessorId: id, dependencyId: edge.id }
        ]);
      }
    }
  }

  const maximumFinish = Math.max(...finishScores.values());
  const taskIds = new Set<string>();
  const dependencyIds = new Set<string>();
  const pending = Array.from(finishScores.entries())
    .filter(([, finish]) => finish === maximumFinish)
    .map(([id]) => id);

  while (pending.length > 0) {
    const current = pending.pop();
    if (!current || taskIds.has(current)) {
      continue;
    }
    taskIds.add(current);
    for (const parent of controllingParents.get(current) ?? []) {
      dependencyIds.add(parent.dependencyId);
      pending.push(parent.predecessorId);
    }
  }

  return { taskIds, dependencyIds };
}

function buildHeaders(
  start: Date,
  end: Date,
  zoom: GanttZoom,
  locale: string,
  unitsPerColumn: number,
  columnWidth: number
): GanttHeaderCell[] {
  const formatter = new Intl.DateTimeFormat(regionalLocale(locale), {
    calendar: "gregory",
    month: "short",
    day: zoom === "month" ? undefined : "numeric",
    year: zoom === "month" ? "numeric" : undefined,
    timeZone: "UTC"
  });
  const showYearSeparately = unitsPerColumn > 1 && zoom !== "month";
  const yearFormatter = showYearSeparately
    ? new Intl.DateTimeFormat(regionalLocale(locale), { calendar: "gregory", year: "numeric", timeZone: "UTC" })
    : null;
  const weekPrefix = zoom === "week" && !showYearSeparately ? GANTT_LABELS[normalizeLocale(locale)].weekOf : null;
  const cells: GanttHeaderCell[] = [];
  let cursor = start;
  let index = 0;

  while (cursor <= end) {
    const dateLabel = formatter.format(cursor);
    const yearLabel = yearFormatter?.format(cursor);
    const lines = yearLabel ? [dateLabel, yearLabel] : weekPrefix
      ? [weekPrefix, dateLabel]
      : zoom === "day"
        ? formatter.formatToParts(cursor)
            .filter((part) => part.type === "month" || part.type === "day")
            .map((part) => part.value)
        : [dateLabel];
    cells.push({
      key: `${zoom}-${toIsoDate(cursor)}-${index}`,
      label: yearLabel ? `${dateLabel} ${yearLabel}` : weekPrefix ? `${weekPrefix} ${dateLabel}` : dateLabel,
      lines,
      x: LEFT_PADDING + index * columnWidth,
      width: columnWidth
    });
    cursor = shiftDateByUnits(cursor, unitsPerColumn, zoom);
    index += 1;
  }

  return cells;
}

function toScheduledTask(task: TaskSummary): ScheduledTask | null {
  const start = parseIsoDate(task.start_date);
  const end = parseIsoDate(task.due_date);
  const normalizedStart = start ?? end;

  if (!normalizedStart) {
    return null;
  }

  const normalizedEnd = end ?? normalizedStart;

  return {
    task,
    start: normalizedStart <= normalizedEnd ? normalizedStart : normalizedEnd,
    end: normalizedEnd >= normalizedStart ? normalizedEnd : normalizedStart
  };
}

function clampRangeStart(date: Date, zoom: GanttZoom): Date {
  const anchored = anchorDate(date, zoom);
  const padded = shiftDateByUnits(anchored, -1, zoom);
  return padded < FIRST_SCHEDULE_DATE ? anchored : padded;
}

function clampRangeEnd(date: Date, zoom: GanttZoom): Date {
  const anchored = anchorDate(date, zoom);
  const padded = shiftDateByUnits(anchored, 1, zoom);
  return padded > LAST_SCHEDULE_DATE ? anchored : padded;
}

function spanUnits(start: Date, end: Date, zoom: GanttZoom): number {
  return unitOffset(anchorDate(start, zoom), anchorDate(end, zoom), zoom) + 1;
}

function spanDays(start: Date, end: Date): number {
  return Math.round((anchorDate(end, "day").getTime() - anchorDate(start, "day").getTime()) / DAY_MS) + 1;
}

function unitOffset(start: Date, end: Date, zoom: GanttZoom): number {
  if (zoom === "day") {
    return Math.round((anchorDate(end, zoom).getTime() - anchorDate(start, zoom).getTime()) / DAY_MS);
  }

  if (zoom === "week") {
    return Math.round(
      (anchorDate(end, zoom).getTime() - anchorDate(start, zoom).getTime()) / (DAY_MS * 7)
    );
  }

  const startDate = anchorDate(start, zoom);
  const endDate = anchorDate(end, zoom);
  return (
    (endDate.getUTCFullYear() - startDate.getUTCFullYear()) * 12 +
    endDate.getUTCMonth() -
    startDate.getUTCMonth()
  );
}

function anchorDate(date: Date, zoom: GanttZoom): Date {
  const anchored = new Date(date);
  if (zoom === "week") {
    const day = anchored.getUTCDay() || 7;
    anchored.setUTCDate(anchored.getUTCDate() - day + 1);
  } else if (zoom === "month") {
    anchored.setUTCDate(1);
  }
  return anchored;
}

function shiftDateByUnits(date: Date, amount: number, zoom: GanttZoom): Date {
  if (zoom === "month") {
    const target = new Date(date);
    target.setUTCMonth(date.getUTCMonth() + amount, 1);
    const endOfMonth = new Date(target);
    endOfMonth.setUTCMonth(target.getUTCMonth() + 1, 0);
    target.setUTCDate(Math.min(date.getUTCDate(), endOfMonth.getUTCDate()));
    return target;
  }

  const delta = zoom === "week" ? amount * 7 : amount;
  return new Date(date.getTime() + delta * DAY_MS);
}

function parseIsoDate(value: string | null): Date | null {
  return value && !dateIssue(value, "") ? new Date(`${value}T00:00:00Z`) : null;
}

function buildDependencyVisualMetadata(
  dependency: TaskDependencySummary,
  locale?: string
): Omit<
  GanttDependencyLine,
  | "id"
  | "predecessor_id"
  | "predecessorTitle"
  | "successor_id"
  | "successorTitle"
  | "path"
  | "isCritical"
  | "startX"
  | "startY"
  | "endX"
  | "endY"
> {
  const dependencyType = dependency.dependency_type || "finish_to_start";
  const { dependencyTypeCode, strokeDasharray } = dependencyStyle(dependencyType);
  return {
    dependencyType,
    dependencyTypeCode,
    dependencyTypeLabel: GANTT_LABELS[normalizeLocale(locale)][dependencyTypeCode],
    lagMinutes: dependency.lag_minutes,
    lagLabel: formatLagLabel(dependency.lag_minutes, locale),
    strokeDasharray
  };
}

function dependencyStyle(dependencyType: string) {
  switch (dependencyType) {
    case "start_to_start":
      return { dependencyTypeCode: "SS", strokeDasharray: "8 4" } as const;
    case "finish_to_finish":
      return { dependencyTypeCode: "FF", strokeDasharray: "3 3" } as const;
    case "start_to_finish":
      return { dependencyTypeCode: "SF", strokeDasharray: "10 4 2 4" } as const;
    default:
      return { dependencyTypeCode: "FS", strokeDasharray: null } as const;
  }
}

export function formatDependencyType(dependencyType: string, locale?: string): string {
  const labels = GANTT_LABELS[normalizeLocale(locale)];
  return labels[dependencyStyle(dependencyType).dependencyTypeCode];
}

export function formatLagLabel(lagMinutes: number, locale = "en"): string {
  const labels = GANTT_LABELS[normalizeLocale(locale)];
  if (lagMinutes === 0) {
    return labels.noLag;
  }

  const absoluteMinutes = Math.abs(lagMinutes);
  const wholeDays = absoluteMinutes / 1440;
  const wholeHours = absoluteMinutes / 60;
  const value =
    Number.isInteger(wholeDays) && wholeDays >= 1
      ? formatUnit(wholeDays, "day", locale)
      : Number.isInteger(wholeHours) && wholeHours >= 1
        ? formatUnit(wholeHours, "hour", locale)
        : formatUnit(absoluteMinutes, "minute", locale);

  return `${lagMinutes > 0 ? labels.lag : labels.lead} ${value}`;
}

function toIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function toScheduledMilestones(milestones: MilestoneSummary[]) {
  return milestones.flatMap((milestone) => {
    const date = parseIsoDate(milestone.due_date);
    return date ? [{ milestone, date }] : [];
  });
}

function scheduledDateRange(
  tasks: ScheduledTask[],
  milestones: ReturnType<typeof toScheduledMilestones>
) {
  const firstDate = tasks[0]?.start ?? milestones[0]?.date;
  if (!firstDate) return null;

  let start = firstDate;
  let end = firstDate;
  for (const task of tasks) {
    if (task.start < start) start = task.start;
    if (task.end > end) end = task.end;
  }
  for (const milestone of milestones) {
    if (milestone.date < start) start = milestone.date;
    if (milestone.date > end) end = milestone.date;
  }
  return { start, end };
}
