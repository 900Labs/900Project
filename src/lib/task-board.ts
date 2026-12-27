import { translateTaskStatus, type SupportedLocale } from "./i18n";
import type { TaskSummary, TaskTreeNode } from "./types";

export const TASK_STATUS_ORDER = [
  "backlog",
  "todo",
  "in_progress",
  "review",
  "done"
] as const;

export type TaskMoveDirection = "up" | "down" | "left" | "right";

export interface TaskFilters {
  assigneeId: string;
  status: string;
  searchIds: Set<string> | null;
}

export interface TaskBoardColumn {
  status: string;
  label: string;
  tasks: TaskSummary[];
}

export interface TaskMovePatch {
  id: string;
  status: string;
  position: number;
}

export type TaskBoardDropPlacement = "before" | "after";

export interface TaskBoardTaskDropTarget {
  kind: "task";
  taskId: string;
  placement: TaskBoardDropPlacement;
}

export interface TaskBoardLaneDropTarget {
  kind: "lane";
  status: string;
}

export type TaskBoardDropTarget = TaskBoardTaskDropTarget | TaskBoardLaneDropTarget;

export function getTaskStatusLabel(
  status: string,
  locale: SupportedLocale = "en"
): string {
  return translateTaskStatus(locale, status);
}

export function sortTasksByPosition(tasks: TaskSummary[]): TaskSummary[] {
  return [...tasks].sort((left, right) => {
    if (left.position !== right.position) {
      return left.position - right.position;
    }

    if (left.created_at !== right.created_at) {
      return left.created_at - right.created_at;
    }

    return left.id.localeCompare(right.id);
  });
}

export function matchesTaskFilters(task: TaskSummary, filters: TaskFilters): boolean {
  if (filters.searchIds && !filters.searchIds.has(task.id)) {
    return false;
  }

  if (filters.status === "unfinished") {
    if (task.status === "done") return false;
  } else if (filters.status !== "all" && task.status !== filters.status) {
    return false;
  }

  if (filters.assigneeId === "all") {
    return true;
  }

  if (filters.assigneeId === "unassigned") {
    return task.assignee_id === null;
  }

  return task.assignee_id === filters.assigneeId;
}

export function buildBoardColumns(
  tasks: TaskSummary[],
  filters: TaskFilters,
  locale: SupportedLocale = "en"
): TaskBoardColumn[] {
  const filteredTasks = sortTasksByPosition(tasks).filter((task) =>
    matchesTaskFilters(task, filters)
  );
  const extraStatuses = [...new Set(filteredTasks.map((task) => task.status))].filter(
    (status) => !TASK_STATUS_ORDER.includes(status as (typeof TASK_STATUS_ORDER)[number])
  );

  return [...TASK_STATUS_ORDER, ...extraStatuses].map((status) => ({
    status,
    label: getTaskStatusLabel(status, locale),
    tasks: filteredTasks.filter((task) => task.status === status)
  }));
}

export function buildVisibleTaskTree(
  rows: TaskTreeNode[],
  tasks: TaskSummary[],
  filters: TaskFilters
): TaskTreeNode[] {
  const taskLookup = new Map(tasks.map((task) => [task.id, task]));
  const rowLookup = new Map(rows.map((row) => [row.id, row]));
  const included = new Set<string>();

  for (const row of rows) {
    const task = taskLookup.get(row.id);

    if (!task || !matchesTaskFilters(task, filters)) {
      continue;
    }

    let current: TaskTreeNode | undefined = row;

    while (current) {
      included.add(current.id);
      current = current.parent_id ? rowLookup.get(current.parent_id) : undefined;
    }
  }

  return rows.filter((row) => included.has(row.id));
}

export function planTaskMove(
  tasks: TaskSummary[],
  taskId: string,
  direction: TaskMoveDirection
): TaskMovePatch[] {
  const ordered = sortTasksByPosition(tasks);
  const task = ordered.find((candidate) => candidate.id === taskId);

  if (!task) {
    return [];
  }

  if (direction === "left" || direction === "right") {
    return planStatusShift(ordered, task, direction);
  }

  return planLaneReorder(ordered, task, direction);
}

