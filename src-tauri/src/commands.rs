use std::{
    fs,
    path::{Path, PathBuf},
};

use serde_json::Value;
use sha2::{Digest, Sha256};
use tauri::{Manager, State};

use crate::{
    db::{
        build_bundle_attachment_preview, materialize_bundle_attachment, open_path_with_default_app,
        reveal_path_in_file_manager, WorkspaceDatabase,
    },
    error::{AppError, ErrorPayload},
    models::{
        AppLockConfigureRequest, AppLockStatus, AppLockUnlockRequest, AppOverview, AppSettingEntry,
        AppSettingUpsertRequest, AttachmentCreateRequest, AttachmentPreview, AttachmentSummary,
        AttachmentUpdateRequest, AvailableUpdateSummary, BackupReceipt, BackupRecoveryRequest,
        BackupRestoreRequest, BackupVerification, BudgetAllocationCreateRequest,
        BudgetAllocationSummary, BudgetCategoryCreateRequest, BudgetCategorySummary,
        BudgetExpenseEntryCreateRequest, BudgetExpenseEntrySummary, ExportArtifact,
        ExportImportReviewHandoffRequest, ExportProjectBundleRequest, ExportProjectPdfRequest,
        ExportProjectReportCsvRequest, ExportSupportBundleRequest, ImportProjectBundleRequest,
        ImportProjectBundleResult, LabelCreateRequest, LabelSummary, MilestoneCreateRequest,
        MilestoneSummary, ProjectBudgetSnapshot, ProjectCapacityProfileDeleteRequest,
        ProjectCapacityProfileUpsertRequest, ProjectCreateRequest, ProjectDashboard,
        ProjectReportSnapshot, ProjectScheduleSummary, ProjectSummary, ProjectTemplateSummary,
        ProjectUpdateRequest, ProjectWorkCalendarUpsertRequest, RecurringTaskRuleCreateRequest,
        RecurringTaskRuleSummary, SupportBundleAppSummary, SupportBundleArtifact,
        SupportBundleDiagnosticEntry, SupportBundleEvidencePointer, SupportBundleFact,
        SupportBundleRepoEvidenceSummary, SupportBundleSettingsSummary,
        SupportBundleUpdaterSummary, SupportBundleWorkspaceSummary, TaskCreateRequest,
        TaskDependencyCreateRequest, TaskDependencySummary, TaskSearchRequest, TaskSummary,
        TaskTreeNode, TaskUpdateRequest, TeamMemberCreateRequest, TeamMemberSummary,
        TimeEntrySummary, TimerStartRequest, TimerStateSummary, TimerStopRequest,
        UpdaterStatusSummary, WorkspaceBackupRequest, WorkspaceCreateRequest,
        WorkspaceIntegrityAuditReport, WorkspaceIntegrityRepairRequest,
        WorkspaceIntegrityRepairResult, WorkspaceOpenRequest, WorkspaceStatus,
    },
    state::{AppState, WorkspaceContext},
    updater::summarize_available_update,
};

#[tauri::command]
pub fn workspace_status(state: State<'_, AppState>) -> Result<WorkspaceStatus, ErrorPayload> {
    current_workspace_status(&state).map_err(ErrorPayload::from)
}

fn current_workspace_status(state: &AppState) -> Result<WorkspaceStatus, AppError> {
    let counts = state.with_workspace_any(|db| db.counts());
    let workspace_path = state.workspace_path()?;
    let (project_count, task_count) = counts.unwrap_or((0, 0));

    Ok(WorkspaceStatus {
        is_open: workspace_path.is_some(),
        workspace_name: workspace_path.as_ref().and_then(|path| {
            path.file_name()
                .map(|name| name.to_string_lossy().to_string())
        }),
        workspace_path: workspace_path.map(|path| path.display().to_string()),
        encrypted: state
            .with_workspace_any(|db| Ok(db.encrypted()))
            .unwrap_or(false),
        device_id: state.device_id.clone(),
        project_count,
        task_count,
    })
}

#[tauri::command]
pub fn workspace_reveal(state: State<'_, AppState>) -> Result<(), ErrorPayload> {
    reveal_active_workspace(&state, reveal_path_in_file_manager).map_err(ErrorPayload::from)
}

fn reveal_active_workspace(
    state: &AppState,
    reveal: impl FnOnce(&Path) -> Result<(), AppError>,
) -> Result<(), AppError> {
    state.with_unlocked_session(|| {
        let path = state.workspace_path()?.ok_or(AppError::WorkspaceNotOpen)?;
        if !fs::metadata(&path)?.is_file() {
            return Err(std::io::Error::other("workspace path does not point to a file").into());
        }
        reveal(&path).map_err(|error| std::io::Error::other(error).into())
    })
}

fn activate_workspace(state: &AppState, database: WorkspaceDatabase) -> Result<(), AppError> {
    // An unreferenced file may still be recoverable. Only explicit integrity
    // repair may sweep the whole attachment store.
    database.materialize_recurring_tasks(&state.device_id)?;
    state.replace_workspace(WorkspaceContext { database })
}

#[tauri::command]
pub fn workspace_create(
    state: State<'_, AppState>,
    request: WorkspaceCreateRequest,
) -> Result<WorkspaceStatus, ErrorPayload> {
    let path = normalize_workspace_path(&request.workspace_path)?;
    let database = WorkspaceDatabase::create(&path, request.encrypted, request.passphrase)
        .map_err(ErrorPayload::from)?;
    activate_workspace(&state, database)?;
    workspace_status(state)
}

#[tauri::command]
pub fn workspace_open(
    state: State<'_, AppState>,
    request: WorkspaceOpenRequest,
) -> Result<WorkspaceStatus, ErrorPayload> {
    let path = normalize_workspace_path(&request.workspace_path)?;
    let database = WorkspaceDatabase::open(&path, request.encrypted, request.passphrase)
        .map_err(ErrorPayload::from)?;
    activate_workspace(&state, database)?;
    workspace_status(state)
}

#[tauri::command]
pub fn workspace_overview(state: State<'_, AppState>) -> Result<AppOverview, ErrorPayload> {
    state
        .with_workspace(|db| db.overview())
        .map_err(ErrorPayload::from)
}

#[tauri::command]
pub fn workspace_backup(
    state: State<'_, AppState>,
    request: WorkspaceBackupRequest,
) -> Result<BackupReceipt, ErrorPayload> {
    state
        .with_workspace(|db| backup_and_record(db, request))
        .map_err(ErrorPayload::from)
}

const LAST_BACKUP: &str = "backup.last_success_ms";

fn backup_and_record(
    db: &WorkspaceDatabase,
    request: WorkspaceBackupRequest,
) -> Result<BackupReceipt, AppError> {
    let artifact = db.workspace_backup(request)?;
    // The destination is already closed and complete. A failure to save a
    // reminder preference must never turn that success into a failed backup.
    let now = chrono::Utc::now().timestamp_millis();
    let recorded_at = db
        .upsert_app_setting(AppSettingUpsertRequest {
            key: LAST_BACKUP.into(),
            value: now.to_string(),
        })
        .ok()
        .map(|_| now);
    Ok(BackupReceipt {
        artifact,
        recorded_at,
    })
}

#[tauri::command]
pub async fn workspace_backup_verify(
    app: tauri::AppHandle,
    request: BackupRecoveryRequest,
) -> Result<BackupVerification, ErrorPayload> {
    run_recovery(app, request, None).await
}

