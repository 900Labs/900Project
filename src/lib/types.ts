export interface WorkspaceStatus {
  is_open: boolean;
  workspace_path: string | null;
  workspace_name: string | null;
  encrypted: boolean;
  device_id: string;
  project_count: number;
  task_count: number;
}

export interface AppOverview {
  total_projects: number;
  active_projects: number;
  total_tasks: number;
  overdue_tasks: number;
}

export interface WorkspaceCreateRequest {
  workspace_path: string;
  encrypted: boolean;
  passphrase?: string | null;
}

export interface WorkspaceOpenRequest {
  workspace_path: string;
  encrypted: boolean;
  passphrase?: string | null;
}

export interface ProjectSummary {
  id: string;
  name: string;
  description: string | null;
  status: string;
  template_id: string | null;
  budget_amount: number | null;
  budget_currency: string | null;
  created_at: number;
  updated_at: number;
}

export interface ProjectCreateRequest {
  name: string;
  description?: string | null;
  template_id?: string | null;
  budget_amount?: number | null;
  budget_currency?: string | null;
}

export interface ProjectUpdateRequest {
  id: string;
  name: string;
  description?: string | null;
  status: string;
  budget_amount?: number | null;
  budget_currency?: string | null;
}

export interface ProjectWorkCalendarUpsertRequest {
  project_id: string;
  name: string;
  working_weekdays: number[];
  holiday_dates: string[];
  default_daily_capacity_minutes: number;
}

export interface ProjectCapacityProfileUpsertRequest {
  project_id: string;
  member_id: string;
  daily_capacity_minutes: number;
  notes?: string | null;
}

export interface ProjectCapacityProfileDeleteRequest {
  project_id: string;
  member_id: string;
}

export interface ProjectDashboard {
  project_id: string;
  total_tasks: number;
  completed_tasks: number;
  in_progress_tasks: number;
  overdue_tasks: number;
  milestone_count: number;
  tracked_duration_ms: number;
}

export interface BudgetCategorySummary {
  id: string;
  project_id: string;
  name: string;
  amount_minor: number;
  notes: string | null;
  sort_order: number;
  allocated_minor: number;
  remaining_minor: number;
  actual_minor: number;
  variance_minor: number;
  expense_count: number;
  created_at: number;
  updated_at: number;
}

export interface BudgetCategoryCreateRequest {
  project_id: string;
  name: string;
  amount_minor: number;
  notes?: string | null;
}

export interface BudgetAllocationSummary {
  id: string;
  project_id: string;
  category_id: string;
  category_name: string;
  donor_name: string;
  amount_minor: number;
  notes: string | null;
  created_at: number;
  updated_at: number;
}

export interface BudgetAllocationCreateRequest {
  project_id: string;
  category_id: string;
  donor_name: string;
  amount_minor: number;
  notes?: string | null;
}

export interface BudgetExpenseEntrySummary {
  id: string;
  project_id: string;
  category_id: string;
  category_name: string;
  donor_name: string | null;
  description: string;
  amount_minor: number;
  spent_on: string;
  notes: string | null;
  created_at: number;
  updated_at: number;
}

export interface BudgetExpenseEntryCreateRequest {
  project_id: string;
  category_id: string;
  donor_name?: string | null;
  description: string;
  amount_minor: number;
  spent_on: string;
  notes?: string | null;
}

export interface ProjectBudgetSnapshot {
  project_id: string;
  budget_amount: number | null;
  budget_currency: string | null;
  category_total_minor: number;
  allocation_total_minor: number;
  actual_total_minor: number;
  donor_linked_actual_total_minor: number;
  unlinked_actual_total_minor: number;
  unassigned_minor: number | null;
  budget_variance_minor: number | null;
  funding_variance_minor: number;
  categories: BudgetCategorySummary[];
  allocations: BudgetAllocationSummary[];
  expenses: BudgetExpenseEntrySummary[];
}

export interface BurndownPoint {
  date: string;
  remaining_tasks: number;
}

export interface BurnupPoint {
  date: string;
  scope_total: number;
  completed_total: number;
}

