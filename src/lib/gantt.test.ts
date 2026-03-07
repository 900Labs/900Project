import { describe, expect, it } from "vitest";

import { buildGanttModel } from "./gantt";
import type { MilestoneSummary, TaskSummary } from "./types";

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

    const weekModel = buildGanttModel([task], [], filters, "week");
    const monthModel = buildGanttModel([task], [], filters, "month");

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
      filters,
      "week"
    );

    expect(model.milestones).toHaveLength(1);
    expect(model.milestones[0].dateLabel).toBe("2026-03-15");
    expect(model.milestoneHeight).toBeGreaterThan(0);
  });
});
