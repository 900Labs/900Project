import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mount, tick, unmount } from "svelte";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import App from "./App.svelte";
import { COMPLETION } from "./lib/i18n/completion";
import { DRAFT_SAFETY_COPY } from "./lib/i18n/draft-safety";
import { DELETION } from "./lib/i18n/deletion";
import { displayError } from "./lib/i18n/native-errors";
import { PROJECTS } from "./lib/i18n/projects";
import { REPORTS } from "./lib/i18n/reports";
import { formatWorkingWeekdayLabels } from "./lib/schedule";
import { SHARED, visibleConflictCount } from "./lib/i18n/shared";
import { TASKS } from "./lib/i18n/tasks";
import { validation } from "./lib/i18n/validation";
import { LOCALE_OPTIONS, translate, translateImportConflictFieldLabel, type SupportedLocale } from "./lib/i18n";
import { bindCatalog } from "./lib/i18n/ui";
import { PLANNING } from "./lib/i18n/planning";
import { version } from "../package.json";
import type {
  AppOverview,
  AppSettingEntry,
  AttachmentPreview,
  AttachmentSummary,
  ImportProjectBundleResult,
  ProjectBudgetSnapshot,
  ProjectDashboard,
  ProjectReportSnapshot,
  ProjectScheduleSummary,
  ProjectSummary,
  ProjectTemplateSummary,
  TaskDependencySummary,
  TaskSummary,
  TaskTreeNode,
  UpdaterStatusSummary,
  WorkspaceStatus,
} from "./lib/types";

const mocks = vi.hoisted(() => ({
  invoke: vi.fn(),
  dialogOpen: vi.fn(),
  dialogSave: vi.fn(),
}));

vi.mock("@tauri-apps/api/core", () => ({
  invoke: mocks.invoke,
}));

vi.mock("@tauri-apps/plugin-dialog", () => ({
  open: mocks.dialogOpen,
  save: mocks.dialogSave,
}));

function makeTask(
  overrides: Partial<TaskSummary> &
    Pick<TaskSummary, "id" | "status" | "title">,
): TaskSummary {
  return {
    id: overrides.id,
    project_id: overrides.project_id ?? "project-1",
    parent_id: overrides.parent_id ?? null,
    title: overrides.title,
    description: overrides.description ?? null,
    status: overrides.status,
    priority: overrides.priority ?? "medium",
    position: overrides.position ?? 1_000,
    assignee_id: overrides.assignee_id ?? null,
    start_date: overrides.start_date ?? null,
    due_date: overrides.due_date ?? null,
    estimated_minutes: overrides.estimated_minutes ?? null,
    created_at: overrides.created_at ?? 1,
    updated_at: overrides.updated_at ?? 1,
  };
}

function makeTreeRow(task: TaskSummary): TaskTreeNode {
  return {
    id: task.id,
    project_id: task.project_id,
    parent_id: task.parent_id,
    title: task.title,
    status: task.status,
    priority: task.priority,
    position: task.position,
    assignee_id: task.assignee_id,
    due_date: task.due_date,
    depth: 0,
    path: String(task.position).padStart(20, "0"),
  };
}

