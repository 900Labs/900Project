import { expect, test, type Page } from "@playwright/test";
import { COMPLETION } from "../../src/lib/i18n/completion";
import { TASKS } from "../../src/lib/i18n/tasks";
import { bindCatalog } from "../../src/lib/i18n/ui";
import type {
  AppLockStatus,
  AppOverview,
  MilestoneCreateRequest,
  MilestoneSummary,
  ProjectBudgetSnapshot,
  ProjectCreateRequest,
  ProjectDashboard,
  ProjectReportSnapshot,
  ProjectSummary,
  ProjectTemplateSummary,
  TaskCreateRequest,
  TaskSummary,
  TaskTreeNode,
  TaskUpdateRequest,
  TeamMemberSummary,
  TimeEntrySummary,
  TimerStartRequest,
  TimerStateSummary,
  TimerStopRequest,
  UpdaterStatusSummary,
  WorkspaceCreateRequest,
  WorkspaceStatus,
} from "../../src/lib/types";

const workspacePath =
  "/fixtures/onboarding/a-long-synthetic-workspace-folder-for-layout-checks/community-garden.sqlite";
const projectId = "sample-project";

type WorkspaceMockWindow = Window & { fixtureWrites?: string[] };

type WorkspaceSeed = {
  projectName: string;
  tasks?: TaskSummary[];
  teamMembers?: TeamMemberSummary[];
};