#[tauri::command]
pub async fn workspace_backup_restore(
    app: tauri::AppHandle,
    request: BackupRestoreRequest,
) -> Result<BackupVerification, ErrorPayload> {
    run_recovery(
        app,
        request.backup,
        Some((PathBuf::from(request.output_path), request.fingerprint)),
    )
    .await
}

async fn run_recovery(
    app: tauri::AppHandle,
    backup: BackupRecoveryRequest,
    restore: Option<(PathBuf, String)>,
) -> Result<BackupVerification, ErrorPayload> {
    tauri::async_runtime::spawn_blocking(move || {
        let state = app.state::<AppState>();
        recover_in_session(
            &state,
            backup,
            restore
                .as_ref()
                .map(|(path, hash)| (path.as_path(), hash.as_str())),
        )
    })
    .await
    .unwrap_or_else(|_| Err(AppError::State("recovery_io".into())))
    .map_err(|error| {
        // Only localized recovery categories cross this boundary, never paths,
        // database diagnostics, user data or credentials.
        let message = match error {
            AppError::InvalidInput(code)
                if matches!(
                    code.as_str(),
                    "recovery_source"
                        | "recovery_credentials"
                        | "recovery_pin"
                        | "recovery_attachments"
                        | "recovery_database"
                        | "recovery_in_use"
                        | "recovery_destination"
                        | "recovery_changed"
                        | "recovery_sync"
                        | "recovery_io"
                ) =>
            {
                code
            }
            AppError::WorkspaceLocked => "recovery_in_use".into(),
            _ => "recovery_io".into(),
        };
        ErrorPayload { message }
    })
}

fn recover_in_session(
    state: &AppState,
    backup: BackupRecoveryRequest,
    restore: Option<(&Path, &str)>,
) -> Result<BackupVerification, AppError> {
    state.with_unlocked_session(|| {
        crate::db::recover_backup(backup, restore, state.workspace_path()?.as_deref())
    })
}

#[cfg(test)]
mod recovery_tests;

#[tauri::command]
pub fn workspace_integrity_audit(
    state: State<'_, AppState>,
) -> Result<WorkspaceIntegrityAuditReport, ErrorPayload> {
    state
        .with_workspace(|db| db.workspace_integrity_audit())
        .map_err(ErrorPayload::from)
}

#[tauri::command]
pub fn workspace_integrity_repair(
    state: State<'_, AppState>,
    request: WorkspaceIntegrityRepairRequest,
) -> Result<WorkspaceIntegrityRepairResult, ErrorPayload> {
    state
        .with_workspace(|db| match request.action.as_str() {
            "prune_orphan_attachment_blobs" => Ok(WorkspaceIntegrityRepairResult {
                action: request.action.clone(),
                repaired_count: db.prune_orphan_attachment_blobs_with_count()?,
            }),
            _ => Err(AppError::InvalidInput(format!(
                "unsupported integrity repair action: {}",
                request.action
            ))),
        })
        .map_err(ErrorPayload::from)
}

#[tauri::command]
pub fn export_support_bundle(
    state: State<'_, AppState>,
    request: ExportSupportBundleRequest,
) -> Result<ExportArtifact, ErrorPayload> {
    let app_lock_status = state.app_lock_status().map_err(ErrorPayload::from)?;
    let updater_status = state.updater_status();
    let bundle = state
        .with_workspace(|db| {
            build_support_bundle(SupportBundleSource {
                workspace_encrypted: db.encrypted(),
                overview: db.overview()?,
                app_settings: db.list_app_settings()?,
                app_lock_status: app_lock_status.clone(),
                updater_status: updater_status.clone(),
                repo_root: default_repo_root(),
            })
        })
        .map_err(ErrorPayload::from)?;

    write_support_bundle(request, &bundle).map_err(ErrorPayload::from)
}

#[tauri::command]
pub fn updater_status(state: State<'_, AppState>) -> Result<UpdaterStatusSummary, ErrorPayload> {
    Ok(state.updater_status())
}

#[tauri::command]
pub async fn updater_check(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
) -> Result<Option<AvailableUpdateSummary>, ErrorPayload> {
    let update = state
        .updater_config()
        .build_updater(&app)
        .map_err(ErrorPayload::from)?
        .check()
        .await
        .map_err(|_| ErrorPayload {
            message: "update_check_failed".into(),
        })?;
    let summary = update.as_ref().map(summarize_available_update);
    state
        .replace_pending_update(update)
        .map_err(ErrorPayload::from)?;
    Ok(summary)
}

#[tauri::command]
pub async fn updater_install(
    state: State<'_, AppState>,
    expected_version: String,
) -> Result<(), ErrorPayload> {
    let update = state
        .take_pending_update(&expected_version)
        .map_err(ErrorPayload::from)?;

    let install_result = update.download_and_install(|_, _| {}, || {}).await;

    match install_result {
        Ok(()) => Ok(()),
        Err(_) => {
            state
                .replace_pending_update(Some(update))
                .map_err(ErrorPayload::from)?;
            Err(ErrorPayload {
                message: "update_install_failed".into(),
            })
        }
    }
}

#[tauri::command]
pub fn updater_restart(app: tauri::AppHandle) {
    app.restart();
}

#[tauri::command]
pub fn project_list(state: State<'_, AppState>) -> Result<Vec<ProjectSummary>, ErrorPayload> {
    state
        .with_workspace(|db| db.list_projects())
        .map_err(ErrorPayload::from)
}

#[tauri::command]
pub fn project_create(
    state: State<'_, AppState>,
    request: ProjectCreateRequest,
    preview_locale: Option<String>,
) -> Result<ProjectSummary, ErrorPayload> {
    let device_id = state.device_id.clone();
    state
        .with_workspace(|db| {
            db.create_project_with_locale(request, &device_id, preview_locale.as_deref())
        })
        .map_err(ErrorPayload::from)
}

#[tauri::command]
pub fn project_update(
    state: State<'_, AppState>,
    request: ProjectUpdateRequest,
) -> Result<ProjectSummary, ErrorPayload> {
    let device_id = state.device_id.clone();
    state
        .with_workspace(|db| db.update_project(request, &device_id))
        .map_err(ErrorPayload::from)
}

#[tauri::command]
pub fn project_set_completed(
    state: State<'_, AppState>,
    project_id: String,
    completed: bool,
) -> Result<ProjectSummary, ErrorPayload> {
    let device_id = state.device_id.clone();
    state
        .with_workspace(|db| db.set_project_completed(&project_id, completed, &device_id))
        .map_err(ErrorPayload::from)
}

#[tauri::command]
pub fn project_archive(
    state: State<'_, AppState>,
    project_id: String,
) -> Result<ProjectSummary, ErrorPayload> {
    let device_id = state.device_id.clone();
    state
        .with_workspace(|db| db.archive_project(&project_id, &device_id))
        .map_err(ErrorPayload::from)
}

#[tauri::command]
pub fn project_delete(state: State<'_, AppState>, project_id: String) -> Result<(), ErrorPayload> {
    let device_id = state.device_id.clone();
    state
        .with_workspace(|db| db.delete_project(&project_id, &device_id))
        .map_err(ErrorPayload::from)
}

#[tauri::command]
pub fn project_dashboard(
    state: State<'_, AppState>,
    project_id: String,
) -> Result<ProjectDashboard, ErrorPayload> {
    state
        .with_workspace(|db| db.project_dashboard(&project_id))
        .map_err(ErrorPayload::from)
}

#[tauri::command]
pub fn report_project_snapshot(
    state: State<'_, AppState>,
    project_id: String,
    preview_locale: Option<String>,
) -> Result<ProjectReportSnapshot, ErrorPayload> {
    state
        .with_workspace(|db| db.project_report_preview(&project_id, preview_locale.as_deref()))
        .map_err(ErrorPayload::from)
}