function makeProjectSchedule(): ProjectScheduleSummary {
  return {
    project_id: "project-1",
    work_calendar: {
      id: null,
      project_id: "project-1",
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
  };
}

function makeBudgetSnapshot(): ProjectBudgetSnapshot {
  return {
    project_id: "project-1",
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
}

function makeReportSnapshot(
  dashboard: ProjectDashboard,
  budget: ProjectBudgetSnapshot,
): ProjectReportSnapshot {
  return {
    project_id: "project-1",
    project_name: "Community rollout",
    project_status: "active",
    generated_at: 1,
    dashboard,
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
    schedule: makeProjectSchedule(),
    utilization: [],
    calendar_events: [],
    whatsapp_share_text: "",
  };
}

function makeRect(top: number, height: number): DOMRect {
  return {
    x: 0,
    y: top,
    top,
    bottom: top + height,
    left: 0,
    right: 320,
    width: 320,
    height,
    toJSON() {
      return this;
    },
  } as DOMRect;
}

type Scenario = ReturnType<typeof buildScenario>;

function buildScenario(options?: {
  tasks?: TaskSummary[];
  dependencies?: TaskDependencySummary[];
  searchResults?: TaskSummary[];
  workspaceOpen?: boolean;
  attachments?: AttachmentSummary[];
  attachmentPreview?: AttachmentPreview;
  budgetAmount?: number;
  locale?: SupportedLocale;
  locked?: boolean;
}) {
  const workspaceOpen = options?.workspaceOpen ?? true;
  const project: ProjectSummary = {
    id: "project-1",
    name: "Community rollout",
    description: "Offline planning",
    status: "active",
    template_id: "blank",
    budget_amount: options?.budgetAmount ?? null,
    budget_currency: options?.budgetAmount === undefined ? null : "KES",
    created_at: 1,
    updated_at: 1,
  };
  const workspaceStatus: WorkspaceStatus = {
    is_open: workspaceOpen,
    workspace_path: workspaceOpen ? "/tmp/community.sqlite" : null,
    workspace_name: workspaceOpen ? "Community workspace" : null,
    encrypted: false,
    device_id: "device-1",
    project_count: workspaceOpen ? 1 : 0,
    task_count: workspaceOpen ? 3 : 0,
  };
  const overview: AppOverview = {
    total_projects: workspaceOpen ? 1 : 0,
    active_projects: workspaceOpen ? 1 : 0,
    total_tasks: workspaceOpen ? 3 : 0,
    overdue_tasks: 0,
  };
  const template: ProjectTemplateSummary = {
    id: "blank",
    name: "Blank",
    description: "Blank project",
    sector: null,
    columns_json: "[]",
    default_labels_json: null,
  };
  const appSettings: AppSettingEntry[] = [{ key: "locale", value: options?.locale ?? "en" }];
  const updaterStatus: UpdaterStatusSummary = {
    current_version: "0.1.0",
    platform: "darwin-aarch64",
    enabled: false,
    disabled_reason: "missing_public_key",
  };
  const tasks = options?.tasks?.map((task) => ({ ...task })) ?? [
    makeTask({
      id: "backlog-1",
      title: "Backlog intake",
      status: "backlog",
      position: 1_000,
      start_date: "2026-07-01",
      due_date: "2026-07-03",
    }),
    makeTask({
      id: "backlog-2",
      title: "Field visit",
      status: "backlog",
      position: 2_000,
      start_date: "2026-07-04",
      due_date: "2026-07-05",
    }),
    makeTask({
      id: "todo-1",
      title: "Review signoff",
      status: "todo",
      position: 3_000,
      start_date: "2026-07-06",
      due_date: "2026-07-08",
    }),
  ];
  const dependencies = options?.dependencies?.map((dependency) => ({
    ...dependency,
  })) ?? [
    {
      id: "dep-1",
      predecessor_id: "backlog-1",
      predecessor_title: "Backlog intake",
      successor_id: "todo-1",
      successor_title: "Review signoff",
      dependency_type: "start_to_start",
      lag_minutes: 120,
      version: 1,
    },
  ];
  const taskTree = tasks.map((task) => makeTreeRow(task));
  const dashboard: ProjectDashboard = {
    project_id: "project-1",
    total_tasks: tasks.length,
    completed_tasks: 0,
    in_progress_tasks: 0,
    overdue_tasks: 0,
    milestone_count: 0,
    tracked_duration_ms: 0,
  };
  const budget = makeBudgetSnapshot();
  const report = makeReportSnapshot(dashboard, budget);
  const searchResults =
    options?.searchResults?.map((task) => ({ ...task })) ?? [];
  const updateRequests: Array<{
    id: string;
    status: string;
    position: number;
  }> = [];
  const attachments = options?.attachments ?? [];
  const attachmentPreview = options?.attachmentPreview ?? null;

  return {
    project,
    workspaceStatus,
    locked: options?.locked ?? false,
    overview,
    template,
    appSettings,
    updaterStatus,
    tasks,
    dependencies,
    taskTree,
    dashboard,
    budget,
    report,
    searchResults,
    updateRequests,
    attachments,
    attachmentPreview,
  };
}

function installScenario(scenario: Scenario) {
  mocks.invoke.mockImplementation(
    async (command: string, payload?: Record<string, unknown>) => {
      switch (command) {
        case "workspace_status":
          return scenario.workspaceStatus;
        case "updater_status":
          return scenario.updaterStatus;
        case "app_lock_status":
          return { enabled: scenario.locked, locked: scenario.locked };
        case "workspace_overview":
          return scenario.overview;
        case "project_list":
          return [scenario.project];
        case "template_list":
          return [scenario.template];
        case "settings_list":
          return scenario.appSettings;
        case "time_timer_state":
          return null;
        case "team_member_list":
        case "label_list":
        case "milestone_list":
          return [];
        case "task_list":
          return scenario.tasks.map((task) => ({ ...task }));
        case "dependency_list":
          return scenario.dependencies.map((dependency) => ({ ...dependency }));
        case "task_tree":
          return scenario.taskTree.map((row) => ({ ...row }));
        case "project_dashboard":
          return scenario.dashboard;
        case "report_project_snapshot":
          return scenario.report;
        case "project_budget_snapshot":
          return scenario.budget;
        case "task_recurrence_list":
        case "time_entry_list":
          return [];
        case "attachment_list":
          return scenario.attachments;
        case "attachment_preview":
          return scenario.attachmentPreview;
        case "task_search_ids":
          return scenario.searchResults.map((task) => task.id);
        case "task_update": {
          const request = payload?.request as {
            id: string;
            status: string;
            position: number;
          };
          scenario.updateRequests.push({
            id: request.id,
            status: request.status,
            position: request.position,
          });
          scenario.tasks = scenario.tasks.map((task) =>
            task.id === request.id
              ? {
                  ...task,
                  ...request,
                }
              : task,
          );
          scenario.taskTree = scenario.tasks.map((task) => makeTreeRow(task));
          scenario.dashboard.total_tasks = scenario.tasks.length;
          return scenario.tasks.find((task) => task.id === request.id) ?? null;
        }
        default:
          throw new Error(`Unhandled invoke command in App test: ${command}`);
      }
    },
  );
}

async function settle(cycles = 4) {
  for (let index = 0; index < cycles; index += 1) {
    await Promise.resolve();
    await tick();
  }

  await new Promise((resolve) => window.setTimeout(resolve, 0));
}

function findButton(container: HTMLElement, label: string): HTMLButtonElement {
  const button = Array.from(container.querySelectorAll("button")).find(
    (candidate) => candidate.textContent?.replace(/\s+/g, " ").trim() === label,
  );
  if (!(button instanceof HTMLButtonElement)) {
    throw new Error(`Unable to find button: ${label}`);
  }

  return button;
}

function findField<TField extends HTMLElement>(
  container: HTMLElement,
  label: string,
  selector: string,
): TField {
  const field = Array.from(container.querySelectorAll("label"))
    .find((candidate) => candidate.textContent?.includes(label))
    ?.querySelector(selector);

  if (!(field instanceof HTMLElement)) {
    throw new Error(`Unable to find field for label: ${label}`);
  }

  return field as TField;
}

function inputText(field: HTMLInputElement | HTMLTextAreaElement, value: string) {
  field.value = value;
  field.dispatchEvent(new Event("input", { bubbles: true }));
}

function overrideInvoke(
  name: string,
  handler: (payload?: Record<string, unknown>) => unknown,
) {
  const invoke = mocks.invoke.getMockImplementation()!;
  mocks.invoke.mockImplementation((command, payload) =>
    command === name ? handler(payload) : invoke(command, payload),
  );
}

const importResult: ImportProjectBundleResult = {
  project_id: "project-1",
  project_name: "Imported project",
  applied_entity_count: 1,
  skipped_entity_count: 0,
  imported_change_log_count: 1,
  resolved_entity_count: 0,
  conflicts: [],
};

describe("App sprint 65 wiring", () => {
  let target: HTMLDivElement | null = null;
  let app: Record<string, unknown> | null = null;

  beforeEach(() => {
    mocks.invoke.mockReset();
    mocks.dialogOpen.mockReset();
    mocks.dialogSave.mockReset();
    document.body.innerHTML = "";

    // jsdom has a dialog element, but does not implement its modal methods.
    if (!HTMLDialogElement.prototype.showModal) {
      Object.defineProperties(HTMLDialogElement.prototype, {
        showModal: {
          configurable: true,
          value(this: HTMLDialogElement) { this.setAttribute("open", ""); },
        },
        close: {
          configurable: true,
          value(this: HTMLDialogElement) { this.removeAttribute("open"); },
        },
      });
    }

    if (!("PointerEvent" in window)) {
      Object.defineProperty(window, "PointerEvent", {
        configurable: true,
        value: MouseEvent,
      });
    }
  });

  afterEach(async () => {
    if (app) {
      await unmount(app);
      app = null;
    }

    target?.remove();
    target = null;
    document.body.innerHTML = "";
    vi.restoreAllMocks();
  });

  async function renderWithScenario(
    options?: Parameters<typeof buildScenario>[0],
  ) {
    const scenario = buildScenario(options);
    installScenario(scenario);
    target = document.createElement("div");
    document.body.append(target);
    app = mount(App, { target });
    await settle();
    return { scenario, target };
  }

  it("shows the release version on the initial create/open shell", async () => {
    const { target } = await renderWithScenario({ workspaceOpen: false });
    const releaseBadge = target.querySelector<HTMLElement>(
      '.sidebar [aria-label^="Release version"]',
    );

    expect(releaseBadge?.textContent?.trim()).toBe(`v${version}`);
    expect(releaseBadge?.getAttribute("aria-label")).toBe(
      `Release version v${version}`,
    );
    expect(
      mocks.invoke.mock.calls.some(
        ([command]) => command === "workspace_overview",
      ),
    ).toBe(false);
  });

  async function switchLanguage(target: HTMLElement, code: SupportedLocale) {
    const selector = target.querySelector<HTMLSelectElement>("#interface-language")!;
    selector.value = code;
    selector.dispatchEvent(new Event("change", { bubbles: true }));
    await settle();
    expect(document.documentElement.lang).toBe(code);
    expect(document.documentElement.dir).toBe(code === "ar" ? "rtl" : "ltr");
    expect(target.querySelector(".sidebar h2")?.textContent).toBe(translate(code, "workspace.create"));
  }

  it("keeps locked paths out of the view and native picker, then focuses the PIN", async () => {
    const { target, scenario } = await renderWithScenario({ locked: true });
    expect(target.textContent).not.toContain(scenario.workspaceStatus.workspace_path!);
    expect(target.querySelector(".project-creator, .task-creator, .file-location")).toBeNull();
    const files = target.querySelector<HTMLDetailsElement>(".file-panels")!;
    files.open = true;
    const open = files.querySelectorAll<HTMLElement>(".panel")[1];
    mocks.dialogOpen.mockResolvedValue(null);
    findButton(open, "Browse").click();
    await settle();
    expect(mocks.dialogOpen).toHaveBeenCalledWith(
      expect.objectContaining({ defaultPath: undefined }),
    );
    const unlock = vi.fn();
    overrideInvoke("app_lock_unlock", unlock);
    findButton(target, translate("en", "lock.unlock")).click();
    await settle();
    expect(document.activeElement?.id).toBe("unlock-pin");
    expect(unlock).not.toHaveBeenCalled();
  });

  it("keeps the active view and focuses the right input when native opening fails", async () => {
    const { target, scenario } = await renderWithScenario();
    const panel = target.querySelectorAll<HTMLElement>(".sidebar .panel")[1];
    const path = panel.querySelector<HTMLInputElement>("#open-path")!;
    const open = vi.fn().mockRejectedValueOnce({ message: "workspace_foreign" })
      .mockRejectedValueOnce({ message: "workspace_unreadable" });
    overrideInvoke("workspace_open", open);
    inputText(path, "inventory.sqlite");
    findButton(panel, "Open").click();
    await settle();
    expect(document.activeElement).toBe(path);
    expect(path.getAttribute("aria-describedby")).toBe("open-path-error");
    expect(panel.querySelector("[role=alert]")?.textContent).toContain("900Project workspace");
    expect(target.textContent).toContain(scenario.project.name);
    inputText(path, "second.sqlite");
    panel.querySelector<HTMLInputElement>("input[type=checkbox]")!.click();
    await settle();
    const passphrase = panel.querySelector<HTMLInputElement>("#open-passphrase")!;
    inputText(passphrase, "synthetic");
    findButton(panel, "Open").click();
    await settle();
    expect(document.activeElement).toBe(passphrase);
    expect(passphrase.value).toBe("");
    expect(open).toHaveBeenCalledTimes(2);
  });

  it("reveals only the current workspace and localizes failures in place", async () => {
    const { target } = await renderWithScenario();
    const reveal = vi.fn().mockRejectedValue({ message: "file_missing" });
    overrideInvoke("workspace_reveal", reveal);
    findButton(target, "Show in folder").click();
    await settle();
    expect(reveal).toHaveBeenCalledWith(undefined);
    await switchLanguage(target, "sw");
    expect(target.querySelector(".file-location [role=alert]")?.textContent)
      .toBe(displayError({ message: "file_missing" }, "sw"));
    expect(reveal).toHaveBeenCalledTimes(1);
  });

  it("retries reading a newly opened workspace without submitting Open twice", async () => {
    const { target, scenario } = await renderWithScenario({ workspaceOpen: false });
    const panel = target.querySelectorAll<HTMLElement>(".sidebar .panel")[1];
    const open = vi.fn(() => {
      Object.assign(scenario.workspaceStatus, {
        is_open: true, workspace_path: "garden.sqlite", workspace_name: "Garden",
      });
      return scenario.workspaceStatus;
    });
    overrideInvoke("workspace_open", open);
    overrideInvoke("project_list", vi.fn().mockRejectedValueOnce(new Error())
      .mockResolvedValue([scenario.project]));
    inputText(panel.querySelector<HTMLInputElement>("#open-path")!, "garden.sqlite");
    findButton(panel, "Open").click();
    await settle();
    expect(document.activeElement?.id).toBe("setup-retry");
    expect(target.querySelector(".setup-retry")?.textContent).toContain("workspace opened");
    expect(target.querySelector(".task-creator")).toBeNull();
    findButton(target, "Refresh").click();
    await settle();
    expect(target.querySelector(".setup-retry")).toBeNull();
    expect(target.textContent).toContain(scenario.project.name);
    expect(open).toHaveBeenCalledTimes(1);
  });

  it("distinguishes a saved task from a failed refresh without duplicating it", async () => {
    const { target, scenario } = await renderWithScenario();
    const task = makeTask({ id: "new", title: "Check supplies", status: "backlog" });
    const save = vi.fn(() => task);
    overrideInvoke("task_create", save);
    overrideInvoke("task_list", vi.fn().mockRejectedValueOnce(new Error())
      .mockResolvedValue([...scenario.tasks, task]));
    inputText(target.querySelector<HTMLInputElement>("#task-title")!, task.title);
    findButton(target, "Add task").click();
    await settle();
    expect(document.activeElement?.id).toBe("setup-retry");
    expect(target.querySelector(".setup-retry")?.textContent).toContain("change was saved");
    target.querySelector<HTMLButtonElement>("#setup-retry")!.click();
    await settle();
    expect(target.querySelector(".setup-retry")).toBeNull();
    expect(target.querySelector("#task-board")?.textContent).toContain(task.title);
    expect(save).toHaveBeenCalledTimes(1);
  });

  it("refreshes the roster without rewriting projects or changing drafts", async () => {
    const { target, scenario } = await renderWithScenario();
    const draft = target.querySelector<HTMLInputElement>("#task-title")!;
    inputText(draft, "Next visit");
    const read = vi.fn(() => [{ ...scenario.project, name: "Revised plan" }]);
    overrideInvoke("project_list", read);
    mocks.invoke.mockClear();
    findButton(target, "Refresh").click();
    await settle();
    expect(read).toHaveBeenCalledOnce();
    expect(target.querySelector(".project-tabs")?.textContent).toContain("Revised plan");
    expect(draft.value).toBe("Next visit");
    expect(mocks.invoke.mock.calls.map(([command]) => command)).not.toContain("project_update");
  });

  it("keeps a saved edit when a read fails and blocks stale board updates until retry", async () => {
    const { target, scenario } = await renderWithScenario();
    const draft = target.querySelector<HTMLInputElement>("#task-title")!;
    inputText(draft, "Separate draft");
    const card = () => target.querySelector<HTMLElement>('[data-board-task-id="backlog-1"]')!;
    findButton(card(), "Edit task").click();
    await settle();
    const editor = target.querySelector<HTMLElement>("dialog[open]")!;
    inputText(findField<HTMLInputElement>(editor, "Title", "input"), "Revised intake");
    overrideInvoke("report_project_snapshot", vi.fn().mockRejectedValueOnce(new Error())
      .mockResolvedValue(scenario.report));
    findButton(editor, "Save changes").click();
    await settle();
    expect(document.activeElement?.id).toBe("setup-retry");
    expect(card().textContent).toContain("Revised intake");
    expect(card().querySelector<HTMLButtonElement>(".drag-handle")!.disabled).toBe(true);
    expect(findButton(card(), "Move to Todo").disabled).toBe(true);
    expect(findButton(card(), "Edit task").disabled).toBe(true);
    target.querySelector<HTMLButtonElement>("#setup-retry")!.click();
    await settle();
    expect(scenario.updateRequests).toHaveLength(1);
    expect(draft.value).toBe("Separate draft");
    findButton(card(), "Move to Todo").click();
    await settle();
    expect(scenario.tasks.find(({ id }) => id === "backlog-1")).toMatchObject({
      title: "Revised intake", status: "todo",
    });
  });

  it("counts matching tasks apart from their parents and reveals unfinished work across filters", async () => {
    const parent = makeTask({ id: "p", title: "Container", status: "done" });
    const child = makeTask({ id: "c", title: "Plant", parent_id: "p", status: "todo" });
    const { target } = await renderWithScenario({ tasks: [parent, child], searchResults: [child] });
    overrideInvoke("milestone_list", () => [{
      id: "gate", project_id: child.project_id, title: "Review", due_date: null, status: "pending",
    }]);
    findButton(target, "Refresh").click();
    await settle();
    const board = target.querySelector<HTMLElement>("#task-board")!;
    findButton(board, "List").click();
    const query = findField<HTMLInputElement>(board, "Search tasks", "input");
    inputText(query, "Plant");
    await settle();
    findButton(board, "Search").click();
    await settle();
    expect(board.querySelectorAll(".task-tree-row")).toHaveLength(2);
    expect(board.textContent).toContain("Parent shown for context");
    const counts = board.querySelector(".filter-summary")!;
    expect(counts.textContent).toMatch(/Matching tasks\s*1 \/ 2/);
    const status = findField<HTMLSelectElement>(board, "Status filter", "select");
    status.value = "done";
    status.dispatchEvent(new Event("change", { bubbles: true }));
    await settle();
    expect(counts.textContent).toMatch(/Matching tasks\s*0 \/ 2/);
    const progress = target.querySelector<HTMLElement>('[aria-label="Project progress"]')!;
    const meters = Array.from(progress.querySelectorAll("progress"));
    expect(meters.map(({ value, max }) => [value, max])).toEqual([[1, 2], [0, 1]]);
    expect(progress.textContent).toContain("50%");
    findButton(progress, "Unfinished tasks · 1").click();
    await settle();
    expect(status.value).toBe("unfinished");
    expect(query.value).toBe("");
    expect(board.querySelectorAll(".task-tree-row")).toHaveLength(2);
    expect(counts.textContent).toMatch(/Matching tasks\s*1 \/ 2/);
    await switchLanguage(target, "ar");
    expect(counts.textContent).toMatch(/١ \/ ٢/);
    expect(progress.textContent).toContain("٥٠");
    counts.querySelector("button")!.click();
    await settle();
    expect(document.activeElement).toBe(status);
    expect(status.value).toBe("all");
  });

  it("ignores late searches after reset and keeps failed queries available to retry", async () => {
    const { target, scenario } = await renderWithScenario();
    const board = target.querySelector<HTMLElement>("#task-board")!;
    const field = findField<HTMLInputElement>(board, "Search tasks", "input");
    let finish!: (ids: string[]) => void;
    const search = vi.fn().mockImplementationOnce(() => new Promise<string[]>((resolve) => {
      finish = resolve;
    })).mockRejectedValueOnce(new Error()).mockResolvedValueOnce(["todo-1"]);
    overrideInvoke("task_search_ids", search);
    inputText(field, "  signoff ");
    await settle();
    findButton(board, "Search").click();
    await settle();
    expect(search).toHaveBeenCalledWith({ projectId: scenario.project.id, query: "signoff" });
    findButton(board, "Reset all").click();
    finish([]);
    await settle();
    expect(board.querySelectorAll(".kanban-card")).toHaveLength(scenario.tasks.length);
    expect(board.textContent).not.toContain("Search matches");
    inputText(field, "signoff");
    await settle();
    findButton(board, "Search").click();
    await settle();
    expect(board.querySelector('[role="alert"]')?.textContent).toContain("Search failed");
    expect(field.value).toBe("signoff");
    findButton(board, "Search").click();
    await settle();
    expect(board.querySelectorAll(".kanban-card")).toHaveLength(1);
    expect(board.querySelector('[role="alert"]')).toBeNull();
    inputText(field, "");
    await settle();
    expect(board.querySelectorAll(".kanban-card")).toHaveLength(scenario.tasks.length);
  });

  it("keeps a timer note with its owner on a project switch and resets project filters", async () => {
    const { target, scenario } = await renderWithScenario();
    const other = { ...scenario.project, id: "other", name: "Annex" };
    const task = scenario.tasks[0];
    overrideInvoke("project_list", () => [scenario.project, other]);
    overrideInvoke("time_timer_state", () => ({
      task_id: task.id, task_title: task.title, project_id: task.project_id, member_id: null,
      state: "paused", accumulated_ms: 65000, paused_at: 65001, running_since: null, started_at: 1,
    }));
    findButton(target, "Refresh").click();
    await settle();
    const timer = target.querySelector<HTMLElement>("[data-active-timer]")!;
    inputText(timer.querySelector("input")!, "Inspect the gate");
    const status = findField<HTMLSelectElement>(target, "Status filter", "select");
    status.value = "done";
    status.dispatchEvent(new Event("change", { bubbles: true }));
    await settle();
    findButton(target.querySelector(".project-tabs")!, other.name).click();
    await settle();
    expect(target.querySelector(".project-tabs .selected")?.textContent).toContain(other.name);
    expect(status.value).toBe("all");
    expect(timer.textContent).toContain(scenario.project.name);
    expect(timer.textContent).toContain("00:01:05");
    expect(timer.querySelector("input")!.value).toBe("Inspect the gate");
    const stop = vi.fn().mockResolvedValue({
      id: "entry", task_id: task.id, task_title: task.title, member_id: null, member_name: null,
      started_at: 1, ended_at: 67001, duration_ms: 65000, description: "Inspect the gate",
    });
    overrideInvoke("time_stop", stop);
    const report = vi.fn();
    overrideInvoke("report_project_snapshot", report);
    findButton(timer, "Stop").click();
    await settle();
    expect(stop).toHaveBeenCalledWith({ request: { description: "Inspect the gate" } });
    expect(report).not.toHaveBeenCalled();
    expect(target.textContent).not.toContain("Inspect the gate");
    expect(target.querySelector("[data-timer-receipt]")?.textContent).toContain(scenario.project.name);
  });

  it("retains refreshed report data after switching language during a timer stop", async () => {
    const { target, scenario } = await renderWithScenario();
    const task = scenario.tasks[0];
    overrideInvoke("time_timer_state", () => ({
      task_id: task.id, task_title: task.title, project_id: task.project_id, member_id: null,
      state: "paused", accumulated_ms: 60000, paused_at: 60001, running_since: null, started_at: 1,
    }));
    findButton(target, "Refresh").click();
    await settle();
    overrideInvoke("time_stop", () => ({
      id: "entry", task_id: task.id, task_title: task.title, member_id: null, member_name: null,
      started_at: 1, ended_at: 60001, duration_ms: 60000, description: null,
    }));
    let finish!: (report: ProjectReportSnapshot) => void;
    overrideInvoke("report_project_snapshot", (payload) =>
      payload?.previewLocale === "en"
        ? new Promise<ProjectReportSnapshot>((resolve) => { finish = resolve; })
        : { ...scenario.report, whatsapp_share_text: "Après" });
    findButton(target, "Stop").click();
    await settle();
    await switchLanguage(target, "fr");
    finish({ ...scenario.report, whatsapp_share_text: "After stop" });
    await settle();
    expect(findField<HTMLTextAreaElement>(target, "WhatsApp", "textarea").value).toBe("Après");
    await switchLanguage(target, "en");
    expect(findField<HTMLTextAreaElement>(target, "WhatsApp", "textarea").value).toBe("After stop");
  });

  it("retries a saved import by reading only and protects drafts before opening its project", async () => {
    const { target, scenario } = await renderWithScenario();
    const imported = { ...scenario.project, id: "second", name: "School garden" };
    const apply = vi.fn().mockResolvedValue({
      ...importResult, project_id: imported.id, project_name: imported.name,
    });
    overrideInvoke("import_project_bundle", apply);
    overrideInvoke("project_list", vi.fn().mockRejectedValueOnce(new Error())
      .mockResolvedValue([scenario.project, imported]));
    inputText(findField<HTMLInputElement>(target, "import path", "input"), "sample.900proj");
    const submit = findButton(target, "Import project bundle");
    submit.click();
    await settle();
    expect(submit.disabled).toBe(true);
    expect(submit.closest("article")!.textContent).toContain("Project imported.");
    expect(target.querySelector("#open-imported-project")).toBeNull();
    findButton(target, "Refresh workspace").click();
    await settle();
    expect(apply).toHaveBeenCalledTimes(1);
    const open = findButton(target, "Open imported project");
    expect(document.activeElement).toBe(open);
    const title = target.querySelector<HTMLInputElement>("#task-title")!;
    inputText(title, "Current work");
    open.click();
    await settle();
    findButton(target, DRAFT_SAFETY_COPY.en.cancel).click();
    await settle();
    expect(title.value).toBe("Current work");
    open.click();
    await settle();
    findButton(target, DRAFT_SAFETY_COPY.en.discard).click();
    await settle();
    expect(target.querySelector(".project-tabs .selected")?.textContent).toContain(imported.name);
    expect(target.querySelector("#open-imported-project")).toBeNull();
    expect(document.activeElement?.id).toBe("project-roster");
    expect(apply).toHaveBeenCalledTimes(1);
  });

  it("allows stopping a paused project timer before completion without selecting a task", async () => {
    const task = makeTask({ id: "survey", title: "Survey", status: "done" });
    const { target } = await renderWithScenario({ tasks: [task] });
    let stopped = false;
    overrideInvoke("time_timer_state", () => stopped ? null : {
      task_id: task.id, task_title: task.title, state: "paused", accumulated_ms: 1000,
      started_at: 1, paused_at: 1001, running_since: null, project_id: task.project_id, member_id: null,
    });
    overrideInvoke("time_stop", () => {
      stopped = true;
      return {
        id: "entry", task_id: task.id, task_title: task.title, member_id: null, member_name: null,
        started_at: 1, ended_at: 3001, duration_ms: 1000, description: null,
      };
    });
    findButton(target, "Refresh").click();
    await settle();
    expect(findButton(target, "Complete project").disabled).toBe(true);
    expect(target.textContent).toContain(COMPLETION.timerBlock[0]);
    overrideInvoke("report_project_snapshot", vi.fn().mockRejectedValue(new Error()));
    findButton(target, "Stop").click();
    await settle();
    expect(stopped).toBe(true);
    const receipt = target.querySelector("[data-timer-receipt]")!;
    expect(receipt.textContent).toContain("Time entry saved");
    expect(receipt.textContent).toContain("Refresh the project");
    expect(receipt.textContent).toContain("00:00:01");
    expect(target.querySelector("[data-active-timer]")).toBeNull();
    expect(findButton(target, "Complete project").disabled).toBe(false);
  });

  it("preserves drafts and committed status when a completion read needs a retry", async () => {
    const task = makeTask({ id: "visit", title: "Visit", status: "done" });
    const { target, scenario } = await renderWithScenario({ tasks: [task] });
    inputText(target.querySelector<HTMLInputElement>("#task-title")!, "Return visit");
    const transition = vi.fn((payload?: Record<string, unknown>) => {
      const updated = { ...scenario.project, status: payload?.completed ? "completed" : "active" };
      scenario.project = updated;
      return updated;
    });
    overrideInvoke("project_set_completed", transition);
    const confirm = async (label: string) => {
      findButton(target, label).click();
      await settle();
      const dialog = target.querySelector<HTMLElement>("dialog[open]")!;
      expect(document.activeElement).toBe(findButton(dialog, "Cancel"));
      findButton(dialog, label).click();
      await settle();
    };
    overrideInvoke("project_list", vi.fn().mockRejectedValueOnce(new Error())
      .mockImplementation(() => [scenario.project]));
    await confirm("Complete project");
    expect(target.querySelector("#task-title, [data-edit-task]")).toBeNull();
    expect(findButton(target, "Reopen project").disabled).toBe(true);
    target.querySelector<HTMLButtonElement>("#setup-retry")!.click();
    await settle();
    expect(transition).toHaveBeenCalledExactlyOnceWith({ projectId: task.project_id, completed: true });
    await confirm("Reopen project");
    expect(target.querySelector<HTMLInputElement>("#task-title")!.value).toBe("Return visit");
    expect(transition).toHaveBeenLastCalledWith({ projectId: task.project_id, completed: false });
    expect(scenario.updateRequests).toEqual([]);
  });

  it("keeps the completion controls and the task editor localized after live switches", async () => {
    const { target } = await renderWithScenario();
    for (const { value: locale } of LOCALE_OPTIONS) {
      await switchLanguage(target, locale);
      const copy = bindCatalog(COMPLETION, locale);
      expect(findButton(target, copy("completeProject")).disabled).toBe(true);
      expect(target.textContent).toContain(copy("tasksRemaining"));
      findButton(target, copy("editTask")).click();
      await settle();
      const editor = target.querySelector<HTMLDialogElement>("dialog[open]")!;
      expect(editor.lang).toBe(locale);
      expect(editor.dir).toBe(locale === "ar" ? "rtl" : "ltr");
      expect(findButton(editor, copy("saveTask")).disabled).toBe(false);
      findButton(editor, copy("cancel")).click();
      await settle();
    }
  });

  it("opens optional fields and focuses the invalid estimate or budget without writing", async () => {
    const { target } = await renderWithScenario();
    const project = vi.fn();
    const task = vi.fn();
    overrideInvoke("task_create", task);
    overrideInvoke("project_create", project);
    for (const [main, optional, action] of [
      ["project-name", "project-budget", "Add project"],
      ["task-title", "task-estimate", "Add task"],
    ]) {
      const field = target.querySelector<HTMLInputElement>("#" + optional)!;
      inputText(target.querySelector<HTMLInputElement>("#" + main)!, "School garden");
      inputText(field, "abc");
      findButton(target, action).click();
      await settle();
      expect(field.closest("details")?.open).toBe(true);
      expect(document.activeElement).toBe(field);
      expect(field.getAttribute("aria-describedby")).toBe(optional + "-error");
      expect(target.querySelector("#" + optional + "-error")?.textContent).toBeTruthy();
    }
    expect(project).not.toHaveBeenCalled();
    expect(task).not.toHaveBeenCalled();
  });

  it("waits for the localized native picker to finish before accepting another request", async () => {
    const { target } = await renderWithScenario({ workspaceOpen: false });
    const panel = target.querySelectorAll<HTMLElement>(".sidebar .panel")[1];
    const path = panel.querySelector<HTMLInputElement>(".path-picker input")!;
    const browse = panel.querySelector<HTMLButtonElement>(".path-picker button")!;
    inputText(path, "مشروع-नमस्ते.sqlite");
    let cancel!: () => void;
    mocks.dialogOpen.mockImplementationOnce(() => new Promise<null>((resolve) => {
      cancel = () => resolve(null);
    }));
    await switchLanguage(target, "ar");
    browse.click();
    browse.click();
    await settle();
    expect(browse.disabled).toBe(true);
    expect(browse.getAttribute("aria-busy")).toBe("true");
    expect(mocks.dialogOpen).toHaveBeenCalledTimes(1);
    expect(mocks.dialogOpen).toHaveBeenCalledWith(
      expect.objectContaining({ title: translate("ar", "dialog.workspaceOpen") }),
    );
    cancel();
    await settle();
    expect(browse.disabled).toBe(false);
    expect(browse.getAttribute("aria-busy")).toBe("false");
    expect(path.value).toBe("مشروع-नमस्ते.sqlite");
    expect(target.querySelector(".sidebar [role=alert]")).toBeNull();
  });

  it("distinguishes existing encryption from creating a new encrypted workspace in each language", async () => {
    const { target } = await renderWithScenario({ workspaceOpen: false });
    const [create, open] = target.querySelectorAll<HTMLElement>(".sidebar .panel");
    const existing = open.querySelector<HTMLInputElement>("input[type=checkbox]")!;
    existing.click();
    await settle();
    for (const { value: locale } of LOCALE_OPTIONS) {
      await switchLanguage(target, locale);
      const encrypt = translate(locale, "workspace.encrypt");
      const encrypted = translate(locale, "workspace.isEncrypted");
      expect(encrypt).not.toBe(encrypted);
      expect(create.querySelector(".checkbox")?.textContent?.trim()).toBe(encrypt);
      expect(open.querySelector(".checkbox")?.textContent?.trim()).toBe(encrypted);
      expect(existing.checked).toBe(true);
      expect(open.textContent).toContain(translate(locale, "workspace.encryptionScope"));
      expect(open.textContent).toContain("v0.1.1");
      const warning = open.querySelector('[role="note"]')?.textContent;
      expect(warning).toBe(translate(locale, "workspace.upgradeWarning"));
      expect(warning).toContain(".attachments");
      expect(warning).toContain("v0.1.2");
    }
  });

  it("updates saved and live language across components without replacing dirty fields", async () => {
    const { scenario, target } = await renderWithScenario({ locale: "fr", budgetAmount: 12345 });
    expect(target.textContent).toContain(translate("fr", "workspace.create"));
    const budget = findField<HTMLInputElement>(target, bindCatalog(PLANNING, "fr")("totalBudget"), "input");
    expect(budget.value).toBe("123,45");
    inputText(budget, "12,34");
    for (const locale of ["ar", "es", "hi", "sw", "en"] as const) {
      await switchLanguage(target, locale);
      for (const key of ["overview.projects", "settings.language", "updater.title", "sidebar.lede"] as const) {
        expect(target.textContent).toContain(translate(locale, key));
      }
      expect(budget.isConnected).toBe(true);
    }
    expect(budget.value).toBe("12.34");
    const save = vi.fn(() => scenario.project);
    overrideInvoke("project_update", save);
    findButton(target, "Save project budget").click();
    await settle();
    expect(save).toHaveBeenCalledWith({
      request: expect.objectContaining({ budget_amount: 1234, budget_currency: "KES" }),
    });
  });

  it("translates an open validation alert and all panels while preserving edits", async () => {
    const { target, scenario } = await renderWithScenario();
    const calendar = findField<HTMLInputElement>(target, "Calendar name", "input");
    const name = findField<HTMLInputElement>(target, "Project name", "input");
    findButton(target, "Add project").click();
    await settle();
    const draft = "Plan $& {name} · خطة";
    const description = findField<HTMLTextAreaElement>(name.closest("article")!, "Description", "textarea");
    inputText(description, draft);
    expect(document.activeElement).toBe(name);

    for (const { value: locale } of LOCALE_OPTIONS) {
      await switchLanguage(target, locale);
      expect(target.querySelector(".danger [role=alert]")?.textContent?.trim())
        .toBe(validation(locale, "projectNameRequired"));
      const create = bindCatalog(PROJECTS, locale);
      expect(findField(target, create("projectName"), "input")).toBe(name);
      expect(description.value).toBe(draft);
      expect(name.getAttribute("aria-invalid")).toBe("true");
      expect(calendar.value).toBe(bindCatalog(SHARED, locale)("workWeek"));
      expect(target.textContent).toContain(bindCatalog(TASKS, locale)("list"));
      expect(target.textContent).toContain(bindCatalog(PLANNING, locale)("calendarName"));
      expect(target.textContent).toContain(bindCatalog(REPORTS, locale)("title"));
      expect(target.textContent).toContain(scenario.project.name);
    }

    inputText(name, draft);
    inputText(calendar, "");
    await switchLanguage(target, "fr");
    expect(target.querySelector(".project-creator [role=alert]")).toBeNull();
    expect(name.hasAttribute("aria-invalid")).toBe(false);
    expect(calendar.value).toBe("");
    expect(scenario.appSettings[0].value).toBe("en");
    const create = vi.fn(() => scenario.project);
    overrideInvoke("project_create", create);
    findButton(target, bindCatalog(PROJECTS, "fr")("addProject")).click();
    await settle();
    findButton(target, DRAFT_SAFETY_COPY.fr.discard).click();
    await settle();
    expect(create).toHaveBeenCalledWith({
      previewLocale: "fr", request: expect.objectContaining({ name: draft }),
    });
  });

  it("relocalizes a single rejected PIN without retrying unlock or exposing the code", async () => {
    const { target } = await renderWithScenario({ locked: true });
    const failure = { message: "pin_incorrect" };
    const unlock = vi.fn().mockRejectedValue(failure);
    overrideInvoke("app_lock_unlock", unlock);
    const input = target.querySelector<HTMLInputElement>(".lock-panel input")!;
    inputText(input, "0000");
    findButton(target, translate("en", "lock.unlock")).click();
    await settle();
    for (const { value: locale } of LOCALE_OPTIONS) {
      await switchLanguage(target, locale);
      expect(target.querySelector(".danger [role=alert]")?.textContent?.trim())
        .toBe(displayError(failure, locale));
      expect(input.value).toBe("");
      expect(target.textContent).not.toContain(failure.message);
    }
    expect(unlock).toHaveBeenCalledTimes(1);
  });

  it("allows a language choice before unlock and then reads the saved workspace language", async () => {
    const { scenario, target } = await renderWithScenario({ locked: true, locale: "hi" });
    await switchLanguage(target, "ar");
    expect(target.textContent).toContain(translate("ar", "lock.title"));
    expect(mocks.invoke.mock.calls.some(([name]) => name === "settings_list")).toBe(false);
    overrideInvoke("app_lock_unlock", () => {
      scenario.locked = false;
      return { enabled: true, locked: false };
    });
    inputText(target.querySelector(".lock-panel input")!, "1234");
    findButton(target, translate("ar", "lock.unlock")).click();
    await settle();
    expect(document.documentElement.lang).toBe("hi");
    expect(target.textContent).toContain(translate("hi", "workspace.create"));
  });

  it("retains minor units for an edited total and pending entries when changing currency", async () => {
    const { scenario, target } = await renderWithScenario({ budgetAmount: 12345 });
    const budget = findField<HTMLInputElement>(target, "Total budget", "input");
    const panel = budget.closest("article")!;
    const currency = findField<HTMLInputElement>(panel, "Currency", "input");
    const category = findField<HTMLInputElement>(panel, "Category amount", "input");
    const save = findButton(panel, "Save project budget");
    const update = vi.fn((payload?: Record<string, unknown>) => {
      Object.assign(scenario.project, payload?.request);
      return scenario.project;
    });
    overrideInvoke("project_update", update);
    const add = vi.fn();
    overrideInvoke("project_budget_category_create", add);

    inputText(budget, "12.34");
    inputText(category, "100");
    inputText(currency, "JPY");
    await settle();
    expect(budget.value).toBe("1234");
    expect(save.disabled).toBe(true);
    panel.querySelector<HTMLInputElement>("input[type=checkbox]")!.click();
    await settle();
    save.click();
    await settle();
    expect(update).toHaveBeenCalledWith({
      request: expect.objectContaining({ budget_amount: 1234, budget_currency: "JPY" }),
    });
    expect(category.value).toBe("10000");
    inputText(findField<HTMLInputElement>(panel, "Category name", "input"), "Materials");
    findButton(panel, "Add category").click();
    await settle();
    expect(add).toHaveBeenCalledWith({
      request: expect.objectContaining({ amount_minor: 10000 }),
    });
  });

  it("keeps invalid money drafts invalid across switches and retranslates validation", async () => {
    const { target } = await renderWithScenario({ budgetAmount: 12345 });
    const field = findField<HTMLInputElement>(target, "Total budget", "input");
    const save = findButton(target, "Save project budget");
    const update = vi.fn();
    overrideInvoke("project_update", update);
    inputText(field, "10,25");
    save.click();
    await settle();
    expect(target.querySelector(".danger p")?.textContent).toContain("Enter a valid");
    await switchLanguage(target, "fr");
    expect(field.value).toBe("10,25");
    expect(target.querySelector(".danger p")?.textContent).toContain("Saisissez");
    save.click();
    await settle();
    expect(update).not.toHaveBeenCalled();
  });

  it("relocalizes accessible import handoff text and saves the chosen language explicitly", async () => {
    const { target, scenario } = await renderWithScenario();
    overrideInvoke("import_project_bundle", () => importResult);
    inputText(findField<HTMLInputElement>(target, "import path", "input"), "review.900proj");
    findButton(target, "Import project bundle").click();
    await settle();
    const calendar = findField<HTMLInputElement>(target, "Calendar name", "input");
    inputText(calendar, "Edited calendar");
    const label = "transfer.handoffSummaryLabel";
    const copy = target.querySelector<HTMLTextAreaElement>(`textarea[aria-label="${translate("en", label)}"]`)!;
    expect(copy.value).toContain("Imported project");
    await switchLanguage(target, "ar");
    expect(copy.getAttribute("aria-label")).toBe(translate("ar", label));
    expect(copy.value).toContain(translate("ar", "transfer.project"));
    expect(copy.value).toContain("١");
    expect(scenario.appSettings[0].value).toBe("en");
    overrideInvoke("settings_upsert", (payload) => {
      const setting = payload!.request as AppSettingEntry;
      scenario.appSettings[0] = setting;
      return setting;
    });
    findButton(target.querySelector("#interface-language")!.closest("article")!, translate("ar", "common.save")).click();
    await settle();
    expect(scenario.appSettings[0]).toEqual({ key: "locale", value: "ar" });
    expect(calendar.value).toBe("Edited calendar");
    expect(copy.value).toContain(translate("ar", "transfer.project"));
  });

  it("translates the spoken conflict count and the visible comparison in place", async () => {
    const { target } = await renderWithScenario();
    const diff = { field: "working_weekdays", label: "Working days", local_value: "Mon, Tue", incoming_value: "Thu, Fri" };
    overrideInvoke("import_project_bundle", () => ({
      ...importResult,
      conflicts: [{
        entity_type: "project_work_calendars", entity_id: "calendar-1", reason: "edit_vs_edit",
        local_version: 2, incoming_version: 3, local_operation: "update", incoming_operation: "update",
        local_change_id: "change-1", incoming_change_id: "change-2", project_id: importResult.project_id,
        display_name: "Plan 123", related_task_id: null, field_diffs: [diff],
      }],
    } satisfies ImportProjectBundleResult));
    inputText(findField<HTMLInputElement>(target, "import path", "input"), "review.900proj");
    findButton(target, "Import project bundle").click();
    await settle();
    expect(target.querySelector("#open-imported-project")).toBeNull();
    expect(target.textContent).not.toContain("Project imported.");
    const details = target.querySelector<HTMLDetailsElement>(".conflict-details")!;
    details.open = true;
    const filter = target.querySelector<HTMLSelectElement>("#import-review-focus-entity")!;
    filter.value = "project_work_calendars";
    filter.dispatchEvent(new Event("change", { bubbles: true }));
    await settle();
    for (const { value: locale } of LOCALE_OPTIONS) {
      await switchLanguage(target, locale);
      expect(details.open).toBe(true);
      expect(target.textContent).toContain("Plan 123");
      const announcement = target.querySelector(".visually-hidden[aria-live=polite]")?.textContent;
      expect(announcement).toContain(visibleConflictCount(locale, 1));
      expect(announcement).toContain(translate(locale, "transfer.focusFiltersActive"));
      expect(findButton(target, translate(locale, "transfer.resetFocusFilters")).disabled).toBe(false);
      expect(details.querySelector(".conflict-diff-field")?.textContent?.trim())
        .toBe(translateImportConflictFieldLabel(locale, diff.field, diff.label));
      expect(details.querySelector(".conflict-diff-side p")?.textContent?.trim())
        .toBe(formatWorkingWeekdayLabels([0, 1], locale));
      if (locale === "ar") {
        expect(details.textContent).not.toContain("Working days");
        expect(details.textContent).not.toContain("Mon");
      }
    }
    expect(diff.local_value).toBe("Mon, Tue");
  });

  it("previews the current language without persisting it and ignores late report responses", async () => {
    const { scenario, target } = await renderWithScenario();
    let finish!: (value: ProjectReportSnapshot) => void;
    overrideInvoke("report_project_snapshot", (payload) =>
      payload?.previewLocale === "fr"
        ? new Promise<ProjectReportSnapshot>((resolve) => { finish = resolve; })
        : { ...scenario.report, whatsapp_share_text: "١٢٣٫٤٥ USD" },
    );
    await switchLanguage(target, "fr");
    await switchLanguage(target, "ar");
    finish({ ...scenario.report, whatsapp_share_text: "123,45 USD" });
    await settle();
    const preview = findField<HTMLTextAreaElement>(target, "WhatsApp", "textarea");
    expect(preview.value).toBe("١٢٣٫٤٥ USD");
    expect(preview.dir).toBe("rtl");
    expect(target.textContent).toContain(translate("ar", "exports.pdfNote"));
    expect(target.textContent).toContain(translate("ar", "exports.reportNote"));
    expect(scenario.appSettings[0].value).toBe("en");
  });

  it("sends exact integers from new project, donor and expense forms", async () => {
    const { scenario, target } = await renderWithScenario({ budgetAmount: 12345 });
    const create = vi.fn(() => scenario.project);
    overrideInvoke("project_create", create);
    inputText(findField<HTMLInputElement>(target, "Project name", "input"), "Materials");
    inputText(findField<HTMLInputElement>(target, "Currency", "input"), "KWD");
    inputText(findField<HTMLInputElement>(target, "Budget amount", "input"), "१२.३४५");
    scenario.budget.categories = [{
      id: "supplies", project_id: scenario.project.id, name: "Supplies",
      amount_minor: 12345, notes: null, sort_order: 0, allocated_minor: 0,
      remaining_minor: 12345, actual_minor: 0, variance_minor: 12345,
      expense_count: 0, created_at: 1, updated_at: 1,
    }];
    findButton(target, "Add project").click();
    await settle();
    expect(create).toHaveBeenCalledWith({
      previewLocale: "en",
      request: expect.objectContaining({ budget_amount: 12345, budget_currency: "KWD" }),
    });

    await switchLanguage(target, "ar");
    const ar = bindCatalog(PLANNING, "ar");
    const donor = vi.fn();
    const expense = vi.fn();
    overrideInvoke("project_budget_allocation_create", donor);
    overrideInvoke("project_budget_expense_create", expense);
    inputText(findField<HTMLInputElement>(target, ar("donor"), "input"), "Fund");
    inputText(findField<HTMLInputElement>(target, ar("donorAmount"), "input"), "١٬٢٣٤٫٥٦");
    findButton(target, ar("addDonorAllocation")).click();
    await settle();
    expect(donor).toHaveBeenCalledWith({
      request: expect.objectContaining({ amount_minor: 123456 }),
    });
    inputText(findField<HTMLInputElement>(target, ar("expenseDescription"), "input"), "Supplies");
    inputText(findField<HTMLInputElement>(target, ar("expenseAmount"), "input"), "٠٫٠٥");
    findButton(target, ar("addExpenseEntry")).click();
    await settle();
    expect(expense).toHaveBeenCalledWith({
      request: expect.objectContaining({ amount_minor: 5 }),
    });
  });

  it("only sends an empty project budget when the field is empty", async () => {
    const { scenario, target } = await renderWithScenario({ budgetAmount: 125 });
    const updateBudget = vi.fn(() => scenario.project);
    overrideInvoke("project_update", updateBudget);
    const budget = findField<HTMLInputElement>(target, "Total budget", "input");
    const save = findButton(target, "Save project budget");
    expect(budget.value).toBe("1.25");

    inputText(budget, "invalid");
    save.click();
    await settle();
    expect(updateBudget).not.toHaveBeenCalled();
    expect(target.querySelector(".danger")?.textContent).toContain("KES");
    expect(budget.value).toBe("invalid");

    inputText(budget, " ");
    save.click();
    await settle();
    expect(updateBudget).not.toHaveBeenCalled();

    inputText(budget, "٠");
    save.click();
    await settle();
    expect(updateBudget).toHaveBeenLastCalledWith({
      request: expect.objectContaining({ budget_amount: 0, budget_currency: "KES" }),
    });

    inputText(budget, "");
    save.click();
    await settle();
    expect(updateBudget).toHaveBeenLastCalledWith({
      request: expect.objectContaining({ budget_amount: null, budget_currency: null }),
    });
  });

  it("clears passphrases on submission and clears import review when reopening", async () => {
    const { scenario, target } = await renderWithScenario();
    const open = vi.fn()
      .mockRejectedValueOnce(new Error("Wrong passphrase"))
      .mockResolvedValue(scenario.workspaceStatus);
    overrideInvoke("workspace_open", open);
    overrideInvoke("import_project_bundle", () => importResult);

    const bundlePath = findField<HTMLInputElement>(target, "import path", "input");
    inputText(bundlePath, "/tmp/review.900proj");
    findButton(target, "Import project bundle").click();
    await settle();
    expect(target.textContent).toContain("Imported project");

    const [createPanel, openPanel] = target.querySelectorAll<HTMLElement>(".sidebar .panel");
    inputText(findField<HTMLInputElement>(openPanel, "SQLite path", "input"),
      scenario.workspaceStatus.workspace_path!);
    findField<HTMLInputElement>(createPanel, "Encrypt with SQLCipher", "input").click();
    findField<HTMLInputElement>(openPanel, "This workspace is encrypted", "input").click();
    await settle();
    expect(openPanel.textContent).toContain("Before opening an older encrypted workspace");
    expect(openPanel.textContent).toContain(".attachments");
    expect(openPanel.textContent).toContain("v0.1.2 or later");

    const createPassphrase = findField<HTMLInputElement>(createPanel, "Passphrase", "input");
    const openPassphrase = findField<HTMLInputElement>(openPanel, "Passphrase", "input");
    const openWorkspace = findButton(openPanel, "Open");
    inputText(createPassphrase, "unused");
    inputText(openPassphrase, "wrong");
    openWorkspace.click();
    await settle();
    expect(createPassphrase.value).toBe("");
    expect(openPassphrase.value).toBe("");
    expect(target.textContent).toContain("Imported project");

    inputText(openPassphrase, "correct");
    openWorkspace.click();
    await settle();
    expect(open).toHaveBeenLastCalledWith({
      request: expect.objectContaining({ passphrase: "correct" }),
    });
    expect(openPassphrase.value).toBe("");
    expect(findField<HTMLInputElement>(target, "import path", "input").value).toBe("");
    expect(target.textContent).not.toContain("Imported project");
    expect(target.querySelector('[aria-label="Read-only handoff summary"]')).toBeNull();
  });

  it("uses a different name for the next backup while verifying the completed one", async () => {
    const { target } = await renderWithScenario();
    const path = findField<HTMLInputElement>(target, "Workspace backup path", "input");
    const first = path.value;
    const backup = vi.fn().mockResolvedValue({ bytes_written: 8192, recorded_at: 10 });
    overrideInvoke("workspace_backup", backup);
    findButton(target, "Back up workspace").click();
    await settle();
    const second = path.value;
    expect(first).toMatch(/\.backup-.*\.sqlite$/);
    expect(second).not.toBe(first);
    expect(backup).toHaveBeenCalledWith({ request: { output_path: first } });
    expect(path.closest("article")!.querySelector('.panel-note[role="status"]')?.textContent).toContain(first);
    findButton(target, "Check this backup").click();
    await settle();
    expect(findField<HTMLInputElement>(target, "Backup database", "input").value).toBe(first);
  });

  it("suggests distinct export names even when case or punctuation normalizes away", async () => {
    const { target, scenario } = await renderWithScenario();
    const others = [
      scenario.project.name.toUpperCase(),
      "Community / rollout",
      "مدرسة جديدة",
      "مدرسة، جديدة",
    ].map((name, index) => ({ ...scenario.project, id: `project-${index + 2}`, name }));
    overrideInvoke("project_list", () => [scenario.project, ...others]);
    const tabs = target.querySelector<HTMLElement>(".project-tabs")!;
    findButton(tabs.closest("article")!, "Refresh").click();
    await settle();
    const destinations = () =>
      ["PDF pack path", "Report CSV path", translate("en", "transfer.bundleExportPath")].map(
        (label) => findField<HTMLInputElement>(target, label, "input").value.toLowerCase(),
      );
    const used = new Set(destinations());
    for (const other of others) {
      findButton(tabs, other.name).click();
      await settle();
      expect(tabs.querySelector(".selected")?.textContent?.trim()).toBe(other.name);
      for (const path of destinations()) {
        expect(path).toBeTruthy();
        expect(used.has(path)).toBe(false);
        used.add(path);
      }
    }
  });

  it.each([
    ["PDF pack path", "Export project PDF pack", "export_project_pdf", ".pdf"],
    ["Report CSV path", "Export report CSV", "report_project_csv_export", ".csv"],
    ["export path", "Export project bundle", "export_project_bundle", ".900proj"],
    ["Support bundle path", "Export support bundle", "export_support_bundle", ".json"],
  ])("rotates only the suggested %s and keeps errors next to that action", async (label, action, command, suffix) => {
    const { target } = await renderWithScenario();
    const input = findField<HTMLInputElement>(target, label, "input");
    const original = input.value;
    const destination = "exports/saved" + suffix;
    const save = vi.fn().mockResolvedValueOnce({ path: destination, bytes_written: 1 })
      .mockRejectedValueOnce({ message: "file_exists" });
    overrideInvoke(command, save);
    const button = findButton(target, action);
    const panel = button.closest("article")!;
    button.click();
    await settle();
    expect(save).toHaveBeenCalledWith({
      request: expect.objectContaining({ output_path: original }),
    });
    const receipt = panel.querySelector('.panel-note[role="status"]')!;
    expect(receipt.textContent).toContain("File saved");
    expect(receipt.textContent).toContain(destination);
    expect(input.value).not.toBe(original);
    expect(input.value.endsWith(suffix)).toBe(true);
    inputText(input, "chosen" + suffix);
    button.click();
    await settle();
    expect(input.value).toBe("chosen" + suffix);
    expect(receipt.textContent?.trim()).toBe("");
    expect(panel.querySelector('[role="alert"]')?.textContent).toContain("Choose a new name");
    await switchLanguage(target, "fr");
    expect(panel.querySelector('[role="alert"]')?.textContent).toContain("nouveau nom");
    expect(save).toHaveBeenCalledTimes(2);
  });

  it("keeps backup reminders local to the workspace and links a saved backup to verification", async () => {
    const { target } = await renderWithScenario();
    const notice = () => target.querySelector(".backup-reminder");
    const select = findField<HTMLSelectElement>(target, "Backup reminders", "select");
    expect(select.value).toBe("7");
    expect(notice()?.textContent).toContain("No backup recorded");
    findButton(target, "Review backup settings").click();
    const path = findField<HTMLInputElement>(target, "Workspace backup path", "input");
    expect(document.activeElement).toBe(path);
    const update = vi.fn();
    overrideInvoke("settings_upsert", update);
    const change = async (interval: string) => {
      select.value = interval;
      select.dispatchEvent(new Event("change", { bubbles: true }));
      await settle();
    };
    await change("0");
    expect(update).toHaveBeenCalledWith({ request: { key: "backup.reminder_days", value: "0" } });
    expect(notice()).toBeNull();
    await change("1");
    expect(notice()).not.toBeNull();
    inputText(path, "example.backup.sqlite");
    const backup = vi.fn()
      .mockRejectedValueOnce(new Error("Cannot write"))
      .mockResolvedValueOnce({ bytes_written: 8192, recorded_at: Date.now() });
    overrideInvoke("workspace_backup", backup);
    findButton(target, "Back up workspace").click();
    await settle();
    expect(notice()).not.toBeNull();
    findButton(target, "Back up workspace").click();
    await settle();
    expect(notice()).toBeNull();
    expect(target.textContent).toContain("Last recorded backup");
    expect(target.textContent).not.toContain("backup.last_success_ms");
    findButton(target, "Check this backup").click();
    await settle();
    const source = findField<HTMLInputElement>(target, "Backup database", "input");
    expect(source.value).toBe("example.backup.sqlite");
    expect(document.activeElement).toBe(source);
    expect(backup).toHaveBeenCalledTimes(2);
  });

  it("keeps the previous reminder frequency on save failure and flags an unrecorded success", async () => {
    const { target } = await renderWithScenario();
    const select = findField<HTMLSelectElement>(target, "Backup reminders", "select");
    overrideInvoke("settings_upsert", () => { throw new Error("Cannot save preference"); });
    select.value = "0";
    select.dispatchEvent(new Event("change", { bubbles: true }));
    await settle();
    expect(select.value).toBe("7");
    overrideInvoke("workspace_backup", () => ({ bytes_written: 4096, recorded_at: null }));
    findButton(target, "Back up workspace").click();
    await settle();
    expect(target.textContent).toContain("Backup complete.");
    expect(target.textContent).toContain("its date could not be recorded");
    expect(target.querySelector(".backup-reminder")).not.toBeNull();
  });

  it("verifies before restoring and leaves the current workspace open until the user chooses the copy", async () => {
    const { target, scenario } = await renderWithScenario();
    const draft = findField<HTMLInputElement>(target, "Project name", "input");
    inputText(draft, "Unsubmitted project");
    const summary = {
      encrypted: true, project_count: 2, task_count: 9, attachment_count: 3,
      attachment_bytes: 4096, fingerprint: "synthetic-snapshot",
    };
    const verify = vi.fn(() => summary);
    const restore = vi.fn(() => summary);
    const open = vi.fn()
      .mockRejectedValueOnce(new Error("private diagnostic"))
      .mockImplementationOnce(() => {
        scenario.workspaceStatus.workspace_path = "restored.sqlite";
        return scenario.workspaceStatus;
      });
    overrideInvoke("workspace_backup_verify", verify);
    overrideInvoke("workspace_backup_restore", restore);
    overrideInvoke("workspace_open", open);
    const click = async (name: string) => {
      findButton(target, name).click();
      await settle();
    };
    await click("Restore a backup");
    mocks.dialogOpen.mockResolvedValueOnce("example.sqlite");
    await click("Browse for backup");
    findField<HTMLInputElement>(target, "Encrypted backup", "input").click();
    await settle();
    const enter = (label: string, value: string) =>
      inputText(findField<HTMLInputElement>(target, label, "input"), value);
    const sample = crypto.randomUUID();
    const pin = crypto.randomUUID().slice(0, 6);
    enter("Backup passphrase", sample);
    enter("Workspace PIN", pin);
    await settle();
    await click("Verify backup");
    const request = {
      backup_path: "example.sqlite", encrypted: true,
      passphrase: sample, pin,
    };
    expect(verify).toHaveBeenCalledWith({ request });
    expect(target.textContent).toContain("Backup verified");
    expect(target.textContent).not.toContain(summary.fingerprint);
    expect(restore).not.toHaveBeenCalled();
    mocks.dialogSave.mockResolvedValueOnce("restored.sqlite");
    await click("Browse for restore location");
    await click("Restore to new location");
    expect(restore).toHaveBeenCalledWith({
      request: { ...request, fingerprint: summary.fingerprint, output_path: "restored.sqlite" },
    });
    expect(open).not.toHaveBeenCalled();
    expect(target.textContent).toContain("Backup restored");
    expect(draft.value).toBe("Unsubmitted project");
    expect(findField<HTMLInputElement>(target, "Restored workspace passphrase", "input").value).toBe("");
    enter("Restored workspace passphrase", "incorrect");
    await settle();
    await click("Open restored workspace");
    await click(DRAFT_SAFETY_COPY.en.cancel);
    expect(open).not.toHaveBeenCalled();
    expect(draft.value).toBe("Unsubmitted project");
    expect(findField<HTMLInputElement>(target, "Restored workspace passphrase", "input").value).toBe("incorrect");
    await click("Open restored workspace");
    await click(DRAFT_SAFETY_COPY.en.discard);
    expect(target.textContent).not.toContain("private diagnostic");
    expect(target.textContent).toContain("could not be opened");
    expect(draft.value).toBe("Unsubmitted project");
    expect(restore).toHaveBeenCalledTimes(1);
    overrideInvoke("app_lock_status", () => ({ enabled: true, locked: true }));
    enter("Restored workspace passphrase", sample);
    await settle();
    await click("Open restored workspace");
    await click(DRAFT_SAFETY_COPY.en.discard);
    expect(open).toHaveBeenLastCalledWith({
      request: { workspace_path: "restored.sqlite", encrypted: true, passphrase: sample },
    });
    expect(target.querySelector(".lock-panel")).not.toBeNull();
    expect(target.querySelector(".recovery")).toBeNull();
    expect(target.querySelector(".backup-reminder")).toBeNull();
    overrideInvoke("app_lock_status", () => ({ enabled: true, locked: false }));
    overrideInvoke("app_lock_unlock", () => ({ enabled: true, locked: false }));
    enter("Workspace PIN", "1234");
    await click("Unlock workspace");
    expect(findField<HTMLInputElement>(target, "Project name", "input").value).toBe("");
  });

  it("requires a fresh check for changed backups and never displays native diagnostics", async () => {
    const { target } = await renderWithScenario({ workspaceOpen: false });
    const verify = vi.fn()
      .mockRejectedValueOnce({ message: "private diagnostic" })
      .mockRejectedValueOnce({ message: "recovery_attachments" })
      .mockResolvedValueOnce({
        encrypted: false, project_count: 0, task_count: 0, attachment_count: 0,
        attachment_bytes: 0, fingerprint: "synthetic-snapshot",
      });
    overrideInvoke("workspace_backup_verify", verify);
    const restore = vi.fn()
      .mockRejectedValueOnce({ message: "recovery_sync" })
      .mockRejectedValueOnce({ message: "recovery_changed" });
    overrideInvoke("workspace_backup_restore", restore);
    const click = async (name: string) => {
      findButton(target, name).click();
      await settle();
    };
    await click("Restore a backup");
    inputText(findField(target, "Backup database", "input"), "backup.sqlite");
    await settle();
    await click("Verify backup");
    expect(target.textContent).not.toContain("private diagnostic");
    expect(target.querySelector(".recovery [role=alert]")?.textContent).toContain("free space");
    await click("Verify backup");
    expect(target.querySelector(".recovery [role=alert]")?.textContent).toContain("matching .attachments");
    await click("Verify backup");
    const path = findField<HTMLInputElement>(target, "New workspace path", "input");
    inputText(path, "backup.sqlite");
    await settle();
    await click("Restore to new location");
    expect(restore).not.toHaveBeenCalled();
    inputText(path, "copy.sqlite");
    await settle();
    await click("Restore to new location");
    expect(target.textContent).toContain("could not confirm");
    expect(target.textContent).not.toContain("Backup restored");
    inputText(path, "another-copy.sqlite");
    await settle();
    await click("Restore to new location");
    expect(target.textContent).toContain("changed since verification");
    expect(target.textContent).not.toContain("Backup verified");
    expect(findButton(target, "Verify backup").disabled).toBe(false);
    await click("Close recovery");
    await click("Restore a backup");
    expect(findField<HTMLInputElement>(target, "Backup database", "input").value).toBe("");
  });

  it("shows only the current backup receipt and clears it on destination changes, failure and lock", async () => {
    const { target } = await renderWithScenario();
    const backup = vi.fn()
      .mockResolvedValueOnce({ path: "returned-name.sqlite", bytes_written: 1234567 })
      .mockRejectedValueOnce(new Error("Backup failed"))
      .mockResolvedValueOnce({ path: "returned-name.sqlite", bytes_written: 42 });
    overrideInvoke("workspace_backup", backup);
    const path = findField<HTMLInputElement>(target, "Workspace backup path", "input");
    inputText(path, "backup.sqlite");
    findButton(target, "Back up workspace").click();
    await settle();
    expect(target.textContent).toContain("1,234,567");
    expect(target.textContent).toContain("This count excludes attachments");
    expect(target.textContent).not.toContain("returned-name.sqlite");
    inputText(path, "other.sqlite");
    await settle();
    expect(target.textContent).not.toContain("1,234,567");
    findButton(target, "Back up workspace").click();
    await settle();
    expect(target.textContent).not.toContain("Backup complete.");
    findButton(target, "Back up workspace").click();
    await settle();
    expect(target.textContent).toContain("Database size in bytes: 42");
    overrideInvoke("app_lock_status", () => ({ enabled: true, locked: false }));
    overrideInvoke("import_project_bundle", () => importResult);
    inputText(findField<HTMLInputElement>(target, "import path", "input"), "review.900proj");
    findButton(target, "Import project bundle").click();
    await settle();
    overrideInvoke("app_lock_lock", () => ({ enabled: true, locked: true }));
    findButton(target, "Lock now").click();
    await settle();
    expect(target.textContent).not.toContain("Database size in bytes: 42");
  });

  it("ignores a backup receipt when the destination changes before completion", async () => {
    const { target } = await renderWithScenario();
    let finish!: (value: { path: string; bytes_written: number }) => void;
    overrideInvoke("workspace_backup", () => new Promise((resolve) => { finish = resolve; }));
    const path = findField<HTMLInputElement>(target, "Workspace backup path", "input");
    inputText(path, "backup.sqlite");
    findButton(target, "Back up workspace").click();
    await settle();
    inputText(path, "other.sqlite");
    finish({ path: "backup.sqlite", bytes_written: 7654321 });
    await settle();
    expect(target.textContent).not.toContain("7,654,321");
    expect(target.textContent).not.toContain("Backup complete.");
  });

  it("clears the import review across locking and unlocking", async () => {
    const { target } = await renderWithScenario();
    const lockStatus = { enabled: true, locked: false };
    overrideInvoke("app_lock_status", () => lockStatus);
    overrideInvoke("app_lock_lock", () => ({ ...lockStatus, locked: true }));
    overrideInvoke("app_lock_unlock", () => ({ ...lockStatus, locked: false }));
    overrideInvoke("import_project_bundle", () => importResult);

    inputText(
      findField<HTMLInputElement>(target, "import path", "input"),
      "/tmp/review.900proj",
    );
    findButton(target, "Import project bundle").click();
    await settle();
    expect(target.textContent).toContain("Imported project");

    lockStatus.locked = true;
    findButton(target, "Lock now").click();
    await settle();
    expect(target.querySelector(".lock-panel")).not.toBeNull();

    lockStatus.locked = false;
    inputText(findField<HTMLInputElement>(target, "Workspace PIN", "input"), "1234");
    findButton(target, "Unlock workspace").click();
    await settle();
    expect(target.querySelector(".lock-panel")).toBeNull();
    expect(findField<HTMLInputElement>(target, "import path", "input").value).toBe("");
    expect(target.textContent).not.toContain("Imported project");
  });

  it("ignores an import review result after its source path changes", async () => {
    const { target } = await renderWithScenario();
    let finishImport!: (result: ImportProjectBundleResult) => void;
    overrideInvoke("import_project_bundle", () =>
      new Promise<ImportProjectBundleResult>((resolve) => {
        finishImport = resolve;
      }),
    );
    const bundlePath = findField<HTMLInputElement>(target, "import path", "input");
    inputText(bundlePath, "/tmp/first.900proj");
    findButton(target, "Import project bundle").click();
    inputText(bundlePath, "/tmp/second.900proj");
    finishImport(importResult);
    await settle();

    expect(bundlePath.value).toBe("/tmp/second.900proj");
    expect(target.textContent).not.toContain("Imported project");
    expect(findButton(target, "Import project bundle").disabled).toBe(false);
  });

  it("replays deterministic task patches through the pointer drag lifecycle", async () => {
    const { scenario, target } = await renderWithScenario();
    const sourceCard = target.querySelector<HTMLElement>(
      '[data-board-task-id="backlog-1"]',
    );
    const targetCard = target.querySelector<HTMLElement>(
      '[data-board-task-id="backlog-2"]',
    );

    expect(sourceCard).not.toBeNull();
    expect(targetCard).not.toBeNull();

    const sourceDragHandle =
      sourceCard?.querySelector<HTMLButtonElement>(".drag-handle") ?? null;
    expect(sourceDragHandle).not.toBeNull();

    let dropElement: Element | null = null;
    Object.defineProperty(document, "elementFromPoint", {
      configurable: true,
      value: vi.fn(() => dropElement),
    });
    vi.spyOn(targetCard!, "getBoundingClientRect").mockReturnValue(
      makeRect(100, 40),
    );

    sourceDragHandle!.dispatchEvent(
      new window.PointerEvent("pointerdown", {
        bubbles: true,
        clientX: 12,
        clientY: 12,
      }),
    );
    await settle();

    dropElement = targetCard;
    window.dispatchEvent(
      new window.PointerEvent("pointermove", {
        bubbles: true,
        clientX: 24,
        clientY: 136,
      }),
    );
    await settle();

    expect(targetCard?.classList.contains("drop-after")).toBe(true);

    window.dispatchEvent(
      new window.PointerEvent("pointerup", {
        bubbles: true,
      }),
    );
    await settle();

    expect(scenario.updateRequests).toEqual([
      { id: "backlog-2", status: "backlog", position: 1_000 },
      { id: "backlog-1", status: "backlog", position: 2_000 },
    ]);
  });

  it("clears pointer drag state on pointercancel without persisting a move", async () => {
    const { scenario, target } = await renderWithScenario();
    const sourceCard = target.querySelector<HTMLElement>(
      '[data-board-task-id="backlog-1"]',
    );
    const targetCard = target.querySelector<HTMLElement>(
      '[data-board-task-id="backlog-2"]',
    );
    const sourceDragHandle =
      sourceCard?.querySelector<HTMLButtonElement>(".drag-handle") ?? null;

    expect(sourceDragHandle).not.toBeNull();
    expect(sourceDragHandle?.className).toContain("drag-handle");

    let dropElement: Element | null = null;
    Object.defineProperty(document, "elementFromPoint", {
      configurable: true,
      value: vi.fn(() => dropElement),
    });
    vi.spyOn(targetCard!, "getBoundingClientRect").mockReturnValue(
      makeRect(100, 40),
    );

    sourceDragHandle!.dispatchEvent(
      new window.PointerEvent("pointerdown", {
        bubbles: true,
        clientX: 12,
        clientY: 12,
      }),
    );
    await settle();

    dropElement = targetCard;
    window.dispatchEvent(
      new window.PointerEvent("pointermove", {
        bubbles: true,
        clientX: 24,
        clientY: 136,
      }),
    );
    await settle();

    expect(targetCard?.classList.contains("drop-after")).toBe(true);

    window.dispatchEvent(
      new window.PointerEvent("pointercancel", {
        bubbles: true,
      }),
    );
    await settle();

    expect(targetCard?.classList.contains("drop-after")).toBe(false);
    expect(scenario.updateRequests).toEqual([]);
  });

  it("disables pointer drag when board filters hide part of the persisted order", async () => {
    const { target } = await renderWithScenario();
    const statusFilter = findField<HTMLSelectElement>(
      target,
      "Status filter",
      "select",
    );

    statusFilter.value = "backlog";
    statusFilter.dispatchEvent(new Event("change", { bubbles: true }));
    await settle();

    expect(target.textContent).toContain(
      "Clear search and board filters to enable pointer drag.",
    );

    const dragHandles = Array.from(
      target.querySelectorAll<HTMLButtonElement>(".drag-handle"),
    );
    expect(dragHandles.length).toBeGreaterThan(0);
    expect(dragHandles.every((button) => button.disabled)).toBe(true);
  });

  it("selects dependency details from the gantt SVG hitbox and syncs the side panel", async () => {
    const { target } = await renderWithScenario();

    findButton(target, "Gantt").click();
    await settle();

    const dependencyHitbox = target.querySelector<SVGPathElement>(
      '[aria-label="Select dependency Backlog intake to Review signoff, Start to start, Lag 2h"]',
    );
    expect(dependencyHitbox).not.toBeNull();

    dependencyHitbox!.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await settle();

    const dependencyTypeField = findField<HTMLSelectElement>(
      target,
      "Type",
      "select",
    );
    const dependencyLagField = findField<HTMLInputElement>(
      target,
      "Lag minutes",
      "input",
    );
    const selectionAudit =
      target.querySelector<HTMLElement>(".selection-audit");

    expect(dependencyTypeField.value).toBe("start_to_start");
    expect(dependencyLagField.value).toBe("120");
    expect(selectionAudit?.textContent).toContain(
      "Backlog intake -> Review signoff",
    );
    expect(selectionAudit?.textContent).toContain("Start to start");
    expect(selectionAudit?.textContent).toContain("Lag 2h");

    const selectedRow = Array.from(
      target.querySelectorAll(".task-row.selected"),
    ).find((row) =>
      row.textContent?.includes("Backlog intake -> Review signoff"),
    );
    expect(selectedRow?.textContent).toContain("Selected");
  });

  it("preserves selected dependency endpoints when gantt filters hide one side of the link", async () => {
    const { target } = await renderWithScenario();

    findButton(target, "Gantt").click();
    await settle();

    const dependencyHitbox = target.querySelector<SVGPathElement>(
      '[aria-label="Select dependency Backlog intake to Review signoff, Start to start, Lag 2h"]',
    );
    expect(dependencyHitbox).not.toBeNull();

    dependencyHitbox!.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await settle();

    const statusFilter = findField<HTMLSelectElement>(
      target,
      "Status filter",
      "select",
    );
    statusFilter.value = "backlog";
    statusFilter.dispatchEvent(new Event("change", { bubbles: true }));
    await settle();

    const predecessorField = findField<HTMLSelectElement>(
      target,
      "Predecessor",
      "select",
    );
    const successorField = findField<HTMLSelectElement>(
      target,
      "Successor",
      "select",
    );
    const selectionAudit =
      target.querySelector<HTMLElement>(".selection-audit");

    expect(predecessorField.value).toBe("backlog-1");
    expect(successorField.value).toBe("todo-1");
    expect(
      Array.from(successorField.options).some(
        (option) =>
          option.value === "todo-1" && option.textContent === "Review signoff",
      ),
    ).toBe(true);
    expect(selectionAudit?.textContent).toContain(
      "Backlog intake -> Review signoff",
    );
  });

  async function renderWithSuggestedDependencySuccessor() {
    const { target, scenario } = await renderWithScenario();
    const other = { ...scenario.project, id: "project-2", name: "Second project" };
    overrideInvoke("project_list", () => [scenario.project, other]);
    const tabs = target.querySelector<HTMLElement>(".project-tabs")!;
    findButton(tabs.closest("article")!, "Refresh").click();
    await settle();

    const firstCard = target.querySelector<HTMLElement>('[data-board-task-id="backlog-1"]')!;
    const secondCard = target.querySelector<HTMLElement>('[data-board-task-id="backlog-2"]')!;
    findButton(firstCard, "Select").click();
    await settle();
    findButton(secondCard, "Select").click();
    await settle();
    expect(secondCard.classList.contains("selected")).toBe(true);

    findButton(target, "Gantt").click();
    await settle();
    const successor = findField<HTMLSelectElement>(target, "Successor", "select");
    expect(successor.value).toBe("backlog-1");

    return { target, tabs, activeProject: scenario.project, other, successor };
  }

  it("switches projects without warning after a dependency successor is suggested", async () => {
    const { target, tabs, other } = await renderWithSuggestedDependencySuccessor();
    const otherTab = findButton(tabs, other.name);
    otherTab.click();
    await settle();

    expect(target.querySelector("dialog[open]")).toBeNull();
    expect(otherTab.classList.contains("selected")).toBe(true);
  });

  it.each(["backlog-2", "todo-1"])(
    "warns about a manually selected dependency successor (%s) and keeps it on Cancel",
    async (successorId) => {
      const { target, tabs, activeProject, other, successor } =
        await renderWithSuggestedDependencySuccessor();
      successor.value = successorId;
      successor.dispatchEvent(new Event("change", { bubbles: true }));
      await settle();

      findButton(tabs, other.name).click();
      await settle();
      expect(target.querySelector("dialog[open]")?.textContent)
        .toContain(DRAFT_SAFETY_COPY.en.projectDescription);
      findButton(target, DRAFT_SAFETY_COPY.en.cancel).click();
      await settle();

      expect(target.querySelector("dialog[open]")).toBeNull();
      expect(findButton(tabs, activeProject.name).classList.contains("selected")).toBe(true);
      expect(successor.value).toBe(successorId);
      expect(mocks.invoke).not.toHaveBeenCalledWith("task_list", { projectId: other.id });
    },
  );

  it("renders PDF attachment previews in a fully sandboxed iframe", async () => {
    const { target } = await renderWithScenario({
      attachments: [
        {
          id: "attachment-1",
          project_id: "project-1",
          task_id: null,
          task_title: null,
          file_name: "report.pdf",
          media_type: "application/pdf",
          byte_size: 8,
          sha256: "a".repeat(64),
          storage_path: "/tmp/report.pdf",
          created_at: 1,
          updated_at: 1,
        },
      ],
      attachmentPreview: {
        display_name: "report.pdf",
        media_type: "application/pdf",
        byte_size: 8,
        kind: "pdf",
        reason: null,
        data_url: "data:application/pdf;base64,JVBERi0xLjc=",
        text_content: null,
        truncated: false,
      },
    });

    findButton(target, "Preview").click();
    await settle();

    const previewFrame = target.querySelector<HTMLIFrameElement>(
      ".attachment-preview-frame",
    );
    expect(previewFrame).not.toBeNull();
    expect(previewFrame?.getAttribute("sandbox")).toBe("");
    expect(previewFrame?.dataset.previewSink).toBe("attachment");
    expect(previewFrame?.getAttribute("src")).toBe(
      "data:application/pdf;base64,JVBERi0xLjc=",
    );
  });

  it("discards a pending attachment preview after switching workspaces", async () => {
    const { scenario, target } = await renderWithScenario({
      attachments: [{
        id: "attachment-1",
        project_id: "project-1",
        task_id: null,
        task_title: null,
        file_name: "note.txt",
        media_type: "text/plain",
        byte_size: 8,
        sha256: "a".repeat(64),
        storage_path: "/tmp/note.txt",
        created_at: 1,
        updated_at: 1,
      }],
    });
    const preview: AttachmentPreview = {
      display_name: "note.txt",
      media_type: "text/plain",
      byte_size: 8,
      kind: "text",
      reason: null,
      data_url: null,
      text_content: "Current preview",
      truncated: false,
    };
    let finishPreview!: (result: AttachmentPreview) => void;
    const loadPreview = vi.fn()
      .mockImplementationOnce(() => new Promise<AttachmentPreview>((resolve) => {
        finishPreview = resolve;
      }))
      .mockResolvedValue(preview);
    overrideInvoke("attachment_preview", loadPreview);
    overrideInvoke("workspace_open", () => {
      scenario.workspaceStatus.workspace_path = "/tmp/other.sqlite";
      return { ...scenario.workspaceStatus };
    });

    findButton(target, "Preview").click();
    const openPanel = target.querySelectorAll<HTMLElement>(".sidebar .panel")[1];
    inputText(findField<HTMLInputElement>(openPanel, "SQLite path", "input"), "/tmp/other.sqlite");
    findButton(openPanel, "Open").click();
    await settle();
    finishPreview({ ...preview, text_content: "Previous preview" });
    await settle();

    findButton(target, "Preview").click();
    await settle();
    expect(loadPreview).toHaveBeenCalledTimes(2);
    expect(target.querySelector(".attachment-preview-text")?.textContent).toBe("Current preview");
  });

  it.each([
    ["Create", "workspace_create", 0],
    ["Open", "workspace_open", 1],
  ] as const)("guards dirty forms before %s and clears them only after a successful switch", async (action, command, panelIndex) => {
    const { scenario, target } = await renderWithScenario();
    const originalWorkspace = scenario.workspaceStatus.workspace_path!;
    const nextWorkspace = "other-workspace.sqlite";
    const panel = target.querySelectorAll<HTMLElement>(".sidebar .panel")[panelIndex];
    const button = findButton(panel, action);
    inputText(findField<HTMLInputElement>(panel, "SQLite path", "input"), nextWorkspace);
    const taskPanel = findButton(target, "Add task").closest("article")!;
    const drafts = [
      findField<HTMLInputElement>(target, "Project name", "input"),
      findField<HTMLTextAreaElement>(taskPanel, "Description", "textarea"),
      findField<HTMLInputElement>(target, "Email", "input"),
      findField<HTMLInputElement>(target, "Source file path", "input"),
    ];
    drafts.forEach((field, index) => inputText(field, `Private draft ${index}`));
    const switchWorkspace = vi.fn()
      .mockRejectedValueOnce(new Error("Cannot switch"))
      .mockImplementationOnce(() => {
        scenario.workspaceStatus.workspace_path = nextWorkspace;
        return scenario.workspaceStatus;
      });
    overrideInvoke(command, switchWorkspace);

    button.focus();
    button.click();
    await settle();
    const dialog = target.querySelector<HTMLDialogElement>("dialog[open]")!;
    expect(dialog.textContent).toContain(DRAFT_SAFETY_COPY.en.workspaceDescription);
    expect(dialog.textContent).not.toContain("Private draft");
    expect(switchWorkspace).not.toHaveBeenCalled();
    dialog.dispatchEvent(new Event("cancel", { cancelable: true }));
    await settle();
    expect(document.activeElement).toBe(button);
    expect(switchWorkspace).not.toHaveBeenCalled();
    drafts.forEach((field, index) => expect(field.value).toBe(`Private draft ${index}`));

    button.click();
    await settle();
    findButton(target, DRAFT_SAFETY_COPY.en.discard).click();
    await settle();
    expect(switchWorkspace).toHaveBeenCalledTimes(1);
    expect(target.textContent).toContain(originalWorkspace);
    drafts.forEach((field, index) => expect(field.value).toBe(`Private draft ${index}`));

    button.click();
    await settle();
    findButton(target, DRAFT_SAFETY_COPY.en.discard).click();
    await settle();
    expect(switchWorkspace).toHaveBeenCalledTimes(2);
    expect(target.textContent).toContain(nextWorkspace);
    const activeEditor = findButton(target, "Add task").closest("article")!;
    expect(findField<HTMLInputElement>(target, "Project name", "input").value).toBe("");
    expect(findField<HTMLTextAreaElement>(activeEditor, "Description", "textarea").value).toBe("");
    expect(findField<HTMLInputElement>(target, "Email", "input").value).toBe("");
    expect(findField<HTMLInputElement>(target, "Source file path", "input").value).toBe("");
  });

  it("keeps the active project and its drafts through cancelled and failed selection", async () => {
    const { target, scenario } = await renderWithScenario();
    const other = { ...scenario.project, id: "project-2", name: "Second project" };
    overrideInvoke("project_list", () => [scenario.project, other]);
    const roster = target.querySelector(".project-tabs")!.closest("article")!;
    findButton(roster, "Refresh").click();
    await settle();
    const taskPanel = findButton(target, "Add task").closest("article")!;
    const title = findField<HTMLInputElement>(taskPanel, "Title", "input");
    const calendar = findField<HTMLInputElement>(target, "Calendar name", "input");
    const projectName = findField<HTMLInputElement>(target, "Project name", "input");
    const teamEmail = findField<HTMLInputElement>(target, "Email", "input");
    inputText(title, "Unsubmitted task");
    inputText(calendar, "Private calendar draft");
    inputText(projectName, "Unsubmitted project");
    inputText(teamEmail, "team@example.invalid");

    const tabs = target.querySelector<HTMLElement>(".project-tabs")!;
    const currentTab = findButton(tabs, scenario.project.name);
    const otherTab = findButton(tabs, other.name);
    currentTab.click();
    await settle();
    expect(target.querySelector("dialog[open]")).toBeNull();
    expect(calendar.value).toBe("Private calendar draft");

    let rejectLoad!: (error: Error) => void;
    const loadTasks = vi.fn()
      .mockImplementationOnce(() => new Promise((_resolve, reject) => {
        rejectLoad = reject;
      }))
      .mockReturnValue([]);
    overrideInvoke("task_list", (payload) =>
      payload?.projectId === other.id ? loadTasks() : scenario.tasks,
    );
    overrideInvoke("report_project_snapshot", (payload) => payload?.projectId === other.id
      ? {
          ...scenario.report,
          project_id: other.id,
          schedule: {
            ...scenario.report.schedule, project_id: other.id,
            work_calendar: {
              ...scenario.report.schedule.work_calendar, project_id: other.id,
              name: "Saved second calendar", is_default: false,
            },
          },
        }
      : scenario.report,
    );

    otherTab.click();
    await settle();
    expect(target.querySelector("dialog[open]")?.textContent)
      .toContain(DRAFT_SAFETY_COPY.en.projectDescription);
    findButton(target, DRAFT_SAFETY_COPY.en.cancel).click();
    await settle();
    expect(loadTasks).not.toHaveBeenCalled();
    expect(currentTab.classList.contains("selected")).toBe(true);

    otherTab.click();
    await settle();
    findButton(target, DRAFT_SAFETY_COPY.en.discard).click();
    await settle();
    expect(currentTab.classList.contains("selected")).toBe(true);
    expect(loadTasks).toHaveBeenCalledTimes(1);
    expect(currentTab.disabled).toBe(true);
    rejectLoad(new Error("Project unavailable"));
    await settle();
    expect(currentTab.classList.contains("selected")).toBe(true);
    expect(title.value).toBe("Unsubmitted task");
    expect(calendar.value).toBe("Private calendar draft");

    otherTab.click();
    await settle();
    findButton(target, DRAFT_SAFETY_COPY.en.discard).click();
    await settle();
    expect(otherTab.classList.contains("selected")).toBe(true);
    expect(title.value).toBe("");
    expect(calendar.value).toBe("Saved second calendar");
    expect(projectName.value).toBe("Unsubmitted project");
    expect(teamEmail.value).toBe("team@example.invalid");

    currentTab.click();
    await settle();
    expect(target.querySelector("dialog[open]")).toBeNull();
    expect(currentTab.classList.contains("selected")).toBe(true);
    expect(title.value).toBe("");
  });

  it.each(LOCALE_OPTIONS)("uses $value for the dirty workspace prompt", async ({ value: locale }) => {
    const { target } = await renderWithScenario({ locale });
    const copy = DRAFT_SAFETY_COPY[locale];
    const projectName = bindCatalog(PROJECTS, locale)("projectName");
    inputText(findField<HTMLInputElement>(target, projectName, "input"), "Draft");
    const openPanel = target.querySelectorAll<HTMLElement>(".sidebar .panel")[1];
    inputText(openPanel.querySelector<HTMLInputElement>(".path-picker input")!, "other.sqlite");
    findButton(openPanel, translate(locale, "common.open")).click();
    await settle();
    const dialog = target.querySelector<HTMLElement>("dialog[open]")!;
    expect(dialog.textContent).toContain(copy.title);
    expect(dialog.textContent).toContain(copy.workspaceDescription);
    expect(document.activeElement).toBe(findButton(dialog, copy.cancel));
    expect(findButton(dialog, copy.discard)).toBeTruthy();
  });

  it("preserves the new-project and task forms until project creation succeeds", async () => {
    const { target, scenario } = await renderWithScenario();
    const other = { ...scenario.project, id: "project-2", name: "Second project" };
    const create = vi.fn()
      .mockRejectedValueOnce(new Error("Cannot create project"))
      .mockImplementationOnce(() => {
        overrideInvoke("project_list", () => [scenario.project, other]);
        return other;
      });
    overrideInvoke("project_create", create);
    const taskPanel = findButton(target, "Add task").closest("article")!;
    const taskTitle = findField<HTMLInputElement>(taskPanel, "Title", "input");
    const projectName = findField<HTMLInputElement>(target, "Project name", "input");
    inputText(taskTitle, "Private task");
    inputText(projectName, other.name);
    const addProject = findButton(target, "Add project");

    addProject.click();
    await settle();
    findButton(target, DRAFT_SAFETY_COPY.en.cancel).click();
    await settle();
    expect(create).not.toHaveBeenCalled();
    expect(taskTitle.value).toBe("Private task");
    expect(projectName.value).toBe(other.name);

    addProject.click();
    await settle();
    findButton(target, DRAFT_SAFETY_COPY.en.discard).click();
    await settle();
    expect(create).toHaveBeenCalledTimes(1);
    expect(taskTitle.value).toBe("Private task");
    expect(projectName.value).toBe(other.name);

    addProject.click();
    await settle();
    findButton(target, DRAFT_SAFETY_COPY.en.discard).click();
    await settle();
    expect(create).toHaveBeenCalledTimes(2);
    expect(target.querySelector(".project-tabs .selected")?.textContent?.trim()).toBe(other.name);
    expect(taskTitle.value).toBe("");
    expect(projectName.value).toBe("");
  });

  it("ignores project file picker results after leaving and returning to a project", async () => {
    const { target, scenario } = await renderWithScenario();
    const other = { ...scenario.project, id: "project-2", name: "Second project" };
    overrideInvoke("project_list", () => [scenario.project, other]);
    const tabs = target.querySelector<HTMLElement>(".project-tabs")!;
    findButton(tabs.closest("article")!, "Refresh").click();
    await settle();
    const fields = [
      findField<HTMLInputElement>(target, "PDF pack path", "input"),
      findField<HTMLInputElement>(target, "Report CSV path", "input"),
      findField<HTMLInputElement>(target, translate("en", "transfer.bundleExportPath"), "input"),
      findField<HTMLInputElement>(target, "Source file path", "input"),
    ];
    inputText(fields[0], "custom-first-project.pdf");
    const finishes: Array<(path: string) => void> = [];
    for (const [index, field] of fields.entries()) {
      const dialogMock = index === 3 ? mocks.dialogOpen : mocks.dialogSave;
      dialogMock.mockImplementationOnce(() => new Promise((resolve) => {
        finishes.push(resolve);
      }));
      findButton(field.closest("label")!, translate("en", "common.browse")).click();
    }
    expect(finishes).toHaveLength(4);
    findButton(tabs, other.name).click();
    await settle();
    findButton(target, DRAFT_SAFETY_COPY.en.discard).click();
    await settle();
    expect(tabs.querySelector(".selected")?.textContent?.trim()).toBe(other.name);
    expect(fields[0].value).not.toContain("custom-first-project");
    findButton(tabs, scenario.project.name).click();
    await settle();
    expect(tabs.querySelector(".selected")?.textContent?.trim()).toBe(scenario.project.name);
    const defaults = fields.map((field) => field.value);
    finishes.forEach((finish) => finish("previous-project-path"));
    await settle();
    expect(fields.map((field) => field.value)).toEqual(defaults);
  });

  it.each([
    ["Add task", "Title", "task_create"],
    ["Add member", "Name", "team_member_create"],
    ["Add recurring rule", "Title", "task_recurrence_create"],
  ])("holds the form steady while awaiting %s", async (action, label, command) => {
    const { target } = await renderWithScenario();
    const button = findButton(target, action);
    const editor = button.closest("article")!;
    const input = findField<HTMLInputElement>(editor, label, "input");
    inputText(input, "Submitted draft");
    let finish!: (value: TaskSummary) => void;
    const save = vi.fn(() => new Promise<TaskSummary>((resolve) => {
      finish = resolve;
    }));
    overrideInvoke(command, save);

    button.click();
    await settle();
    expect(save).toHaveBeenCalledTimes(1);
    expect(editor.inert || editor.hasAttribute("inert")).toBe(true);
    expect(input.value).toBe("Submitted draft");
    finish(makeTask({ id: "created-task", title: "Submitted draft", status: "backlog" }));
    await settle();
    expect(Boolean(editor.inert || editor.hasAttribute("inert"))).toBe(false);
    expect(input.value).toBe("");
  });

  it.each([
    ["PDF pack path", "Export project PDF pack", "export_project_pdf", "chosen.pdf"],
    ["Report CSV path", "Export report CSV", "report_project_csv_export", "chosen.csv"],
    ["export path", "Export project bundle", "export_project_bundle", "chosen.900proj"],
    ["Workspace backup path", "Back up workspace", "workspace_backup", "chosen.sqlite"],
    ["Support bundle path", "Export support bundle", "export_support_bundle", "chosen.json"],
    ["import path", "Import project bundle", "import_project_bundle", "chosen.900proj"],
  ])("guards a new %s until the associated action succeeds", async (label, action, command, path) => {
    const { target, scenario } = await renderWithScenario();
    const input = findField<HTMLInputElement>(target, label, "input");
    const panel = target.querySelectorAll<HTMLElement>(".sidebar .panel")[1];
    const openButton = findButton(panel, "Open");
    inputText(findField<HTMLInputElement>(panel, "SQLite path", "input"), "next-workspace.sqlite");
    inputText(input, path);
    const open = vi.fn(() => {
      scenario.workspaceStatus.workspace_path = "next-workspace.sqlite";
      return scenario.workspaceStatus;
    });
    overrideInvoke("workspace_open", open);
    const save = vi.fn(() => command === "import_project_bundle"
      ? importResult
      : { path, bytes_written: 1, recorded_at: 1 });
    overrideInvoke(command, save);

    openButton.click();
    await settle();
    expect(open).not.toHaveBeenCalled();
    findButton(target, DRAFT_SAFETY_COPY.en.cancel).click();
    await settle();
    expect(input.value).toBe(path);
    findButton(target, action).click();
    await settle();
    expect(save).toHaveBeenCalledTimes(1);
    expect(input.value).toBe(path);

    openButton.click();
    await settle();
    expect(open).toHaveBeenCalledTimes(1);
    expect(target.querySelector("dialog[open]")).toBeNull();
    expect(findField<HTMLInputElement>(target, label, "input").value).not.toBe(path);
  });

  it("keeps every declared attachment iframe sink fully sandboxed", () => {
    const source = readFileSync(
      resolve(process.cwd(), "src/App.svelte"),
      "utf8",
    );
    const previewComponents =
      source.match(/<PdfPreviewFrame[\s\S]*?\/>/g) ?? [];
    const expectedSinks = [
      "attachment",
      "conflict-local-grouped",
      "conflict-incoming-grouped",
      "conflict-local-flat",
      "conflict-incoming-flat",
    ];

    expect(source).not.toContain("<iframe");
    expect(previewComponents).toHaveLength(expectedSinks.length);
    expect(
      previewComponents.map((tag) => tag.match(/marker="([^"]+)"/)?.[1]),
    ).toEqual(expectedSinks);
  });

  it.each(LOCALE_OPTIONS)("confirms only the named project in $label", async ({ value: locale }) => {
    const { scenario, target } = await renderWithScenario({ locale });
    const copy = bindCatalog(DELETION, locale);
    const projectText = bindCatalog(PROJECTS, locale);
    const projectRow = Array.from(target.querySelectorAll<HTMLElement>(".task-row"))
      .find((row) => row.querySelector("strong")?.textContent === scenario.project.name)!;
    const trigger = findButton(projectRow, projectText("delete"));
    const deleteProject = vi.fn();
    overrideInvoke("project_delete", deleteProject);
    overrideInvoke("project_list", () => deleteProject.mock.calls.length ? [] : [scenario.project]);

    trigger.click();
    await settle();
    let dialog = target.querySelector<HTMLDialogElement>("dialog[open]")!;
    expect(dialog.getAttribute("role")).toBe("alertdialog");
    expect(document.getElementById(dialog.getAttribute("aria-labelledby")!)?.textContent)
      .toBe(copy("project"));
    const description = document.getElementById(dialog.getAttribute("aria-describedby")!);
    expect(description?.querySelector("bdi")?.textContent).toBe(scenario.project.name);
    expect(description?.textContent).toContain(copy("projectImpact"));
    expect(description?.textContent).toContain(copy("irreversible"));
    expect(deleteProject).not.toHaveBeenCalled();
    const cancel = findButton(dialog, copy("cancel"));
    expect(document.activeElement).toBe(cancel);
    cancel.click();
    await settle();
    expect(document.activeElement).toBe(trigger);
    expect(target.querySelector("dialog[open]")).toBeNull();
    expect(deleteProject).not.toHaveBeenCalled();

    trigger.click();
    await settle();
    dialog = target.querySelector<HTMLDialogElement>("dialog[open]")!;
    const confirm = findButton(dialog, projectText("delete"));
    confirm.click();
    confirm.click();
    await settle();
    expect(deleteProject).toHaveBeenCalledExactlyOnceWith({ projectId: scenario.project.id });
    expect(target.querySelector("dialog[open]")).toBeNull();
    expect(projectRow.isConnected).toBe(false);
  });

  it("preserves a task subtree on Escape and deletes only the confirmed target", async () => {
    const parent = makeTask({ id: "parent", status: "backlog", title: "Parent task" });
    const child = makeTask({ id: "child", status: "backlog", title: "Child task", parent_id: parent.id });
    const grandchild = makeTask({ id: "grandchild", status: "backlog", title: "Nested task", parent_id: child.id });
    const other = makeTask({ id: "other", status: "backlog", title: "Other task" });
    const { scenario, target } = await renderWithScenario({ tasks: [parent, child, grandchild, other] });
    const deleteTask = vi.fn(() => {
      scenario.tasks = [other];
      scenario.taskTree = [makeTreeRow(other)];
    });
    overrideInvoke("task_delete", deleteTask);
    findButton(target, "List").click();
    await settle();
    const rows = () => [...target.querySelectorAll<HTMLElement>(".task-tree-row")];
    const trigger = findButton(rows().find((row) => row.querySelector("bdi")?.textContent === parent.title)!, "Delete");

    trigger.click();
    await settle();
    let dialog = target.querySelector<HTMLDialogElement>("dialog[open]")!;
    expect(dialog.textContent).toContain(parent.title);
    expect(dialog.textContent).toContain(scenario.project.name);
    expect(dialog.textContent).toContain("all subtasks at every level");
    expect(dialog.textContent).toContain("dependencies, attachments, and time entries");
    const escape = new Event("cancel", { cancelable: true });
    dialog.dispatchEvent(escape);
    await settle();
    expect(escape.defaultPrevented).toBe(true);
    expect(target.querySelector("dialog[open]")).toBeNull();
    expect(document.activeElement).toBe(trigger);
    expect(rows()).toHaveLength(4);
    expect(deleteTask).not.toHaveBeenCalled();

    trigger.click();
    await settle();
    dialog = target.querySelector<HTMLDialogElement>("dialog[open]")!;
    findButton(dialog, "Delete").click();
    await settle();
    expect(deleteTask).toHaveBeenCalledExactlyOnceWith({ taskId: parent.id });
    expect(rows().map((row) => row.querySelector("bdi")?.textContent)).toEqual([other.title]);
  });

  it("invalidates an unconfirmed deletion when the workspace changes", async () => {
    const { scenario, target } = await renderWithScenario();
    const projectRow = Array.from(target.querySelectorAll<HTMLElement>(".task-row"))
      .find((row) => row.querySelector("strong")?.textContent === scenario.project.name)!;
    const deleteProject = vi.fn();
    overrideInvoke("project_delete", deleteProject);
    overrideInvoke("workspace_open", () => {
      scenario.workspaceStatus.workspace_path = "reopened.sqlite";
      return { ...scenario.workspaceStatus };
    });
    const openPanel = target.querySelectorAll<HTMLElement>(".sidebar .panel")[1];
    inputText(findField<HTMLInputElement>(openPanel, "SQLite path", "input"), "reopened.sqlite");
    findButton(projectRow, "Delete").click();
    await settle();
    const dialog = target.querySelector<HTMLDialogElement>("dialog[open]")!;
    const staleConfirm = findButton(dialog, "Delete");
    findButton(openPanel, "Open").click();
    await settle();
    expect(target.querySelector("dialog[open]")).toBeNull();
    staleConfirm.click();
    expect(deleteProject).not.toHaveBeenCalled();
  });

  it("confirms attachment removal separately from task and project deletion", async () => {
    const attachment: AttachmentSummary = {
      id: "file-1", project_id: "project-1", task_id: null, task_title: null,
      file_name: "Field notes.txt", media_type: "text/plain", byte_size: 12,
      sha256: "a".repeat(64), storage_path: "fixtures/synthetic-attachment.txt",
      created_at: 1, updated_at: 1,
    };
    const { scenario, target } = await renderWithScenario({ attachments: [attachment] });
    const removeAttachment = vi.fn(() => { scenario.attachments = []; });
    overrideInvoke("attachment_delete", removeAttachment);
    const trigger = findButton(target.querySelector<HTMLElement>(".attachment-item")!, "Delete");
    trigger.click();
    await settle();
    let dialog = target.querySelector<HTMLDialogElement>("dialog[open]")!;
    expect(dialog.textContent).toContain("Delete this attachment?");
    expect(dialog.textContent).toContain(attachment.file_name);
    expect(dialog.textContent).toContain("copy stored in the workspace");
    findButton(dialog, "Cancel").click();
    await settle();
    expect(removeAttachment).not.toHaveBeenCalled();
    expect(target.querySelector(".attachment-item")?.textContent).toContain(attachment.file_name);

    trigger.click();
    await settle();
    dialog = target.querySelector<HTMLDialogElement>("dialog[open]")!;
    findButton(dialog, "Delete").click();
    await settle();
    expect(removeAttachment).toHaveBeenCalledExactlyOnceWith({ attachmentId: attachment.id });
    expect(target.querySelector(".attachment-item")).toBeNull();
  });

  it("warns about the current project draft in the same delete dialog", async () => {
    const { scenario, target } = await renderWithScenario();
    const taskForm = findButton(target, "Add task").closest("article")!;
    const taskTitle = findField<HTMLInputElement>(taskForm, "Title", "input");
    inputText(taskTitle, "Private draft");
    const projectRow = Array.from(target.querySelectorAll<HTMLElement>(".task-row"))
      .find((row) => row.querySelector("strong")?.textContent === scenario.project.name)!;
    findButton(projectRow, "Delete").click();
    await settle();
    expect(target.querySelectorAll("dialog[open]")).toHaveLength(1);
    const dialog = target.querySelector<HTMLDialogElement>("dialog[open]")!;
    expect(dialog.textContent).toContain("Unsaved changes for this project will be discarded.");
    findButton(dialog, "Cancel").click();
    await settle();
    expect(taskTitle.value).toBe("Private draft");
  });

  it("requires confirmation before removing unlinked attachment files", async () => {
    const { scenario, target } = await renderWithScenario();
    const repairAction = "prune_orphan_attachment_blobs";
    const repair = vi.fn(() => ({ action: repairAction, repaired_count: 1 }));
    const finding = {
      code: "orphaned_attachment_blob", level: "warning", blocking: false,
      repairable: true, repair_action: repairAction, message: "Unlinked attachment file", evidence: [],
    };
    const audit = vi.fn(() => {
      const healthy = repair.mock.calls.length > 0;
      return {
        format_version: 1, generated_at: 1, healthy,
        total_findings: healthy ? 0 : 1, blocking_finding_count: 0,
        repairable_finding_count: healthy ? 0 : 1, findings: healthy ? [] : [finding],
      };
    });
    overrideInvoke("workspace_integrity_audit", audit);
    overrideInvoke("workspace_integrity_repair", repair);
    findButton(target, "Run integrity audit").click();
    await settle();

    const removeLabel = "Remove attachment files without active records";
    const trigger = findButton(target, removeLabel);
    trigger.click();
    await settle();
    let dialog = target.querySelector<HTMLDialogElement>("dialog[open]")!;
    expect(dialog.textContent).toContain(scenario.workspaceStatus.workspace_name);
    expect(dialog.textContent).toContain("permanently removes stored files with no active attachment record");
    findButton(dialog, "Cancel").click();
    await settle();
    expect(repair).not.toHaveBeenCalled();

    trigger.click();
    await settle();
    dialog = target.querySelector<HTMLDialogElement>("dialog[open]")!;
    findButton(dialog, removeLabel).click();
    await settle();
    expect(repair).toHaveBeenCalledExactlyOnceWith({ request: { action: repairAction } });
    expect(audit).toHaveBeenCalledTimes(2);
    expect(trigger.isConnected).toBe(false);
  });
});