async function installWorkspaceMock(page: Page, seed?: WorkspaceSeed) {
  const options = { fixturePath: workspacePath, projectId, seed };
  await page.addInitScript(({ fixturePath, projectId, seed }) => {
    let activePath: string | null = seed ? fixturePath : null;
    let project: ProjectSummary | null = seed
      ? {
          id: projectId,
          name: seed.projectName,
          description: null,
          status: "active",
          template_id: "blank",
          budget_amount: null,
          budget_currency: null,
          created_at: 1,
          updated_at: 1,
        }
      : null;
    const tasks = seed?.tasks ?? [];
    const milestones: MilestoneSummary[] = [];
    const timeEntries: TimeEntrySummary[] = [];
    let timer: TimerStateSummary | null = null;
    const fixtureWrites: string[] = [];
    Object.defineProperty(window, "fixtureWrites", { value: fixtureWrites });
    const columns = JSON.stringify([
      "backlog",
      "todo",
      "in_progress",
      "review",
      "done",
    ]);
    const templates: ProjectTemplateSummary[] = [
      {
        id: "agriculture",
        name: "Agriculture Program",
        description: "Sample work for a growing season.",
        sector: "agriculture",
        columns_json: columns,
        default_labels_json: JSON.stringify([
          { name: "Field", color: "#2aa7b5" },
          { name: "Input", color: "#7ecfbe" },
          { name: "Harvest", color: "#f4c76c" },
          { name: "Water", color: "#6e9dde" },
          { name: "Soil", color: "#bb8059" },
        ]),
        // Distinct counts catch swapped fields and hard-coded template totals.
        starter_task_count: 7,
        starter_milestone_count: 3,
        starter_label_count: 5,
      },
      {
        id: "blank",
        name: "Blank",
        description: "Start from an empty delivery workspace.",
        sector: "general",
        columns_json: columns,
        default_labels_json: JSON.stringify([
          { name: "Priority", color: "#f4c76c" },
          { name: "Field", color: "#2aa7b5" },
        ]),
        starter_task_count: 0,
        starter_milestone_count: 0,
        starter_label_count: 2,
      },
    ];
    const budget: ProjectBudgetSnapshot = {
      project_id: projectId,
      budget_amount: null,
      budget_currency: null,
      category_total_minor: 0,
      allocation_total_minor: 0,
      actual_total_minor: 0,
      donor_linked_actual_total_minor: 0,
      unlinked_actual_total_minor: 0,
      unassigned_minor: null,
      budget_variance_minor: null,
      funding_variance_minor: 0,
      categories: [],
      allocations: [],
      expenses: [],
    };

    function status(): WorkspaceStatus {
      return {
        is_open: activePath !== null,
        workspace_path: activePath,
        workspace_name: activePath?.split("/").at(-1) ?? null,
        encrypted: false,
        device_id: "sample-device",
        project_count: Number(project !== null),
        task_count: tasks.length,
      };
    }

    function dashboard(): ProjectDashboard {
      return {
        project_id: projectId,
        total_tasks: tasks.length,
        completed_tasks: tasks.filter((task) => task.status === "done").length,
        in_progress_tasks: tasks.filter((task) => task.status === "in_progress")
          .length,
        overdue_tasks: 0,
        milestone_count: milestones.length,
        tracked_duration_ms: timeEntries.reduce(
          (total, entry) => total + entry.duration_ms,
          0,
        ),
      };
    }

    Object.defineProperty(window, "__TAURI_INTERNALS__", {
      value: {
        async invoke(
          command: string,
          args?: {
            request?:
              | WorkspaceCreateRequest
              | ProjectCreateRequest
              | TaskCreateRequest
              | TaskUpdateRequest
              | MilestoneCreateRequest
              | TimerStartRequest
              | TimerStopRequest;
            projectId?: string;
            query?: string;
            milestoneId?: string;
            completed?: boolean;
            previewLocale?: string;
          },
        ) {
          const request = args?.request;
          switch (command) {
            case "workspace_status":
              return status();
            case "workspace_create":
              if (
                !request ||
                !("workspace_path" in request) ||
                request.workspace_path !== fixturePath ||
                request.encrypted ||
                activePath
              ) {
                throw new Error("Unexpected synthetic workspace creation");
              }
              activePath = request.workspace_path;
              return status();
            case "workspace_overview":
              return {
                total_projects: Number(project !== null),
                active_projects: Number(project?.status === "active"),
                total_tasks: tasks.length,
                overdue_tasks: 0,
              } satisfies AppOverview;
            case "app_lock_status":
              return { enabled: false, locked: false } satisfies AppLockStatus;
            case "updater_status":
              return {
                enabled: false,
                platform: "linux",
                current_version: "0.1.6",
                disabled_reason: "missing_public_key",
              } satisfies UpdaterStatusSummary;
            case "project_list":
              return project ? [project] : [];
            case "template_list":
              return templates;
            case "settings_list":
              return [];
            case "project_create":
              if (
                !activePath ||
                project ||
                !request ||
                !("name" in request) ||
                !request.name.trim() ||
                request.template_id !== "blank" ||
                args?.previewLocale !== document.documentElement.lang
              ) {
                throw new Error("Unexpected synthetic project creation");
              }
              project = {
                id: projectId,
                name: request.name,
                description: request.description ?? null,
                status: "active",
                template_id: request.template_id,
                budget_amount: request.budget_amount ?? null,
                budget_currency: request.budget_currency ?? null,
                created_at: 1,
                updated_at: 1,
              };
              return project;
            case "project_set_completed": {
              const { projectId: targetId, completed } = args ?? {};
              fixtureWrites.push(`${command}:${String(completed)}`);
              if (!project || targetId !== project.id || completed == null) {
                throw new Error("Unexpected synthetic project status change");
              }
              if (
                completed &&
                (tasks.some((task) => task.status !== "done") ||
                  milestones.some((milestone) => milestone.status !== "done"))
              ) {
                throw new Error("Synthetic project has unfinished work");
              }
              project = {
                ...project,
                status: completed ? "completed" : "active",
                updated_at: project.updated_at + 1,
              };
              return project;
            }
            case "project_dashboard":
              return dashboard();
            case "project_budget_snapshot":
              return budget;
            case "report_project_snapshot":
              if (!project || args?.projectId !== project.id) {
                throw new Error("Unexpected synthetic project report");
              }
              return {
                project_id: project.id,
                project_name: project.name,
                project_status: project.status,
                generated_at: 1,
                dashboard: dashboard(),
                budget_amount: null,
                budget_currency: null,
                funded_minor: 0,
                actual_minor: 0,
                budget_variance_minor: null,
                funding_variance_minor: 0,
                budget,
                burndown: [],
                burnup: [],
                velocity: [],
                schedule: {
                  project_id: project.id,
                  work_calendar: {
                    id: null,
                    project_id: project.id,
                    name: "Default calendar",
                    working_weekdays: [0, 1, 2, 3, 4],
                    holiday_dates: [],
                    default_daily_capacity_minutes: 480,
                    is_default: true,
                    created_at: null,
                    updated_at: null,
                  },
                  capacity_profiles: [],
                  utilization_window_start: "2026-07-01",
                  utilization_window_end: "2026-07-28",
                  working_day_count: 20,
                  window_holiday_dates: [],
                },
                utilization: [],
                calendar_events: [],
                whatsapp_share_text: "",
              } satisfies ProjectReportSnapshot;
            case "task_create": {
              fixtureWrites.push(command);
              if (
                !project ||
                !request ||
                !("title" in request) ||
                request.project_id !== project.id ||
                !request.title.trim()
              ) {
                throw new Error("Unexpected synthetic task creation");
              }
              const taskRequest: TaskCreateRequest = request;
              const task: TaskSummary = {
                id: `sample-task-${tasks.length + 1}`,
                project_id: project.id,
                parent_id: taskRequest.parent_id ?? null,
                title: taskRequest.title,
                description: taskRequest.description ?? null,
                status: taskRequest.status ?? "backlog",
                priority: taskRequest.priority ?? "medium",
                position: tasks.length,
                assignee_id: taskRequest.assignee_id ?? null,
                start_date: taskRequest.start_date ?? null,
                due_date: taskRequest.due_date ?? null,
                estimated_minutes: taskRequest.estimated_minutes ?? null,
                created_at: 1,
                updated_at: 1,
              };
              tasks.push(task);
              return task;
            }
            case "task_update": {
              fixtureWrites.push(command);
              if (
                !project ||
                !request ||
                !("id" in request) ||
                request.project_id !== project.id ||
                !request.title.trim()
              ) {
                throw new Error("Unexpected synthetic task edit");
              }
              const index = tasks.findIndex((task) => task.id === request.id);
              if (index < 0) throw new Error("Unknown synthetic task");
              const task: TaskSummary = {
                ...tasks[index],
                ...request,
                parent_id: request.parent_id ?? null,
                description: request.description ?? null,
                assignee_id: request.assignee_id ?? null,
                start_date: request.start_date ?? null,
                due_date: request.due_date ?? null,
                estimated_minutes: request.estimated_minutes ?? null,
                updated_at: tasks[index].updated_at + 1,
              };
              tasks[index] = task;
              return task;
            }
            case "task_list":
              return tasks;
            case "task_search_ids": {
              const { projectId: targetId, query } = args ?? {};
              if (!project || targetId !== project.id || !query?.trim()) {
                throw new Error("Unexpected synthetic task search");
              }
              const term = query.trim().toLowerCase();
              return tasks
                .filter((task) => task.title.toLowerCase().includes(term))
                .map((task) => task.id);
            }
            case "task_tree":
              return tasks.map(
                (task) =>
                  ({
                    ...task,
                    depth: 0,
                    path: task.id,
                  }) satisfies TaskTreeNode,
              );
            case "time_timer_state":
              return timer;
            case "time_start": {
              if (!request || !("task_id" in request) || timer) {
                throw new Error("Unexpected synthetic timer start");
              }
              const task = tasks.find((item) => item.id === request.task_id);
              if (!task) throw new Error("Unknown synthetic timer task");
              const now = Date.now();
              timer = {
                task_id: task.id,
                task_title: task.title,
                project_id: task.project_id,
                member_id: request.member_id ?? null,
                state: "running",
                started_at: now,
                paused_at: null,
                running_since: now,
                accumulated_ms: 0,
              };
              return timer;
            }
            case "time_pause": {
              if (
                !timer ||
                timer.state !== "running" ||
                timer.running_since === null
              ) {
                throw new Error("Unexpected synthetic timer pause");
              }
              const now = Date.now();
              timer = {
                ...timer,
                state: "paused",
                paused_at: now,
                running_since: null,
                accumulated_ms:
                  timer.accumulated_ms + now - timer.running_since,
              };
              return timer;
            }
            case "time_resume":
              if (!timer || timer.state !== "paused") {
                throw new Error("Unexpected synthetic timer resume");
              }
              timer = {
                ...timer,
                state: "running",
                paused_at: null,
                running_since: Date.now(),
              };
              return timer;
            case "time_stop": {
              if (!timer || !request) {
                throw new Error("Unexpected synthetic timer stop");
              }
              const now = Date.now();
              const entry: TimeEntrySummary = {
                id: `sample-time-${timeEntries.length + 1}`,
                task_id: timer.task_id,
                task_title: timer.task_title,
                member_id: timer.member_id,
                member_name: null,
                started_at: timer.started_at,
                ended_at: now,
                duration_ms:
                  timer.accumulated_ms + now - (timer.running_since ?? now),
                description:
                  "description" in request
                    ? (request.description ?? null)
                    : null,
              };
              timeEntries.push(entry);
              timer = null;
              return entry;
            }
            case "time_entry_list":
              // Native IPC returns a snapshot, never the backing array.
              return [...timeEntries];
            case "milestone_list":
              return milestones;
            case "milestone_create": {
              fixtureWrites.push(command);
              if (
                !project ||
                !request ||
                !("title" in request) ||
                request.project_id !== project.id ||
                !request.title.trim()
              ) {
                throw new Error("Unexpected synthetic milestone creation");
              }
              const milestone: MilestoneSummary = {
                id: `sample-milestone-${milestones.length + 1}`,
                project_id: project.id,
                title: request.title,
                due_date: request.due_date ?? null,
                status: request.status ?? "pending",
                created_at: 1,
              };
              milestones.push(milestone);
              return milestone;
            }
            case "milestone_set_completed": {
              const {
                projectId: targetId,
                milestoneId,
                completed,
              } = args ?? {};
              fixtureWrites.push(`${command}:${String(completed)}`);
              if (
                !project ||
                targetId !== project.id ||
                project.status !== "active" ||
                completed == null
              ) {
                throw new Error("Unexpected synthetic milestone status change");
              }
              const index = milestones.findIndex(
                ({ id }) => id === milestoneId,
              );
              if (index < 0) throw new Error("Unknown synthetic milestone");
              const milestone = {
                ...milestones[index],
                status: completed ? "done" : "pending",
              };
              milestones[index] = milestone;
              return milestone;
            }
            case "team_member_list":
              return seed?.teamMembers ?? [];
            case "label_list":
            case "dependency_list":
            case "task_recurrence_list":
            case "attachment_list":
              return [];
            default:
              throw new Error(`Unexpected synthetic command ${command}`);
          }
        },
      },
    });
  }, options);
}

