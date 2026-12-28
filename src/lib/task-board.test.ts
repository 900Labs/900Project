import { describe, expect, it } from "vitest";

import {
  buildBoardColumns,
  buildVisibleTaskTree,
  planTaskPointerDrop,
  planTaskMove,
  type TaskBoardDropTarget,
  type TaskFilters
} from "./task-board";
import type { TaskSummary, TaskTreeNode } from "./types";

const baseFilters: TaskFilters = {
  assigneeId: "all",
  status: "all",
  searchIds: null
};

function makeTask(overrides: Partial<TaskSummary> & Pick<TaskSummary, "id" | "status">): TaskSummary {
  return {
    id: overrides.id,
    project_id: overrides.project_id ?? "project-1",
    parent_id: overrides.parent_id ?? null,
    title: overrides.title ?? overrides.id,
    description: overrides.description ?? null,
    status: overrides.status,
    priority: overrides.priority ?? "medium",
    position: overrides.position ?? 1000,
    assignee_id: overrides.assignee_id ?? null,
    start_date: overrides.start_date ?? null,
    due_date: overrides.due_date ?? null,
    estimated_minutes: overrides.estimated_minutes ?? null,
    created_at: overrides.created_at ?? 1,
    updated_at: overrides.updated_at ?? 1
  };
}

function makeTreeRow(
  overrides: Partial<TaskTreeNode> & Pick<TaskTreeNode, "id" | "title" | "status" | "priority">
): TaskTreeNode {
  return {
    id: overrides.id,
    project_id: overrides.project_id ?? "project-1",
    parent_id: overrides.parent_id ?? null,
    title: overrides.title,
    status: overrides.status,
    priority: overrides.priority,
    position: overrides.position ?? 1000,
    assignee_id: overrides.assignee_id ?? null,
    due_date: overrides.due_date ?? null,
    depth: overrides.depth ?? 0,
    path: overrides.path ?? "00000000000000001000"
  };
}

describe("buildBoardColumns", () => {
  it("combines unfinished work with search and assignee across open lanes", () => {
    const tasks = ["backlog", "todo", "in_progress", "review", "done"].map((status) =>
      makeTask({ id: status, status, assignee_id: status === "todo" ? null : "member" })
    );
    const columns = buildBoardColumns(tasks, {
      status: "unfinished",
      assigneeId: "member",
      searchIds: new Set(["todo", "in_progress", "review", "done"])
    });
    expect(columns.flatMap((column) => column.tasks.map((task) => task.id))).toEqual([
      "in_progress", "review"
    ]);
  });

  it("keeps the default status columns and filters tasks into them", () => {
    const tasks = [
      makeTask({ id: "t-1", status: "todo", position: 2000 }),
      makeTask({ id: "t-2", status: "backlog", position: 1000 }),
      makeTask({ id: "t-3", status: "done", position: 3000 })
    ];

    const columns = buildBoardColumns(tasks, baseFilters);

    expect(columns.map((column) => column.status)).toEqual([
      "backlog",
      "todo",
      "in_progress",
      "review",
      "done"
    ]);
    expect(columns[0].tasks.map((task) => task.id)).toEqual(["t-2"]);
    expect(columns[1].tasks.map((task) => task.id)).toEqual(["t-1"]);
    expect(columns[4].tasks.map((task) => task.id)).toEqual(["t-3"]);
  });
});

describe("buildVisibleTaskTree", () => {
  it("keeps matching tasks and their ancestors in tree order", () => {
    const tasks = [
      makeTask({ id: "parent", status: "todo", position: 1000 }),
      makeTask({ id: "child", status: "in_progress", parent_id: "parent", position: 2000 })
    ];
    const rows = [
      makeTreeRow({
        id: "parent",
        title: "Parent",
        status: "todo",
        priority: "medium",
        depth: 0,
        path: "00000000000000001000"
      }),
      makeTreeRow({
        id: "child",
        title: "Child",
        status: "in_progress",
        priority: "high",
        parent_id: "parent",
        depth: 1,
        path: "00000000000000001000.00000000000000002000"
      })
    ];

    const visibleRows = buildVisibleTaskTree(rows, tasks, {
      ...baseFilters,
      status: "in_progress"
    });

    expect(visibleRows.map((row) => row.id)).toEqual(["parent", "child"]);
  });
});