export interface VelocityBucket {
  week_start: string;
  week_end: string;
  completed_task_count: number;
  completed_estimated_minutes: number;
}

export interface UtilizationSummary {
  member_id: string | null;
  member_name: string;
  tracked_minutes: number;
  available_minutes: number;
  utilization_ratio: number;
}

export interface CalendarEventSummary {
  id: string;
  source_type: string;
  source_id: string;
  title: string;
  date: string;
  status: string;
  assignee_name: string | null;
  priority: string | null;
}

export interface ProjectWorkCalendarSummary {
  id: string | null;
  project_id: string;
  name: string;
  working_weekdays: number[];
  holiday_dates: string[];
  default_daily_capacity_minutes: number;
  is_default: boolean;
  created_at: number | null;
  updated_at: number | null;
}

export interface ProjectCapacityProfileSummary {
  id: string;
  project_id: string;
  member_id: string;
  member_name: string | null;
  daily_capacity_minutes: number;
  notes: string | null;
  created_at: number;
  updated_at: number;
}

export interface ProjectScheduleSummary {
  project_id: string;
  work_calendar: ProjectWorkCalendarSummary;
  capacity_profiles: ProjectCapacityProfileSummary[];
  utilization_window_start: string;
  utilization_window_end: string;
  working_day_count: number;
  window_holiday_dates: string[];
}

export interface ProjectReportSnapshot {
  project_id: string;
  project_name: string;
  project_status: string;
  generated_at: number;
  dashboard: ProjectDashboard;
  budget_amount: number | null;
  budget_currency: string | null;
  funded_minor: number;
  actual_minor: number;
  budget_variance_minor: number | null;
  funding_variance_minor: number;
  budget: ProjectBudgetSnapshot;
  burndown: BurndownPoint[];
  burnup: BurnupPoint[];
  velocity: VelocityBucket[];
  schedule: ProjectScheduleSummary;
  utilization: UtilizationSummary[];
  calendar_events: CalendarEventSummary[];
  whatsapp_share_text: string;
}

export interface TaskSummary {
  id: string;
  project_id: string;
  parent_id: string | null;
  title: string;
  description: string | null;
  status: string;
  priority: string;
  position: number;
  assignee_id: string | null;
  start_date: string | null;
  due_date: string | null;
  estimated_minutes: number | null;
  created_at: number;
  updated_at: number;
}

export interface TaskTreeNode {
  id: string;
  project_id: string;
  parent_id: string | null;
  title: string;
  status: string;
  priority: string;
  position: number;
  assignee_id: string | null;
  due_date: string | null;
  depth: number;
  path: string;
}

export interface TaskCreateRequest {
  project_id: string;
  parent_id?: string | null;
  title: string;
  description?: string | null;
  status?: string | null;
  priority?: string | null;
  assignee_id?: string | null;
  start_date?: string | null;
  due_date?: string | null;
  estimated_minutes?: number | null;
}

export interface TaskUpdateRequest {
  id: string;
  project_id: string;
  parent_id?: string | null;
  title: string;
  description?: string | null;
  status: string;
  priority: string;
  position: number;
  assignee_id?: string | null;
  start_date?: string | null;
  due_date?: string | null;
  estimated_minutes?: number | null;
}

export interface TaskSearchRequest {
  query: string;
  project_id?: string | null;
}

export interface TaskDependencySummary {
  id: string;
  predecessor_id: string;
  predecessor_title: string;
  successor_id: string;
  successor_title: string;
  dependency_type: string;
  lag_minutes: number;
  version: number;
}

export interface TaskDependencyCreateRequest {
  predecessor_id: string;
  successor_id: string;
  dependency_type?: string | null;
  lag_minutes?: number | null;
}

export interface RecurringTaskRuleSummary {
  id: string;
  project_id: string;
  title: string;
  description: string | null;
  status: string;
  priority: string;
  assignee_id: string | null;
  estimated_minutes: number | null;
  frequency: string;
  interval_count: number;
  next_run_date: string;
  last_run_date: string | null;
  start_date_offset_days: number;
  due_date_offset_days: number | null;
  active: boolean;
  created_at: number;
  updated_at: number;
}

