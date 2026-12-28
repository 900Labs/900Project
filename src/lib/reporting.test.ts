import { describe, expect, it } from "vitest";

import {
  buildTrendPath,
  formatUtilizationPercent,
  peakVelocity,
  upcomingCalendarEvents
} from "./reporting";
import type { CalendarEventSummary } from "./types";

describe("reporting helpers", () => {
  it("builds a stable svg path for trend charts", () => {
    expect(buildTrendPath([8, 6, 4, 5], 120, 40)).toBe(
      "M 0.00 0.00 L 40.00 20.00 L 80.00 40.00 L 120.00 30.00"
    );
  });

  it("formats utilization ratios as rounded percentages", () => {
    expect(formatUtilizationPercent(0.734)).toBe("73%");
  });

  it.each([
    ["en", "73%"],
    ["fr", "73\u00a0%"],
    ["es", "73\u00a0%"],
    ["ar", "٧٣٪\u061c"],
    ["sw", "73%"],
    ["hi", "73%"],
  ])("formats rounded utilization for %s", (locale, expected) => {
    expect(formatUtilizationPercent(0.734, locale)).toBe(expected);
  });

  it("filters upcoming calendar events inside the requested horizon", () => {
    const events = upcomingCalendarEvents(
      [
        {
          id: "a",
          source_type: "task_due",
          source_id: "task-1",
          title: "Soon",
          date: "2026-06-24",
          status: "todo",
          assignee_name: null,
          priority: "high"
        },
        {
          id: "b",
          source_type: "milestone",
          source_id: "milestone-1",
          title: "Later",
          date: "2026-07-20",
          status: "pending",
          assignee_name: null,
          priority: null
        }
      ],
      "2026-06-20",
      14
    );

    expect(events).toHaveLength(1);
    expect(events[0]?.title).toBe("Soon");
  });

  it("only shows unfinished work in upcoming calendar events", () => {
    const pendingMilestone: CalendarEventSummary = {
      id: "m2:milestone",
      source_type: "milestone",
      source_id: "m2",
      title: "Pending milestone",
      date: "2026-06-24",
      status: "pending",
      assignee_name: null,
      priority: null
    };
    const finishedMilestone = {
      ...pendingMilestone,
      id: "m1:milestone",
      source_id: "m1",
      title: "Finished milestone",
      status: "done"
    };
    const finishedTaskStart = {
      ...finishedMilestone,
      id: "t1:start",
      source_type: "task_start",
      source_id: "t1",
      title: "Finished task"
    };
    const finishedTaskDue = {
      ...finishedTaskStart,
      id: "t1:due",
      source_type: "task_due"
    };
    const finishedEvents = [
      finishedMilestone,
      finishedTaskStart,
      finishedTaskDue
    ];

    expect(
      upcomingCalendarEvents(
        [...finishedEvents, pendingMilestone],
        "2026-06-20",
        14
      )
    ).toEqual([pendingMilestone]);
    expect(upcomingCalendarEvents(finishedEvents, "2026-06-20", 14)).toEqual([]);
  });

  it("finds the peak weekly velocity", () => {
    expect(
      peakVelocity([
        {
          week_start: "2026-06-02",
          week_end: "2026-06-08",
          completed_task_count: 3,
          completed_estimated_minutes: 180
        },
        {
          week_start: "2026-06-09",
          week_end: "2026-06-15",
          completed_task_count: 5,
          completed_estimated_minutes: 240
        }
      ])
    ).toBe(5);
  });
});
