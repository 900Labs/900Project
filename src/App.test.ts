import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mount, tick, unmount } from "svelte";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import App from "./App.svelte";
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
  const appSettings: AppSettingEntry[] = [{ key: "locale", value: "en" }];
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
          return { enabled: false, locked: false };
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
        case "task_search":
          return scenario.searchResults.map((task) => ({ ...task }));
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

function inputText(field: HTMLInputElement, value: string) {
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

  it("only sends an empty project budget when the field is empty", async () => {
    const { scenario, target } = await renderWithScenario({ budgetAmount: 125 });
    const updateBudget = vi.fn(() => scenario.project);
    overrideInvoke("project_update", updateBudget);
    const budget = findField<HTMLInputElement>(target, "Total budget", "input");
    const save = findButton(target, "Save project budget");
    expect(budget.value).toBe("125");

    inputText(budget, "invalid");
    save.click();
    await settle();
    expect(updateBudget).not.toHaveBeenCalled();
    expect(target.querySelector(".danger")?.textContent).toContain(
      "Enter a whole number",
    );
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
    findField<HTMLInputElement>(openPanel, "Encrypt with SQLCipher", "input").click();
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
    expect(bundlePath.value).toBe("");
    expect(target.textContent).not.toContain("Imported project");
    expect(target.querySelector('[aria-label="Read-only handoff summary"]')).toBeNull();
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
    findButton(target, "Backup workspace").click();
    await settle();
    expect(notice()).not.toBeNull();
    findButton(target, "Backup workspace").click();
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
    findButton(target, "Backup workspace").click();
    await settle();
    expect(target.textContent).toContain("Backup complete.");
    expect(target.textContent).toContain("its date could not be recorded");
    expect(target.querySelector(".backup-reminder")).not.toBeNull();
  });

  it("verifies before restoring and leaves the current workspace open until the user chooses the copy", async () => {
    const { target, scenario } = await renderWithScenario();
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
    expect(findField<HTMLInputElement>(target, "Restored workspace passphrase", "input").value).toBe("");
    enter("Restored workspace passphrase", "incorrect");
    await settle();
    await click("Open restored workspace");
    expect(target.textContent).not.toContain("private diagnostic");
    expect(target.textContent).toContain("could not be opened");
    expect(restore).toHaveBeenCalledTimes(1);
    overrideInvoke("app_lock_status", () => ({ enabled: true, locked: true }));
    enter("Restored workspace passphrase", sample);
    await settle();
    await click("Open restored workspace");
    expect(open).toHaveBeenLastCalledWith({
      request: { workspace_path: "restored.sqlite", encrypted: true, passphrase: sample },
    });
    expect(target.querySelector(".lock-panel")).not.toBeNull();
    expect(target.querySelector(".recovery")).toBeNull();
    expect(target.querySelector(".backup-reminder")).toBeNull();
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
    findButton(target, "Backup workspace").click();
    await settle();
    expect(target.textContent).toContain("1,234,567");
    expect(target.textContent).toContain("This count excludes attachments");
    expect(target.textContent).not.toContain("returned-name.sqlite");
    inputText(path, "other.sqlite");
    await settle();
    expect(target.textContent).not.toContain("1,234,567");
    findButton(target, "Backup workspace").click();
    await settle();
    expect(target.textContent).not.toContain("Backup complete.");
    findButton(target, "Backup workspace").click();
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
    findButton(target, "Backup workspace").click();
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
});