async function expectNoHorizontalOverflow(page: Page) {
  for (const selector of ["html", ".sidebar", ".content"]) {
    await expect
      .poll(
        () =>
          page
            .locator(selector)
            .evaluate(
              ({ scrollWidth, clientWidth }) => scrollWidth - clientWidth,
            ),
        { message: `${selector} fits within its horizontally visible area` },
      )
      .toBeLessThanOrEqual(1);
  }
}

for (const viewport of [
  { width: 1040, height: 720 },
  { width: 1440, height: 920 },
]) {
  test.describe(`${viewport.width}×${viewport.height}`, () => {
    test.use({ viewport, locale: "en-US" });

    test("guides a new workspace from the first project to a second task", async ({
      page,
    }) => {
      await installWorkspaceMock(page);
      await page.goto("/");

      const sidebar = page.locator(".sidebar");
      const content = page.locator(".content");
      const createPanel = sidebar.locator(".panel").filter({
        has: page.getByRole("heading", {
          name: "Create workspace",
          exact: true,
        }),
      });
      const openPanel = sidebar.locator(".panel").filter({
        has: page.getByRole("heading", { name: "Open workspace", exact: true }),
      });
      const createPath = createPanel.getByLabel("SQLite path");
      const create = createPanel.getByRole("button", {
        name: "Create",
        exact: true,
      });
      const addProject = page.getByRole("button", {
        name: "Add project",
        exact: true,
      });
      const addTask = page.getByRole("button", {
        name: "Add task",
        exact: true,
      });
      const taskTabs = ["Kanban", "List", "Gantt", "Calendar"].map((name) =>
        content.getByRole("button", { name, exact: true }),
      );

      await expect(page.locator("html")).toHaveAttribute("lang", "en");
      await expect(
        page.getByRole("heading", { name: "Start with a workspace" }),
      ).toBeVisible();
      await expect(addProject).toHaveCount(0);
      await expect(addTask).toHaveCount(0);
      for (const tab of taskTabs) await expect(tab).toHaveCount(0);
      await expect(createPath).toBeVisible();
      await expect(
        createPanel.getByLabel("Encrypt with SQLCipher"),
      ).toBeVisible();
      await expect(
        createPanel.getByRole("button", { name: "Browse", exact: true }),
      ).toBeVisible();
      await expect(openPanel.getByLabel("SQLite path")).toBeVisible();
      await expect(
        openPanel.getByLabel("This workspace is encrypted"),
      ).toBeVisible();
      await expect(
        openPanel.getByRole("button", { name: "Browse", exact: true }),
      ).toBeVisible();
      await expect(
        openPanel.getByRole("button", { name: "Open", exact: true }),
      ).toBeVisible();
      await expectNoHorizontalOverflow(page);

      await create.click();
      const workspaceError = createPanel.getByRole("alert");
      await expect(workspaceError).toHaveText("Choose a workspace file.");
      await expect(workspaceError).toBeVisible();
      await expect(workspaceError).toBeInViewport();
      await expect(createPath).toBeFocused();

      await createPath.fill(workspacePath);
      await create.click();
      const projectCreator = content.locator("article.project-creator");
      const projectName = projectCreator.getByLabel("Project name", {
        exact: true,
      });
      await expect(projectName).toBeFocused();
      await expect(projectName).toBeInViewport();
      await expect(
        content.getByText(workspacePath, { exact: true }).first(),
      ).toBeVisible();
      await expect(addTask).toHaveCount(0);
      for (const tab of taskTabs) await expect(tab).toHaveCount(0);
      await expectNoHorizontalOverflow(page);

      const template = projectCreator.getByRole("combobox", {
        name: "Template",
        exact: true,
      });
      await expect(template).toHaveValue("blank");
      await expect(template.locator("option:checked")).toHaveText("Blank");
      const blankPreview = projectCreator.getByText(
        "Start empty, without sample tasks or milestones.",
        { exact: true },
      );
      await expect(blankPreview).toBeVisible();
      await template.selectOption("agriculture");
      await expect(
        projectCreator.getByText("Included in this template", { exact: true }),
      ).toBeVisible();
      await expect(projectCreator).toContainText(
        /(?:Tasks\s*:?\s*7(?!\d)|(?:^|\D)7\s*Tasks)/i,
      );
      await expect(projectCreator).toContainText(
        /(?:Milestones\s*:?\s*3(?!\d)|(?:^|\D)3\s*Milestones)/i,
      );
      await expect(projectCreator).toContainText(
        /(?:Labels\s*:?\s*5(?!\d)|(?:^|\D)5\s*Labels)/i,
      );
      await expectNoHorizontalOverflow(page);
      await template.selectOption("blank");
      await expect(blankPreview).toBeVisible();

      await addProject.click();
      const projectError = projectCreator.getByRole("alert");
      await expect(projectError).toHaveText("Project name is required.");
      await expect(projectError).toBeVisible();
      await expect(projectError).toBeInViewport();
      await expect(projectName).toBeFocused();
      await projectName.fill("Community garden");
      await addProject.click();

      const taskCreator = content.locator("article.task-creator");
      const title = taskCreator.getByLabel("Title", { exact: true });
      await expect(title).toBeFocused();
      await expect(title).toBeInViewport();
      for (const tab of taskTabs) await expect(tab).toBeVisible();
      await expectNoHorizontalOverflow(page);

      await addTask.click();
      const taskError = taskCreator.getByRole("alert");
      await expect(taskError).toHaveText("Task title is required.");
      await expect(taskError).toBeVisible();
      await expect(taskError).toBeInViewport();
      await expect(title).toBeFocused();

      const confirmation = taskCreator.getByRole("status");
      const cards = content.locator(".kanban-card");
      for (const taskTitle of ["Order seeds", "Prepare planting beds"]) {
        await title.fill(taskTitle);
        await addTask.click();
        await expect(title).toBeFocused();
        await expect(title).toHaveValue("");
        await expect(confirmation).toContainText("Task added");
        await expect(confirmation).toContainText(taskTitle);
        await expect(confirmation).toBeVisible();
        await expect(confirmation).toBeInViewport();
        await expect(cards.getByText(taskTitle, { exact: true })).toBeVisible();
      }
      await expect(cards).toHaveCount(2);
      await expect(
        content
          .locator(".overview article")
          .filter({
            has: page.getByRole("heading", { name: "Tasks", exact: true }),
          })
          .locator("p"),
      ).toHaveText("2");
      await expectNoHorizontalOverflow(page);
      const navigation = page.getByRole("navigation", { name: "Go to" });
      await navigation.getByRole("button", { name: "View tasks" }).click();
      await expect(page.locator("#task-board")).toBeFocused();
      await expect(taskTabs[0]).toBeInViewport();
      const tools = navigation.getByRole("combobox", { name: "Project tools" });
      await tools.selectOption("workspace-settings");
      await expect(page.locator("#workspace-settings")).toBeFocused();
      const heading = await page.locator("#workspace-settings").boundingBox();
      const nav = await navigation.boundingBox();
      expect(heading!.y).toBeGreaterThanOrEqual(nav!.y + nav!.height - 1);
      await navigation.getByRole("button", { name: "New task" }).click();
      await expect(title).toBeFocused();
      await expect(title).toBeInViewport();
    });
  });
}

