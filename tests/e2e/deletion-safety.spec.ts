import { expect, test } from "@playwright/test";
import type {
  ProjectBudgetSnapshot,
  ProjectDashboard,
  ProjectReportSnapshot,
  ProjectSummary,
  UpdaterStatusSummary,
  WorkspaceStatus,
} from "../../src/lib/types";

test("keyboard cancellation keeps the project until an explicit confirmation", async ({
  page,
}) => {
  await page.addInitScript(() => {
    let projectExists = true;
    const project: ProjectSummary = {
      id: "sample-project",
      name: "Community garden",
      description: null,
      status: "active",
      template_id: null,
      budget_amount: null,
      budget_currency: null,
      created_at: 1,
      updated_at: 1,
    };
    const dashboard: ProjectDashboard = {
      project_id: project.id,
      total_tasks: 0,
      completed_tasks: 0,
      in_progress_tasks: 0,
      overdue_tasks: 0,
      milestone_count: 0,
      tracked_duration_ms: 0,
    };
    const budget: ProjectBudgetSnapshot = {
      project_id: project.id,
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
    const report: ProjectReportSnapshot = {
      project_id: project.id,
      project_name: project.name,
      project_status: project.status,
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
    };
    Object.defineProperty(window, "__TAURI_INTERNALS__", {
      value: {
        async invoke(command: string, args?: { projectId?: string }) {
          switch (command) {
            case "workspace_status":
              return {
                is_open: true,
                encrypted: false,
                workspace_path: "garden.sqlite",
                workspace_name: "Garden",
                device_id: "sample-device",
                project_count: Number(projectExists),
                task_count: 0,
              } satisfies WorkspaceStatus;
            case "workspace_overview":
              return {
                total_projects: Number(projectExists),
                active_projects: Number(projectExists),
                total_tasks: 0,
                overdue_tasks: 0,
              };
            case "app_lock_status":
              return { enabled: false, locked: false };
            case "updater_status":
              return {
                enabled: false,
                platform: "linux",
                current_version: "0.1.5",
                disabled_reason: "missing_public_key",
              } satisfies UpdaterStatusSummary;
            case "project_list":
              return projectExists ? [project] : [];
            case "project_delete":
              if (!projectExists || args?.projectId !== project.id) {
                throw new Error("Unexpected project deletion");
              }
              await new Promise<void>((resolve) => {
                window.addEventListener("finish-deletion", () => resolve(), {
                  once: true,
                });
              });
              projectExists = false;
              return;
            case "time_timer_state":
              return null;
            case "project_dashboard":
              return dashboard;
            case "report_project_snapshot":
              return report;
            case "project_budget_snapshot":
              return budget;
            case "settings_list":
            case "template_list":
            case "team_member_list":
            case "label_list":
            case "milestone_list":
            case "task_list":
            case "dependency_list":
            case "task_tree":
            case "task_recurrence_list":
            case "time_entry_list":
            case "attachment_list":
              return [];
            default:
              throw new Error(`Unexpected synthetic command ${command}`);
          }
        },
      },
    });
  });

  await page.goto("/");
  const project = page
    .locator(".task-row")
    .filter({ hasText: "Community garden" });
  const deleteProject = project.getByRole("button", {
    name: "Delete",
    exact: true,
  });
  const dialog = page.getByRole("alertdialog", {
    name: "Delete this project?",
  });
  const cancel = dialog.getByRole("button", { name: "Cancel", exact: true });
  const confirm = dialog.getByRole("button", { name: "Delete", exact: true });

  await deleteProject.press("Enter");
  await expect(dialog).toHaveAccessibleDescription(
    /Community garden.*dependencies, attachments, and time entries/s,
  );
  await expect(cancel).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(deleteProject).toBeFocused();

  await deleteProject.press("Enter");
  await expect(cancel).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(dialog).toHaveCount(0);
  await expect(deleteProject).toBeFocused();

  await deleteProject.press("Enter");
  await expect(cancel).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(confirm).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(dialog).toHaveCount(0);
  await expect(page.locator("main")).toHaveJSProperty("inert", true);
  await page.evaluate(() => window.dispatchEvent(new Event("finish-deletion")));
  await expect(project).toHaveCount(0);
  await expect(page.locator("main")).toHaveJSProperty("inert", false);
});