#[tauri::command]
pub fn project_budget_snapshot(
    state: State<'_, AppState>,
    project_id: String,
) -> Result<ProjectBudgetSnapshot, ErrorPayload> {
    state
        .with_workspace(|db| db.project_budget_snapshot(&project_id))
        .map_err(ErrorPayload::from)
}

#[tauri::command]
pub fn project_schedule_summary(
    state: State<'_, AppState>,
    project_id: String,
) -> Result<ProjectScheduleSummary, ErrorPayload> {
    state
        .with_workspace(|db| db.project_schedule_summary(&project_id))
        .map_err(ErrorPayload::from)
}

#[tauri::command]
pub fn project_work_calendar_upsert(
    state: State<'_, AppState>,
    request: ProjectWorkCalendarUpsertRequest,
) -> Result<ProjectScheduleSummary, ErrorPayload> {
    let device_id = state.device_id.clone();
    state
        .with_workspace(|db| db.upsert_project_work_calendar(request, &device_id))
        .map_err(ErrorPayload::from)
}

#[tauri::command]
pub fn project_capacity_profile_upsert(
    state: State<'_, AppState>,
    request: ProjectCapacityProfileUpsertRequest,
) -> Result<ProjectScheduleSummary, ErrorPayload> {
    let device_id = state.device_id.clone();
    state
        .with_workspace(|db| db.upsert_project_capacity_profile(request, &device_id))
        .map_err(ErrorPayload::from)
}

#[tauri::command]
pub fn project_capacity_profile_delete(
    state: State<'_, AppState>,
    request: ProjectCapacityProfileDeleteRequest,
) -> Result<ProjectScheduleSummary, ErrorPayload> {
    let device_id = state.device_id.clone();
    state
        .with_workspace(|db| db.delete_project_capacity_profile(request, &device_id))
        .map_err(ErrorPayload::from)
}

#[tauri::command]
pub fn project_budget_category_create(
    state: State<'_, AppState>,
    request: BudgetCategoryCreateRequest,
) -> Result<BudgetCategorySummary, ErrorPayload> {
    let device_id = state.device_id.clone();
    state
        .with_workspace(|db| db.create_budget_category(request, &device_id))
        .map_err(ErrorPayload::from)
}

#[tauri::command]
pub fn project_budget_category_delete(
    state: State<'_, AppState>,
    category_id: String,
) -> Result<(), ErrorPayload> {
    let device_id = state.device_id.clone();
    state
        .with_workspace(|db| db.delete_budget_category(&category_id, &device_id))
        .map_err(ErrorPayload::from)
}

#[tauri::command]
pub fn project_budget_allocation_create(
    state: State<'_, AppState>,
    request: BudgetAllocationCreateRequest,
) -> Result<BudgetAllocationSummary, ErrorPayload> {
    let device_id = state.device_id.clone();
    state
        .with_workspace(|db| db.create_budget_allocation(request, &device_id))
        .map_err(ErrorPayload::from)
}

#[tauri::command]
pub fn project_budget_allocation_delete(
    state: State<'_, AppState>,
    allocation_id: String,
) -> Result<(), ErrorPayload> {
    let device_id = state.device_id.clone();
    state
        .with_workspace(|db| db.delete_budget_allocation(&allocation_id, &device_id))
        .map_err(ErrorPayload::from)
}

#[tauri::command]
pub fn project_budget_expense_create(
    state: State<'_, AppState>,
    request: BudgetExpenseEntryCreateRequest,
) -> Result<BudgetExpenseEntrySummary, ErrorPayload> {
    let device_id = state.device_id.clone();
    state
        .with_workspace(|db| db.create_budget_expense_entry(request, &device_id))
        .map_err(ErrorPayload::from)
}

#[tauri::command]
pub fn project_budget_expense_delete(
    state: State<'_, AppState>,
    expense_id: String,
) -> Result<(), ErrorPayload> {
    let device_id = state.device_id.clone();
    state
        .with_workspace(|db| db.delete_budget_expense_entry(&expense_id, &device_id))
        .map_err(ErrorPayload::from)
}

#[tauri::command]
pub fn task_list(
    state: State<'_, AppState>,
    project_id: String,
) -> Result<Vec<TaskSummary>, ErrorPayload> {
    state
        .with_workspace(|db| db.list_tasks(&project_id))
        .map_err(ErrorPayload::from)
}

#[tauri::command]
pub fn task_tree(
    state: State<'_, AppState>,
    project_id: String,
) -> Result<Vec<TaskTreeNode>, ErrorPayload> {
    state
        .with_workspace(|db| db.task_tree(&project_id))
        .map_err(ErrorPayload::from)
}

#[tauri::command]
pub fn task_search(
    state: State<'_, AppState>,
    request: TaskSearchRequest,
) -> Result<Vec<TaskSummary>, ErrorPayload> {
    state
        .with_workspace(|db| db.search_tasks(request))
        .map_err(ErrorPayload::from)
}

#[tauri::command]
pub fn task_search_ids(
    state: State<'_, AppState>,
    project_id: String,
    query: String,
) -> Result<Vec<String>, ErrorPayload> {
    state
        .with_workspace(|db| db.search_task_ids(&project_id, &query))
        .map_err(ErrorPayload::from)
}

#[tauri::command]
pub fn task_create(
    state: State<'_, AppState>,
    request: TaskCreateRequest,
) -> Result<TaskSummary, ErrorPayload> {
    let device_id = state.device_id.clone();
    state
        .with_workspace(|db| db.create_task(request, &device_id))
        .map_err(ErrorPayload::from)
}

#[tauri::command]
pub fn task_update(
    state: State<'_, AppState>,
    request: TaskUpdateRequest,
) -> Result<TaskSummary, ErrorPayload> {
    let device_id = state.device_id.clone();
    state
        .with_workspace(|db| db.update_task(request, &device_id))
        .map_err(ErrorPayload::from)
}

#[tauri::command]
pub fn task_delete(state: State<'_, AppState>, task_id: String) -> Result<(), ErrorPayload> {
    let device_id = state.device_id.clone();
    state
        .with_workspace(|db| db.delete_task(&task_id, &device_id))
        .map_err(ErrorPayload::from)
}

#[tauri::command]
pub fn dependency_list(
    state: State<'_, AppState>,
    project_id: String,
) -> Result<Vec<TaskDependencySummary>, ErrorPayload> {
    state
        .with_workspace(|db| db.list_task_dependencies(&project_id))
        .map_err(ErrorPayload::from)
}

#[tauri::command]
pub fn dependency_create(
    state: State<'_, AppState>,
    request: TaskDependencyCreateRequest,
) -> Result<TaskDependencySummary, ErrorPayload> {
    let device_id = state.device_id.clone();
    state
        .with_workspace(|db| db.create_task_dependency(request, &device_id))
        .map_err(ErrorPayload::from)
}

#[tauri::command]
pub fn dependency_delete(
    state: State<'_, AppState>,
    dependency_id: String,
) -> Result<(), ErrorPayload> {
    let device_id = state.device_id.clone();
    state
        .with_workspace(|db| db.delete_task_dependency(&dependency_id, &device_id))
        .map_err(ErrorPayload::from)
}

#[tauri::command]
pub fn task_recurrence_list(
    state: State<'_, AppState>,
    project_id: String,
) -> Result<Vec<RecurringTaskRuleSummary>, ErrorPayload> {
    state
        .with_workspace(|db| db.list_recurring_task_rules(&project_id))
        .map_err(ErrorPayload::from)
}

