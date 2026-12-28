import { invoke as tauriInvoke } from "@tauri-apps/api/core";
import { documentDir, join } from "@tauri-apps/api/path";
import type {
  AppLockConfigureRequest,
  AppLockStatus,
  AppLockUnlockRequest,
  AppOverview,
  AppSettingEntry,
  AppSettingUpsertRequest,
  AvailableUpdateSummary,
  AttachmentCreateRequest,
  AttachmentPreview,
  AttachmentSummary,
  AttachmentUpdateRequest,
  BackupReceipt,
  BackupRecoveryRequest,
  BackupRestoreRequest,
  BackupVerification,
  BudgetAllocationCreateRequest,
  BudgetAllocationSummary,
  BudgetCategoryCreateRequest,
  BudgetCategorySummary,
  BudgetExpenseEntryCreateRequest,
  BudgetExpenseEntrySummary,
  ExportImportReviewHandoffRequest,
  ExportProjectBundleRequest,
  ExportArtifact,
  ExportProjectPdfRequest,
  ExportProjectReportCsvRequest,
  ExportSupportBundleRequest,
  ImportProjectBundleRequest,
  ImportProjectBundleResult,
  LabelCreateRequest,
  LabelSummary,
  MilestoneCreateRequest,
  MilestoneSummary,
  ProjectBudgetSnapshot,
  ProjectCapacityProfileDeleteRequest,
  ProjectCapacityProfileUpsertRequest,
  ProjectCreateRequest,
  ProjectDashboard,
  ProjectReportSnapshot,
  ProjectScheduleSummary,
  ProjectSummary,
  ProjectTemplateSummary,
  ProjectWorkCalendarUpsertRequest,
  RecurringTaskRuleCreateRequest,
  RecurringTaskRuleSummary,
  TaskDependencyCreateRequest,
  TaskDependencySummary,
  ProjectUpdateRequest,
  TaskCreateRequest,
  TaskSearchRequest,
  TaskSummary,
  TaskTreeNode,
  TaskUpdateRequest,
  TeamMemberCreateRequest,
  TeamMemberSummary,
  TimerStartRequest,
  TimerStateSummary,
  TimerStopRequest,
  TimeEntrySummary,
  UpdaterStatusSummary,
  WorkspaceBackupRequest,
  WorkspaceCreateRequest,
  WorkspaceIntegrityAuditReport,
  WorkspaceIntegrityRepairRequest,
  WorkspaceIntegrityRepairResult,
  WorkspaceOpenRequest,
  WorkspaceStatus,
} from "./types";

const TAURI_RUNTIME_UNAVAILABLE_MESSAGE =
  "900Project needs the Tauri desktop runtime for workspace commands. Start the desktop app or run `npm run tauri:dev` for local development.";

function isMissingTauriRuntimeError(cause: unknown) {
  if (!(cause instanceof TypeError || cause instanceof ReferenceError)) {
    return false;
  }

  const message = cause.message.toLowerCase();

  return (
    message.includes("__tauri_internals__") ||
    message.includes("window is not defined") ||
    (message.includes("cannot read") && message.includes("invoke")) ||
    (message.includes("undefined") && message.includes("invoke"))
  );
}

async function invoke<T>(
  command: string,
  args?: Record<string, unknown>,
): Promise<T> {
  try {
    return await tauriInvoke<T>(command, args);
  } catch (cause) {
    if (isMissingTauriRuntimeError(cause)) {
      throw new Error(TAURI_RUNTIME_UNAVAILABLE_MESSAGE, { cause });
    }

    throw cause;
  }
}

export async function workspaceStatus(): Promise<WorkspaceStatus> {
  return invoke("workspace_status");
}

export async function revealWorkspace(): Promise<void> {
  return invoke("workspace_reveal");
}

export async function suggestedWorkspacePath(): Promise<string> {
  const filename = "900project.sqlite";
  try {
    const documents = await documentDir();
    return documents ? await join(documents, filename) : filename;
  } catch {
    return filename;
  }
}

export async function createWorkspace(
  request: WorkspaceCreateRequest,
): Promise<WorkspaceStatus> {
  return invoke("workspace_create", { request });
}

