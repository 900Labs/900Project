use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize)]
pub struct WorkspaceStatus {
    pub is_open: bool,
    pub workspace_path: Option<String>,
    pub workspace_name: Option<String>,
    pub encrypted: bool,
    pub device_id: String,
    pub project_count: usize,
    pub task_count: usize,
}

#[derive(Debug, Clone, Serialize)]
pub struct AppOverview {
    pub total_projects: usize,
    pub active_projects: usize,
    pub total_tasks: usize,
    pub overdue_tasks: usize,
}

#[derive(Debug, Clone, Deserialize)]
pub struct WorkspaceCreateRequest {
    pub workspace_path: String,
    pub encrypted: bool,
    pub passphrase: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct WorkspaceOpenRequest {
    pub workspace_path: String,
    pub encrypted: bool,
    pub passphrase: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct ProjectSummary {
    pub id: String,
    pub name: String,
    pub description: Option<String>,
    pub status: String,
    pub template_id: Option<String>,
    pub budget_amount: Option<i64>,
    pub budget_currency: Option<String>,
    pub created_at: i64,
    pub updated_at: i64,
}

#[derive(Debug, Clone, Deserialize)]
pub struct ProjectCreateRequest {
    pub name: String,
    pub description: Option<String>,
    pub template_id: Option<String>,
    pub budget_amount: Option<i64>,
    pub budget_currency: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct ProjectUpdateRequest {
    pub id: String,
    pub name: String,
    pub description: Option<String>,
    pub status: String,
    pub budget_amount: Option<i64>,
    pub budget_currency: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct ProjectDashboard {
    pub project_id: String,
    pub total_tasks: usize,
    pub completed_tasks: usize,
    pub in_progress_tasks: usize,
    pub overdue_tasks: usize,
    pub milestone_count: usize,
    pub tracked_duration_ms: i64,
}

#[derive(Debug, Clone, Serialize)]
pub struct BudgetCategorySummary {
    pub id: String,
    pub project_id: String,
    pub name: String,
    pub amount_minor: i64,
    pub notes: Option<String>,
    pub sort_order: i64,
    pub allocated_minor: i64,
    pub remaining_minor: i64,
    pub actual_minor: i64,
    pub variance_minor: i64,
    pub expense_count: i64,
    pub created_at: i64,
    pub updated_at: i64,
}

#[derive(Debug, Clone, Deserialize)]
pub struct BudgetCategoryCreateRequest {
    pub project_id: String,
    pub name: String,
    pub amount_minor: i64,
    pub notes: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct BudgetAllocationSummary {
    pub id: String,
    pub project_id: String,
    pub category_id: String,
    pub category_name: String,
    pub donor_name: String,
    pub amount_minor: i64,
    pub notes: Option<String>,
    pub created_at: i64,
    pub updated_at: i64,
}

#[derive(Debug, Clone, Deserialize)]
pub struct BudgetAllocationCreateRequest {
    pub project_id: String,
    pub category_id: String,
    pub donor_name: String,
    pub amount_minor: i64,
    pub notes: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct BudgetExpenseEntrySummary {
    pub id: String,
    pub project_id: String,
    pub category_id: String,
    pub category_name: String,
    pub donor_name: Option<String>,
    pub description: String,
    pub amount_minor: i64,
    pub spent_on: String,
    pub notes: Option<String>,
    pub created_at: i64,
    pub updated_at: i64,
}

#[derive(Debug, Clone, Deserialize)]
pub struct BudgetExpenseEntryCreateRequest {
    pub project_id: String,
    pub category_id: String,
    pub donor_name: Option<String>,
    pub description: String,
    pub amount_minor: i64,
    pub spent_on: String,
    pub notes: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct ProjectBudgetSnapshot {
    pub project_id: String,
    pub budget_amount: Option<i64>,
    pub budget_currency: Option<String>,
    pub category_total_minor: i64,
    pub allocation_total_minor: i64,
    pub actual_total_minor: i64,
    pub donor_linked_actual_total_minor: i64,
    pub unlinked_actual_total_minor: i64,
    pub unassigned_minor: Option<i64>,
    pub budget_variance_minor: Option<i64>,
    pub funding_variance_minor: i64,
    pub categories: Vec<BudgetCategorySummary>,
    pub allocations: Vec<BudgetAllocationSummary>,
    pub expenses: Vec<BudgetExpenseEntrySummary>,
}

#[derive(Debug, Clone, Serialize)]
pub struct BurndownPoint {
    pub date: String,
    pub remaining_tasks: i64,
}

#[derive(Debug, Clone, Serialize)]
pub struct BurnupPoint {
    pub date: String,
    pub scope_total: i64,
    pub completed_total: i64,
}

#[derive(Debug, Clone, Serialize)]
pub struct VelocityBucket {
    pub week_start: String,
    pub week_end: String,
    pub completed_task_count: i64,
    pub completed_estimated_minutes: i64,
}

#[derive(Debug, Clone, Serialize)]
pub struct UtilizationSummary {
    pub member_id: Option<String>,
    pub member_name: String,
    // Preserve the original CSV value, but translate generated fallback names
    // without confusing them with a member literally named "Unassigned".
    #[serde(skip)]
    pub(crate) member_name_missing: bool,
    pub tracked_minutes: i64,
    pub available_minutes: i64,
    pub utilization_ratio: f64,
}

#[derive(Debug, Clone, Serialize)]
pub struct CalendarEventSummary {
    pub id: String,
    pub source_type: String,
    pub source_id: String,
    pub title: String,
    pub date: String,
    pub status: String,
    pub assignee_name: Option<String>,
    pub priority: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct ProjectWorkCalendarSummary {
    pub id: Option<String>,
    pub project_id: String,
    pub name: String,
    pub working_weekdays: Vec<u8>,
    pub holiday_dates: Vec<String>,
    pub default_daily_capacity_minutes: i64,
    pub is_default: bool,
    pub created_at: Option<i64>,
    pub updated_at: Option<i64>,
}

#[derive(Debug, Clone, Serialize)]
pub struct ProjectCapacityProfileSummary {
    pub id: String,
    pub project_id: String,
    pub member_id: String,
    pub member_name: Option<String>,
    pub daily_capacity_minutes: i64,
    pub notes: Option<String>,
    pub created_at: i64,
    pub updated_at: i64,
}

#[derive(Debug, Clone, Serialize)]
pub struct ProjectScheduleSummary {
    pub project_id: String,
    pub work_calendar: ProjectWorkCalendarSummary,
    pub capacity_profiles: Vec<ProjectCapacityProfileSummary>,
    pub utilization_window_start: String,
    pub utilization_window_end: String,
    pub working_day_count: i64,
    pub window_holiday_dates: Vec<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct ProjectReportSnapshot {
    pub project_id: String,
    pub project_name: String,
    pub project_status: String,
    pub generated_at: i64,
    pub dashboard: ProjectDashboard,
    pub budget_amount: Option<i64>,
    pub budget_currency: Option<String>,
    pub funded_minor: i64,
    pub actual_minor: i64,
    pub budget_variance_minor: Option<i64>,
    pub funding_variance_minor: i64,
    pub budget: ProjectBudgetSnapshot,
    pub burndown: Vec<BurndownPoint>,
    pub burnup: Vec<BurnupPoint>,
    pub velocity: Vec<VelocityBucket>,
    pub utilization: Vec<UtilizationSummary>,
    pub schedule: ProjectScheduleSummary,
    pub calendar_events: Vec<CalendarEventSummary>,
    pub whatsapp_share_text: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct TaskSummary {
    pub id: String,
    pub project_id: String,
    pub parent_id: Option<String>,
    pub title: String,
    pub description: Option<String>,
    pub status: String,
    pub priority: String,
    pub position: i64,
    pub assignee_id: Option<String>,
    pub start_date: Option<String>,
    pub due_date: Option<String>,
    pub estimated_minutes: Option<i64>,
    pub created_at: i64,
    pub updated_at: i64,
}

#[derive(Debug, Clone, Serialize)]
pub struct TaskTreeNode {
    pub id: String,
    pub project_id: String,
    pub parent_id: Option<String>,
    pub title: String,
    pub status: String,
    pub priority: String,
    pub position: i64,
    pub assignee_id: Option<String>,
    pub due_date: Option<String>,
    pub depth: usize,
    pub path: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct TaskDependencySummary {
    pub id: String,
    pub predecessor_id: String,
    pub predecessor_title: String,
    pub successor_id: String,
    pub successor_title: String,
    pub dependency_type: String,
    pub lag_minutes: i64,
    pub version: i64,
}

#[derive(Debug, Clone, Deserialize)]
pub struct TaskCreateRequest {
    pub project_id: String,
    pub parent_id: Option<String>,
    pub title: String,
    pub description: Option<String>,
    pub status: Option<String>,
    pub priority: Option<String>,
    pub start_date: Option<String>,
    pub due_date: Option<String>,
    pub estimated_minutes: Option<i64>,
    pub assignee_id: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct TaskUpdateRequest {
    pub id: String,
    pub project_id: String,
    pub parent_id: Option<String>,
    pub title: String,
    pub description: Option<String>,
    pub status: String,
    pub priority: String,
    pub position: i64,
    pub assignee_id: Option<String>,
    pub start_date: Option<String>,
    pub due_date: Option<String>,
    pub estimated_minutes: Option<i64>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct TaskSearchRequest {
    pub query: String,
    pub project_id: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct TaskDependencyCreateRequest {
    pub predecessor_id: String,
    pub successor_id: String,
    pub dependency_type: Option<String>,
    pub lag_minutes: Option<i64>,
}

#[derive(Debug, Clone, Serialize)]
pub struct RecurringTaskRuleSummary {
    pub id: String,
    pub project_id: String,
    pub title: String,
    pub description: Option<String>,
    pub status: String,
    pub priority: String,
    pub assignee_id: Option<String>,
    pub estimated_minutes: Option<i64>,
    pub frequency: String,
    pub interval_count: i64,
    pub next_run_date: String,
    pub last_run_date: Option<String>,
    pub start_date_offset_days: i64,
    pub due_date_offset_days: Option<i64>,
    pub active: bool,
    pub created_at: i64,
    pub updated_at: i64,
}

#[derive(Debug, Clone, Deserialize)]
pub struct RecurringTaskRuleCreateRequest {
    pub project_id: String,
    pub title: String,
    pub description: Option<String>,
    pub status: Option<String>,
    pub priority: Option<String>,
    pub assignee_id: Option<String>,
    pub estimated_minutes: Option<i64>,
    pub frequency: String,
    pub interval_count: Option<i64>,
    pub next_run_date: String,
    pub start_date_offset_days: Option<i64>,
    pub due_date_offset_days: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RecurringTaskRuleRecord {
    pub id: String,
    pub project_id: String,
    pub title: String,
    pub description: Option<String>,
    pub status: String,
    pub priority: String,
    pub assignee_id: Option<String>,
    pub estimated_minutes: Option<i64>,
    pub frequency: String,
    pub interval_count: i64,
    pub next_run_date: String,
    pub last_run_date: Option<String>,
    pub start_date_offset_days: i64,
    pub due_date_offset_days: Option<i64>,
    pub active: bool,
    pub device_id: String,
    pub version: i64,
    pub deleted_at: Option<i64>,
    pub created_by: Option<String>,
    pub updated_by: Option<String>,
    pub created_at: i64,
    pub updated_at: i64,
}

#[derive(Debug, Clone, Serialize)]
pub struct TeamMemberSummary {
    pub id: String,
    pub name: String,
    pub email: Option<String>,
    pub role: String,
    pub avatar_color: Option<String>,
    pub created_at: i64,
}

#[derive(Debug, Clone, Deserialize)]
pub struct TeamMemberCreateRequest {
    pub name: String,
    pub email: Option<String>,
    pub role: Option<String>,
    pub avatar_color: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct ProjectWorkCalendarUpsertRequest {
    pub project_id: String,
    pub name: String,
    pub working_weekdays: Vec<u8>,
    pub holiday_dates: Vec<String>,
    pub default_daily_capacity_minutes: i64,
}

#[derive(Debug, Clone, Deserialize)]
pub struct ProjectCapacityProfileUpsertRequest {
    pub project_id: String,
    pub member_id: String,
    pub daily_capacity_minutes: i64,
    pub notes: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct ProjectCapacityProfileDeleteRequest {
    pub project_id: String,
    pub member_id: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct LabelSummary {
    pub id: String,
    pub name: String,
    pub color: String,
    pub project_id: Option<String>,
    pub created_at: i64,
    pub updated_at: i64,
}

#[derive(Debug, Clone, Deserialize)]
pub struct LabelCreateRequest {
    pub project_id: Option<String>,
    pub name: String,
    pub color: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct MilestoneSummary {
    pub id: String,
    pub project_id: String,
    pub title: String,
    pub due_date: Option<String>,
    pub status: String,
    pub created_at: i64,
}

#[derive(Debug, Clone, Deserialize)]
pub struct MilestoneCreateRequest {
    pub project_id: String,
    pub title: String,
    pub due_date: Option<String>,
    pub status: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct AttachmentSummary {
    pub id: String,
    pub project_id: String,
    pub task_id: Option<String>,
    pub task_title: Option<String>,
    pub file_name: String,
    pub media_type: Option<String>,
    pub byte_size: i64,
    pub sha256: String,
    pub storage_path: String,
    pub created_at: i64,
    pub updated_at: i64,
}

#[derive(Debug, Clone, Serialize)]
pub struct AttachmentConflictPreview {
    pub file_name: String,
    pub media_type: Option<String>,
    pub byte_size: i64,
    pub sha256: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct AttachmentPreview {
    pub display_name: String,
    pub media_type: Option<String>,
    pub byte_size: i64,
    pub kind: String,
    pub reason: Option<String>,
    pub data_url: Option<String>,
    pub text_content: Option<String>,
    pub truncated: bool,
}

#[derive(Debug, Clone, Deserialize)]
pub struct AttachmentCreateRequest {
    pub project_id: String,
    pub task_id: Option<String>,
    pub source_path: String,
    pub file_name: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct AttachmentUpdateRequest {
    pub id: String,
    pub project_id: String,
    pub task_id: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct ProjectTemplateSummary {
    pub id: String,
    pub name: String,
    pub description: Option<String>,
    pub sector: Option<String>,
    pub columns_json: String,
    pub default_labels_json: Option<String>,
    pub starter_task_count: usize,
    pub starter_milestone_count: usize,
    pub starter_label_count: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct AppSettingEntry {
    pub key: String,
    pub value: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct AppSettingUpsertRequest {
    pub key: String,
    pub value: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct AppLockStatus {
    pub enabled: bool,
    pub locked: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum UpdaterDisabledReason {
    MissingPublicKey,
    MissingEndpoints,
    WindowsOfflineVariant,
}

#[derive(Debug, Clone, Serialize)]
pub struct UpdaterStatusSummary {
    pub current_version: String,
    pub platform: String,
    pub enabled: bool,
    pub disabled_reason: Option<UpdaterDisabledReason>,
}

#[derive(Debug, Clone, Serialize)]
pub struct AvailableUpdateSummary {
    pub version: String,
    pub current_version: String,
    pub notes: Option<String>,
    pub published_at: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct AppLockConfigureRequest {
    pub enabled: bool,
    pub pin: Option<String>,
    pub current_pin: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct AppLockUnlockRequest {
    pub pin: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct TimerStateSummary {
    pub task_id: String,
    pub task_title: String,
    pub project_id: String,
    pub member_id: Option<String>,
    pub state: String,
    pub started_at: i64,
    pub paused_at: Option<i64>,
    pub running_since: Option<i64>,
    pub accumulated_ms: i64,
}

#[derive(Debug, Clone, Deserialize)]
pub struct TimerStartRequest {
    pub task_id: String,
    pub member_id: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct TimerStopRequest {
    pub description: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct TimeEntrySummary {
    pub id: String,
    pub task_id: String,
    pub task_title: String,
    pub member_id: Option<String>,
    pub member_name: Option<String>,
    pub started_at: i64,
    pub ended_at: Option<i64>,
    pub duration_ms: i64,
    pub description: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct ExportProjectReportCsvRequest {
    pub project_id: String,
    pub output_path: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct ExportProjectPdfRequest {
    pub project_id: String,
    pub output_path: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct ExportArtifact {
    pub path: String,
    pub bytes_written: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct ImportReviewHandoffStrategySummary {
    pub strategy: ImportConflictResolutionStrategy,
    pub count: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct ImportReviewHandoffSummary {
    pub applied_entity_count: usize,
    pub skipped_entity_count: usize,
    pub imported_change_log_count: usize,
    pub resolved_entity_count: usize,
    pub total_conflict_count: usize,
    pub selected_resolution_count: usize,
    pub unresolved_conflict_count: usize,
    pub strategy_summary: Vec<ImportReviewHandoffStrategySummary>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct ImportReviewHandoffResolution {
    pub entity_type: String,
    pub entity_id: String,
    pub display_name: Option<String>,
    pub reason: String,
    pub local_version: Option<i64>,
    pub incoming_version: i64,
    pub local_change_id: Option<String>,
    pub incoming_change_id: Option<String>,
    pub strategy: ImportConflictResolutionStrategy,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct ImportReviewHandoffArtifact {
    pub project_id: String,
    pub project_name: String,
    pub summary: ImportReviewHandoffSummary,
    pub resolutions: Vec<ImportReviewHandoffResolution>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct ExportImportReviewHandoffRequest {
    pub output_path: String,
    pub artifact: ImportReviewHandoffArtifact,
}

#[derive(Debug, Clone, Deserialize)]
pub struct WorkspaceBackupRequest {
    pub output_path: String,
}

#[derive(Serialize)]
pub struct BackupReceipt {
    #[serde(flatten)]
    pub artifact: ExportArtifact,
    pub recorded_at: Option<i64>,
}

#[derive(Deserialize)]
pub struct BackupRecoveryRequest {
    pub backup_path: String,
    pub encrypted: bool,
    pub passphrase: Option<String>,
    pub pin: Option<String>,
}

#[derive(Deserialize)]
pub struct BackupRestoreRequest {
    #[serde(flatten)]
    pub backup: BackupRecoveryRequest,
    pub output_path: String,
    pub fingerprint: String,
}

#[derive(Debug, Serialize, PartialEq, Eq)]
pub struct BackupVerification {
    pub project_count: usize,
    pub task_count: usize,
    pub attachment_count: usize,
    pub attachment_bytes: u64,
    pub encrypted: bool,
    pub fingerprint: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct ExportSupportBundleRequest {
    pub output_path: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct WorkspaceIntegrityAuditReport {
    pub format_version: u32,
    pub generated_at: i64,
    pub healthy: bool,
    pub total_findings: usize,
    pub blocking_finding_count: usize,
    pub repairable_finding_count: usize,
    pub findings: Vec<WorkspaceIntegrityFinding>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct WorkspaceIntegrityFinding {
    pub code: String,
    pub level: String,
    pub blocking: bool,
    pub repairable: bool,
    pub repair_action: Option<String>,
    pub message: String,
    pub evidence: Vec<WorkspaceIntegrityFindingEvidence>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct WorkspaceIntegrityFindingEvidence {
    pub subject_type: String,
    pub subject_id: String,
    pub detail: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct WorkspaceIntegrityRepairRequest {
    pub action: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct WorkspaceIntegrityRepairResult {
    pub action: String,
    pub repaired_count: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct SupportBundleArtifact {
    pub format_version: u32,
    pub app: SupportBundleAppSummary,
    pub workspace: SupportBundleWorkspaceSummary,
    pub settings: SupportBundleSettingsSummary,
    pub repo_evidence: SupportBundleRepoEvidenceSummary,
    pub diagnostics: Vec<SupportBundleDiagnosticEntry>,
    pub redactions: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct SupportBundleAppSummary {
    pub version: String,
    pub platform: String,
    pub arch: String,
    pub updater: SupportBundleUpdaterSummary,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct SupportBundleUpdaterSummary {
    pub current_version: String,
    pub platform: String,
    pub enabled: bool,
    pub disabled_reason: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct SupportBundleWorkspaceSummary {
    pub encrypted: bool,
    pub lock_enabled: bool,
    pub lock_session_locked: bool,
    pub total_projects: usize,
    pub active_projects: usize,
    pub total_tasks: usize,
    pub overdue_tasks: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct SupportBundleSettingsSummary {
    pub total_settings: usize,
    pub included_settings: Vec<AppSettingEntry>,
    pub redacted_keys: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct SupportBundleRepoEvidenceSummary {
    pub release_evidence_ledger: SupportBundleEvidencePointer,
    pub transfer_fixture_catalog: SupportBundleEvidencePointer,
    pub performance_report: SupportBundleEvidencePointer,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct SupportBundleEvidencePointer {
    pub available: bool,
    pub workspace_relative_path: String,
    pub size_bytes: Option<u64>,
    pub sha256: Option<String>,
    pub facts: Vec<SupportBundleFact>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct SupportBundleFact {
    pub key: String,
    pub value: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct SupportBundleDiagnosticEntry {
    pub source: String,
    pub level: String,
    pub code: String,
    pub message: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct ExportProjectBundleRequest {
    pub project_id: String,
    pub output_path: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct ImportProjectBundleRequest {
    pub input_path: String,
    #[serde(default)]
    pub resolutions: Vec<ImportConflictResolution>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum ImportConflictResolutionStrategy {
    KeepLocal,
    UseIncoming,
    KeepLocalFile,
    UseIncomingFile,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct ImportConflictResolution {
    pub entity_type: String,
    pub entity_id: String,
    pub reason: String,
    pub local_version: Option<i64>,
    pub incoming_version: i64,
    pub local_change_id: Option<String>,
    pub incoming_change_id: Option<String>,
    pub strategy: ImportConflictResolutionStrategy,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ManifestFileEntry {
    pub path: String,
    pub sha256: String,
    pub bytes: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExportManifest {
    pub format_version: u32,
    pub schema_version: u32,
    pub project_id: String,
    pub project_name: String,
    pub exported_at: i64,
    pub files: Vec<ManifestFileEntry>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProjectRecord {
    pub id: String,
    pub name: String,
    pub description: Option<String>,
    pub status: String,
    pub template_id: Option<String>,
    pub budget_amount: Option<i64>,
    pub budget_currency: Option<String>,
    pub metadata: String,
    pub device_id: String,
    pub version: i64,
    pub deleted_at: Option<i64>,
    pub created_by: Option<String>,
    pub updated_by: Option<String>,
    pub created_at: i64,
    pub updated_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TeamMemberRecord {
    pub id: String,
    pub name: String,
    pub email: Option<String>,
    pub role: String,
    pub avatar_color: Option<String>,
    pub metadata: String,
    pub device_id: String,
    pub version: i64,
    pub deleted_at: Option<i64>,
    pub created_by: Option<String>,
    pub updated_by: Option<String>,
    pub created_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TaskRecord {
    pub id: String,
    pub project_id: String,
    pub parent_id: Option<String>,
    pub title: String,
    pub description: Option<String>,
    pub status: String,
    pub priority: String,
    pub position: i64,
    pub assignee_id: Option<String>,
    pub start_date: Option<String>,
    pub due_date: Option<String>,
    pub estimated_minutes: Option<i64>,
    #[serde(default)]
    pub recurrence_rule_id: Option<String>,
    #[serde(default)]
    pub recurrence_key: Option<String>,
    pub metadata: String,
    pub device_id: String,
    pub version: i64,
    pub deleted_at: Option<i64>,
    pub created_by: Option<String>,
    pub updated_by: Option<String>,
    pub created_at: i64,
    pub updated_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BudgetCategoryRecord {
    pub id: String,
    pub project_id: String,
    pub name: String,
    pub amount_minor: i64,
    pub notes: Option<String>,
    pub sort_order: i64,
    pub device_id: String,
    pub version: i64,
    pub deleted_at: Option<i64>,
    pub created_by: Option<String>,
    pub updated_by: Option<String>,
    pub created_at: i64,
    pub updated_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BudgetAllocationRecord {
    pub id: String,
    pub project_id: String,
    pub category_id: String,
    pub donor_name: String,
    pub amount_minor: i64,
    pub notes: Option<String>,
    pub device_id: String,
    pub version: i64,
    pub deleted_at: Option<i64>,
    pub created_by: Option<String>,
    pub updated_by: Option<String>,
    pub created_at: i64,
    pub updated_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BudgetExpenseEntryRecord {
    pub id: String,
    pub project_id: String,
    pub category_id: String,
    pub donor_name: Option<String>,
    pub description: String,
    pub amount_minor: i64,
    pub spent_on: String,
    pub notes: Option<String>,
    pub device_id: String,
    pub version: i64,
    pub deleted_at: Option<i64>,
    pub created_by: Option<String>,
    pub updated_by: Option<String>,
    pub created_at: i64,
    pub updated_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProjectWorkCalendarRecord {
    pub id: String,
    pub project_id: String,
    pub name: String,
    pub working_weekdays_json: String,
    pub holiday_dates_json: String,
    pub default_daily_capacity_minutes: i64,
    pub device_id: String,
    pub version: i64,
    pub deleted_at: Option<i64>,
    pub created_by: Option<String>,
    pub updated_by: Option<String>,
    pub created_at: i64,
    pub updated_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProjectCapacityProfileRecord {
    pub id: String,
    pub project_id: String,
    pub member_id: String,
    pub daily_capacity_minutes: i64,
    pub notes: Option<String>,
    pub device_id: String,
    pub version: i64,
    pub deleted_at: Option<i64>,
    pub created_by: Option<String>,
    pub updated_by: Option<String>,
    pub created_at: i64,
    pub updated_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TaskDependencyRecord {
    pub id: String,
    pub predecessor_id: String,
    pub successor_id: String,
    pub dependency_type: String,
    pub lag_minutes: i64,
    pub device_id: String,
    pub version: i64,
    pub deleted_at: Option<i64>,
    pub created_by: Option<String>,
    pub updated_by: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MilestoneRecord {
    pub id: String,
    pub project_id: String,
    pub title: String,
    pub due_date: Option<String>,
    pub status: String,
    pub device_id: String,
    pub version: i64,
    pub deleted_at: Option<i64>,
    pub created_by: Option<String>,
    pub updated_by: Option<String>,
    pub created_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LabelRecord {
    pub id: String,
    pub name: String,
    pub color: String,
    pub project_id: Option<String>,
    pub device_id: String,
    pub version: i64,
    pub deleted_at: Option<i64>,
    pub created_by: Option<String>,
    pub updated_by: Option<String>,
    pub created_at: i64,
    pub updated_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TaskLabelRecord {
    pub task_id: String,
    pub label_id: String,
    pub device_id: String,
    pub version: i64,
    pub deleted_at: Option<i64>,
    pub created_by: Option<String>,
    pub updated_by: Option<String>,
    pub created_at: i64,
    pub updated_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TimeEntryRecord {
    pub id: String,
    pub task_id: String,
    pub member_id: Option<String>,
    pub started_at: i64,
    pub ended_at: Option<i64>,
    pub duration_ms: Option<i64>,
    pub description: Option<String>,
    pub metadata: String,
    pub device_id: String,
    pub version: i64,
    pub deleted_at: Option<i64>,
    pub created_by: Option<String>,
    pub updated_by: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AttachmentRecord {
    pub id: String,
    pub project_id: String,
    pub task_id: Option<String>,
    pub file_name: String,
    pub media_type: Option<String>,
    pub byte_size: i64,
    pub sha256: String,
    pub device_id: String,
    pub version: i64,
    pub deleted_at: Option<i64>,
    pub created_by: Option<String>,
    pub updated_by: Option<String>,
    pub created_at: i64,
    pub updated_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ChangeLogEntryRecord {
    pub id: String,
    pub entity_type: String,
    pub entity_id: String,
    pub operation: String,
    pub field_changes: Option<String>,
    pub device_id: String,
    pub actor_id: Option<String>,
    pub timestamp: i64,
    pub version: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProjectBundlePayload {
    pub project: ProjectRecord,
    pub team_members: Vec<TeamMemberRecord>,
    pub tasks: Vec<TaskRecord>,
    #[serde(default)]
    pub recurring_task_rules: Vec<RecurringTaskRuleRecord>,
    #[serde(default)]
    pub project_work_calendars: Vec<ProjectWorkCalendarRecord>,
    #[serde(default)]
    pub project_capacity_profiles: Vec<ProjectCapacityProfileRecord>,
    #[serde(default)]
    pub budget_categories: Vec<BudgetCategoryRecord>,
    #[serde(default)]
    pub budget_allocations: Vec<BudgetAllocationRecord>,
    #[serde(default)]
    pub budget_expense_entries: Vec<BudgetExpenseEntryRecord>,
    pub task_dependencies: Vec<TaskDependencyRecord>,
    pub milestones: Vec<MilestoneRecord>,
    pub labels: Vec<LabelRecord>,
    pub task_labels: Vec<TaskLabelRecord>,
    pub time_entries: Vec<TimeEntryRecord>,
    #[serde(default)]
    pub attachments: Vec<AttachmentRecord>,
    pub change_log: Vec<ChangeLogEntryRecord>,
}

#[derive(Debug, Clone, Serialize)]
pub struct ConflictFieldDiff {
    pub field: String,
    pub label: String,
    pub local_value: Option<String>,
    pub incoming_value: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct ConflictSummary {
    pub entity_type: String,
    pub entity_id: String,
    pub reason: String,
    pub local_version: Option<i64>,
    pub incoming_version: i64,
    pub local_change_id: Option<String>,
    pub incoming_change_id: Option<String>,
    pub local_operation: Option<String>,
    pub incoming_operation: Option<String>,
    pub display_name: Option<String>,
    pub project_id: Option<String>,
    pub related_task_id: Option<String>,
    pub incoming_attachment: Option<AttachmentConflictPreview>,
    pub field_diffs: Vec<ConflictFieldDiff>,
}

#[derive(Debug, Clone, Serialize)]
pub struct ImportProjectBundleResult {
    pub project_id: String,
    pub project_name: String,
    pub applied_entity_count: usize,
    pub skipped_entity_count: usize,
    pub imported_change_log_count: usize,
    pub resolved_entity_count: usize,
    pub conflicts: Vec<ConflictSummary>,
}