#[tauri::command]
pub fn task_recurrence_create(
    state: State<'_, AppState>,
    request: RecurringTaskRuleCreateRequest,
) -> Result<RecurringTaskRuleSummary, ErrorPayload> {
    let device_id = state.device_id.clone();
    state
        .with_workspace(|db| db.create_recurring_task_rule(request, &device_id))
        .map_err(ErrorPayload::from)
}

#[tauri::command]
pub fn task_recurrence_delete(
    state: State<'_, AppState>,
    rule_id: String,
) -> Result<(), ErrorPayload> {
    let device_id = state.device_id.clone();
    state
        .with_workspace(|db| db.delete_recurring_task_rule(&rule_id, &device_id))
        .map_err(ErrorPayload::from)
}

#[tauri::command]
pub fn team_member_list(
    state: State<'_, AppState>,
) -> Result<Vec<TeamMemberSummary>, ErrorPayload> {
    state
        .with_workspace(|db| db.list_team_members())
        .map_err(ErrorPayload::from)
}

#[tauri::command]
pub fn team_member_create(
    state: State<'_, AppState>,
    request: TeamMemberCreateRequest,
) -> Result<TeamMemberSummary, ErrorPayload> {
    let device_id = state.device_id.clone();
    state
        .with_workspace(|db| db.create_team_member(request, &device_id))
        .map_err(ErrorPayload::from)
}

#[tauri::command]
pub fn team_member_delete(
    state: State<'_, AppState>,
    member_id: String,
) -> Result<(), ErrorPayload> {
    let device_id = state.device_id.clone();
    state
        .with_workspace(|db| db.delete_team_member(&member_id, &device_id))
        .map_err(ErrorPayload::from)
}

#[tauri::command]
pub fn label_list(state: State<'_, AppState>) -> Result<Vec<LabelSummary>, ErrorPayload> {
    state
        .with_workspace(|db| db.list_labels())
        .map_err(ErrorPayload::from)
}

#[tauri::command]
pub fn label_create(
    state: State<'_, AppState>,
    request: LabelCreateRequest,
) -> Result<LabelSummary, ErrorPayload> {
    let device_id = state.device_id.clone();
    state
        .with_workspace(|db| db.create_label(request, &device_id))
        .map_err(ErrorPayload::from)
}

#[tauri::command]
pub fn label_delete(state: State<'_, AppState>, label_id: String) -> Result<(), ErrorPayload> {
    let device_id = state.device_id.clone();
    state
        .with_workspace(|db| db.delete_label(&label_id, &device_id))
        .map_err(ErrorPayload::from)
}

#[tauri::command]
pub fn milestone_list(state: State<'_, AppState>) -> Result<Vec<MilestoneSummary>, ErrorPayload> {
    state
        .with_workspace(|db| db.list_milestones())
        .map_err(ErrorPayload::from)
}

#[tauri::command]
pub fn milestone_create(
    state: State<'_, AppState>,
    request: MilestoneCreateRequest,
) -> Result<MilestoneSummary, ErrorPayload> {
    let device_id = state.device_id.clone();
    state
        .with_workspace(|db| db.create_milestone(request, &device_id))
        .map_err(ErrorPayload::from)
}

#[tauri::command]
pub fn milestone_set_completed(
    state: State<'_, AppState>,
    project_id: String,
    milestone_id: String,
    completed: bool,
) -> Result<MilestoneSummary, ErrorPayload> {
    let device_id = state.device_id.clone();
    state
        .with_workspace(|db| {
            db.set_milestone_completed(&project_id, &milestone_id, completed, &device_id)
        })
        .map_err(ErrorPayload::from)
}

#[tauri::command]
pub fn milestone_delete(
    state: State<'_, AppState>,
    milestone_id: String,
) -> Result<(), ErrorPayload> {
    let device_id = state.device_id.clone();
    state
        .with_workspace(|db| db.delete_milestone(&milestone_id, &device_id))
        .map_err(ErrorPayload::from)
}

#[tauri::command]
pub fn attachment_list(
    state: State<'_, AppState>,
    project_id: String,
) -> Result<Vec<AttachmentSummary>, ErrorPayload> {
    state
        .with_workspace(|db| db.list_attachments(&project_id))
        .map_err(ErrorPayload::from)
}

#[tauri::command]
pub fn attachment_create(
    state: State<'_, AppState>,
    request: AttachmentCreateRequest,
) -> Result<AttachmentSummary, ErrorPayload> {
    let device_id = state.device_id.clone();
    state
        .with_workspace(|db| db.create_attachment(request, &device_id))
        .map_err(ErrorPayload::from)
}

#[tauri::command]
pub fn attachment_update(
    state: State<'_, AppState>,
    request: AttachmentUpdateRequest,
) -> Result<AttachmentSummary, ErrorPayload> {
    let device_id = state.device_id.clone();
    state
        .with_workspace(|db| db.update_attachment(request, &device_id))
        .map_err(ErrorPayload::from)
}

#[tauri::command]
pub fn attachment_delete(
    state: State<'_, AppState>,
    attachment_id: String,
) -> Result<(), ErrorPayload> {
    let device_id = state.device_id.clone();
    state
        .with_workspace(|db| db.delete_attachment(&attachment_id, &device_id))
        .map_err(ErrorPayload::from)
}

#[tauri::command]
pub fn attachment_open(
    state: State<'_, AppState>,
    attachment_id: String,
) -> Result<(), ErrorPayload> {
    state
        .with_workspace(|db| {
            let copy = db.materialize_attachment(&attachment_id)?;
            state.hand_off_attachment(copy, open_path_with_default_app)
        })
        .map_err(ErrorPayload::from)
}

#[tauri::command]
pub fn attachment_reveal(
    state: State<'_, AppState>,
    attachment_id: String,
) -> Result<(), ErrorPayload> {
    state
        .with_workspace(|db| db.reveal_attachment(&attachment_id))
        .map_err(ErrorPayload::from)
}

#[tauri::command]
pub fn attachment_preview(
    state: State<'_, AppState>,
    attachment_id: String,
) -> Result<AttachmentPreview, ErrorPayload> {
    state
        .with_workspace(|db| db.preview_attachment(&attachment_id))
        .map_err(ErrorPayload::from)
}

#[tauri::command]
pub fn import_conflict_attachment_preview(
    state: State<'_, AppState>,
    attachment_id: String,
) -> Result<AttachmentPreview, ErrorPayload> {
    state
        .with_unlocked_session(|| {
            let (bundle_path, attachment) = state.import_attachment_context(&attachment_id)?;
            build_bundle_attachment_preview(&bundle_path, &attachment)
        })
        .map_err(ErrorPayload::from)
}

#[tauri::command]
pub fn import_conflict_attachment_open(
    state: State<'_, AppState>,
    attachment_id: String,
) -> Result<(), ErrorPayload> {
    state
        .with_unlocked_session(|| {
            let (bundle_path, attachment) = state.import_attachment_context(&attachment_id)?;
            let copy = materialize_bundle_attachment(&bundle_path, &attachment)?;
            state.hand_off_attachment(copy, open_path_with_default_app)
        })
        .map_err(ErrorPayload::from)
}

#[tauri::command]
pub fn import_conflict_attachment_reveal(
    state: State<'_, AppState>,
    attachment_id: String,
) -> Result<(), ErrorPayload> {
    state
        .with_unlocked_session(|| {
            let (bundle_path, _) = state.import_attachment_context(&attachment_id)?;
            reveal_path_in_file_manager(&std::path::absolute(bundle_path)?)
        })
        .map_err(ErrorPayload::from)
}