export async function openWorkspace(
  request: WorkspaceOpenRequest,
): Promise<WorkspaceStatus> {
  return invoke("workspace_open", { request });
}

export async function workspaceOverview(): Promise<AppOverview> {
  return invoke("workspace_overview");
}

export async function backupWorkspace(
  request: WorkspaceBackupRequest,
): Promise<BackupReceipt> {
  return invoke("workspace_backup", { request });
}

export function verifyBackup(
  request: BackupRecoveryRequest,
): Promise<BackupVerification> {
  return invoke("workspace_backup_verify", { request });
}

export function restoreBackup(
  request: BackupRestoreRequest,
): Promise<BackupVerification> {
  return invoke("workspace_backup_restore", { request });
}

export async function exportSupportBundle(
  request: ExportSupportBundleRequest,
): Promise<ExportArtifact> {
  return invoke("export_support_bundle", { request });
}

export async function workspaceIntegrityAudit(): Promise<WorkspaceIntegrityAuditReport> {
  return invoke("workspace_integrity_audit");
}

export async function repairWorkspaceIntegrity(
  request: WorkspaceIntegrityRepairRequest,
): Promise<WorkspaceIntegrityRepairResult> {
  return invoke("workspace_integrity_repair", { request });
}

export async function listProjects(): Promise<ProjectSummary[]> {
  return invoke("project_list");
}

export async function createProject(
  request: ProjectCreateRequest,
  previewLocale?: string,
): Promise<ProjectSummary> {
  return invoke("project_create", { request, previewLocale });
}

export async function updateProject(
  request: ProjectUpdateRequest,
): Promise<ProjectSummary> {
  return invoke("project_update", { request });
}

export async function setProjectCompleted(
  projectId: string,
  completed: boolean,
): Promise<ProjectSummary> {
  return invoke("project_set_completed", { projectId, completed });
}

export async function archiveProject(
  projectId: string,
): Promise<ProjectSummary> {
  return invoke("project_archive", { projectId });
}

export async function deleteProject(projectId: string): Promise<void> {
  return invoke("project_delete", { projectId });
}

export async function projectDashboard(
  projectId: string,
): Promise<ProjectDashboard> {
  return invoke("project_dashboard", { projectId });
}

export async function projectReportSnapshot(
  projectId: string,
  previewLocale?: string,
): Promise<ProjectReportSnapshot> {
  return invoke("report_project_snapshot", { projectId, previewLocale });
}

export async function projectBudgetSnapshot(
  projectId: string,
): Promise<ProjectBudgetSnapshot> {
  return invoke("project_budget_snapshot", { projectId });
}

export async function projectScheduleSummary(
  projectId: string,
): Promise<ProjectScheduleSummary> {
  return invoke("project_schedule_summary", { projectId });
}

export async function upsertProjectWorkCalendar(
  request: ProjectWorkCalendarUpsertRequest,
): Promise<ProjectScheduleSummary> {
  return invoke("project_work_calendar_upsert", { request });
}

export async function upsertProjectCapacityProfile(
  request: ProjectCapacityProfileUpsertRequest,
): Promise<ProjectScheduleSummary> {
  return invoke("project_capacity_profile_upsert", { request });
}

export async function deleteProjectCapacityProfile(
  request: ProjectCapacityProfileDeleteRequest,
): Promise<ProjectScheduleSummary> {
  return invoke("project_capacity_profile_delete", { request });
}

export async function createBudgetCategory(
  request: BudgetCategoryCreateRequest,
): Promise<BudgetCategorySummary> {
  return invoke("project_budget_category_create", { request });
}

export async function deleteBudgetCategory(categoryId: string): Promise<void> {
  return invoke("project_budget_category_delete", { categoryId });
}

export async function createBudgetAllocation(
  request: BudgetAllocationCreateRequest,
): Promise<BudgetAllocationSummary> {
  return invoke("project_budget_allocation_create", { request });
}

export async function deleteBudgetAllocation(
  allocationId: string,
): Promise<void> {
  return invoke("project_budget_allocation_delete", { allocationId });
}