export interface RecurringTaskRuleCreateRequest {
  project_id: string;
  title: string;
  description?: string | null;
  status?: string | null;
  priority?: string | null;
  assignee_id?: string | null;
  estimated_minutes?: number | null;
  frequency: string;
  interval_count?: number | null;
  next_run_date: string;
  start_date_offset_days?: number | null;
  due_date_offset_days?: number | null;
}

export interface TeamMemberSummary {
  id: string;
  name: string;
  email: string | null;
  role: string;
  avatar_color: string | null;
  created_at: number;
}

export interface TeamMemberCreateRequest {
  name: string;
  email?: string | null;
  role?: string | null;
  avatar_color?: string | null;
}

export interface LabelSummary {
  id: string;
  name: string;
  color: string;
  project_id: string | null;
  created_at: number;
  updated_at: number;
}

export interface LabelCreateRequest {
  name: string;
  color: string;
  project_id?: string | null;
}

export interface MilestoneSummary {
  id: string;
  project_id: string;
  title: string;
  due_date: string | null;
  status: string;
  created_at: number;
}

export interface MilestoneCreateRequest {
  project_id: string;
  title: string;
  due_date?: string | null;
  status?: string | null;
}

export interface AttachmentSummary {
  id: string;
  project_id: string;
  task_id: string | null;
  task_title: string | null;
  file_name: string;
  media_type: string | null;
  byte_size: number;
  sha256: string;
  storage_path: string;
  created_at: number;
  updated_at: number;
}

export interface AttachmentConflictPreview {
  file_name: string;
  media_type: string | null;
  byte_size: number;
  sha256: string;
}

export interface AttachmentPreview {
  display_name: string;
  media_type: string | null;
  byte_size: number;
  kind: "image" | "pdf" | "text" | "unsupported";
  reason:
    | "too_large"
    | "unsupported_type"
    | "archive_file"
    | "office_document"
    | "media_file"
    | "binary_text"
    | null;
  data_url: string | null;
  text_content: string | null;
  truncated: boolean;
}

export interface AttachmentCreateRequest {
  project_id: string;
  task_id?: string | null;
  source_path: string;
  file_name?: string | null;
}

export interface AttachmentUpdateRequest {
  id: string;
  project_id: string;
  task_id?: string | null;
}

export interface ProjectTemplateSummary {
  id: string;
  name: string;
  description: string | null;
  sector: string | null;
  columns_json: string;
  default_labels_json: string | null;
  starter_task_count?: number;
  starter_milestone_count?: number;
  starter_label_count?: number;
}

export interface AppSettingEntry {
  key: string;
  value: string;
}

export interface AppSettingUpsertRequest {
  key: string;
  value: string;
}

export interface AppLockStatus {
  enabled: boolean;
  locked: boolean;
}

export type UpdaterDisabledReason =
  | "missing_public_key"
  | "missing_endpoints"
  | "windows_offline_variant";

export interface UpdaterStatusSummary {
  current_version: string;
  platform: string;
  enabled: boolean;
  disabled_reason: UpdaterDisabledReason | null;
}

export interface AvailableUpdateSummary {
  version: string;
  current_version: string;
  notes: string | null;
  published_at: string | null;
}

export interface AppLockConfigureRequest {
  enabled: boolean;
  pin?: string | null;
  current_pin?: string | null;
}

export interface AppLockUnlockRequest {
  pin: string;
}

export interface TimerStateSummary {
  task_id: string;
  task_title: string;
  project_id: string;
  member_id: string | null;
  state: string;
  started_at: number;
  paused_at: number | null;
  running_since: number | null;
  accumulated_ms: number;
}

export interface TimerStartRequest {
  task_id: string;
  member_id?: string | null;
}

export interface TimerStopRequest {
  description?: string | null;
}

export interface TimeEntrySummary {
  id: string;
  task_id: string;
  task_title: string;
  member_id: string | null;
  member_name: string | null;
  started_at: number;
  ended_at: number | null;
  duration_ms: number;
  description: string | null;
}