#[tauri::command]
pub fn template_list(
    state: State<'_, AppState>,
) -> Result<Vec<ProjectTemplateSummary>, ErrorPayload> {
    state
        .with_workspace(WorkspaceDatabase::list_project_templates)
        .map_err(ErrorPayload::from)
}

#[tauri::command]
pub fn settings_list(state: State<'_, AppState>) -> Result<Vec<AppSettingEntry>, ErrorPayload> {
    state
        .with_workspace(WorkspaceDatabase::list_app_settings)
        .map_err(ErrorPayload::from)
}

#[tauri::command]
pub fn settings_upsert(
    state: State<'_, AppState>,
    request: AppSettingUpsertRequest,
) -> Result<AppSettingEntry, ErrorPayload> {
    if request.key.trim() == LAST_BACKUP {
        return Err(AppError::InvalidInput("backup history is managed by the app".into()).into());
    }
    state
        .with_workspace(|db| db.upsert_app_setting(request))
        .map_err(ErrorPayload::from)
}

#[tauri::command]
pub fn app_lock_status(state: State<'_, AppState>) -> Result<AppLockStatus, ErrorPayload> {
    state.app_lock_status().map_err(ErrorPayload::from)
}

#[tauri::command]
pub fn app_lock_configure(
    state: State<'_, AppState>,
    request: AppLockConfigureRequest,
) -> Result<AppLockStatus, ErrorPayload> {
    state
        .configure_app_lock(request)
        .map_err(ErrorPayload::from)
}

#[tauri::command]
pub fn app_lock_unlock(
    state: State<'_, AppState>,
    request: AppLockUnlockRequest,
) -> Result<AppLockStatus, ErrorPayload> {
    state.unlock_app_lock(request).map_err(ErrorPayload::from)
}

#[tauri::command]
pub fn app_lock_lock(state: State<'_, AppState>) -> Result<AppLockStatus, ErrorPayload> {
    state.lock_workspace_session().map_err(ErrorPayload::from)
}

#[tauri::command]
pub fn time_timer_state(
    state: State<'_, AppState>,
) -> Result<Option<TimerStateSummary>, ErrorPayload> {
    state
        .with_workspace(WorkspaceDatabase::timer_state)
        .map_err(ErrorPayload::from)
}

#[tauri::command]
pub fn time_entry_list(
    state: State<'_, AppState>,
    project_id: String,
) -> Result<Vec<TimeEntrySummary>, ErrorPayload> {
    state
        .with_workspace(|db| db.list_time_entries(&project_id))
        .map_err(ErrorPayload::from)
}

#[tauri::command]
pub fn time_start(
    state: State<'_, AppState>,
    request: TimerStartRequest,
) -> Result<TimerStateSummary, ErrorPayload> {
    let device_id = state.device_id.clone();
    state
        .with_workspace(|db| db.start_timer(request, &device_id))
        .map_err(ErrorPayload::from)
}

#[tauri::command]
pub fn time_pause(state: State<'_, AppState>) -> Result<TimerStateSummary, ErrorPayload> {
    state
        .with_workspace(WorkspaceDatabase::pause_timer)
        .map_err(ErrorPayload::from)
}

#[tauri::command]
pub fn time_resume(state: State<'_, AppState>) -> Result<TimerStateSummary, ErrorPayload> {
    state
        .with_workspace(WorkspaceDatabase::resume_timer)
        .map_err(ErrorPayload::from)
}

#[tauri::command]
pub fn time_stop(
    state: State<'_, AppState>,
    request: TimerStopRequest,
) -> Result<TimeEntrySummary, ErrorPayload> {
    let device_id = state.device_id.clone();
    state
        .with_workspace(|db| db.stop_timer(request, &device_id))
        .map_err(ErrorPayload::from)
}

#[tauri::command]
pub fn export_project_pdf(
    state: State<'_, AppState>,
    request: ExportProjectPdfRequest,
) -> Result<ExportArtifact, ErrorPayload> {
    state
        .with_workspace(|db| db.export_project_pdf(request))
        .map_err(ErrorPayload::from)
}

#[tauri::command]
pub fn report_project_csv_export(
    state: State<'_, AppState>,
    request: ExportProjectReportCsvRequest,
) -> Result<ExportArtifact, ErrorPayload> {
    state
        .with_workspace(|db| db.export_project_report_csv(request))
        .map_err(ErrorPayload::from)
}

#[tauri::command]
pub fn report_project_pdf_export(
    state: State<'_, AppState>,
    request: ExportProjectPdfRequest,
) -> Result<ExportArtifact, ErrorPayload> {
    state
        .with_workspace(|db| db.export_project_report_pdf(request))
        .map_err(ErrorPayload::from)
}

#[tauri::command]
pub fn export_project_bundle(
    state: State<'_, AppState>,
    request: ExportProjectBundleRequest,
) -> Result<ExportArtifact, ErrorPayload> {
    state
        .with_workspace(|db| db.export_project_bundle(request))
        .map_err(ErrorPayload::from)
}

#[tauri::command]
pub fn export_import_review_handoff(
    state: State<'_, AppState>,
    request: ExportImportReviewHandoffRequest,
) -> Result<ExportArtifact, ErrorPayload> {
    state
        .with_workspace(|_| write_import_review_handoff(request))
        .map_err(ErrorPayload::from)
}

#[tauri::command]
pub fn import_project_bundle(
    state: State<'_, AppState>,
    request: ImportProjectBundleRequest,
) -> Result<ImportProjectBundleResult, ErrorPayload> {
    let device_id = state.device_id.clone();
    let bundle_path = PathBuf::from(&request.input_path);
    state
        .with_workspace_and_import_context(|db| {
            let result = db.import_project_bundle(request, &device_id)?;
            let context = if result.conflicts.is_empty() {
                None
            } else {
                let incoming_attachments = result
                    .conflicts
                    .iter()
                    .filter_map(|conflict| {
                        conflict
                            .incoming_attachment
                            .clone()
                            .map(|preview| (conflict.entity_id.clone(), preview))
                    })
                    .collect::<Vec<_>>();
                Some((bundle_path, incoming_attachments))
            };
            Ok((result, context))
        })
        .map_err(ErrorPayload::from)
}

#[derive(Clone)]
struct SupportBundleSource<'a> {
    workspace_encrypted: bool,
    overview: AppOverview,
    app_settings: Vec<AppSettingEntry>,
    app_lock_status: AppLockStatus,
    updater_status: UpdaterStatusSummary,
    repo_root: &'a Path,
}

fn default_repo_root() -> &'static Path {
    Path::new(env!("CARGO_MANIFEST_DIR"))
        .parent()
        .unwrap_or_else(|| Path::new("."))
}

fn normalize_workspace_path(path: &str) -> Result<PathBuf, ErrorPayload> {
    if path.trim().is_empty() {
        return Err(ErrorPayload::from(AppError::InvalidInput(
            "workspace path is required".into(),
        )));
    }

    Ok(PathBuf::from(path))
}