export async function createBudgetExpenseEntry(
  request: BudgetExpenseEntryCreateRequest,
): Promise<BudgetExpenseEntrySummary> {
  return invoke("project_budget_expense_create", { request });
}

export async function deleteBudgetExpenseEntry(
  expenseId: string,
): Promise<void> {
  return invoke("project_budget_expense_delete", { expenseId });
}

export async function listTasks(projectId: string): Promise<TaskSummary[]> {
  return invoke("task_list", { projectId });
}

export async function taskTree(projectId: string): Promise<TaskTreeNode[]> {
  return invoke("task_tree", { projectId });
}

export async function searchTasks(
  request: TaskSearchRequest,
): Promise<TaskSummary[]> {
  return invoke("task_search", { request });
}

export async function searchTaskIds(
  projectId: string,
  query: string,
): Promise<string[]> {
  return invoke("task_search_ids", { projectId, query });
}

export async function createTask(
  request: TaskCreateRequest,
): Promise<TaskSummary> {
  return invoke("task_create", { request });
}

export async function updateTask(
  request: TaskUpdateRequest,
): Promise<TaskSummary> {
  return invoke("task_update", { request });
}

export async function deleteTask(taskId: string): Promise<void> {
  return invoke("task_delete", { taskId });
}

export async function listTaskDependencies(
  projectId: string,
): Promise<TaskDependencySummary[]> {
  return invoke("dependency_list", { projectId });
}

export async function createTaskDependency(
  request: TaskDependencyCreateRequest,
): Promise<TaskDependencySummary> {
  return invoke("dependency_create", { request });
}

export async function deleteTaskDependency(
  dependencyId: string,
): Promise<void> {
  return invoke("dependency_delete", { dependencyId });
}

export async function listRecurringTaskRules(
  projectId: string,
): Promise<RecurringTaskRuleSummary[]> {
  return invoke("task_recurrence_list", { projectId });
}

export async function createRecurringTaskRule(
  request: RecurringTaskRuleCreateRequest,
): Promise<RecurringTaskRuleSummary> {
  return invoke("task_recurrence_create", { request });
}

export async function deleteRecurringTaskRule(ruleId: string): Promise<void> {
  return invoke("task_recurrence_delete", { ruleId });
}

export async function listTeamMembers(): Promise<TeamMemberSummary[]> {
  return invoke("team_member_list");
}

export async function createTeamMember(
  request: TeamMemberCreateRequest,
): Promise<TeamMemberSummary> {
  return invoke("team_member_create", { request });
}

export async function deleteTeamMember(memberId: string): Promise<void> {
  return invoke("team_member_delete", { memberId });
}

export async function listLabels(): Promise<LabelSummary[]> {
  return invoke("label_list");
}

export async function createLabel(
  request: LabelCreateRequest,
): Promise<LabelSummary> {
  return invoke("label_create", { request });
}

export async function deleteLabel(labelId: string): Promise<void> {
  return invoke("label_delete", { labelId });
}

export async function listMilestones(): Promise<MilestoneSummary[]> {
  return invoke("milestone_list");
}

export async function setMilestoneCompleted(
  projectId: string,
  milestoneId: string,
  completed: boolean,
): Promise<MilestoneSummary> {
  return invoke("milestone_set_completed", { projectId, milestoneId, completed });
}

export async function createMilestone(
  request: MilestoneCreateRequest,
): Promise<MilestoneSummary> {
  return invoke("milestone_create", { request });
}

export async function deleteMilestone(milestoneId: string): Promise<void> {
  return invoke("milestone_delete", { milestoneId });
}

export async function listAttachments(
  projectId: string,
): Promise<AttachmentSummary[]> {
  return invoke("attachment_list", { projectId });
}

export async function createAttachment(
  request: AttachmentCreateRequest,
): Promise<AttachmentSummary> {
  return invoke("attachment_create", { request });
}

export async function updateAttachment(
  request: AttachmentUpdateRequest,
): Promise<AttachmentSummary> {
  return invoke("attachment_update", { request });
}

