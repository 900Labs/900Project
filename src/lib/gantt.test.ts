import { describe, expect, it } from "vitest";

import { applyTaskDateDelta, buildGanttModel, chooseZoomToFit } from "./gantt";
import type { MilestoneSummary, TaskDependencySummary, TaskSummary } from "./types";

const filters = {
  assigneeId: "all",
  status: "all",
  searchIds: null
};

function makeTask(overrides: Partial<TaskSummary> & Pick<TaskSummary, "id" | "title" | "status">): TaskSummary {
  return {
    id: overrides.id,
    project_id: overrides.project_id ?? "project-1",
    parent_id: overrides.parent_id ?? null,
    title: overrides.title,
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

function makeMilestone(
  overrides: Partial<MilestoneSummary> & Pick<MilestoneSummary, "id" | "project_id" | "title">
): MilestoneSummary {
  return {
    id: overrides.id,
    project_id: overrides.project_id,
    title: overrides.title,
    due_date: overrides.due_date ?? null,
    status: overrides.status ?? "pending",
    created_at: overrides.created_at ?? 1
  };
}

function makeDependency(
  overrides: Partial<TaskDependencySummary> &
    Pick<TaskDependencySummary, "id" | "predecessor_id" | "successor_id">
): TaskDependencySummary {
  return {
    id: overrides.id,
    predecessor_id: overrides.predecessor_id,
    predecessor_title: overrides.predecessor_title ?? "Pred",
    successor_id: overrides.successor_id,
    successor_title: overrides.successor_title ?? "Succ",
    dependency_type: overrides.dependency_type ?? "finish_to_start",
    lag_minutes: overrides.lag_minutes ?? 0,
    version: overrides.version ?? 1
  };
}

describe("buildGanttModel", () => {
  it("builds bars from scheduled tasks and counts unscheduled work", () => {
    const model = buildGanttModel(
      [
        makeTask({
          id: "task-1",
          title: "Launch",
          status: "todo",
          position: 1000,
          start_date: "2026-03-10",
          due_date: "2026-03-14"
        }),
        makeTask({
          id: "task-2",
          title: "No schedule",
          status: "backlog",
          position: 2000
        })
      ],
      [],
      [],
      filters,
      "day"
    );

    expect(model.rows).toHaveLength(1);
    expect(model.rows[0].startLabel).toBe("2026-03-10");
    expect(model.rows[0].endLabel).toBe("2026-03-14");
    expect(model.headers.length).toBeGreaterThan(0);
    expect(model.unscheduledCount).toBe(1);
  });

  it("normalizes week and month zoom ranges", () => {
    const task = makeTask({
      id: "task-1",
      title: "Rollout",
      status: "in_progress",
      start_date: "2026-03-12",
      due_date: "2026-03-23"
    });

    const weekModel = buildGanttModel([task], [], [], filters, "week");
    const monthModel = buildGanttModel([task], [], [], filters, "month");

    expect(weekModel.headers[0].label).toContain("Week of");
    expect(monthModel.headers[0].label).toContain("2026");
    expect(weekModel.rows[0].width).toBeGreaterThan(0);
    expect(monthModel.rows[0].width).toBeGreaterThan(0);
  });

  it("renders milestones when they have due dates", () => {
    const model = buildGanttModel(
      [],
      [
        makeMilestone({
          id: "milestone-1",
          project_id: "project-1",
          title: "Kickoff",
          due_date: "2026-03-15"
        })
      ],
      [],
      filters,
      "week"
    );

    expect(model.milestones).toHaveLength(1);
    expect(model.milestones[0].dateLabel).toBe("2026-03-15");
    expect(model.milestoneHeight).toBeGreaterThan(0);
  });

  it("marks the critical path and renders dependency lines", () => {
    const tasks = [
      makeTask({
        id: "task-1",
        title: "Plan",
        status: "todo",
        position: 1000,
        start_date: "2026-03-01",
        due_date: "2026-03-03"
      }),
      makeTask({
        id: "task-2",
        title: "Build",
        status: "in_progress",
        position: 2000,
        start_date: "2026-03-04",
        due_date: "2026-03-08"
      })
    ];

    const model = buildGanttModel(
      tasks,
      [],
      [makeDependency({ id: "dep-1", predecessor_id: "task-1", successor_id: "task-2" })],
      filters,
      "day"
    );

    expect(model.dependencies).toHaveLength(1);
    expect(model.rows.every((row) => row.isCritical)).toBe(true);
    expect(model.dependencies[0]).toMatchObject({
      dependencyType: "finish_to_start",
      dependencyTypeCode: "FS",
      dependencyTypeLabel: "Finish to start",
      lagMinutes: 0,
      lagLabel: "No lag",
      strokeDasharray: null,
      isCritical: true
    });
  });

  it("adds visual metadata for non-default dependency types and lag", () => {
    const model = buildGanttModel(
      [
        makeTask({
          id: "task-1",
          title: "Start",
          status: "todo",
          start_date: "2026-03-01",
          due_date: "2026-03-02"
        }),
        makeTask({
          id: "task-2",
          title: "Follow",
          status: "todo",
          start_date: "2026-03-03",
          due_date: "2026-03-05"
        })
      ],
      [],
      [
        makeDependency({
          id: "dep-1",
          predecessor_id: "task-1",
          successor_id: "task-2",
          dependency_type: "start_to_start",
          lag_minutes: 2880
        })
      ],
      filters,
      "day"
    );

    expect(model.dependencies[0]).toMatchObject({
      predecessorTitle: "Pred",
      successorTitle: "Succ",
      dependencyType: "start_to_start",
      dependencyTypeCode: "SS",
      dependencyTypeLabel: "Start to start",
      lagMinutes: 2880,
      lagLabel: "Lag 2d",
      strokeDasharray: "8 4"
    });
  });

  it("anchors dependency paths according to dependency type geometry", () => {
    const model = buildGanttModel(
      [
        makeTask({
          id: "task-1",
          title: "Plan",
          status: "todo",
          start_date: "2026-03-01",
          due_date: "2026-03-03"
        }),
        makeTask({
          id: "task-2",
          title: "Build",
          status: "todo",
          start_date: "2026-03-04",
          due_date: "2026-03-06"
        })
      ],
      [],
      [
        makeDependency({
          id: "dep-ss",
          predecessor_id: "task-1",
          successor_id: "task-2",
          dependency_type: "start_to_start"
        }),
        makeDependency({
          id: "dep-ff",
          predecessor_id: "task-1",
          successor_id: "task-2",
          dependency_type: "finish_to_finish"
        }),
        makeDependency({
          id: "dep-sf",
          predecessor_id: "task-1",
          successor_id: "task-2",
          dependency_type: "start_to_finish"
        })
      ],
      filters,
      "day"
    );

    const predecessor = model.rows.find((row) => row.id === "task-1");
    const successor = model.rows.find((row) => row.id === "task-2");
    const startToStart = model.dependencies.find((dependency) => dependency.id === "dep-ss");
    const finishToFinish = model.dependencies.find((dependency) => dependency.id === "dep-ff");
    const startToFinish = model.dependencies.find((dependency) => dependency.id === "dep-sf");

    expect(predecessor).toBeDefined();
    expect(successor).toBeDefined();
    expect(startToStart).toBeDefined();
    expect(finishToFinish).toBeDefined();
    expect(startToFinish).toBeDefined();

    expect(startToStart).toMatchObject({
      startX: predecessor!.x,
      endX: successor!.x
    });
    expect(finishToFinish).toMatchObject({
      startX: predecessor!.x + predecessor!.width,
      endX: successor!.x + successor!.width
    });
    expect(startToFinish).toMatchObject({
      startX: predecessor!.x,
      endX: successor!.x + successor!.width
    });
  });

  it("adjusts task dates for move and resize interactions", () => {
    const task = makeTask({
      id: "task-1",
      title: "Rollout",
      status: "todo",
      start_date: "2026-03-10",
      due_date: "2026-03-12"
    });

    expect(applyTaskDateDelta(task, "move", 1, "day").start_date).toBe("2026-03-11");
    expect(applyTaskDateDelta(task, "resize-end", 1, "day").due_date).toBe("2026-03-13");
  });

  it("chooses a broader zoom for wider schedules", () => {
    expect(
      chooseZoomToFit([
        makeTask({
          id: "task-1",
          title: "Long plan",
          status: "todo",
          start_date: "2026-01-01",
          due_date: "2026-07-01"
        })
      ])
    ).toBe("month");
  });
});