for (const locale of ["en", "fr", "es", "ar", "sw", "hi"] as const) {
  test(
    "creates a project and task with the keyboard, edits and finishes in " +
      locale,
    async ({ page }) => {
      await page.setViewportSize({ width: 1040, height: 720 });
      await installWorkspaceMock(page);
      await page.goto("/");
      await page.locator("#interface-language").selectOption(locale);
      const path = page.locator("#create-path");
      await path.fill(workspacePath);
      await path.press("Enter");
      const project = page.locator("#project-name");
      await expect(project).toBeFocused();
      await expect(page.locator("html")).toHaveAttribute("lang", locale);
      await expect(page.locator(".shell")).toHaveAttribute(
        "dir",
        locale === "ar" ? "rtl" : "ltr",
      );
      await expect(page.locator(".file-location bdi")).toHaveText(
        workspacePath,
      );
      await expect(page.locator(".file-location button")).toBeInViewport();
      await expect(page.locator(".project-creator select")).toHaveValue(
        "blank",
      );
      await expect(
        page.locator(".project-creator > button:last-of-type"),
      ).toBeInViewport({ ratio: 1 });
      await expectNoHorizontalOverflow(page);
      await project.fill("Garden");
      await project.press("Enter");
      const title = page.locator("#task-title");
      await expect(title).toBeFocused();
      const tools = page.locator("#workspace-actions select");
      await expect(tools).toBeVisible();
      // Native selects can clip the caption without increasing scrollWidth.
      const clippedWidth = await tools.evaluate((select) => {
        const probe = select.cloneNode(true) as HTMLSelectElement;
        probe.style.cssText = "position:absolute;visibility:hidden;max-width:none";
        select.after(probe);
        const naturalWidth = probe.getBoundingClientRect().width;
        probe.remove();
        return naturalWidth - select.getBoundingClientRect().width;
      });
      expect(clippedWidth).toBeLessThanOrEqual(1);
      // The sidebar returns above 1080px, leaving less room for the sticky toolbar.
      await page.setViewportSize({ width: 1081, height: 760 });
      await tools.selectOption("workspace-settings");
      const settings = page.locator("#workspace-settings");
      await expect(settings).toBeFocused();
      const toolbar = await page.locator("#workspace-actions").boundingBox();
      expect((await settings.boundingBox())!.y).toBeGreaterThanOrEqual(
        toolbar!.y + toolbar!.height,
      );
      await page.setViewportSize({ width: 1040, height: 720 });
      await title.press("Enter");
      await expect(title).toHaveAttribute("aria-invalid", "true");
      const alert = page.locator("#task-title-error");
      await expect(alert).toBeInViewport();
      await expect(title).toHaveAccessibleDescription(
        (await alert.innerText()).trim(),
      );
      if (locale !== "en")
        await expect(alert).not.toContainText("Task title is required.");
      await title.fill("Seedlings");
      await title.press("Enter");
      await expect(title).toBeFocused();
      await expect(title).toHaveAccessibleDescription(/Seedlings/);
      await expect(
        page.locator(".task-creator [role=status]"),
      ).toBeInViewport();
      const copy = bindCatalog(COMPLETION, locale);
      const edit = page.getByRole("button", {
        name: copy("editTask"),
        exact: true,
      });
      await edit.press("Enter");
      const editor = page.getByRole("dialog", { name: copy("editTask") });
      await expect(editor).toHaveAttribute(
        "dir",
        locale === "ar" ? "rtl" : "ltr",
      );
      await expect(editor.locator("input[name=title]")).toBeFocused();
      await expect(editor.locator("input[name=title]")).toHaveValue(
        "Seedlings",
      );
      expect(
        await editor.evaluate(
          (element) => element.scrollWidth - element.clientWidth,
        ),
      ).toBeLessThanOrEqual(1);
      await editor
        .getByRole("combobox", {
          name: bindCatalog(TASKS, locale)("status"),
          exact: true,
        })
        .selectOption("done");
      await editor
        .getByRole("button", { name: copy("saveTask") })
        .press("Enter");
      await expect(edit).toBeFocused();
      const complete = page.getByRole("button", {
        name: copy("completeProject"),
        exact: true,
      });
      await complete.press("Enter");
      const confirmation = page.getByRole("alertdialog", {
        name: copy("completeProject"),
      });
      await expect(
        confirmation.getByRole("button", { name: copy("cancel") }),
      ).toBeFocused();
      await confirmation
        .getByRole("button", { name: copy("completeProject") })
        .press("Enter");
      await expect(
        page.getByRole("button", { name: copy("reopenProject"), exact: true }),
      ).toBeEnabled();
      await expect(page.locator("#task-title")).toHaveCount(0);
      await expectNoHorizontalOverflow(page);
    },
  );
}