fn build_support_bundle(
    source: SupportBundleSource<'_>,
) -> Result<SupportBundleArtifact, AppError> {
    let repo_evidence = summarize_repo_evidence(source.repo_root);
    let diagnostics = summarize_support_diagnostics(&repo_evidence);
    Ok(SupportBundleArtifact {
        format_version: 1,
        app: SupportBundleAppSummary {
            version: env!("CARGO_PKG_VERSION").into(),
            platform: std::env::consts::OS.into(),
            arch: std::env::consts::ARCH.into(),
            updater: SupportBundleUpdaterSummary {
                current_version: source.updater_status.current_version,
                platform: source.updater_status.platform,
                enabled: source.updater_status.enabled,
                disabled_reason: source.updater_status.disabled_reason.map(|reason| {
                    serde_json::to_string(&reason)
                        .unwrap_or_default()
                        .trim_matches('"')
                        .to_string()
                }),
            },
        },
        workspace: SupportBundleWorkspaceSummary {
            encrypted: source.workspace_encrypted,
            lock_enabled: source.app_lock_status.enabled,
            lock_session_locked: source.app_lock_status.locked,
            total_projects: source.overview.total_projects,
            active_projects: source.overview.active_projects,
            total_tasks: source.overview.total_tasks,
            overdue_tasks: source.overview.overdue_tasks,
        },
        settings: summarize_support_settings(source.app_settings),
        repo_evidence,
        diagnostics,
        redactions: vec![
            "absolute_workspace_paths".into(),
            "workspace_rows".into(),
            "attachment_blobs".into(),
            "attachment_content".into(),
            "passphrases".into(),
            "pin_hashes".into(),
            "generic_environment_secrets".into(),
        ],
    })
}

fn summarize_support_settings(settings: Vec<AppSettingEntry>) -> SupportBundleSettingsSummary {
    let total_settings = settings.len();
    let mut included_settings = settings
        .iter()
        .filter(|setting| setting.key == "locale")
        .cloned()
        .collect::<Vec<_>>();
    included_settings.sort_by(|left, right| left.key.cmp(&right.key));

    let mut redacted_keys = settings
        .into_iter()
        .filter(|setting| setting.key != "locale")
        .map(|setting| setting.key)
        .collect::<Vec<_>>();
    redacted_keys.sort();
    redacted_keys.dedup();

    SupportBundleSettingsSummary {
        total_settings,
        included_settings,
        redacted_keys,
    }
}

fn summarize_repo_evidence(repo_root: &Path) -> SupportBundleRepoEvidenceSummary {
    SupportBundleRepoEvidenceSummary {
        release_evidence_ledger: summarize_evidence_file(
            repo_root,
            "release-publish/release-evidence-ledger.json",
            summarize_release_evidence_ledger,
        ),
        transfer_fixture_catalog: summarize_evidence_file(
            repo_root,
            "artifacts/transfer-fixtures/catalog.json",
            summarize_transfer_fixture_catalog,
        ),
        performance_report: summarize_evidence_file(
            repo_root,
            "artifacts/performance-gates/report.json",
            summarize_performance_report,
        ),
    }
}

fn summarize_support_diagnostics(
    repo_evidence: &SupportBundleRepoEvidenceSummary,
) -> Vec<SupportBundleDiagnosticEntry> {
    let mut diagnostics = Vec::new();
    collect_evidence_diagnostics(
        &mut diagnostics,
        "release_evidence_ledger",
        &repo_evidence.release_evidence_ledger,
    );
    collect_evidence_diagnostics(
        &mut diagnostics,
        "transfer_fixture_catalog",
        &repo_evidence.transfer_fixture_catalog,
    );
    collect_evidence_diagnostics(
        &mut diagnostics,
        "performance_report",
        &repo_evidence.performance_report,
    );
    diagnostics
}

fn collect_evidence_diagnostics(
    diagnostics: &mut Vec<SupportBundleDiagnosticEntry>,
    source: &str,
    pointer: &SupportBundleEvidencePointer,
) {
    if !pointer.available {
        diagnostics.push(SupportBundleDiagnosticEntry {
            source: source.into(),
            level: "warning".into(),
            code: "missing".into(),
            message: format!(
                "Repo-owned support evidence is not available at {}.",
                pointer.workspace_relative_path
            ),
        });
        return;
    }

    if pointer
        .facts
        .iter()
        .any(|fact| fact.key == "status" && fact.value == "unparseable")
    {
        diagnostics.push(SupportBundleDiagnosticEntry {
            source: source.into(),
            level: "warning".into(),
            code: "unparseable".into(),
            message: format!(
                "Repo-owned support evidence exists at {} but could not be parsed as JSON.",
                pointer.workspace_relative_path
            ),
        });
    }
}

fn summarize_evidence_file(
    repo_root: &Path,
    workspace_relative_path: &str,
    summarize: fn(&Value) -> Vec<SupportBundleFact>,
) -> SupportBundleEvidencePointer {
    let absolute_path = repo_root.join(workspace_relative_path);
    if !absolute_path.exists() {
        return SupportBundleEvidencePointer {
            available: false,
            workspace_relative_path: workspace_relative_path.into(),
            size_bytes: None,
            sha256: None,
            facts: vec![fact("status", "missing")],
        };
    }

    let size_bytes = fs::metadata(&absolute_path)
        .ok()
        .map(|metadata| metadata.len());
    let sha256 = fs::read(&absolute_path).ok().map(|bytes| {
        let mut hasher = Sha256::new();
        hasher.update(bytes);
        format!("{:x}", hasher.finalize())
    });

    let facts = match fs::read_to_string(&absolute_path)
        .ok()
        .and_then(|payload| serde_json::from_str::<Value>(&payload).ok())
    {
        Some(value) => summarize(&value),
        None => vec![
            fact("status", "unparseable"),
            fact("note", "file exists but could not be parsed as JSON"),
        ],
    };

    SupportBundleEvidencePointer {
        available: true,
        workspace_relative_path: workspace_relative_path.into(),
        size_bytes,
        sha256,
        facts,
    }
}

fn summarize_release_evidence_ledger(value: &Value) -> Vec<SupportBundleFact> {
    let mut facts = Vec::new();
    push_json_fact(&mut facts, "release_tag", value.pointer("/release_tag"));
    push_json_fact(
        &mut facts,
        "variant_count",
        value.pointer("/verification_summary/variantCount"),
    );
    push_json_fact(
        &mut facts,
        "artifact_count",
        value.pointer("/verification_summary/artifactCount"),
    );
    if let Some(entries) = value
        .pointer("/rollback_scenarios")
        .and_then(Value::as_array)
    {
        facts.push(fact("rollback_scenario_count", &entries.len().to_string()));
    }
    push_json_fact(
        &mut facts,
        "transfer_fixture_evidence",
        value.pointer("/transfer_fixture_evidence/available"),
    );
    if facts.is_empty() {
        facts.push(fact("status", "present"));
    }
    facts
}

fn summarize_transfer_fixture_catalog(value: &Value) -> Vec<SupportBundleFact> {
    let mut facts = Vec::new();
    push_json_fact(&mut facts, "version", value.get("version"));
    let fixture_ids = value
        .get("fixtures")
        .and_then(Value::as_array)
        .or_else(|| value.get("scenarios").and_then(Value::as_array))
        .map(|entries| {
            let mut ids = entries
                .iter()
                .filter_map(|entry| entry.get("id").and_then(Value::as_str))
                .map(str::to_string)
                .collect::<Vec<_>>();
            ids.sort();
            ids
        })
        .unwrap_or_default();
    facts.push(fact("fixture_count", &fixture_ids.len().to_string()));
    if !fixture_ids.is_empty() {
        facts.push(fact("fixture_ids", &fixture_ids.join(",")));
    }
    facts
}

fn summarize_performance_report(value: &Value) -> Vec<SupportBundleFact> {
    let mut facts = Vec::new();
    push_json_fact(&mut facts, "version", value.get("version"));
    push_json_fact(&mut facts, "status", value.get("status"));
    let category_ids = value
        .get("categories")
        .and_then(Value::as_array)
        .map(|entries| {
            let mut ids = entries
                .iter()
                .filter_map(|entry| entry.get("id").and_then(Value::as_str))
                .map(str::to_string)
                .collect::<Vec<_>>();
            ids.sort();
            ids
        })
        .unwrap_or_default();
    facts.push(fact("category_count", &category_ids.len().to_string()));
    if !category_ids.is_empty() {
        facts.push(fact("category_ids", &category_ids.join(",")));
    }
    facts
}