describe("planTaskMove", () => {
  it("reorders tasks upward within the same lane", () => {
    const tasks = [
      makeTask({ id: "todo-1", status: "todo", position: 1000 }),
      makeTask({ id: "backlog-1", status: "backlog", position: 2000 }),
      makeTask({ id: "todo-2", status: "todo", position: 3000 })
    ];

    const patches = planTaskMove(tasks, "todo-2", "up");

    expect(patches).toEqual([
      { id: "todo-2", status: "todo", position: 1000 },
      { id: "todo-1", status: "todo", position: 3000 }
    ]);
  });

  it("moves a task into the next status lane and places it after that lane", () => {
    const tasks = [
      makeTask({ id: "backlog-1", status: "backlog", position: 1000 }),
      makeTask({ id: "todo-1", status: "todo", position: 2000 }),
      makeTask({ id: "done-1", status: "done", position: 3000 })
    ];

    const patches = planTaskMove(tasks, "backlog-1", "right");

    expect(patches).toEqual([
      { id: "todo-1", status: "todo", position: 1000 },
      { id: "backlog-1", status: "todo", position: 2000 }
    ]);
  });

  it("returns no patches when the requested move is already at the edge", () => {
    const tasks = [makeTask({ id: "done-1", status: "done", position: 1000 })];

    expect(planTaskMove(tasks, "done-1", "right")).toEqual([]);
    expect(planTaskMove(tasks, "done-1", "down")).toEqual([]);
  });
});

describe("planTaskPointerDrop", () => {
  it("appends to the full target lane instead of using only visible filtered tasks", () => {
    const tasks = [
      makeTask({ id: "todo-visible", status: "todo", position: 1000, assignee_id: "alice" }),
      makeTask({ id: "todo-hidden", status: "todo", position: 2000, assignee_id: "bob" }),
      makeTask({ id: "backlog-1", status: "backlog", position: 3000, assignee_id: "alice" })
    ];

    const target: TaskBoardDropTarget = { kind: "lane", status: "todo" };

    expect(planTaskPointerDrop(tasks, "backlog-1", target)).toEqual([
      { id: "backlog-1", status: "todo", position: 3000 }
    ]);
  });

  it("uses full-order task anchors so hidden tasks keep their relative order", () => {
    const tasks = [
      makeTask({ id: "todo-a", status: "todo", position: 1000 }),
      makeTask({ id: "todo-hidden", status: "todo", position: 2000, assignee_id: "bob" }),
      makeTask({ id: "todo-b", status: "todo", position: 3000 }),
      makeTask({ id: "backlog-1", status: "backlog", position: 4000 })
    ];

    const target: TaskBoardDropTarget = {
      kind: "task",
      taskId: "todo-b",
      placement: "before"
    };

    expect(planTaskPointerDrop(tasks, "backlog-1", target)).toEqual([
      { id: "backlog-1", status: "todo", position: 3000 },
      { id: "todo-b", status: "todo", position: 4000 }
    ]);
  });

  it("returns no patches when dropping onto the same task anchor", () => {
    const tasks = [
      makeTask({ id: "todo-1", status: "todo", position: 1000 }),
      makeTask({ id: "todo-2", status: "todo", position: 2000 })
    ];

    const target: TaskBoardDropTarget = {
      kind: "task",
      taskId: "todo-2",
      placement: "after"
    };

    expect(planTaskPointerDrop(tasks, "todo-2", target)).toEqual([]);
  });
});
