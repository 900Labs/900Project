use std::path::PathBuf;

use tauri::State;

use crate::{
    db::WorkspaceDatabase,
    error::{AppError, ErrorPayload},
    models::{
        AppOverview, ProjectCreateRequest, ProjectSummary, TaskCreateRequest, TaskSummary,
        WorkspaceCreateRequest, WorkspaceOpenRequest, WorkspaceStatus,
    },
    state::{AppState, WorkspaceContext},
};

#[tauri::command]
pub fn workspace_status(state: State<'_, AppState>) -> Result<WorkspaceStatus, ErrorPayload> {
    let project_count = state.with_workspace(|db| db.counts().map(|(projects, _)| projects));
    let task_count = state.with_workspace(|db| db.counts().map(|(_, tasks)| tasks));
    let workspace_path = state.workspace_path().map_err(ErrorPayload::from)?;

    Ok(WorkspaceStatus {
        is_open: workspace_path.is_some(),
        workspace_name: workspace_path.as_ref().and_then(|path| {
            path.file_name()
                .map(|name| name.to_string_lossy().to_string())
        }),
        workspace_path: workspace_path.map(|path| path.display().to_string()),
        encrypted: state
            .with_workspace(|db| Ok(db.encrypted()))
            .unwrap_or(false),
        device_id: state.device_id.clone(),
        project_count: project_count.unwrap_or(0),
        task_count: task_count.unwrap_or(0),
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
pub fn task_list(
    state: State<'_, AppState>,
    project_id: String,
) -> Result<Vec<TaskSummary>, ErrorPayload> {
    state
        .with_workspace(|db| db.list_tasks(&project_id))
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

fn normalize_workspace_path(path: &str) -> Result<PathBuf, ErrorPayload> {
    if path.trim().is_empty() {
        return Err(ErrorPayload::from(AppError::InvalidInput(
            "workspace path is required".into(),
        )));
    }

    Ok(PathBuf::from(path))
}