fn push_json_fact(facts: &mut Vec<SupportBundleFact>, key: &str, value: Option<&Value>) {
    if let Some(value) = value.and_then(json_value_to_string) {
        facts.push(fact(key, &value));
    }
}

fn json_value_to_string(value: &Value) -> Option<String> {
    match value {
        Value::Null => None,
        Value::Bool(inner) => Some(inner.to_string()),
        Value::Number(inner) => Some(inner.to_string()),
        Value::String(inner) => Some(inner.clone()),
        Value::Array(inner) => Some(inner.len().to_string()),
        Value::Object(_) => Some("present".into()),
    }
}

fn fact(key: &str, value: &str) -> SupportBundleFact {
    SupportBundleFact {
        key: key.into(),
        value: value.into(),
    }
}

fn write_support_bundle(
    request: ExportSupportBundleRequest,
    artifact: &SupportBundleArtifact,
) -> Result<ExportArtifact, AppError> {
    if request.output_path.trim().is_empty() {
        return Err(AppError::InvalidInput(
            "support bundle output path is required".into(),
        ));
    }

    let output_path = PathBuf::from(&request.output_path);
    let bytes = serde_json::to_vec_pretty(artifact)
        .map_err(|cause| AppError::State(format!("serialize support bundle: {cause}")))?;
    crate::safe_output::write_new(&output_path, &bytes)?;

    Ok(ExportArtifact {
        path: output_path.display().to_string(),
        bytes_written: bytes.len(),
    })
}

fn write_import_review_handoff(
    request: ExportImportReviewHandoffRequest,
) -> Result<ExportArtifact, AppError> {
    if request.output_path.trim().is_empty() {
        return Err(AppError::InvalidInput(
            "import review handoff output path is required".into(),
        ));
    }

    let output_path = PathBuf::from(&request.output_path);
    let bytes = serde_json::to_vec_pretty(&request.artifact)
        .map_err(|cause| AppError::State(format!("serialize handoff artifact: {cause}")))?;
    crate::safe_output::write_new(&output_path, &bytes)?;

    Ok(ExportArtifact {
        path: output_path.display().to_string(),
        bytes_written: bytes.len(),
    })
}

#[cfg(test)]
mod tests {
    use super::{
        activate_workspace, build_support_bundle, current_workspace_status,
        normalize_workspace_path, reveal_active_workspace, write_import_review_handoff,
        write_support_bundle, AppError, AppState, ErrorPayload, Path, SupportBundleSource,
        WorkspaceDatabase,
    };
    use crate::models::{
        AppLockConfigureRequest, AppLockStatus, AppOverview, AppSettingEntry,
        ExportImportReviewHandoffRequest, ExportSupportBundleRequest,
        ImportConflictResolutionStrategy, ImportReviewHandoffArtifact,
        ImportReviewHandoffResolution, ImportReviewHandoffStrategySummary,
        ImportReviewHandoffSummary, SupportBundleArtifact, UpdaterStatusSummary,
    };
    use crate::updater::UpdaterRuntimeConfig;
    use std::fs;
    use tempfile::{tempdir, tempdir_in};

    #[test]
    fn relative_workspace_create_and_open_report_the_full_path() {
        let current_dir = std::env::current_dir().unwrap();
        let dir = tempdir_in(&current_dir).unwrap();
        let full_path = dir.path().join("workspace.sqlite");
        let typed = full_path.strip_prefix(current_dir).unwrap();
        let path = normalize_workspace_path(typed.to_str().unwrap()).unwrap();
        assert!(path.is_relative());

        for operation in [WorkspaceDatabase::create, WorkspaceDatabase::open] {
            let state = AppState::new("test".into(), UpdaterRuntimeConfig::from_build_env());
            activate_workspace(&state, operation(&path, false, None).unwrap()).unwrap();

            let status = current_workspace_status(&state).unwrap();
            assert!(status.is_open);
            assert_eq!(status.workspace_name.as_deref(), Some("workspace.sqlite"));
            assert_eq!(status.workspace_path.unwrap(), full_path.to_str().unwrap());
        }
    }

    #[test]
    fn workspace_creation_still_rejects_parent_directory_components() {
        let dir = tempdir().unwrap();
        let path = dir
            .path()
            .join("missing")
            .join("..")
            .join("workspace.sqlite");

        let Err(error) = WorkspaceDatabase::create(&path, false, None) else {
            panic!("workspace creation accepted a reserved path");
        };
        assert_eq!(ErrorPayload::from(error).message, "file_destination");
        assert_eq!(fs::read_dir(dir.path()).unwrap().count(), 0);
    }

    #[test]
    fn workspace_reveal_only_hands_off_the_active_unlocked_workspace() {
        let state = AppState::new("test".into(), UpdaterRuntimeConfig::from_build_env());
        let unexpected = |_: &Path| panic!("file manager should not launch");
        assert!(matches!(
            reveal_active_workspace(&state, unexpected),
            Err(AppError::WorkspaceNotOpen)
        ));

        let dir = tempdir().unwrap();
        let path = dir.path().join("workspace.sqlite");
        let db = WorkspaceDatabase::create(&path, false, None).unwrap();
        activate_workspace(&state, db).unwrap();
        reveal_active_workspace(&state, |revealed| {
            assert_eq!(revealed, path);
            Ok(())
        })
        .unwrap();

        let error = reveal_active_workspace(&state, |_| {
            Err(AppError::State("synthetic launcher error".into()))
        })
        .unwrap_err();
        assert_eq!(ErrorPayload::from(error).message, "file_error");

        state
            .configure_app_lock(AppLockConfigureRequest {
                enabled: true,
                pin: Some("246810".into()),
                current_pin: None,
            })
            .unwrap();
        assert!(matches!(
            reveal_active_workspace(&state, unexpected),
            Err(AppError::WorkspaceLocked)
        ));
    }

