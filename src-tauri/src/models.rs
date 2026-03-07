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
pub struct ProjectTemplateSummary {
    pub id: String,
    pub name: String,
    pub description: Option<String>,
    pub sector: Option<String>,
    pub columns_json: String,
    pub default_labels_json: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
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
pub struct TimerStateSummary {
    pub task_id: String,
    pub task_title: String,
    pub member_id: Option<String>,
    pub state: String,
    pub started_at: i64,
    pub paused_at: Option<i64>,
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
pub struct ExportProjectPdfRequest {
    pub project_id: String,
    pub output_path: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct ExportArtifact {
    pub path: String,
    pub bytes_written: usize,
}
