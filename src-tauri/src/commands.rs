use std::{fs, path::PathBuf};

use tauri::State;

use crate::{
    db::{
        build_bundle_attachment_preview, materialize_bundle_attachment, open_path_with_default_app,
        reveal_path_in_file_manager, WorkspaceDatabase,
    },
    error::{AppError, ErrorPayload},
    models::{
        AppLockConfigureRequest, AppLockStatus, AppLockUnlockRequest, AppOverview, AppSettingEntry,
        AppSettingUpsertRequest, AttachmentCreateRequest, AttachmentPreview, AttachmentSummary,
        AttachmentUpdateRequest, AvailableUpdateSummary, BudgetAllocationCreateRequest,
        BudgetAllocationSummary, BudgetCategoryCreateRequest, BudgetCategorySummary,
        ExportArtifact, ExportImportReviewHandoffRequest, ExportProjectBundleRequest,
        ExportProjectPdfRequest, ExportProjectReportCsvRequest, ImportProjectBundleRequest,
        ImportProjectBundleResult, LabelCreateRequest, LabelSummary, MilestoneCreateRequest,
        MilestoneSummary, ProjectBudgetSnapshot, ProjectCreateRequest, ProjectDashboard,
        ProjectReportSnapshot, ProjectSummary, ProjectTemplateSummary, ProjectUpdateRequest,
        RecurringTaskRuleCreateRequest, RecurringTaskRuleSummary, TaskCreateRequest,
        TaskDependencyCreateRequest, TaskDependencySummary, TaskSearchRequest, TaskSummary,
        TaskTreeNode, TaskUpdateRequest, TeamMemberCreateRequest, TeamMemberSummary,
        TimeEntrySummary, TimerStartRequest, TimerStateSummary, TimerStopRequest,
        UpdaterStatusSummary, WorkspaceBackupRequest, WorkspaceCreateRequest, WorkspaceOpenRequest,
        WorkspaceStatus,
    },
    state::{AppState, WorkspaceContext},
    updater::summarize_available_update,
};

