import { describe, expect, it } from "vitest";

import { buildCalendarMonth, buildCalendarWeekdayLabels, shiftCalendarMonth } from "./calendar";
import type {
  MilestoneSummary,
  ProjectWorkCalendarSummary,
  TaskSummary,
  TeamMemberSummary,
} from "./types";

const filters = {
  assigneeId: "all",
  status: "all",
  searchIds: null
};

function task(overrides: Partial<TaskSummary>): TaskSummary {
  return {
    id: "task-1",
    project_id: "project-1",
    parent_id: null,
    title: "Prepare field report",
    description: null,
    status: "todo",
    priority: "high",
    position: 1000,
    assignee_id: "member-1",
    start_date: null,
    due_date: null,
    estimated_minutes: null,
    created_at: 0,
    updated_at: 0,
    ...overrides
  };
}

function milestone(overrides: Partial<MilestoneSummary>): MilestoneSummary {
  return {
    id: "milestone-1",
    project_id: "project-1",
    title: "Board review",
    due_date: "2026-07-18",
    status: "pending",
    created_at: 0,
    ...overrides
  };
}

const members: TeamMemberSummary[] = [
  {
    id: "member-1",
    name: "Amina",
    email: null,
    role: "member",
    avatar_color: null,
    created_at: 0
  }
];

const workCalendar: ProjectWorkCalendarSummary = {
  id: "calendar-1",
  project_id: "project-1",
  name: "Field calendar",
  working_weekdays: [0, 1, 2, 3, 4],
  holiday_dates: ["2026-07-10"],
  default_daily_capacity_minutes: 480,
  is_default: false,
  created_at: 0,
  updated_at: 0,
};

describe("calendar helpers", () => {
  it("builds a month grid with task and milestone events", () => {
    const model = buildCalendarMonth(
      [
        task({
          start_date: "2026-07-07",
          due_date: "2026-07-10"
        })
      ],
      [milestone({ due_date: "2026-07-10" })],
      members,
      filters,
      "2026-07",
      workCalendar,
      "en"
    );

    expect(model.weeks).toHaveLength(5);
    expect(model.monthLabel).toBe("July 2026");

    const julyTenth = model.weeks.flat().find((day) => day.date === "2026-07-10");
    expect(julyTenth?.events).toHaveLength(2);
    expect(julyTenth?.isHoliday).toBe(true);
    expect(julyTenth?.isWorkingDay).toBe(false);
    expect(julyTenth?.events.map((event) => event.source_type)).toEqual([
      "milestone",
      "task_due"
    ]);
  });

  it("shifts month anchors across year boundaries", () => {
    expect(shiftCalendarMonth("2026-01", -1)).toBe("2025-12");
    expect(shiftCalendarMonth("2026-12", 1)).toBe("2027-01");
  });

  it.each([
    ["en", "July 2026", "Mon"],
    ["fr", "juillet 2026", "lun."],
    ["es", "julio de 2026", "lun"],
    ["ar", "يوليو ٢٠٢٦", "الاثنين"],
    ["sw", "Julai 2026", "Jumatatu"],
    ["hi", "जुलाई 2026", "सोम"],
  ])("formats the Gregorian month and retains Monday-first dates for %s", (locale, month, monday) => {
    const model = buildCalendarMonth([], [], members, filters, "2026-07", workCalendar, locale);

    expect(model.anchorMonth).toBe("2026-07");
    expect(model.monthLabel).toBe(month);
    expect(buildCalendarWeekdayLabels(locale)[0]).toBe(monday);
    expect(model.weeks[0][0]).toMatchObject({ date: "2026-06-29", dayNumber: 29, isWorkingDay: true });
    expect(model.weeks[0][6]).toMatchObject({ date: "2026-07-05", isWorkingDay: false });
  });
});