export interface ExportProjectPdfRequest {
  project_id: string;
  output_path: string;
}

export interface ExportProjectReportCsvRequest {
  project_id: string;
  output_path: string;
}

export interface ExportArtifact {
  path: string;
  bytes_written: number;
}

export interface ImportReviewHandoffStrategySummary {
  strategy: ImportConflictResolutionStrategy;
  count: number;
}

export interface ImportReviewHandoffSummary {
  applied_entity_count: number;
  skipped_entity_count: number;
  imported_change_log_count: number;
  resolved_entity_count: number;
  total_conflict_count: number;
  selected_resolution_count: number;
  unresolved_conflict_count: number;
  strategy_summary: ImportReviewHandoffStrategySummary[];
}

export interface ImportReviewHandoffResolution extends ImportConflictResolution {
  display_name: string | null;
}

export interface ImportReviewHandoffArtifact {
  project_id: string;
  project_name: string;
  summary: ImportReviewHandoffSummary;
  resolutions: ImportReviewHandoffResolution[];
}

export interface WorkspaceBackupRequest {
  output_path: string;
}

export interface BackupReceipt extends ExportArtifact {
  recorded_at: number | null;
}

export interface BackupRecoveryRequest {
  backup_path: string;
  encrypted: boolean;
  passphrase: string | null;
  pin: string | null;
}

export interface BackupRestoreRequest extends BackupRecoveryRequest {
  output_path: string;
  fingerprint: string;
}

export interface BackupVerification {
  project_count: number;
  task_count: number;
  attachment_count: number;
  attachment_bytes: number;
  encrypted: boolean;
  fingerprint: string;
}

export interface ExportSupportBundleRequest {
  output_path: string;
}

export interface WorkspaceIntegrityFindingEvidence {
  subject_type: string;
  subject_id: string;
  detail: string;
}

export interface WorkspaceIntegrityFinding {
  code: string;
  level: string;
  blocking: boolean;
  repairable: boolean;
  repair_action: string | null;
  message: string;
  evidence: WorkspaceIntegrityFindingEvidence[];
}

export interface WorkspaceIntegrityAuditReport {
  format_version: number;
  generated_at: number;
  healthy: boolean;
  total_findings: number;
  blocking_finding_count: number;
  repairable_finding_count: number;
  findings: WorkspaceIntegrityFinding[];
}

export interface WorkspaceIntegrityRepairRequest {
  action: string;
}

export interface WorkspaceIntegrityRepairResult {
  action: string;
  repaired_count: number;
}

export interface ExportProjectBundleRequest {
  project_id: string;
  output_path: string;
}

export interface ExportImportReviewHandoffRequest {
  output_path: string;
  artifact: ImportReviewHandoffArtifact;
}

export interface ImportProjectBundleRequest {
  input_path: string;
  resolutions?: ImportConflictResolution[];
}

export interface ConflictFieldDiff {
  field: string;
  label: string;
  local_value: string | null;
  incoming_value: string | null;
}

export interface ConflictSummary {
  entity_type: string;
  entity_id: string;
  reason: string;
  local_version: number | null;
  incoming_version: number;
  local_change_id: string | null;
  incoming_change_id: string | null;
  local_operation: string | null;
  incoming_operation: string | null;
  display_name: string | null;
  project_id: string | null;
  related_task_id: string | null;
  incoming_attachment?: AttachmentConflictPreview | null;
  field_diffs: ConflictFieldDiff[];
}

export type ImportConflictResolutionStrategy =
  | "keep_local"
  | "use_incoming"
  | "keep_local_file"
  | "use_incoming_file";

export interface ImportConflictResolution {
  entity_type: string;
  entity_id: string;
  reason: string;
  local_version: number | null;
  incoming_version: number;
  local_change_id: string | null;
  incoming_change_id: string | null;
  strategy: ImportConflictResolutionStrategy;
}

export interface ImportProjectBundleResult {
  project_id: string;
  project_name: string;
  applied_entity_count: number;
  skipped_entity_count: number;
  imported_change_log_count: number;
  resolved_entity_count: number;
  conflicts: ConflictSummary[];
}