#[tauri::command]
pub fn workspace_status(state: State<'_, AppState>) -> Result<WorkspaceStatus, ErrorPayload> {
    let counts = state.with_workspace_any(|db| db.counts());
    let workspace_path = state.workspace_path().map_err(ErrorPayload::from)?;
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
pub fn workspace_create(
    state: State<'_, AppState>,
    request: WorkspaceCreateRequest,
) -> Result<WorkspaceStatus, ErrorPayload> {
    let path = normalize_workspace_path(&request.workspace_path)?;
    let database = WorkspaceDatabase::create(&path, request.encrypted, request.passphrase)
        .map_err(ErrorPayload::from)?;
    database
        .materialize_recurring_tasks(&state.device_id)
        .map_err(ErrorPayload::from)?;
    database
        .prune_orphan_attachment_blobs()
        .map_err(ErrorPayload::from)?;
    state
        .replace_workspace(WorkspaceContext { database })
        .map_err(ErrorPayload::from)?;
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
    database
        .materialize_recurring_tasks(&state.device_id)
        .map_err(ErrorPayload::from)?;
    database
        .prune_orphan_attachment_blobs()
        .map_err(ErrorPayload::from)?;
    state
        .replace_workspace(WorkspaceContext { database })
        .map_err(ErrorPayload::from)?;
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
) -> Result<ExportArtifact, ErrorPayload> {
    state
        .with_workspace(|db| db.workspace_backup(request))
        .map_err(ErrorPayload::from)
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
        .map_err(|cause| ErrorPayload {
            message: cause.to_string(),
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
        Err(cause) => {
            let message = cause.to_string();
            state
                .replace_pending_update(Some(update))
                .map_err(ErrorPayload::from)?;
            Err(ErrorPayload { message })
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
) -> Result<ProjectSummary, ErrorPayload> {
    let device_id = state.device_id.clone();
    state
        .with_workspace(|db| db.create_project(request, &device_id))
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
) -> Result<ProjectReportSnapshot, ErrorPayload> {
    state
        .with_workspace(|db| db.project_report_snapshot(&project_id))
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
    state
        .with_workspace(|db| db.delete_recurring_task_rule(&rule_id))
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
        .with_workspace(|db| db.open_attachment(&attachment_id))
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
    state.ensure_unlocked().map_err(ErrorPayload::from)?;
    let (bundle_path, attachment) = state
        .import_attachment_context(&attachment_id)
        .map_err(ErrorPayload::from)?;

    build_bundle_attachment_preview(&bundle_path, &attachment).map_err(ErrorPayload::from)
}

#[tauri::command]
pub fn import_conflict_attachment_open(
    state: State<'_, AppState>,
    attachment_id: String,
) -> Result<(), ErrorPayload> {
    state.ensure_unlocked().map_err(ErrorPayload::from)?;
    let (bundle_path, attachment) = state
        .import_attachment_context(&attachment_id)
        .map_err(ErrorPayload::from)?;
    let preview_path =
        materialize_bundle_attachment(&bundle_path, &attachment).map_err(ErrorPayload::from)?;
    open_path_with_default_app(&preview_path).map_err(ErrorPayload::from)
}

#[tauri::command]
pub fn import_conflict_attachment_reveal(
    state: State<'_, AppState>,
    attachment_id: String,
) -> Result<(), ErrorPayload> {
    state.ensure_unlocked().map_err(ErrorPayload::from)?;
    let (bundle_path, attachment) = state
        .import_attachment_context(&attachment_id)
        .map_err(ErrorPayload::from)?;
    let preview_path =
        materialize_bundle_attachment(&bundle_path, &attachment).map_err(ErrorPayload::from)?;
    reveal_path_in_file_manager(&preview_path).map_err(ErrorPayload::from)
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
    let status = state
        .with_workspace_any(|db| db.configure_app_lock(request.clone()))
        .map_err(ErrorPayload::from)?;

    state
        .configure_app_lock(request.enabled, request.pin_hash)
        .map_err(ErrorPayload::from)?;

    Ok(status)
}

#[tauri::command]
pub fn app_lock_unlock(
    state: State<'_, AppState>,
    request: AppLockUnlockRequest,
) -> Result<AppLockStatus, ErrorPayload> {
    let is_valid = state
        .with_workspace_any(|db| db.verify_app_lock_pin(&request.pin_hash))
        .map_err(ErrorPayload::from)?;

    if !is_valid {
        return Err(ErrorPayload::from(AppError::InvalidInput(
            "incorrect workspace pin".into(),
        )));
    }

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
    let result = state
        .with_workspace(|db| db.import_project_bundle(request, &device_id))
        .map_err(ErrorPayload::from)?;

    if result.conflicts.is_empty() {
        state
            .clear_import_attachment_context()
            .map_err(ErrorPayload::from)?;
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
        state
            .set_import_attachment_context(bundle_path, incoming_attachments)
            .map_err(ErrorPayload::from)?;
    }

    Ok(result)
}

fn normalize_workspace_path(path: &str) -> Result<PathBuf, ErrorPayload> {
    if path.trim().is_empty() {
        return Err(ErrorPayload::from(AppError::InvalidInput(
            "workspace path is required".into(),
        )));
    }

    Ok(PathBuf::from(path))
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
    if let Some(parent) = output_path.parent() {
        if !parent.as_os_str().is_empty() {
            fs::create_dir_all(parent)?;
        }
    }

    let bytes = serde_json::to_vec_pretty(&request.artifact)
        .map_err(|cause| AppError::State(format!("serialize handoff artifact: {cause}")))?;
    fs::write(&output_path, &bytes)?;

    Ok(ExportArtifact {
        path: output_path.display().to_string(),
        bytes_written: bytes.len(),
    })
}

#[cfg(test)]
mod tests {
    use super::write_import_review_handoff;
    use crate::models::{
        ExportImportReviewHandoffRequest, ImportConflictResolutionStrategy,
        ImportReviewHandoffArtifact, ImportReviewHandoffResolution,
        ImportReviewHandoffStrategySummary, ImportReviewHandoffSummary,
    };
    use tempfile::tempdir;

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

        let artifact = write_import_review_handoff(request).expect("write handoff");
        let written = std::fs::read_to_string(&output_path).expect("read handoff");

        assert_eq!(artifact.path, output_path.display().to_string());
        assert_eq!(artifact.bytes_written, written.as_bytes().len());
        assert!(written.contains("\n  \"project_id\": \"project-1\""));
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
}
