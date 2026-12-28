import { describe, expect, it, vi } from "vitest";

import { buildCalendarMonth, buildCalendarWeekdayLabels, currentCalendarMonthAnchor, shiftCalendarMonth } from "./calendar";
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
    ["Europe/Stockholm", "2026-02-28T23:30:00Z", "2026-03-01"],
    ["America/Los_Angeles", "2026-03-01T07:30:00Z", "2026-02-28"],
  ])("uses the local date for Today and the current month in %s", (timeZone, instant, localDate) => {
    vi.stubEnv("TZ", timeZone);
    vi.useFakeTimers();
    vi.setSystemTime(new Date(instant));

    try {
      const month = currentCalendarMonthAnchor();
      expect(month).toBe(localDate.slice(0, 7));

      const model = buildCalendarMonth([], [], members, filters, month);
      expect(model.weeks.flat().filter((day) => day.isToday)).toMatchObject([
        { date: localDate, inMonth: true },
      ]);
    } finally {
      vi.useRealTimers();
      vi.unstubAllEnvs();
    }
  });

  it("keeps an empty month grid and can jump to a milestone without any tasks", () => {
    const datedMilestone = milestone({ due_date: "2027-03-16" });
    const activeFilters = { assigneeId: "unassigned", status: "done", searchIds: new Set<string>() };
    const february = buildCalendarMonth([], [datedMilestone], [], activeFilters, "2027-02", null, "en");
    expect(february.monthLabel).toBe("February 2027");
    expect(february.weeks.flat().filter((day) => day.inMonth)).toHaveLength(28);
    expect(february.hasEventsInMonth).toBe(false);
    expect(february.previousScheduledMonth).toBeNull();
    expect(february.nextScheduledMonth).toBe("2027-03");

    const march = buildCalendarMonth([], [datedMilestone], [], activeFilters, "2027-03");
    expect(march.hasEventsInMonth).toBe(true);
    expect(march.weeks.flat().find((day) => day.date === "2027-03-16")?.events)
      .toMatchObject([{ source_type: "milestone", title: "Board review" }]);
  });

  it("uses valid dates from matching tasks and project milestones for both jumps", () => {
    const tasks = [
      task({ id: "visible", start_date: "2026-10-19", due_date: "2027-04-04" }),
      task({ id: "visible-spillover", due_date: "2027-02-01" }),
      task({ id: "wrong-status", status: "review", due_date: "2027-01-15" }),
      task({ id: "wrong-assignee", assignee_id: null, due_date: "2026-12-19" }),
      task({ id: "excluded-by-search", due_date: "2026-12-29" }),
    ];
    const milestones = [
      milestone({ due_date: "2026-11-18" }),
      milestone({ id: "invalid", due_date: "2026-12-99" }),
    ];
    const model = buildCalendarMonth(tasks, milestones, members, {
      assigneeId: "member-1",
      status: "todo",
      searchIds: new Set(["visible", "visible-spillover", "wrong-status", "wrong-assignee"]),
    }, "2027-01");

    expect(model.hasEventsInMonth).toBe(false);
    expect(model.previousScheduledMonth).toBe("2026-11");
    expect(model.nextScheduledMonth).toBe("2027-02");
    expect(model.weeks.flat().flatMap((day) => day.events)).toHaveLength(0);

    const august = buildCalendarMonth(
      [task({ due_date: "2026-09-01" })], [], members, filters, "2026-08"
    );
    expect(august.hasEventsInMonth).toBe(false);
    expect(august.nextScheduledMonth).toBe("2026-09");
    expect(august.weeks.flat().find((day) => day.date === "2026-09-01")).toMatchObject({
      inMonth: false,
      events: [{ source_type: "task_due" }],
    });
  });

  it("navigates months in years 0001 through 9999", () => {
    expect(shiftCalendarMonth("0001-01", -1)).toBe("0001-01");
    expect(shiftCalendarMonth("0099-12", 1)).toBe("0100-01");
    expect(shiftCalendarMonth("9999-12", 1)).toBe("9999-12");

    const milestones = [
      milestone({ id: "first", due_date: "0001-01-01" }),
      milestone({ id: "last", due_date: "9999-12-31" }),
    ];
    for (const [month, date, otherMonth] of [
      ["0001-01", "0001-01-01", "9999-12"],
      ["9999-12", "9999-12-31", "0001-01"],
    ]) {
      const model = buildCalendarMonth([], milestones, [], filters, month);
      expect(model.hasEventsInMonth).toBe(true);
      expect(model.nextScheduledMonth ?? model.previousScheduledMonth).toBe(otherMonth);
      expect(model.weeks.flat().find((day) => day.date === date)).toMatchObject({
        inMonth: true,
        events: [{ source_type: "milestone", date }],
      });
    }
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
