import { describe, expect, it } from "vitest";

import { applyTaskDateDelta, buildGanttModel, chooseZoomToFit, formatDependencyType, formatLagLabel, GANTT_ZOOM_LEVELS } from "./gantt";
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

  it("keeps dated milestones with no tasks or when filters exclude every task", () => {
    const milestones = [
      makeMilestone({ id: "kickoff", project_id: "project-1", title: "Kickoff", due_date: "2026-03-07" }),
      makeMilestone({ id: "review", project_id: "project-1", title: "Review", due_date: "2026-09-10" }),
    ];
    const activeFilters = { assigneeId: "unassigned", status: "done", searchIds: new Set<string>() };
    const excludedTask = makeTask({ id: "task-1", title: "Hidden task", status: "todo", due_date: "2026-12-31" });
    const model = buildGanttModel([excludedTask], milestones, [], activeFilters, "month");

    expect(model.rows).toHaveLength(0);
    expect(model.unscheduledCount).toBe(0);
    expect(model.milestones.map((marker) => marker.dateLabel)).toEqual(["2026-03-07", "2026-09-10"]);
    expect(model).toEqual(buildGanttModel([], milestones, [], filters, "month"));
    expect(chooseZoomToFit([], milestones)).toBe("month");
    expect(chooseZoomToFit([], milestones.slice(0, 1))).toBe("day");
  });

  it.each(GANTT_ZOOM_LEVELS)("bounds the %s timeline across supported years and retains each scheduled item", (zoom) => {
    const first = makeTask({ id: "first", title: "First", status: "todo", due_date: "0001-01-01" });
    const last = makeTask({ id: "last", title: "Last", status: "todo", due_date: "9999-12-31" });
    const milestones = [makeMilestone({ id: "middle", project_id: "project-1", title: "Middle", due_date: "0099-12-31" })];
    const model = buildGanttModel([first, last], milestones, [], filters, zoom);

    expect(model.isCompressed).toBe(true);
    expect(model.headers.length).toBeLessThanOrEqual(120);
    expect(model.width).toBeLessThan(14_000);
    expect(model.rows.map((row) => row.endLabel)).toEqual(["0001-01-01", "9999-12-31"]);
    expect(model.milestones[0].dateLabel).toBe("0099-12-31");
    expect(model.milestones[0].x).toBeGreaterThan(model.rows[0].x);
    expect(model.milestones[0].x).toBeLessThan(model.rows[1].x);
    expect(model.rows[1].x + model.rows[1].width).toBeLessThanOrEqual(model.width);
  });

  it("moves dates around year 0100 and leaves unsupported drag dates unchanged", () => {
    const year99 = makeTask({ id: "year-99", title: "Early date", status: "todo", due_date: "0099-12-31" });
    const first = makeTask({ id: "first", title: "First date", status: "todo", due_date: "0001-01-01" });
    const last = makeTask({ id: "last", title: "Last date", status: "todo", due_date: "9999-12-31" });

    expect(applyTaskDateDelta(year99, "move", 1, "month").due_date).toBe("0100-01-31");
    expect(applyTaskDateDelta(first, "resize-start", -1, "day")).toBe(first);
    expect(applyTaskDateDelta(last, "move", 1, "week")).toBe(last);
  });

  it("can open a legacy schedule with malformed tasks and milestones", () => {
    const partiallyDated = makeTask({
      id: "partial",
      title: "Work with a valid due date",
      status: "todo",
      start_date: "legacy date",
      due_date: "2028-02-29"
    });
    const invalid = makeTask({
      id: "invalid",
      title: "Work with an invalid due date",
      status: "todo",
      due_date: "2028-04-31"
    });
    const milestone = makeMilestone({
      id: "milestone",
      project_id: "project-1",
      title: "Legacy date",
      due_date: "2028-2-29"
    });
    const model = buildGanttModel([partiallyDated, invalid], [milestone], [], filters, "day");

    expect(model.rows).toHaveLength(1);
    expect(model.rows[0]).toMatchObject({
      id: "partial",
      startLabel: "2028-02-29",
      endLabel: "2028-02-29"
    });
    expect(model.milestones).toEqual([]);
    expect(model.unscheduledCount).toBe(1);
    expect(applyTaskDateDelta(partiallyDated, "move", 1, "day")).toBe(partiallyDated);
    expect(applyTaskDateDelta(invalid, "resize-end", 1, "day")).toBe(invalid);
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

  it.each([
    ["en", "Week of", "Jul 4, 2026"],
    ["fr", "Semaine du", "4 juil. 2026"],
    ["es", "Semana del", "4 jul 2026"],
    ["ar", "أسبوع", "٠٤\u200f/٠٧\u200f/٢٠٢٦"],
    ["sw", "Wiki ya", "4 Jul 2026"],
    ["hi", "सप्ताह शुरू", "4 जुल॰ 2026"],
  ])("localizes weekly headers and dates without moving the week grid for %s", (locale, prefix, date) => {
    const task = makeTask({
      id: "task-1",
      title: "Rollout",
      status: "in_progress",
      start_date: "2026-07-04",
      due_date: "2026-07-06"
    });
    const milestone = makeMilestone({
      id: "milestone-1",
      project_id: "project-1",
      title: "Kickoff",
      due_date: "2026-07-04"
    });
    const original = buildGanttModel([task], [milestone], [], filters, "week");
    const localized = buildGanttModel([task], [milestone], [], filters, "week", locale);

    expect(localized.headers[0]).toMatchObject({
      key: "week-2026-06-22-0",
      lines: [prefix, expect.any(String)],
      label: localized.headers[0].lines.join(" ")
    });
    const daily = buildGanttModel([task], [], [], filters, "day", locale);
    expect(daily.headers[0].lines).toHaveLength(2);
    for (const part of daily.headers[0].lines) expect(daily.headers[0].label).toContain(part);
    expect(localized.rows[0]).toMatchObject({
      startLabel: date,
      x: original.rows[0].x,
      width: original.rows[0].width
    });
    expect(localized.milestones[0].dateLabel).toBe(date);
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
    expect(model.width - model.milestones[0].x).toBeGreaterThanOrEqual(200);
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

    const localized = buildGanttModel(
      [
        makeTask({ id: "task-1", title: "Start", status: "todo", start_date: "2026-03-01" }),
        makeTask({ id: "task-2", title: "Follow", status: "todo", start_date: "2026-03-02" })
      ],
      [],
      [makeDependency({ id: "dep-1", predecessor_id: "task-1", successor_id: "task-2", dependency_type: "start_to_start", lag_minutes: -2880 })],
      filters,
      "day",
      "ar"
    );

    expect(localized.dependencies[0]).toMatchObject({
      dependencyType: "start_to_start",
      dependencyTypeCode: "SS",
      dependencyTypeLabel: "من البداية إلى البداية",
      lagMinutes: -2880,
      lagLabel: "تقديم ٢ ي",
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

  it.each([
    ["finish_to_start", 0, "2026-03-01", "2026-03-02", "2026-03-03", "2026-03-03"],
    ["start_to_start", 0, "2026-03-01", "2026-03-02", "2026-03-01", "2026-03-03"],
    ["finish_to_finish", 1440, "2026-03-01", "2026-03-02", "2026-03-03", "2026-03-03"],
    ["start_to_finish", 4320, "2026-03-01", "2026-03-02", "2026-03-03", "2026-03-03"]
  ] as const)(
    "scores %s constraints when selecting the controlling path",
    (dependencyType, lagMinutes, predecessorStart, predecessorEnd, successorStart, successorEnd) => {
      const model = buildGanttModel(
        [
          makeTask({
            id: "predecessor",
            title: "Predecessor",
            status: "todo",
            start_date: predecessorStart,
            due_date: predecessorEnd
          }),
          makeTask({
            id: "successor",
            title: "Successor",
            status: "todo",
            start_date: successorStart,
            due_date: successorEnd
          })
        ],
        [],
        [
          makeDependency({
            id: "controlling",
            predecessor_id: "predecessor",
            successor_id: "successor",
            dependency_type: dependencyType,
            lag_minutes: lagMinutes
          })
        ],
        filters,
        "day"
      );

      expect(model.dependencies.find((edge) => edge.id === "controlling")?.isCritical).toBe(true);
    }
  );

  it("uses signed lead time instead of clamping negative lag", () => {
    const tasks = [
      makeTask({ id: "long", title: "Long", status: "todo", start_date: "2026-03-01", due_date: "2026-03-05" }),
      makeTask({ id: "short", title: "Short", status: "todo", start_date: "2026-03-01", due_date: "2026-03-02" }),
      makeTask({ id: "join", title: "Join", status: "todo", start_date: "2026-03-06", due_date: "2026-03-06" }),
      makeTask({ id: "finish", title: "Finish", status: "todo", start_date: "2026-03-07", due_date: "2026-03-11" })
    ];
    const model = buildGanttModel(
      tasks,
      [],
      [
        makeDependency({ id: "lead", predecessor_id: "long", successor_id: "join", lag_minutes: -5760 }),
        makeDependency({ id: "control", predecessor_id: "short", successor_id: "join" }),
        makeDependency({ id: "finish-edge", predecessor_id: "join", successor_id: "finish" })
      ],
      filters,
      "day"
    );

    expect(model.dependencies.find((edge) => edge.id === "lead")?.isCritical).toBe(false);
    expect(model.dependencies.find((edge) => edge.id === "control")?.isCritical).toBe(true);
    expect(model.dependencies.find((edge) => edge.id === "finish-edge")?.isCritical).toBe(true);
  });

  it("marks only controlling edges between critical tasks", () => {
    const tasks = [
      makeTask({ id: "a", title: "A", status: "todo", start_date: "2026-03-01", due_date: "2026-03-01" }),
      makeTask({ id: "b", title: "B", status: "todo", start_date: "2026-03-02", due_date: "2026-03-02" }),
      makeTask({ id: "c", title: "C", status: "todo", start_date: "2026-03-03", due_date: "2026-03-03" })
    ];
    const model = buildGanttModel(
      tasks,
      [],
      [
        makeDependency({ id: "a-b", predecessor_id: "a", successor_id: "b" }),
        makeDependency({ id: "b-c", predecessor_id: "b", successor_id: "c" }),
        makeDependency({ id: "shortcut", predecessor_id: "a", successor_id: "c" })
      ],
      filters,
      "day"
    );

    expect(model.rows.every((row) => row.isCritical)).toBe(true);
    expect(model.dependencies.find((edge) => edge.id === "a-b")?.isCritical).toBe(true);
    expect(model.dependencies.find((edge) => edge.id === "b-c")?.isCritical).toBe(true);
    expect(model.dependencies.find((edge) => edge.id === "shortcut")?.isCritical).toBe(false);
  });

  it("keeps every exactly tied controlling dependency critical", () => {
    const tasks = [
      makeTask({ id: "left", title: "Left", status: "todo", start_date: "2026-03-01", due_date: "2026-03-02" }),
      makeTask({ id: "right", title: "Right", status: "todo", start_date: "2026-03-01", due_date: "2026-03-02" }),
      makeTask({ id: "join", title: "Join", status: "todo", start_date: "2026-03-03", due_date: "2026-03-03" })
    ];
    const model = buildGanttModel(
      tasks,
      [],
      [
        makeDependency({ id: "left-join", predecessor_id: "left", successor_id: "join" }),
        makeDependency({ id: "right-join", predecessor_id: "right", successor_id: "join" })
      ],
      filters,
      "day"
    );

    expect(model.dependencies.every((edge) => edge.isCritical)).toBe(true);
    expect(model.rows.every((row) => row.isCritical)).toBe(true);
  });

  it.each([
    ["start_to_start", "2026-03-02", "2026-03-04"],
    ["finish_to_finish", "2026-03-04", "2026-03-03"],
    ["start_to_finish", "2026-03-02", "2026-03-02"]
  ] as const)(
    "lets a competing FS path outrank a %s constraint using relation-specific math",
    (dependencyType, competitorEnd, successorEnd) => {
      const model = buildGanttModel(
        [
          makeTask({
            id: "relation-predecessor",
            title: "Relation predecessor",
            status: "todo",
            start_date: "2026-03-01",
            due_date: "2026-03-05"
          }),
          makeTask({
            id: "fs-predecessor",
            title: "FS predecessor",
            status: "todo",
            start_date: "2026-03-01",
            due_date: competitorEnd
          }),
          makeTask({
            id: "join",
            title: "Join",
            status: "todo",
            start_date: "2026-03-01",
            due_date: successorEnd
          }),
          makeTask({
            id: "downstream",
            title: "Downstream",
            status: "todo",
            start_date: "2026-03-07",
            due_date: "2026-03-11"
          })
        ],
        [],
        [
          makeDependency({
            id: "relation-edge",
            predecessor_id: "relation-predecessor",
            successor_id: "join",
            dependency_type: dependencyType
          }),
          makeDependency({
            id: "fs-edge",
            predecessor_id: "fs-predecessor",
            successor_id: "join"
          }),
          makeDependency({
            id: "downstream-edge",
            predecessor_id: "join",
            successor_id: "downstream"
          })
        ],
        filters,
        "day"
      );

      expect(model.dependencies.find((edge) => edge.id === "relation-edge")?.isCritical).toBe(false);
      expect(model.dependencies.find((edge) => edge.id === "fs-edge")?.isCritical).toBe(true);
      expect(model.dependencies.find((edge) => edge.id === "downstream-edge")?.isCritical).toBe(true);
    }
  );

  it("suppresses critical highlighting for dependency cycles", () => {
    const tasks = [
      makeTask({ id: "a", title: "A", status: "todo", start_date: "2026-03-01", due_date: "2026-03-01" }),
      makeTask({ id: "b", title: "B", status: "todo", start_date: "2026-03-02", due_date: "2026-03-02" })
    ];
    const model = buildGanttModel(
      tasks,
      [],
      [
        makeDependency({ id: "a-b", predecessor_id: "a", successor_id: "b" }),
        makeDependency({ id: "b-a", predecessor_id: "b", successor_id: "a" })
      ],
      filters,
      "day"
    );

    expect(model.rows.every((row) => !row.isCritical)).toBe(true);
    expect(model.dependencies.every((edge) => !edge.isCritical)).toBe(true);
  });

  it("excludes unscheduled dependency endpoints from critical-path scoring", () => {
    const model = buildGanttModel(
      [
        makeTask({
          id: "scheduled",
          title: "Scheduled",
          status: "todo",
          start_date: "2026-03-01",
          due_date: "2026-03-02"
        }),
        makeTask({ id: "unscheduled", title: "Unscheduled", status: "todo" })
      ],
      [],
      [
        makeDependency({
          id: "hidden-edge",
          predecessor_id: "scheduled",
          successor_id: "unscheduled"
        })
      ],
      filters,
      "day"
    );

    expect(model.unscheduledCount).toBe(1);
    expect(model.rows).toHaveLength(1);
    expect(model.rows[0].isCritical).toBe(true);
    expect(model.dependencies).toHaveLength(0);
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

  it("preserves the day of month when moving tasks in month zoom", () => {
    const task = makeTask({
      id: "task-1",
      title: "Rollout",
      status: "todo",
      start_date: "2026-08-15",
      due_date: "2026-08-20"
    });

    const moved = applyTaskDateDelta(task, "move", 1, "month");

    expect(moved.start_date).toBe("2026-09-15");
    expect(moved.due_date).toBe("2026-09-20");
  });

  it("clamps month shifts to the last day of shorter months", () => {
    const task = makeTask({
      id: "task-1",
      title: "Rollout",
      status: "todo",
      start_date: "2026-01-31",
      due_date: "2026-03-31"
    });

    expect(applyTaskDateDelta(task, "move", 1, "month").start_date).toBe("2026-02-28");
    expect(applyTaskDateDelta(task, "move", -1, "month").due_date).toBe("2026-02-28");
  });

  it("clamps month shifts to February 29 in leap years", () => {
    const task = makeTask({
      id: "task-1",
      title: "Rollout",
      status: "todo",
      start_date: "2024-01-31",
      due_date: "2024-01-31"
    });

    expect(applyTaskDateDelta(task, "move", 1, "month").start_date).toBe("2024-02-29");
  });

  it("shifts months symmetrically for negative deltas", () => {
    const task = makeTask({
      id: "task-1",
      title: "Rollout",
      status: "todo",
      start_date: "2026-08-15",
      due_date: "2026-08-15"
    });

    expect(applyTaskDateDelta(task, "move", -1, "month").start_date).toBe("2026-07-15");
    expect(applyTaskDateDelta(task, "move", -6, "month").start_date).toBe("2026-02-15");
  });

  it("persists day-accurate dates for multi-month drags in month zoom", () => {
    const task = makeTask({
      id: "task-1",
      title: "Rollout",
      status: "todo",
      start_date: "2026-08-15",
      due_date: "2026-10-31"
    });

    const moved = applyTaskDateDelta(task, "move", 2, "month");

    expect(moved.start_date).toBe("2026-10-15");
    expect(moved.due_date).toBe("2026-12-31");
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

describe("dependency labels", () => {
  it("localizes dependency types and lag, including minutes and zero lag", () => {
    expect(formatDependencyType("finish_to_finish", "fr")).toBe("Fin à fin");
    expect(formatLagLabel(0, "es")).toBe("Sin desfase");
    expect(formatLagLabel(45, "ar")).toBe("تأخير ٤٥ د");
    expect(formatLagLabel(-120, "sw")).toBe("Utangulizi saa 2");
  });
});