export function planTaskPointerDrop(
  tasks: TaskSummary[],
  taskId: string,
  target: TaskBoardDropTarget
): TaskMovePatch[] {
  const ordered = sortTasksByPosition(tasks);
  const task = ordered.find((candidate) => candidate.id === taskId);

  if (!task) {
    return [];
  }

  if (target.kind === "task" && target.taskId === taskId) {
    return [];
  }

  const withoutTask = ordered.filter((candidate) => candidate.id !== taskId);
  const nextStatus =
    target.kind === "lane"
      ? target.status
      : (withoutTask.find((candidate) => candidate.id === target.taskId)?.status ?? null);

  if (!nextStatus) {
    return [];
  }

  const movedTask: TaskSummary = { ...task, status: nextStatus };
  const insertAt =
    target.kind === "lane"
      ? findStatusInsertIndex(withoutTask, nextStatus)
      : findTaskInsertIndex(withoutTask, target);

  if (insertAt === -1) {
    return [];
  }

  const reordered = [
    ...withoutTask.slice(0, insertAt),
    movedTask,
    ...withoutTask.slice(insertAt)
  ];

  return buildMovePatches(ordered, reordered);
}

export function adjacentStatus(status: string, direction: "left" | "right") {
  const index = TASK_STATUS_ORDER.indexOf(status as (typeof TASK_STATUS_ORDER)[number]);
  return index < 0 ? undefined : TASK_STATUS_ORDER[index + (direction === "left" ? -1 : 1)];
}

function planStatusShift(
  ordered: TaskSummary[],
  task: TaskSummary,
  direction: "left" | "right"
): TaskMovePatch[] {
  const nextStatus = adjacentStatus(task.status, direction);
  if (!nextStatus) return [];
  const withoutTask = ordered.filter((candidate) => candidate.id !== task.id);
  const targetInsertAt = findStatusInsertIndex(withoutTask, nextStatus);
  const movedTask: TaskSummary = { ...task, status: nextStatus };
  const reordered = [
    ...withoutTask.slice(0, targetInsertAt),
    movedTask,
    ...withoutTask.slice(targetInsertAt)
  ];

  return buildMovePatches(ordered, reordered);
}

function planLaneReorder(
  ordered: TaskSummary[],
  task: TaskSummary,
  direction: "up" | "down"
): TaskMovePatch[] {
  const laneTasks = ordered.filter((candidate) => candidate.status === task.status);
  const laneIndex = laneTasks.findIndex((candidate) => candidate.id === task.id);

  if (laneIndex === -1) {
    return [];
  }

  const targetIndex = direction === "up" ? laneIndex - 1 : laneIndex + 1;

  if (targetIndex < 0 || targetIndex >= laneTasks.length) {
    return [];
  }

  const reorderedLane = [...laneTasks];
  const [movedTask] = reorderedLane.splice(laneIndex, 1);
  reorderedLane.splice(targetIndex, 0, movedTask);

  let lanePointer = 0;
  const reordered = ordered.map((candidate) =>
    candidate.status === task.status ? reorderedLane[lanePointer++] : candidate
  );

  return buildMovePatches(ordered, reordered);
}

function buildMovePatches(
  originalOrder: TaskSummary[],
  nextOrder: TaskSummary[]
): TaskMovePatch[] {
  const originalLookup = new Map(originalOrder.map((task) => [task.id, task]));

  return nextOrder.flatMap((task, index) => {
    const original = originalLookup.get(task.id);
    const position = (index + 1) * 1000;

    if (!original) {
      return [];
    }

    if (original.position === position && original.status === task.status) {
      return [];
    }

    return [
      {
        id: task.id,
        status: task.status,
        position
      }
    ];
  });
}

function findStatusInsertIndex(tasks: TaskSummary[], status: string): number {
  const lastMatchingIndex = findLastIndex(tasks, (task) => task.status === status);

  if (lastMatchingIndex >= 0) {
    return lastMatchingIndex + 1;
  }

  const targetRank = statusRank(status);
  const firstLaterIndex = tasks.findIndex((task) => statusRank(task.status) > targetRank);

  return firstLaterIndex === -1 ? tasks.length : firstLaterIndex;
}

function findTaskInsertIndex(tasks: TaskSummary[], target: TaskBoardTaskDropTarget): number {
  const targetIndex = tasks.findIndex((task) => task.id === target.taskId);

  if (targetIndex === -1) {
    return -1;
  }

  return target.placement === "before" ? targetIndex : targetIndex + 1;
}

function findLastIndex<T>(items: T[], predicate: (item: T) => boolean): number {
  for (let index = items.length - 1; index >= 0; index -= 1) {
    if (predicate(items[index])) {
      return index;
    }
  }

  return -1;
}

function statusRank(status: string): number {
  const index = TASK_STATUS_ORDER.indexOf(status as (typeof TASK_STATUS_ORDER)[number]);
  return index === -1 ? TASK_STATUS_ORDER.length : index;
}