test("edits work and completes then reopens a Blank project", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1040, height: 720 });
  await installWorkspaceMock(page);
  await page.goto("/");
  await page.locator("#interface-language").selectOption("en");

  const projectName = "Community garden";
  const taskName = "Order seeds";
  const editedTaskName = "Order native seeds";
  const milestoneName = "Spring delivery";
  const writes = () =>
    page.evaluate(() => (window as WorkspaceMockWindow).fixtureWrites);

  const path = page.locator("#create-path");
  await path.fill(workspacePath);
  await path.press("Enter");
  const projectCreator = page.locator("article.project-creator");
  await expect(projectCreator.getByLabel("Template")).toHaveValue("blank");
  const projectInput = projectCreator.getByLabel("Project name", {
    exact: true,
  });
  await projectInput.fill(projectName);
  await projectInput.press("Enter");

  const taskCreator = page.locator("article.task-creator");
  const addTask = taskCreator.getByRole("button", {
    name: "Add task",
    exact: true,
  });
  await taskCreator.getByLabel("Title", { exact: true }).fill(taskName);
  await taskCreator.getByText("More options", { exact: true }).click();
  const start = taskCreator.getByLabel("Start date", { exact: true });
  const due = taskCreator.getByLabel("Due date", { exact: true });
  const dateOrderMessage =
    "The due date must not be earlier than the start date.";
  await start.fill("2027-05-15");
  await due.fill("2027-05-14");
  await addTask.click();
  await expect(taskCreator.getByRole("alert")).toHaveText(dateOrderMessage);
  await expect(due).toBeFocused();
  expect(await writes()).toEqual([]);
  await due.fill("2027-05-17");
  await addTask.click();
  await expect(taskCreator.getByRole("status")).toContainText(taskName);

  const milestones = page.locator("article.panel").filter({
    has: page.getByRole("heading", { name: "Milestones", exact: true }),
  });
  await milestones.getByLabel("Title", { exact: true }).fill(milestoneName);
  await milestones
    .getByRole("button", { name: "Add milestone", exact: true })
    .click();
  const milestone = milestones
    .locator(".task-row")
    .filter({ hasText: milestoneName });
  await expect(milestone).toContainText("Pending");

  const board = page.locator("#task-board");
  const taskCard = board.locator(".kanban-card").filter({ hasText: taskName });
  await taskCard
    .getByRole("button", { name: "Edit task", exact: true })
    .click();
  const editor = page.getByRole("dialog", { name: "Edit task", exact: true });
  const editTitle = editor.getByLabel("Title", { exact: true });
  await expect(editor).toBeInViewport();
  await expect(editTitle).toBeFocused();
  await expect(editTitle).toHaveValue(taskName);
  await editTitle.fill("Discard this edit");
  await editor.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(editor).toBeHidden();
  await expect(taskCard).toBeVisible();
  expect(await writes()).toEqual(["task_create", "milestone_create"]);

  await board.getByRole("button", { name: "List", exact: true }).click();
  const taskRows = board.locator(".task-tree-row");
  const taskRow = taskRows.filter({ hasText: taskName });
  await taskRow.getByRole("button", { name: "Edit task", exact: true }).click();
  await expect(editTitle).toHaveValue(taskName);
  await editTitle.fill(editedTaskName);
  const editDue = editor.getByLabel("Due date", { exact: true });
  const save = editor.getByRole("button", {
    name: "Save changes",
    exact: true,
  });
  await expect(editor.getByLabel("Start date", { exact: true })).toHaveValue(
    "2027-05-15",
  );
  await expect(editDue).toHaveValue("2027-05-17");
  await editDue.fill("2027-05-14");
  await save.click();
  await expect(editor.getByRole("alert")).toHaveText(dateOrderMessage);
  expect(await writes()).toEqual(["task_create", "milestone_create"]);
  await editDue.fill("2027-05-18");
  await editor
    .getByRole("combobox", { name: "Status", exact: true })
    .selectOption("done");
  await save.click();
  await expect(editor).toBeHidden();
  await expect(taskRow).toHaveCount(0);
  const editedTask = taskRows.filter({ hasText: editedTaskName });
  await expect(editedTask.locator(".task-chip")).toHaveText("Done");

  const completeProject = page.getByRole("button", {
    name: "Complete project",
    exact: true,
  });
  await expect(completeProject).toBeVisible();
  await expect(completeProject).toBeDisabled();
  await milestone
    .getByRole("button", { name: "Complete milestone", exact: true })
    .click();
  await expect(milestone).toContainText("Done");
  await expect(completeProject).toBeEnabled();

  const completeConfirm = page.getByRole("alertdialog", {
    name: /^Complete project/,
  });
  await completeProject.click();
  await expect(completeConfirm).toContainText(projectName);
  await completeConfirm
    .getByRole("button", { name: "Cancel", exact: true })
    .click();
  await expect(completeConfirm).toBeHidden();
  await expect(completeProject).toBeFocused();
  const finishedWork = [
    "task_create",
    "milestone_create",
    "task_update",
    "milestone_set_completed:true",
  ];
  expect(await writes()).toEqual(finishedWork);

  await completeProject.click();
  await completeConfirm
    .getByRole("button", { name: "Complete project", exact: true })
    .click();
  const reopenProject = page.getByRole("button", {
    name: "Reopen project",
    exact: true,
  });
  await expect(reopenProject).toBeVisible();

  const dashboard = page.locator("article.panel").filter({
    has: page.getByText("Project dashboard", { exact: true }),
  });
  const expectRetainedWork = async () => {
    for (const label of ["Total tasks", "Done", "Milestones"]) {
      await expect(
        dashboard
          .locator(".metric-tile, .detail-grid > div")
          .filter({
            has: page.getByText(label, { exact: true }),
          })
          .locator("strong"),
      ).toHaveText("1");
    }
    await expect(taskRows).toHaveCount(1);
    await expect(editedTask.locator(".task-chip")).toHaveText("Done");
    await expect(editedTask).toContainText("Due May 18, 2027");
    await expect(milestone).toContainText("Done");
  };
  await expectRetainedWork();

  await reopenProject.click();
  const reopenConfirm = page.getByRole("alertdialog", {
    name: /^Reopen project/,
  });
  await expect(reopenConfirm).toContainText(projectName);
  await reopenConfirm
    .getByRole("button", { name: "Reopen project", exact: true })
    .click();
  await expect(completeProject).toBeEnabled();
  await expectRetainedWork();
  await milestone
    .getByRole("button", { name: "Reopen milestone", exact: true })
    .click();
  await expect(milestone).toContainText("Pending");
  await expect(completeProject).toBeDisabled();
  expect(await writes()).toEqual([
    ...finishedWork,
    "project_set_completed:true",
    "project_set_completed:false",
    "milestone_set_completed:false",
  ]);
  await expectNoHorizontalOverflow(page);
});