export async function deleteAttachment(attachmentId: string): Promise<void> {
  return invoke("attachment_delete", { attachmentId });
}

export async function openAttachment(attachmentId: string): Promise<void> {
  return invoke("attachment_open", { attachmentId });
}

export async function revealAttachment(attachmentId: string): Promise<void> {
  return invoke("attachment_reveal", { attachmentId });
}

export async function previewAttachment(
  attachmentId: string,
): Promise<AttachmentPreview> {
  return invoke("attachment_preview", { attachmentId });
}

export async function previewImportConflictAttachment(
  attachmentId: string,
): Promise<AttachmentPreview> {
  return invoke("import_conflict_attachment_preview", { attachmentId });
}

export async function openImportConflictAttachment(
  attachmentId: string,
): Promise<void> {
  return invoke("import_conflict_attachment_open", { attachmentId });
}

export async function revealImportConflictAttachment(
  attachmentId: string,
): Promise<void> {
  return invoke("import_conflict_attachment_reveal", { attachmentId });
}

export async function listProjectTemplates(): Promise<
  ProjectTemplateSummary[]
> {
  return invoke("template_list");
}

export async function listAppSettings(): Promise<AppSettingEntry[]> {
  return invoke("settings_list");
}

export async function upsertAppSetting(
  request: AppSettingUpsertRequest,
): Promise<AppSettingEntry> {
  return invoke("settings_upsert", { request });
}

export async function getAppLockStatus(): Promise<AppLockStatus> {
  return invoke("app_lock_status");
}

export async function configureAppLock(
  request: AppLockConfigureRequest,
): Promise<AppLockStatus> {
  return invoke("app_lock_configure", { request });
}

export async function unlockAppLock(
  request: AppLockUnlockRequest,
): Promise<AppLockStatus> {
  return invoke("app_lock_unlock", { request });
}

export async function lockAppLock(): Promise<AppLockStatus> {
  return invoke("app_lock_lock");
}

export async function updaterStatus(): Promise<UpdaterStatusSummary> {
  return invoke("updater_status");
}

export async function checkForUpdate(): Promise<AvailableUpdateSummary | null> {
  return invoke("updater_check");
}

export async function installUpdate(expectedVersion: string): Promise<void> {
  return invoke("updater_install", { expectedVersion });
}

export async function restartForUpdate(): Promise<void> {
  return invoke("updater_restart");
}

export async function timerState(): Promise<TimerStateSummary | null> {
  return invoke("time_timer_state");
}

export async function timeEntries(
  projectId: string,
): Promise<TimeEntrySummary[]> {
  return invoke("time_entry_list", { projectId });
}

export async function startTimer(
  request: TimerStartRequest,
): Promise<TimerStateSummary> {
  return invoke("time_start", { request });
}

export async function pauseTimer(): Promise<TimerStateSummary> {
  return invoke("time_pause");
}

export async function resumeTimer(): Promise<TimerStateSummary> {
  return invoke("time_resume");
}

export async function stopTimer(
  request: TimerStopRequest = {},
): Promise<TimeEntrySummary> {
  return invoke("time_stop", { request });
}

export async function exportProjectPdf(
  request: ExportProjectPdfRequest,
): Promise<ExportArtifact> {
  return invoke("export_project_pdf", { request });
}

export async function exportProjectReportCsv(
  request: ExportProjectReportCsvRequest,
): Promise<ExportArtifact> {
  return invoke("report_project_csv_export", { request });
}

export async function exportProjectReportPdf(
  request: ExportProjectPdfRequest,
): Promise<ExportArtifact> {
  return invoke("report_project_pdf_export", { request });
}

export async function exportProjectBundle(
  request: ExportProjectBundleRequest,
): Promise<ExportArtifact> {
  return invoke("export_project_bundle", { request });
}

export async function exportImportReviewHandoff(
  request: ExportImportReviewHandoffRequest,
): Promise<ExportArtifact> {
  return invoke("export_import_review_handoff", { request });
}

export async function importProjectBundle(
  request: ImportProjectBundleRequest,
): Promise<ImportProjectBundleResult> {
  return invoke("import_project_bundle", { request });
}