    fn write_json(path: &std::path::Path, value: &str) {
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent).expect("create parent");
        }
        fs::write(path, value).expect("write json");
    }

    #[test]
    fn import_review_handoff_export_writes_pretty_json() {
        let dir = tempdir().expect("tempdir");
        let output_path = dir.path().join("handoff").join("review.json");
        let request = ExportImportReviewHandoffRequest {
            output_path: output_path.display().to_string(),
            artifact: ImportReviewHandoffArtifact {
                project_id: "project-1".into(),
                project_name: "Release Ops".into(),
                summary: ImportReviewHandoffSummary {
                    applied_entity_count: 4,
                    skipped_entity_count: 1,
                    imported_change_log_count: 7,
                    resolved_entity_count: 2,
                    total_conflict_count: 3,
                    selected_resolution_count: 2,
                    unresolved_conflict_count: 1,
                    strategy_summary: vec![ImportReviewHandoffStrategySummary {
                        strategy: ImportConflictResolutionStrategy::KeepLocal,
                        count: 1,
                    }],
                },
                resolutions: vec![ImportReviewHandoffResolution {
                    entity_type: "tasks".into(),
                    entity_id: "task-1".into(),
                    display_name: Some("Prepare release notes".into()),
                    reason: "edit_vs_edit".into(),
                    local_version: Some(2),
                    incoming_version: 3,
                    local_change_id: Some("local-task-1-v2".into()),
                    incoming_change_id: Some("incoming-task-1-v3".into()),
                    strategy: ImportConflictResolutionStrategy::KeepLocal,
                }],
            },
        };

        let artifact = write_import_review_handoff(request.clone()).expect("write handoff");
        let mut changed = request;
        changed.artifact.project_name = "Different project".into();
        assert!(write_import_review_handoff(changed).is_err());
        let written = std::fs::read_to_string(&output_path).expect("read handoff");

        assert_eq!(artifact.path, output_path.display().to_string());
        assert_eq!(artifact.bytes_written, written.as_bytes().len());
        assert!(written.contains("\n  \"project_id\": \"project-1\""));
        assert!(written.contains("Release Ops"));
        assert!(written.contains("\"selected_resolution_count\": 2"));
    }

    #[test]
    fn import_review_handoff_export_requires_an_output_path() {
        let error = write_import_review_handoff(ExportImportReviewHandoffRequest {
            output_path: "   ".into(),
            artifact: ImportReviewHandoffArtifact {
                project_id: "project-1".into(),
                project_name: "Release Ops".into(),
                summary: ImportReviewHandoffSummary {
                    applied_entity_count: 0,
                    skipped_entity_count: 0,
                    imported_change_log_count: 0,
                    resolved_entity_count: 0,
                    total_conflict_count: 0,
                    selected_resolution_count: 0,
                    unresolved_conflict_count: 0,
                    strategy_summary: Vec::new(),
                },
                resolutions: Vec::new(),
            },
        })
        .expect_err("path validation");

        assert!(error
            .to_string()
            .contains("import review handoff output path is required"));
    }

    #[test]
    fn support_bundle_export_is_deterministic_and_redacted() {
        let dir = tempdir().expect("tempdir");
        let repo_root = dir.path().join("repo");
        let output_path = dir.path().join("bundle").join("support-bundle.json");

        write_json(
            &repo_root
                .join("release-publish")
                .join("release-evidence-ledger.json"),
            r#"{
  "release_tag": "v0.1.0",
  "verification_summary": {
    "variantCount": 4,
    "artifactCount": 12
  },
  "rollback_scenarios": [{}, {}, {}],
  "transfer_fixture_evidence": {
    "available": true
  }
}
"#,
        );
        write_json(
            &repo_root
                .join("artifacts")
                .join("transfer-fixtures")
                .join("catalog.json"),
            r#"{
  "version": 1,
  "fixtures": [
    { "id": "stale-attachment-repair" },
    { "id": "roundtrip-basic" }
  ]
}
"#,
        );
        write_json(
            &repo_root
                .join("artifacts")
                .join("performance-gates")
                .join("report.json"),
            r#"{
  "version": 1,
  "status": "pass",
  "categories": [
    { "id": "workspace-scale" },
    { "id": "export-scale" }
  ]
}
"#,
        );

        let workspace_path = dir.path().join("workspace").join("private-client.sqlite");
        let source = SupportBundleSource {
            workspace_encrypted: true,
            overview: AppOverview {
                total_projects: 3,
                active_projects: 2,
                total_tasks: 14,
                overdue_tasks: 1,
            },
            app_settings: vec![
                AppSettingEntry {
                    key: "locale".into(),
                    value: "en".into(),
                },
                AppSettingEntry {
                    key: "app_lock.pin_hash".into(),
                    value: "secret-pin-hash".into(),
                },
            ],
            app_lock_status: AppLockStatus {
                enabled: true,
                locked: false,
            },
            updater_status: UpdaterStatusSummary {
                current_version: "0.1.0".into(),
                platform: "darwin-aarch64".into(),
                enabled: false,
                disabled_reason: None,
            },
            repo_root: &repo_root,
        };

        let first = build_support_bundle(source.clone()).expect("build support bundle");
        let second = build_support_bundle(source).expect("build support bundle again");
        assert_eq!(first, second);

        let artifact = write_support_bundle(
            ExportSupportBundleRequest {
                output_path: output_path.display().to_string(),
            },
            &first,
        )
        .expect("write support bundle");
        let written = fs::read_to_string(&output_path).expect("read support bundle");
        let existing = output_path.with_extension("sqlite");
        fs::write(&existing, b"preserve").unwrap();
        assert!(write_support_bundle(
            ExportSupportBundleRequest {
                output_path: existing.display().to_string(),
            },
            &first,
        )
        .is_err());
        assert_eq!(fs::read(&existing).unwrap(), b"preserve");
        let parsed: SupportBundleArtifact =
            serde_json::from_str(&written).expect("parse written support bundle");

        assert_eq!(artifact.path, output_path.display().to_string());
        assert_eq!(artifact.bytes_written, written.as_bytes().len());
        assert!(written.contains("\n  \"format_version\": 1,"));
        assert!(!written.contains("secret-pin-hash"));
        assert!(!written.contains(&workspace_path.display().to_string()));
        assert!(parsed.diagnostics.is_empty());
        assert_eq!(
            parsed.settings.redacted_keys,
            vec!["app_lock.pin_hash".to_string()]
        );
        assert_eq!(
            parsed
                .repo_evidence
                .transfer_fixture_catalog
                .facts
                .iter()
                .find(|fact| fact.key == "fixture_ids")
                .map(|fact| fact.value.as_str()),
            Some("roundtrip-basic,stale-attachment-repair")
        );
    }

    #[test]
    fn support_bundle_export_requires_an_output_path() {
        let dir = tempdir().expect("tempdir");
        let error = write_support_bundle(
            ExportSupportBundleRequest {
                output_path: "   ".into(),
            },
            &build_support_bundle(SupportBundleSource {
                workspace_encrypted: false,
                overview: AppOverview {
                    total_projects: 0,
                    active_projects: 0,
                    total_tasks: 0,
                    overdue_tasks: 0,
                },
                app_settings: Vec::new(),
                app_lock_status: AppLockStatus {
                    enabled: false,
                    locked: false,
                },
                updater_status: UpdaterStatusSummary {
                    current_version: "0.1.0".into(),
                    platform: "linux-x86_64".into(),
                    enabled: false,
                    disabled_reason: None,
                },
                repo_root: dir.path(),
            })
            .expect("build"),
        )
        .expect_err("missing path");

        assert!(error
            .to_string()
            .contains("support bundle output path is required"));
    }

    #[test]
    fn support_bundle_reports_missing_and_unparseable_repo_evidence() {
        let dir = tempdir().expect("tempdir");
        let repo_root = dir.path().join("repo");
        write_json(
            &repo_root
                .join("release-publish")
                .join("release-evidence-ledger.json"),
            "not-json\n",
        );

        let bundle = build_support_bundle(SupportBundleSource {
            workspace_encrypted: false,
            overview: AppOverview {
                total_projects: 1,
                active_projects: 1,
                total_tasks: 2,
                overdue_tasks: 0,
            },
            app_settings: Vec::new(),
            app_lock_status: AppLockStatus {
                enabled: false,
                locked: false,
            },
            updater_status: UpdaterStatusSummary {
                current_version: "0.1.0".into(),
                platform: "linux-x86_64".into(),
                enabled: false,
                disabled_reason: None,
            },
            repo_root: &repo_root,
        })
        .expect("build");

        assert!(bundle
            .diagnostics
            .iter()
            .any(|entry| entry.source == "release_evidence_ledger" && entry.code == "unparseable"));
        assert!(bundle
            .diagnostics
            .iter()
            .any(|entry| entry.source == "transfer_fixture_catalog" && entry.code == "missing"));
        assert!(bundle
            .diagnostics
            .iter()
            .any(|entry| entry.source == "performance_report" && entry.code == "missing"));
    }
}
