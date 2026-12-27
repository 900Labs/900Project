import { setTimeout as delay } from "node:timers/promises";
import { expect } from "@playwright/test";

export async function taskJourney({ page, locale, step, copy }) {
  const order = "Order paint";
  const paint = "Paint room";
  const opening = "Opening";
  const planner = "Planner";
  const note = "Checked paint quantities";
  const tasks = (key) => copy("TASKS", key);
  const projects = (key) => copy("PROJECTS", key);
  const completion = (key) => copy("COMPLETION", key);
  const button = (root, name) => root.getByRole("button", { name, exact: true });
  const field = (root, name) => root.getByLabel(name, { exact: true });
  const dropdown = (root, name) => root.getByRole("combobox", { name, exact: true });
  const board = page.locator("#task-board");
  const creator = page.locator("article.task-creator");
  const title = creator.locator("#task-title");
  const milestones = page.locator("article.panel").filter({ has: page.locator("#project-milestones") });
  const milestoneRows = milestones.locator(".task-row");
  const view = (key) => button(board.locator(".section-header .segmented"), tasks(key)).click();
  const listRows = board.locator(".task-tree-row");
  const row = (name) => listRows.filter({ has: page.locator(".task-primary strong").getByText(name, { exact: true }) });
  const panel = (caption) => page.locator("article.panel").filter({
    has: page.getByText(caption, { exact: true }).and(page.locator("p.eyebrow")),
  });

  step("Milestone scheduling and calendar navigation");
  // Use the WebView's local day and regional formatting for the calendar.
  const dates = await page.evaluate((language) => {
    const now = new Date();
    const year = now.getFullYear();
    const month = now.getMonth();
    const lastDay = new Date(year, month + 1, 0).getDate();
    const base = Math.min(Math.max(now.getDate(), 4), lastDay - 5);
    const iso = (day) => new Date(Date.UTC(year, month, day)).toISOString().slice(0, 10);
    const regional = language === "ar" ? "ar-u-nu-arab" : language;
    const formatter = new Intl.DateTimeFormat(regional, {
      calendar: "gregory", year: "numeric", month: "long", timeZone: "UTC",
    });
    return {
      today: iso(now.getDate()),
      monthLabels: [0, 1, 2].map((offset) => formatter.format(new Date(Date.UTC(year, month + offset, 1)))),
      monthLengths: [lastDay, new Date(year, month + 3, 0).getDate()],
      dayLabel: new Intl.NumberFormat(regional).format(now.getDate()),
      work: [-1, 0, 1, 2, 3, 4].map((offset) => iso(base + offset)),
    };
  }, locale);
  const numbers = new Intl.NumberFormat(locale === "ar" ? "ar-u-nu-arab" : locale);
  const [before, start, due, revised, paintStart, paintDue] = dates.work;
  await expect(milestoneRows).toHaveCount(0);
  await field(milestones, projects("title")).fill(opening);
  await field(milestones, projects("dueDate")).fill(dates.today);
  await button(milestones, projects("addMilestone")).click();
  await expect(milestoneRows.locator("strong")).toHaveText(opening);
  await view("gantt");
  await expect(board.locator(".gantt-milestone-label")).toHaveText(opening);
  await expect(board.locator("button.gantt-row-label")).toHaveCount(0);
  await view("calendar");
  const calendar = board.locator(".calendar-frame");
  const month = calendar.locator("#calendar-month");
  const days = calendar.locator(".calendar-day:not(.outside-month)");
  const calendarMilestone = calendar.locator(".calendar-event.milestone strong");
  await expect(month).toHaveText(dates.monthLabels[0]);
  await expect(days).toHaveCount(dates.monthLengths[0]);
  await expect(calendar.locator(".today .calendar-day-header strong")).toHaveText(dates.dayLabel);
  await expect(calendar.locator(".today .calendar-event.milestone strong")).toHaveText(opening);
  const next = button(calendar, tasks("next"));
  await next.click();
  await expect(month).toHaveText(dates.monthLabels[1]);
  await next.click();
  await expect(month).toHaveText(dates.monthLabels[2]);
  await expect(days).toHaveCount(dates.monthLengths[1]);
  await expect(calendar.locator(".calendar-event")).toHaveCount(0);
  await expect(calendar.locator(".panel-note")).toHaveText(copy("SCHEDULING", "emptyMonth"));
  await button(calendar, copy("SCHEDULING", "previousScheduledMonth")).click();
  await expect(month).toHaveText(dates.monthLabels[0]);
  await expect(month).toBeFocused();
  await expect(calendarMilestone).toHaveText(opening);

  step("Task creation and invalid dates");
  const team = page.locator("article.panel").filter({ has: page.locator("#workspace-team") });
  await field(team, projects("name")).fill(planner);
  await button(team, projects("addMember")).click();
  await expect(team.locator(".task-row strong")).toHaveText(planner);
  await view("list");
  const add = button(creator, tasks("addTask"));
  const taskDue = creator.locator("#task-due");
  const dateError = copy("NATIVE_ERRORS", "date_order");
  const draft = async (name, first, last, assignee) => {
    await title.fill(name);
    const options = creator.locator("details");
    if (await options.getAttribute("open") === null) await options.locator("summary").click();
    await dropdown(creator, tasks("status")).selectOption("todo");
    await dropdown(creator, tasks("assignee")).selectOption(assignee);
    await creator.locator("#task-start").fill(first);
    await taskDue.fill(last);
  };
  const receipt = creator.locator("#setup-result bdi");
  await draft(order, start, before, { label: planner });
  await add.click();
  await expect(creator.locator("#task-due-error")).toHaveText(dateError);
  await expect(taskDue).toBeFocused();
  await expect(taskDue).toHaveAttribute("aria-invalid", "true");
  await expect(listRows).toHaveCount(0);
  await taskDue.fill(due);
  await add.click();
  await expect(receipt).toHaveText(order);
  await expect(row(order)).toBeVisible();
  await draft(paint, paintStart, paintDue, "");
  await add.click();
  await expect(receipt).toHaveText(paint);
  await expect(listRows.locator(".task-primary strong")).toHaveText([order, paint]);

  step("Task editing and dashboard counts");
  const editor = page.getByRole("dialog", { name: completion("editTask"), exact: true });
  const editTitle = editor.locator("input[name=title]");
  const editDue = editor.locator("input[name=due_date]");
  const editStatus = dropdown(editor, tasks("status"));
  const openEditor = async (name) => {
    await button(row(name), completion("editTask")).click();
    await expect(editTitle).toBeFocused();
    await expect(editTitle).toHaveValue(name);
  };
  const save = button(editor, completion("saveTask"));
  const saveEdit = async () => {
    await save.click();
    await expect(editor).toBeHidden();
  };
  await title.fill("Next task draft");
  await openEditor(order);
  await editTitle.fill("Unsubmitted paint edit");
  await editTitle.press("Escape");
  await expect(editor).toBeHidden();
  await expect(title).toHaveValue("Next task draft");
  await expect(button(row(order), completion("editTask"))).toBeFocused();
  await title.fill("");
  await openEditor(order);
  await expect(editDue).toHaveValue(due);
  await editor.locator("input[name=start_date]").fill(due);
  await editDue.fill(start);
  await editStatus.selectOption("in_progress");
  const corrected = "Order paint supplies";
  await editTitle.fill(corrected);
  await save.click();
  await expect(editor.getByRole("alert")).toHaveText(dateError);
  await expect(editDue).toBeFocused();
  await expect(editDue).toHaveAttribute("aria-invalid", "true");
  await expect(row(order)).toHaveCount(1);
  await expect(row(corrected)).toHaveCount(0);
  await editDue.fill(revised);
  await saveEdit();
  await expect(row(order)).toHaveCount(0);
  await openEditor(corrected);
  await expect(editDue).toHaveValue(revised);
  await expect(editStatus).toHaveValue("in_progress");
  await editTitle.fill(order);
  await saveEdit();

  const dashboard = panel(projects("projectDashboard"));
  const metric = (key, count) => expect(dashboard.locator(".metric-tile, .detail-grid > div").filter({
    has: page.getByText(projects(key), { exact: true }).and(page.locator("span")),
  }).locator("strong")).toHaveText(numbers.format(count));
  await metric("totalTasks", 2);
  await metric("doneTasks", 0);
  await metric("inProgressTasks", 1);

  step("Dependency and cycle rejection");
  await view("gantt");
  const dependencies = panel(tasks("dependencies"));
  const predecessor = dropdown(dependencies, tasks("predecessor"));
  const successor = dropdown(dependencies, tasks("successor"));
  const addDependency = button(dependencies, tasks("addDependency"));
  await predecessor.selectOption({ label: order });
  await successor.selectOption({ label: paint });
  await addDependency.click();
  await expect(board.locator(".gantt-dependency")).toHaveCount(1);
  await predecessor.selectOption({ label: paint });
  await successor.selectOption({ label: order });
  await addDependency.click();
  await expect(page.locator("aside").getByRole("alert")).toHaveText(copy("NATIVE_ERRORS", "task_cycle"));
  await expect(board.locator(".gantt-dependency")).toHaveCount(1);
  await predecessor.selectOption("");
  await successor.selectOption("");

  step("Combined task filters across four views");
  const filter = board.locator(".filter-form");
  const search = field(filter, tasks("searchTasks"));
  const statusFilter = dropdown(filter, tasks("statusFilter"));
  const assigneeFilter = dropdown(filter, tasks("assigneeFilter"));
  const count = (matching, found) => expect(board.locator(".filter-summary .counts strong")).toHaveText([
    ...(found === undefined ? [] : [numbers.format(found)]),
    `${numbers.format(matching)} / ${numbers.format(2)}`,
  ]);
  await search.fill("paint");
  await button(filter, tasks("search")).click();
  await count(2, 2);
  await statusFilter.selectOption("in_progress");
  await count(1, 2);
  await assigneeFilter.selectOption("unassigned");
  await count(0, 2);
  const [plannerId] = await assigneeFilter.selectOption({ label: planner });
  for (const [mode, selector] of [
    ["kanban", ".kanban-card"], ["list", ".task-tree-row"],
    ["gantt", "button.gantt-row-label"], ["calendar", ".calendar-event.due"],
  ]) {
    await view(mode);
    await count(1, 2);
    const entry = board.locator(selector);
    await expect(entry).toHaveCount(1);
    await expect(entry.getByText(order, { exact: true })).toBeVisible();
    await expect(search).toHaveValue("paint");
    await expect(statusFilter).toHaveValue("in_progress");
    await expect(assigneeFilter).toHaveValue(plannerId);
    if (mode === "gantt") {
      const bar = board.locator('.gantt-canvas rect[rx="14"]');
      const center = (locator) => locator.evaluate((element) => {
        const { y, height } = element.getBoundingClientRect();
        return y + height / 2;
      });
      await expect(bar).toBeVisible();
      await expect.poll(async () => Math.abs(await center(entry) - await center(bar))).toBeLessThan(2);
    }
  }
  await statusFilter.selectOption("done");
  await count(0, 2);
  await expect(board.locator(".calendar-event.due")).toHaveCount(0);
  await expect(calendarMilestone).toHaveText(opening);
  const progress = page.locator("main section.progress");
  const meters = progress.locator("progress");
  const checkProgress = async (done, completed) => {
    await expect(meters).toHaveCount(2);
    await expect(meters.nth(0)).toHaveAttribute("max", "2");
    await expect(meters.nth(0)).toHaveAttribute("value", String(done));
    await expect(meters.nth(1)).toHaveAttribute("max", "1");
    await expect(meters.nth(1)).toHaveAttribute("value", String(completed));
  };
  await checkProgress(0, 0);
  await button(filter, copy("FILTERS", "resetAll")).click();
  await count(2);
  await expect(search).toBeFocused();
  await expect(search).toHaveValue("");
  await expect(statusFilter).toHaveValue("all");
  await expect(assigneeFilter).toHaveValue("all");
  await view("list");

  step("Live timer pause resume and save");
  const selectTask = (name) => button(row(name), tasks("select")).click();
  await selectTask(order);
  const timerPanel = page.locator("article.panel").filter({ has: page.locator("#task-timer") });
  await button(timerPanel, tasks("startTimer")).click();
  const activeTimer = page.locator("[data-active-timer]");
  const elapsed = activeTimer.locator("[data-timer-elapsed]");
  const seconds = async () => Number((await elapsed.getAttribute("datetime"))?.slice(2, -1));
  await expect(activeTimer.locator(".timer-task strong")).toHaveText(order);
  await expect.poll(seconds).toBeGreaterThan(0);
  const noteField = field(activeTimer, tasks("timeEntryNote"));
  await noteField.fill(note);
  await button(activeTimer, tasks("pauseTimer")).click();
  const resume = button(activeTimer, tasks("resumeTimer"));
  await expect(resume).toBeEnabled();
  const pausedSeconds = await seconds();
  // Observe a full tick interval on the real clock while the timer is paused.
  await delay(1200);
  expect(await seconds()).toBe(pausedSeconds);
  await expect(noteField).toHaveValue(note);
  await resume.click();
  await expect.poll(seconds).toBeGreaterThan(pausedSeconds);
  await expect(noteField).toHaveValue(note);
  await selectTask(paint);
  await expect(activeTimer.locator(".timer-task strong")).toHaveText(order);
  await button(activeTimer, tasks("stopTimer")).click();
  await expect(activeTimer).toBeHidden();
  const timerReceipt = page.locator("[data-timer-receipt]");
  await expect(timerReceipt.locator("strong")).toHaveText(copy("TIMER", "saved"));
  await expect(timerReceipt.getByText(order, { exact: true })).toBeVisible();
  await expect(timerReceipt).toBeFocused();
  const entries = panel(tasks("recentTimeEntries")).locator(".task-row");
  await expect(entries.locator("strong")).toHaveText(order);
  await expect(entries.locator("small")).toHaveText(note);

  step("Task and milestone completion gates");
  const complete = button(progress, completion("completeProject"));
  const reopen = button(progress, completion("reopenProject"));
  await expect(complete).toBeDisabled();
  await openEditor(order);
  const doneLabel = await editStatus.locator("option[value=done]").innerText();
  await editStatus.selectOption("done");
  await saveEdit();
  await checkProgress(1, 0);
  await openEditor(paint);
  await editStatus.selectOption("done");
  await saveEdit();
  await checkProgress(2, 0);
  await expect(complete).toBeDisabled();
  const finishMilestone = button(milestoneRows, completion("completeMilestone"));
  const reopenMilestone = button(milestoneRows, completion("reopenMilestone"));
  await finishMilestone.click();
  await expect(reopenMilestone).toBeEnabled();
  await expect(complete).toBeEnabled();
  await reopenMilestone.click();
  await expect(finishMilestone).toBeEnabled();
  await expect(complete).toBeDisabled();
  await finishMilestone.click();
  await checkProgress(2, 1);

  step("Named project completion and explicit reopen");
  const transition = async (trigger, action, confirm = true) => {
    await trigger.click();
    const dialog = page.getByRole("alertdialog", { name: action, exact: true });
    await expect(dialog.locator(".target")).toHaveText("Clinic");
    await expect(button(dialog, completion("cancel"))).toBeFocused();
    await button(dialog, confirm ? action : completion("cancel")).click();
    await expect(dialog).toBeHidden();
  };
  const retained = async () => {
    await metric("totalTasks", 2);
    await metric("doneTasks", 2);
    await metric("milestones", 1);
    await expect(listRows.locator(".task-primary strong")).toHaveText([order, paint]);
    await expect(listRows.locator(".task-chip")).toHaveText([doneLabel, doneLabel]);
    await expect(milestoneRows.locator("strong")).toHaveText(opening);
    await expect(entries.locator("small")).toHaveText(note);
    await checkProgress(2, 1);
  };
  await transition(complete, completion("completeProject"), false);
  await expect(complete).toBeFocused();
  await expect(creator).toBeVisible();
  await transition(complete, completion("completeProject"));
  await expect(reopen).toBeEnabled();
  await expect(creator).toHaveCount(0);
  await retained();
  await transition(reopen, completion("reopenProject"));
  await expect(complete).toBeEnabled();
  await expect(creator).toBeVisible();
  await retained();
  await transition(complete, completion("completeProject"));
  await expect(reopen).toBeEnabled();
  await expect(creator).toHaveCount(0);
  await retained();
}