test.describe("Everyday workflows at 1040×720", () => {
  test.use({
    viewport: { width: 1040, height: 720 },
    locale: "en-US",
    timezoneId: "UTC",
  });

  test("combines task filters across all views and resets them together", async ({
    page,
  }) => {
    const taskDetails = [
      { title: "Order seeds", status: "todo", assignee_id: "rowan" },
      { title: "Label seed trays", status: "done", assignee_id: "rowan" },
      { title: "Count seed packets", status: "todo", assignee_id: "casey" },
      { title: "Paint the bench", status: "todo", assignee_id: "rowan" },
    ];
    await page.clock.setFixedTime(new Date("2026-07-14T12:00:00Z"));
    await installWorkspaceMock(page, {
      projectName: "Community garden",
      tasks: taskDetails.map((details, position) => ({
        ...details,
        id: `sample-task-${position + 1}`,
        project_id: projectId,
        parent_id: null,
        description: null,
        priority: "medium",
        position,
        start_date: null,
        due_date: `2026-07-${16 + position}`,
        estimated_minutes: null,
        created_at: 1,
        updated_at: 1,
      })),
      teamMembers: ["Rowan", "Casey"].map((name) => ({
        id: name.toLowerCase(),
        name,
        email: null,
        role: "member",
        avatar_color: null,
        created_at: 1,
      })),
    });
    await page.goto("/");

    const board = page.locator("#task-board");
    const search = board.getByLabel("Search tasks", { exact: true });
    const status = board.getByRole("combobox", {
      name: "Status filter",
      exact: true,
    });
    const assignee = board.getByRole("combobox", {
      name: "Assignee filter",
      exact: true,
    });
    const summary = board.locator(".filter-summary");
    const reset = board.getByRole("button", { name: "Reset all", exact: true });
    const cards = board.locator(".kanban-card");

    await expect(cards).toHaveCount(4);
    await search.fill("seed");
    await search.press("Enter");
    await expect(cards).toHaveCount(3);
    await status.selectOption("todo");
    await expect(cards).toHaveCount(2);
    await assignee.selectOption({ label: "Rowan" });

    for (const [view, selector] of [
      ["Kanban", ".kanban-card"],
      ["List", ".task-tree-row"],
      ["Gantt", "button.gantt-row-label"],
      ["Calendar", ".calendar-event.due"],
    ]) {
      await board.getByRole("button", { name: view, exact: true }).click();
      const entries = board.locator(selector);
      await expect(entries).toHaveCount(1);
      if (view === "Gantt") {
        const label = await entries.boundingBox();
        const bar = await board
          .locator(".gantt-canvas rect[rx='14']")
          .boundingBox();
        expect(label).toBeTruthy();
        expect(bar).toBeTruthy();
        const center = (box: { y: number; height: number }) =>
          box.y + box.height / 2;
        expect(Math.abs(center(label!) - center(bar!))).toBeLessThan(2);
      }
      await expect(
        entries.getByText("Order seeds", { exact: true }),
      ).toBeVisible();
      await expect(search).toHaveValue("seed");
      await expect(status).toHaveValue("todo");
      await expect(assignee).toHaveValue("rowan");
      await expect(summary).toContainText(/Matching tasks\D*\b1\b/i);
      await expect(summary).toContainText(/Search matches\D*\b3\b/i);
    }

    await board.getByRole("button", { name: "List", exact: true }).click();
    await status.selectOption("review");
    await expect(board.locator(".task-tree-row")).toHaveCount(0);
    await expect(summary).toContainText(/Matching tasks\D*\b0\b/i);
    await expect(summary).toContainText(/Search matches\D*\b3\b/i);
    await expect(
      board.getByText(
        "No tasks match the current search and filter combination.",
      ),
    ).toBeVisible();

    await search.fill("bench");
    await board.getByRole("button", { name: "Search", exact: true }).click();
    await expect(summary).toContainText(/Search matches\D*\b1\b/i);
    await expect(board.locator(".task-tree-row")).toHaveCount(0);
    await reset.click();
    await expect(search).toHaveValue("");
    await expect(status).toHaveValue("all");
    await expect(assignee).toHaveValue("all");
    await expect(summary).toContainText(/Matching tasks\D*\b4\b/i);
    await expect(board.locator(".task-tree-row")).toHaveCount(4);
    await expectNoHorizontalOverflow(page);
  });

  test("updates the running timer, saves its note, and opens a fresh timer", async ({
    page,
  }) => {
    const taskName = "Check planting beds";
    const nextTaskName = "Order seeds";
    const noteText = "Checked the raised beds";
    await page.clock.install({ time: new Date("2026-07-14T12:00:00Z") });
    await installWorkspaceMock(page, { projectName: "Community garden" });
    await page.goto("/");

    const taskCreator = page.locator("article.task-creator");
    const title = taskCreator.getByLabel("Title", { exact: true });
    const board = page.locator("#task-board");
    for (const name of [taskName, nextTaskName]) {
      await title.fill(name);
      await taskCreator.getByRole("button", { name: "Add task" }).click();
      await expect(board.getByText(name, { exact: true })).toBeVisible();
    }

    const selectTask = (name: string) =>
      board
        .locator(".kanban-card")
        .filter({ has: page.getByText(name, { exact: true }) })
        .getByRole("button", { name: "Select", exact: true });
    await selectTask(taskName).click();

    await page.clock.pauseAt(new Date("2026-07-14T12:01:00Z"));
    const start = page.getByRole("button", { name: "Start", exact: true });
    await start.press("Enter");
    const activeTimer = page.locator("[data-active-timer]");
    const elapsed = activeTimer.getByRole("timer", { name: "Elapsed time" });
    const note = activeTimer.getByLabel("Time entry note");
    await expect(activeTimer).toContainText(taskName);
    await expect(elapsed).toHaveText("00:00:00");
    await note.fill(noteText);
    await page.clock.runFor(1000);
    await expect(elapsed).toHaveText("00:00:01");
    await page.clock.fastForward(61_000);
    await expect(elapsed).toHaveText("00:01:02");

    await activeTimer.getByRole("button", { name: "Pause" }).press("Enter");
    const resume = activeTimer.getByRole("button", { name: "Resume" });
    await expect(resume).toBeEnabled();
    await page.clock.fastForward(120_000);
    await expect(elapsed).toHaveText("00:01:02");
    await resume.press("Enter");
    await expect(
      activeTimer.getByRole("button", { name: "Pause" }),
    ).toBeEnabled();
    await page.clock.runFor(1000);
    await expect(elapsed).toHaveText("00:01:03");

    await selectTask(nextTaskName).press("Enter");
    await activeTimer.getByRole("button", { name: "Stop" }).press("Enter");
    const receipt = page.locator("[data-timer-receipt]");
    await expect(receipt).toContainText("Time entry saved");
    await expect(receipt).toContainText(taskName);
    await expect(receipt).toContainText("00:01:03");
    await expect(receipt).toBeFocused();
    await expect(page.getByText(noteText, { exact: true })).toBeVisible();

    await start.press("Enter");
    await expect(activeTimer).toContainText(nextTaskName);
    await expect(elapsed).toHaveText("00:00:00");
    await expect(note).toHaveValue("");
    await expect(receipt).toHaveCount(0);
  });

  test("shows a milestone without tasks and keeps empty calendar months navigable", async ({
    page,
  }) => {
    const milestoneName = "Open garden to visitors";
    await page.clock.setFixedTime(new Date("2026-07-14T12:00:00Z"));
    await installWorkspaceMock(page, { projectName: "Community garden" });
    await page.goto("/");

    const milestonePanel = page.locator("article.panel").filter({
      has: page.getByRole("heading", {
        name: "Milestones",
        exact: true,
      }),
    });
    await milestonePanel
      .getByLabel("Title", { exact: true })
      .fill(milestoneName);
    await milestonePanel
      .getByLabel("Due date", { exact: true })
      .fill("2026-07-22");
    await milestonePanel.getByRole("button", { name: "Add milestone" }).click();
    await expect(
      milestonePanel.getByText(milestoneName, { exact: true }),
    ).toBeVisible();

    const board = page.locator("#task-board");
    await board
      .getByRole("combobox", { name: "Status filter", exact: true })
      .selectOption("done");
    await board.getByRole("button", { name: "Gantt", exact: true }).click();
    const ganttMilestone = board.locator(".gantt-milestone-label");
    await expect(ganttMilestone).toHaveText(milestoneName);
    await expect(ganttMilestone).toBeVisible();
    await expect(board.locator("button.gantt-row-label")).toHaveCount(0);
    await expectNoHorizontalOverflow(page);

    await board.getByRole("button", { name: "Calendar", exact: true }).click();
    const month = board.locator(".calendar-header").getByRole("heading");
    const currentMonthDays = board.locator(".calendar-day:not(.outside-month)");
    const milestone = board.locator(".calendar-event.milestone");
    await expect(month).toHaveText("July 2026");
    await expect(currentMonthDays).toHaveCount(31);
    await expect(
      milestone.getByText(milestoneName, { exact: true }),
    ).toBeVisible();
    const next = board.getByRole("button", { name: "Next", exact: true });
    await next.click();
    await expect(month).toHaveText("August 2026");
    await next.click();
    await expect(month).toHaveText("September 2026");
    await expect(currentMonthDays).toHaveCount(30);
    await expect(milestone).toHaveCount(0);
    await expect(
      board.getByText("No dated work this month.", { exact: true }),
    ).toBeVisible();
    await expectNoHorizontalOverflow(page);

    await board
      .getByRole("button", { name: "Previous scheduled month", exact: true })
      .click();
    await expect(month).toHaveText("July 2026");
    await expect(month).toBeFocused();
    await expect(
      milestone.getByText(milestoneName, { exact: true }),
    ).toBeVisible();
  });
});
