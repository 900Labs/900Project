use std::{
    collections::{BTreeMap, HashMap, HashSet},
    fs,
    io::{ErrorKind, Read},
    path::{Path, PathBuf},
    process::Command,
    sync::Mutex,
    time::{Duration, SystemTime, UNIX_EPOCH},
};

use base64::{engine::general_purpose::STANDARD as BASE64_STANDARD, Engine as _};
use chrono::{Datelike, Days, Local, Months, NaiveDate, Utc};
use rusqlite::{
    backup::Backup, params, Connection, OpenFlags, OptionalExtension, Row, Transaction,
};
use sha2::{Digest, Sha256};
use uuid::Uuid;
use zip::ZipArchive;

use crate::{
    error::AppError,
    models::{
        AppLockConfigureRequest, AppLockStatus, AppOverview, AppSettingEntry,
        AppSettingUpsertRequest, AttachmentConflictPreview, AttachmentCreateRequest,
        AttachmentPreview, AttachmentRecord, AttachmentSummary, AttachmentUpdateRequest,
        BudgetAllocationCreateRequest, BudgetAllocationRecord, BudgetAllocationSummary,
        BudgetCategoryCreateRequest, BudgetCategoryRecord, BudgetCategorySummary,
        BudgetExpenseEntryCreateRequest, BudgetExpenseEntryRecord, BudgetExpenseEntrySummary,
        BurndownPoint, BurnupPoint, CalendarEventSummary, ChangeLogEntryRecord, ConflictFieldDiff,
        ConflictSummary, ExportArtifact, ExportManifest, ExportProjectBundleRequest,
        ExportProjectPdfRequest, ExportProjectReportCsvRequest, ImportConflictResolution,
        ImportConflictResolutionStrategy, ImportProjectBundleRequest, ImportProjectBundleResult,
        LabelCreateRequest, LabelRecord, LabelSummary, ManifestFileEntry, MilestoneCreateRequest,
        MilestoneRecord, MilestoneSummary, ProjectBudgetSnapshot, ProjectBundlePayload,
        ProjectCapacityProfileDeleteRequest, ProjectCapacityProfileRecord,
        ProjectCapacityProfileSummary, ProjectCapacityProfileUpsertRequest, ProjectCreateRequest,
        ProjectDashboard, ProjectRecord, ProjectReportSnapshot, ProjectScheduleSummary,
        ProjectSummary, ProjectTemplateSummary, ProjectUpdateRequest, ProjectWorkCalendarRecord,
        ProjectWorkCalendarSummary, ProjectWorkCalendarUpsertRequest,
        RecurringTaskRuleCreateRequest, RecurringTaskRuleRecord, RecurringTaskRuleSummary,
        TaskCreateRequest, TaskDependencyCreateRequest, TaskDependencyRecord,
        TaskDependencySummary, TaskLabelRecord, TaskRecord, TaskSearchRequest, TaskSummary,
        TaskTreeNode, TaskUpdateRequest, TeamMemberCreateRequest, TeamMemberRecord,
        TeamMemberSummary, TimeEntryRecord, TimeEntrySummary, TimerStartRequest, TimerStateSummary,
        TimerStopRequest, UtilizationSummary, VelocityBucket, WorkspaceBackupRequest,
        WorkspaceIntegrityAuditReport, WorkspaceIntegrityFinding,
        WorkspaceIntegrityFindingEvidence,
    },
    pdf::{render_project_pdf as render_print_ready_pdf, ProjectPdfMode, ProjectPdfRenderData},
};

mod bundle_archive;

use bundle_archive::{
    archive_paths, open_bundle_archive, read_zip_entry_limited, read_zip_entry_prefix_limited,
    validate_archive_inventory, validate_bundle_entry_path, write_bundle_archive,
    MAX_BUNDLE_ENTRY_BYTES, MAX_BUNDLE_FILE_ENTRIES, MAX_BUNDLE_MANIFEST_BYTES,
    MAX_BUNDLE_TOTAL_EXPANDED_BYTES,
};
#[cfg(test)]
use bundle_archive::{
    MAX_BUNDLE_ARCHIVE_BYTES, MAX_BUNDLE_CENTRAL_DIRECTORY_BYTES,
    MAX_BUNDLE_CENTRAL_DIRECTORY_OFFSET,
};

const MIGRATION_0001: &str = include_str!("../../migrations/0001_initial.sql");
const MIGRATION_0002: &str = include_str!("../../migrations/0002_recurrence_budgets.sql");
const MIGRATION_0003: &str = include_str!("../../migrations/0003_attachments.sql");
const MIGRATION_0004: &str = include_str!("../../migrations/0004_work_calendars.sql");
const MIGRATION_0005: &str = include_str!("../../migrations/0005_budget_actuals.sql");
const MIGRATION_0006: &str = include_str!("../../migrations/0006_recurring_rule_sync.sql");
pub(crate) const PROJECT_BUNDLE_FORMAT_VERSION: u32 = 1;
pub(crate) const LATEST_SCHEMA_VERSION: i64 = 6;
const MIN_IMPORT_TIMESTAMP_MS: i64 = 946_684_800_000; // 2000-01-01 UTC
const MAX_IMPORT_CLOCK_SKEW_MS: i64 = 24 * 60 * 60 * 1000;
const MAX_REPORT_TIMELINE_DAYS: u64 = 3_660;
const MAX_RECURRENCE_CATCH_UP_TASKS: usize = 512;
const MAX_TASK_PARENT_DEPTH: usize = 4_096;

pub struct WorkspaceDatabase {
    path: PathBuf,
    encrypted: bool,
    passphrase: Option<String>,
    writer: Mutex<Connection>,
}

#[derive(Debug, Clone)]
struct ProjectScheduleContext {
    summary: ProjectScheduleSummary,
    capacity_minutes_by_member: HashMap<String, i64>,
}

impl WorkspaceDatabase {
    pub fn create(
        path: &Path,
        encrypted: bool,
        passphrase: Option<String>,
    ) -> Result<Self, AppError> {
        if path.exists() {
            return Err(AppError::WorkspaceExists(path.display().to_string()));
        }

        if encrypted && passphrase.as_deref().is_none_or(str::is_empty) {
            return Err(AppError::MissingPassphrase);
        }

        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent)?;
        }

        let connection = open_connection(path, encrypted, passphrase.as_deref(), false)?;
        apply_pragmas(&connection)?;
        run_migrations(&connection)?;

        Ok(Self {
            path: path.to_path_buf(),
            encrypted,
            passphrase,
            writer: Mutex::new(connection),
        })
    }

    pub fn open(
        path: &Path,
        encrypted: bool,
        passphrase: Option<String>,
    ) -> Result<Self, AppError> {
        if !path.exists() {
            return Err(AppError::InvalidInput(format!(
                "workspace does not exist: {}",
                path.display()
            )));
        }

        if encrypted && passphrase.as_deref().is_none_or(str::is_empty) {
            return Err(AppError::MissingPassphrase);
        }

        let connection = open_connection(path, encrypted, passphrase.as_deref(), false)?;
        apply_pragmas(&connection)?;
        run_migrations(&connection)?;

        Ok(Self {
            path: path.to_path_buf(),
            encrypted,
            passphrase,
            writer: Mutex::new(connection),
        })
    }

    pub fn path(&self) -> &Path {
        &self.path
    }

    pub fn encrypted(&self) -> bool {
        self.encrypted
    }

    pub fn counts(&self) -> Result<(usize, usize), AppError> {
        let connection = self.open_read_connection()?;
        let project_count: i64 = connection.query_row(
            "SELECT COUNT(*) FROM projects WHERE deleted_at IS NULL",
            [],
            |row| row.get(0),
        )?;
        let task_count: i64 = connection.query_row(
            "SELECT COUNT(*) FROM tasks
             WHERE deleted_at IS NULL
             AND project_id IN (SELECT id FROM projects WHERE deleted_at IS NULL)",
            [],
            |row| row.get(0),
        )?;

        Ok((project_count as usize, task_count as usize))
    }

    pub fn overview(&self) -> Result<AppOverview, AppError> {
        let connection = self.open_read_connection()?;
        let total_projects: i64 = connection.query_row(
            "SELECT COUNT(*) FROM projects WHERE deleted_at IS NULL",
            [],
            |row| row.get(0),
        )?;
        let active_projects: i64 = connection.query_row(
            "SELECT COUNT(*) FROM projects WHERE deleted_at IS NULL AND status = 'active'",
            [],
            |row| row.get(0),
        )?;
        let total_tasks: i64 = connection.query_row(
            "SELECT COUNT(*) FROM tasks
             WHERE deleted_at IS NULL
             AND project_id IN (SELECT id FROM projects WHERE deleted_at IS NULL)",
            [],
            |row| row.get(0),
        )?;
        let overdue_tasks: i64 = connection.query_row(
            "SELECT COUNT(*) FROM tasks
             WHERE deleted_at IS NULL
             AND due_date IS NOT NULL
             AND due_date < date('now')
             AND project_id IN (SELECT id FROM projects WHERE deleted_at IS NULL)",
            [],
            |row| row.get(0),
        )?;

        Ok(AppOverview {
            total_projects: total_projects as usize,
            active_projects: active_projects as usize,
            total_tasks: total_tasks as usize,
            overdue_tasks: overdue_tasks as usize,
        })
    }

    pub fn list_projects(&self) -> Result<Vec<ProjectSummary>, AppError> {
        let connection = self.open_read_connection()?;
        let mut statement = connection.prepare(
            "SELECT id, name, description, status, template_id, budget_amount, budget_currency, created_at, updated_at
             FROM projects
             WHERE deleted_at IS NULL
             ORDER BY updated_at DESC, name ASC",
        )?;

        let rows = statement.query_map([], map_project_summary)?;
        rows.collect::<Result<Vec<_>, _>>().map_err(Into::into)
    }

    pub fn create_project(
        &self,
        request: ProjectCreateRequest,
        device_id: &str,
    ) -> Result<ProjectSummary, AppError> {
        if request.name.trim().is_empty() {
            return Err(AppError::InvalidInput("project name is required".into()));
        }

        let id = Uuid::new_v4().to_string();
        let now = now_ms();
        {
            let mut connection = self
                .writer
                .lock()
                .map_err(|_| AppError::State("database mutex poisoned".into()))?;
            let transaction = connection.transaction()?;
            transaction.execute(
                "INSERT INTO projects (
                    id, name, description, status, template_id, budget_amount, budget_currency, metadata,
                    device_id, version, deleted_at, created_by, updated_by, created_at, updated_at
                ) VALUES (?1, ?2, ?3, 'active', ?4, ?5, ?6, '{}', ?7, 1, NULL, NULL, NULL, ?8, ?8)",
                params![
                    id,
                    request.name.trim(),
                    request.description.as_deref(),
                    request.template_id.as_deref(),
                    request.budget_amount,
                    request.budget_currency.as_deref(),
                    device_id,
                    now
                ],
            )?;
            if let Some(template_id) = request.template_id.as_deref() {
                apply_project_template(&transaction, &id, template_id, device_id, now)?;
            }
            append_change_log(
                &transaction,
                "projects",
                &id,
                "insert",
                Some(&serde_json::json!({
                    "name": request.name.trim(),
                    "description": request.description,
                    "template_id": request.template_id,
                    "budget_amount": request.budget_amount,
                    "budget_currency": request.budget_currency
                })),
                device_id,
                1,
            )?;
            transaction.commit()?;
        }

        self.fetch_project(&id)
    }

    pub fn update_project(
        &self,
        request: ProjectUpdateRequest,
        device_id: &str,
    ) -> Result<ProjectSummary, AppError> {
        if request.name.trim().is_empty() {
            return Err(AppError::InvalidInput("project name is required".into()));
        }

        {
            let mut connection = self
                .writer
                .lock()
                .map_err(|_| AppError::State("database mutex poisoned".into()))?;
            let transaction = connection.transaction()?;
            let version = checked_increment_version(
                current_version(&transaction, "projects", &request.id)?,
                "project",
            )?;
            let now = now_ms();
            ensure_update_applied(
                transaction.execute(
                    "UPDATE projects
                     SET name = ?1,
                         description = ?2,
                         status = ?3,
                         budget_amount = ?4,
                         budget_currency = ?5,
                         device_id = ?6,
                         version = ?7,
                         updated_at = ?8
                     WHERE id = ?9 AND deleted_at IS NULL",
                    params![
                        request.name.trim(),
                        request.description.as_deref(),
                        request.status.as_str(),
                        request.budget_amount,
                        request.budget_currency.as_deref(),
                        device_id,
                        version,
                        now,
                        request.id
                    ],
                )?,
                "project",
                &request.id,
            )?;
            append_change_log(
                &transaction,
                "projects",
                &request.id,
                "update",
                Some(&serde_json::json!({
                    "name": request.name.trim(),
                    "description": request.description,
                    "status": request.status,
                    "budget_amount": request.budget_amount,
                    "budget_currency": request.budget_currency
                })),
                device_id,
                version,
            )?;
            transaction.commit()?;
        }

        self.fetch_project(&request.id)
    }

    pub fn archive_project(
        &self,
        project_id: &str,
        device_id: &str,
    ) -> Result<ProjectSummary, AppError> {
        let project = self.fetch_project(project_id)?;
        self.update_project(
            ProjectUpdateRequest {
                id: project.id,
                name: project.name,
                description: project.description,
                status: "archived".into(),
                budget_amount: project.budget_amount,
                budget_currency: project.budget_currency,
            },
            device_id,
        )
    }

    pub fn delete_project(&self, project_id: &str, device_id: &str) -> Result<(), AppError> {
        let mut connection = self
            .writer
            .lock()
            .map_err(|_| AppError::State("database mutex poisoned".into()))?;
        let transaction = connection.transaction()?;
        ensure_no_active_timer_for_project(&transaction, project_id)?;
        let version = checked_increment_version(
            current_version(&transaction, "projects", project_id)?,
            "project",
        )?;
        let now = now_ms();
        ensure_update_applied(
            transaction.execute(
                "UPDATE projects
                 SET deleted_at = ?1,
                     device_id = ?2,
                     version = ?3,
                     updated_at = ?4
                 WHERE id = ?5 AND deleted_at IS NULL",
                params![now, device_id, version, now, project_id],
            )?,
            "project",
            project_id,
        )?;
        append_change_log(
            &transaction,
            "projects",
            project_id,
            "delete",
            Some(&serde_json::json!({ "deleted_at": now })),
            device_id,
            version,
        )?;
        transaction.commit()?;
        Ok(())
    }

    pub fn list_tasks(&self, project_id: &str) -> Result<Vec<TaskSummary>, AppError> {
        let connection = self.open_read_connection()?;
        ensure_project_exists(&connection, project_id)?;
        let mut statement = connection.prepare(
            "SELECT id, project_id, parent_id, title, description, status, priority, position, assignee_id,
                    start_date, due_date, estimated_minutes, created_at, updated_at
             FROM tasks
             WHERE project_id = ?1 AND deleted_at IS NULL
             ORDER BY position ASC, created_at ASC",
        )?;

        let rows = statement.query_map([project_id], map_task_summary)?;
        rows.collect::<Result<Vec<_>, _>>().map_err(Into::into)
    }

    pub fn task_tree(&self, project_id: &str) -> Result<Vec<TaskTreeNode>, AppError> {
        let connection = self.open_read_connection()?;
        ensure_project_exists(&connection, project_id)?;
        let mut statement = connection.prepare(
            "WITH RECURSIVE tree AS (
                SELECT
                    id,
                    project_id,
                    parent_id,
                    title,
                    status,
                    priority,
                    position,
                    assignee_id,
                    due_date,
                    0 AS depth,
                    printf('%020d', position) AS path
                FROM tasks
                WHERE project_id = ?1 AND parent_id IS NULL AND deleted_at IS NULL
                UNION ALL
                SELECT
                    child.id,
                    child.project_id,
                    child.parent_id,
                    child.title,
                    child.status,
                    child.priority,
                    child.position,
                    child.assignee_id,
                    child.due_date,
                    tree.depth + 1,
                    tree.path || '.' || printf('%020d', child.position)
                FROM tasks child
                INNER JOIN tree ON child.parent_id = tree.id
                WHERE child.deleted_at IS NULL
            )
            SELECT id, project_id, parent_id, title, status, priority, position, assignee_id, due_date, depth, path
            FROM tree
            ORDER BY path",
        )?;

        let rows = statement.query_map([project_id], |row| {
            Ok(TaskTreeNode {
                id: row.get(0)?,
                project_id: row.get(1)?,
                parent_id: row.get(2)?,
                title: row.get(3)?,
                status: row.get(4)?,
                priority: row.get(5)?,
                position: row.get(6)?,
                assignee_id: row.get(7)?,
                due_date: row.get(8)?,
                depth: row.get::<_, i64>(9)? as usize,
                path: row.get(10)?,
            })
        })?;

        rows.collect::<Result<Vec<_>, _>>().map_err(Into::into)
    }

    pub fn search_tasks(&self, request: TaskSearchRequest) -> Result<Vec<TaskSummary>, AppError> {
        let query = request.query.trim();
        if query.is_empty() {
            return Ok(Vec::new());
        }

        let connection = self.open_read_connection()?;
        let search_term = to_fts_query(query);

        let tasks = if let Some(project_id) = request.project_id {
            ensure_project_exists(&connection, &project_id)?;
            let mut statement = connection.prepare(
                "SELECT t.id, t.project_id, t.parent_id, t.title, t.description, t.status, t.priority,
                        t.position, t.assignee_id, t.start_date, t.due_date, t.estimated_minutes,
                        t.created_at, t.updated_at
                 FROM tasks_fts
                 INNER JOIN tasks t ON t.rowid = tasks_fts.rowid
                 WHERE tasks_fts MATCH ?1
                   AND t.deleted_at IS NULL
                   AND t.project_id = ?2
                 ORDER BY bm25(tasks_fts), t.updated_at DESC
                 LIMIT 50",
            )?;
            let rows = statement.query_map(params![search_term, project_id], map_task_summary)?;
            rows.collect::<Result<Vec<_>, _>>()?
        } else {
            let mut statement = connection.prepare(
                "SELECT t.id, t.project_id, t.parent_id, t.title, t.description, t.status, t.priority,
                        t.position, t.assignee_id, t.start_date, t.due_date, t.estimated_minutes,
                        t.created_at, t.updated_at
                 FROM tasks_fts
                 INNER JOIN tasks t ON t.rowid = tasks_fts.rowid
                 INNER JOIN projects p ON p.id = t.project_id
                 WHERE tasks_fts MATCH ?1
                   AND t.deleted_at IS NULL
                   AND p.deleted_at IS NULL
                 ORDER BY bm25(tasks_fts), t.updated_at DESC
                 LIMIT 50",
            )?;
            let rows = statement.query_map([search_term], map_task_summary)?;
            rows.collect::<Result<Vec<_>, _>>()?
        };

        Ok(tasks)
    }

    pub fn create_task(
        &self,
        request: TaskCreateRequest,
        device_id: &str,
    ) -> Result<TaskSummary, AppError> {
        if request.title.trim().is_empty() {
            return Err(AppError::InvalidInput("task title is required".into()));
        }

        let id = Uuid::new_v4().to_string();
        let now = now_ms();
        let status = request.status.unwrap_or_else(|| "backlog".into());
        let priority = request.priority.unwrap_or_else(|| "medium".into());

        {
            let mut connection = self
                .writer
                .lock()
                .map_err(|_| AppError::State("database mutex poisoned".into()))?;
            let transaction = connection.transaction()?;
            ensure_project_exists(&transaction, &request.project_id)?;
            if let Some(parent_id) = request.parent_id.as_deref() {
                let parent = self.fetch_task_in_transaction(&transaction, parent_id)?;
                if parent.project_id != request.project_id {
                    return Err(AppError::InvalidInput(
                        "parent task must belong to the same project".into(),
                    ));
                }
            }
            if let Some(assignee_id) = request.assignee_id.as_deref() {
                ensure_team_member_exists(&transaction, assignee_id)?;
            }

            let next_position = next_task_position(&transaction, &request.project_id)?;
            transaction.execute(
                "INSERT INTO tasks (
                    id, project_id, parent_id, title, description, status, priority, position,
                    assignee_id, start_date, due_date, estimated_minutes, recurrence_rule_id,
                    recurrence_key, metadata, device_id, version, deleted_at, created_by,
                    updated_by, created_at, updated_at
                ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, NULL, NULL, '{}', ?13, 1, NULL, NULL, NULL, ?14, ?14)",
                params![
                    id,
                    request.project_id.as_str(),
                    request.parent_id.as_deref(),
                    request.title.trim(),
                    request.description.as_deref(),
                    status.as_str(),
                    priority.as_str(),
                    next_position,
                    request.assignee_id.as_deref(),
                    request.start_date.as_deref(),
                    request.due_date.as_deref(),
                    request.estimated_minutes,
                    device_id,
                    now
                ],
            )?;
            append_change_log(
                &transaction,
                "tasks",
                &id,
                "insert",
                Some(&serde_json::json!({
                    "project_id": request.project_id,
                    "parent_id": request.parent_id,
                    "title": request.title.trim(),
                    "description": request.description,
                    "status": status,
                    "priority": priority,
                    "position": next_position,
                    "assignee_id": request.assignee_id,
                    "start_date": request.start_date,
                    "due_date": request.due_date,
                    "estimated_minutes": request.estimated_minutes
                })),
                device_id,
                1,
            )?;
            transaction.commit()?;
        }

        self.fetch_task(&id)
    }

    pub fn update_task(
        &self,
        request: TaskUpdateRequest,
        device_id: &str,
    ) -> Result<TaskSummary, AppError> {
        if request.title.trim().is_empty() {
            return Err(AppError::InvalidInput("task title is required".into()));
        }

        {
            let mut connection = self
                .writer
                .lock()
                .map_err(|_| AppError::State("database mutex poisoned".into()))?;
            let transaction = connection.transaction()?;
            let existing = self.fetch_task_in_transaction(&transaction, &request.id)?;
            if existing.project_id != request.project_id {
                return Err(AppError::InvalidInput(
                    "task update project_id does not match the existing task".into(),
                ));
            }
            if let Some(parent_id) = request.parent_id.as_deref() {
                if parent_id == request.id {
                    return Err(AppError::InvalidInput("task cannot parent itself".into()));
                }
                let parent = self.fetch_task_in_transaction(&transaction, parent_id)?;
                if parent.project_id != existing.project_id {
                    return Err(AppError::InvalidInput(
                        "parent task must belong to the same project".into(),
                    ));
                }
                ensure_task_parent_update_is_acyclic(&transaction, &request.id, parent_id)?;
            }
            if let Some(assignee_id) = request.assignee_id.as_deref() {
                ensure_team_member_exists(&transaction, assignee_id)?;
            }

            let version = checked_increment_version(
                current_version(&transaction, "tasks", &request.id)?,
                "task",
            )?;
            let now = now_ms();
            ensure_update_applied(
                transaction.execute(
                    "UPDATE tasks
                     SET parent_id = ?1,
                         title = ?2,
                         description = ?3,
                         status = ?4,
                         priority = ?5,
                         position = ?6,
                         assignee_id = ?7,
                         start_date = ?8,
                         due_date = ?9,
                         estimated_minutes = ?10,
                         device_id = ?11,
                         version = ?12,
                         updated_at = ?13
                     WHERE id = ?14 AND deleted_at IS NULL",
                    params![
                        request.parent_id.as_deref(),
                        request.title.trim(),
                        request.description.as_deref(),
                        request.status.as_str(),
                        request.priority.as_str(),
                        request.position,
                        request.assignee_id.as_deref(),
                        request.start_date.as_deref(),
                        request.due_date.as_deref(),
                        request.estimated_minutes,
                        device_id,
                        version,
                        now,
                        request.id
                    ],
                )?,
                "task",
                &request.id,
            )?;
            append_change_log(
                &transaction,
                "tasks",
                &request.id,
                "update",
                Some(&serde_json::json!({
                    "project_id": existing.project_id,
                    "parent_id": request.parent_id,
                    "title": request.title.trim(),
                    "description": request.description,
                    "status": request.status,
                    "priority": request.priority,
                    "position": request.position,
                    "assignee_id": request.assignee_id,
                    "start_date": request.start_date,
                    "due_date": request.due_date,
                    "estimated_minutes": request.estimated_minutes
                })),
                device_id,
                version,
            )?;
            transaction.commit()?;
        }

        self.fetch_task(&request.id)
    }

    pub fn delete_task(&self, task_id: &str, device_id: &str) -> Result<(), AppError> {
        let mut connection = self
            .writer
            .lock()
            .map_err(|_| AppError::State("database mutex poisoned".into()))?;
        let transaction = connection.transaction()?;
        ensure_no_active_timer_for_task(&transaction, task_id)?;
        let version =
            checked_increment_version(current_version(&transaction, "tasks", task_id)?, "task")?;
        let now = now_ms();
        ensure_update_applied(
            transaction.execute(
                "UPDATE tasks
                 SET deleted_at = ?1,
                     device_id = ?2,
                     version = ?3,
                     updated_at = ?4
                 WHERE id = ?5 AND deleted_at IS NULL",
                params![now, device_id, version, now, task_id],
            )?,
            "task",
            task_id,
        )?;
        append_change_log(
            &transaction,
            "tasks",
            task_id,
            "delete",
            Some(&serde_json::json!({ "deleted_at": now })),
            device_id,
            version,
        )?;
        transaction.commit()?;
        Ok(())
    }

    pub fn list_task_dependencies(
        &self,
        project_id: &str,
    ) -> Result<Vec<TaskDependencySummary>, AppError> {
        let connection = self.open_read_connection()?;
        ensure_project_exists(&connection, project_id)?;
        let mut statement = connection.prepare(
            "SELECT td.id, td.predecessor_id, predecessor.title, td.successor_id, successor.title,
                    td.dependency_type, td.lag_minutes, td.version
             FROM task_dependencies td
             INNER JOIN tasks predecessor ON predecessor.id = td.predecessor_id
             INNER JOIN tasks successor ON successor.id = td.successor_id
             WHERE predecessor.project_id = ?1
               AND successor.project_id = ?1
               AND td.deleted_at IS NULL
               AND predecessor.deleted_at IS NULL
               AND successor.deleted_at IS NULL
             ORDER BY predecessor.position ASC, successor.position ASC",
        )?;
        let rows = statement.query_map([project_id], |row| {
            Ok(TaskDependencySummary {
                id: row.get(0)?,
                predecessor_id: row.get(1)?,
                predecessor_title: row.get(2)?,
                successor_id: row.get(3)?,
                successor_title: row.get(4)?,
                dependency_type: row.get(5)?,
                lag_minutes: row.get(6)?,
                version: row.get(7)?,
            })
        })?;

        rows.collect::<Result<Vec<_>, _>>().map_err(Into::into)
    }

    pub fn create_task_dependency(
        &self,
        request: TaskDependencyCreateRequest,
        device_id: &str,
    ) -> Result<TaskDependencySummary, AppError> {
        if request.predecessor_id == request.successor_id {
            return Err(AppError::InvalidInput(
                "a task cannot depend on itself".into(),
            ));
        }

        let id = Uuid::new_v4().to_string();
        let dependency_type = request
            .dependency_type
            .unwrap_or_else(|| "finish_to_start".into());
        if !matches!(
            dependency_type.as_str(),
            "finish_to_start" | "start_to_start" | "finish_to_finish" | "start_to_finish"
        ) {
            return Err(AppError::InvalidInput(format!(
                "unsupported dependency type: {}",
                dependency_type
            )));
        }
        let lag_minutes = request.lag_minutes.unwrap_or(0);
        let mut connection = self
            .writer
            .lock()
            .map_err(|_| AppError::State("database mutex poisoned".into()))?;
        let transaction = connection.transaction()?;
        let predecessor = self.fetch_task_in_transaction(&transaction, &request.predecessor_id)?;
        let successor = self.fetch_task_in_transaction(&transaction, &request.successor_id)?;

        if predecessor.project_id != successor.project_id {
            return Err(AppError::InvalidInput(
                "task dependencies must stay within the same project".into(),
            ));
        }
        ensure_dependency_create_is_acyclic(
            &transaction,
            &predecessor.project_id,
            &request.predecessor_id,
            &request.successor_id,
        )?;

        let existing: Option<String> = transaction
            .query_row(
                "SELECT id
                 FROM task_dependencies
                 WHERE predecessor_id = ?1
                   AND successor_id = ?2
                   AND deleted_at IS NULL",
                params![
                    request.predecessor_id.as_str(),
                    request.successor_id.as_str()
                ],
                |row| row.get(0),
            )
            .optional()?;

        if existing.is_some() {
            return Err(AppError::InvalidInput(
                "dependency already exists for these tasks".into(),
            ));
        }

        transaction.execute(
            "INSERT INTO task_dependencies (
                id, predecessor_id, successor_id, dependency_type, lag_minutes, device_id,
                version, deleted_at, created_by, updated_by
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, 1, NULL, NULL, NULL)",
            params![
                id,
                request.predecessor_id.as_str(),
                request.successor_id.as_str(),
                dependency_type.as_str(),
                lag_minutes,
                device_id
            ],
        )?;
        append_change_log(
            &transaction,
            "task_dependencies",
            &id,
            "insert",
            Some(&serde_json::json!({
                "predecessor_id": request.predecessor_id,
                "successor_id": request.successor_id,
                "dependency_type": dependency_type,
                "lag_minutes": lag_minutes
            })),
            device_id,
            1,
        )?;
        transaction.commit()?;

        self.fetch_task_dependency(&id)
    }

    pub fn delete_task_dependency(
        &self,
        dependency_id: &str,
        device_id: &str,
    ) -> Result<(), AppError> {
        let mut connection = self
            .writer
            .lock()
            .map_err(|_| AppError::State("database mutex poisoned".into()))?;
        let transaction = connection.transaction()?;
        let version = checked_increment_version(
            current_version(&transaction, "task_dependencies", dependency_id)?,
            "task dependency",
        )?;
        let now = now_ms();
        ensure_update_applied(
            transaction.execute(
                "UPDATE task_dependencies
                 SET deleted_at = ?1,
                     device_id = ?2,
                     version = ?3
                 WHERE id = ?4 AND deleted_at IS NULL",
                params![now, device_id, version, dependency_id],
            )?,
            "task dependency",
            dependency_id,
        )?;
        append_change_log(
            &transaction,
            "task_dependencies",
            dependency_id,
            "delete",
            Some(&serde_json::json!({ "deleted_at": now })),
            device_id,
            version,
        )?;
        transaction.commit()?;
        Ok(())
    }

    pub fn list_team_members(&self) -> Result<Vec<TeamMemberSummary>, AppError> {
        let connection = self.open_read_connection()?;
        let mut statement = connection.prepare(
            "SELECT id, name, email, role, avatar_color, created_at
             FROM team_members
             WHERE deleted_at IS NULL
             ORDER BY name ASC",
        )?;

        let rows = statement.query_map([], |row| {
            Ok(TeamMemberSummary {
                id: row.get(0)?,
                name: row.get(1)?,
                email: row.get(2)?,
                role: row.get(3)?,
                avatar_color: row.get(4)?,
                created_at: row.get(5)?,
            })
        })?;

        rows.collect::<Result<Vec<_>, _>>().map_err(Into::into)
    }

    pub fn create_team_member(
        &self,
        request: TeamMemberCreateRequest,
        device_id: &str,
    ) -> Result<TeamMemberSummary, AppError> {
        if request.name.trim().is_empty() {
            return Err(AppError::InvalidInput(
                "team member name is required".into(),
            ));
        }

        let id = Uuid::new_v4().to_string();
        let now = now_ms();
        let role = request.role.unwrap_or_else(|| "member".into());
        {
            let mut connection = self
                .writer
                .lock()
                .map_err(|_| AppError::State("database mutex poisoned".into()))?;
            let transaction = connection.transaction()?;
            transaction.execute(
                "INSERT INTO team_members (
                    id, name, email, role, avatar_color, metadata, device_id,
                    version, deleted_at, created_by, updated_by, created_at
                ) VALUES (?1, ?2, ?3, ?4, ?5, '{}', ?6, 1, NULL, NULL, NULL, ?7)",
                params![
                    id,
                    request.name.trim(),
                    request.email.as_deref(),
                    role.as_str(),
                    request.avatar_color.as_deref(),
                    device_id,
                    now
                ],
            )?;
            append_change_log(
                &transaction,
                "team_members",
                &id,
                "insert",
                Some(&serde_json::json!({
                    "name": request.name.trim(),
                    "email": request.email,
                    "role": role,
                    "avatar_color": request.avatar_color
                })),
                device_id,
                1,
            )?;
            transaction.commit()?;
        }

        self.fetch_team_member(&id)
    }

    pub fn delete_team_member(&self, member_id: &str, device_id: &str) -> Result<(), AppError> {
        let mut connection = self
            .writer
            .lock()
            .map_err(|_| AppError::State("database mutex poisoned".into()))?;
        let transaction = connection.transaction()?;
        let version = checked_increment_version(
            current_version(&transaction, "team_members", member_id)?,
            "team member",
        )?;
        let now = now_ms();
        ensure_update_applied(
            transaction.execute(
                "UPDATE team_members
                 SET deleted_at = ?1,
                     device_id = ?2,
                     version = ?3
                 WHERE id = ?4 AND deleted_at IS NULL",
                params![now, device_id, version, member_id],
            )?,
            "team member",
            member_id,
        )?;
        append_change_log(
            &transaction,
            "team_members",
            member_id,
            "delete",
            Some(&serde_json::json!({ "deleted_at": now })),
            device_id,
            version,
        )?;
        transaction.commit()?;
        Ok(())
    }

    pub fn list_labels(&self) -> Result<Vec<LabelSummary>, AppError> {
        let connection = self.open_read_connection()?;
        let mut statement = connection.prepare(
            "SELECT id, name, color, project_id, created_at, updated_at
             FROM labels
             WHERE deleted_at IS NULL
             ORDER BY name ASC",
        )?;

        let rows = statement.query_map([], |row| {
            Ok(LabelSummary {
                id: row.get(0)?,
                name: row.get(1)?,
                color: row.get(2)?,
                project_id: row.get(3)?,
                created_at: row.get(4)?,
                updated_at: row.get(5)?,
            })
        })?;

        rows.collect::<Result<Vec<_>, _>>().map_err(Into::into)
    }

    pub fn create_label(
        &self,
        request: LabelCreateRequest,
        device_id: &str,
    ) -> Result<LabelSummary, AppError> {
        if request.name.trim().is_empty() {
            return Err(AppError::InvalidInput("label name is required".into()));
        }
        if request.color.trim().is_empty() {
            return Err(AppError::InvalidInput("label color is required".into()));
        }

        if let Some(project_id) = request.project_id.as_deref() {
            let connection = self.open_read_connection()?;
            ensure_project_exists(&connection, project_id)?;
        }

        let id = Uuid::new_v4().to_string();
        let now = now_ms();
        {
            let mut connection = self
                .writer
                .lock()
                .map_err(|_| AppError::State("database mutex poisoned".into()))?;
            let transaction = connection.transaction()?;
            transaction.execute(
                "INSERT INTO labels (
                    id, name, color, project_id, device_id, version, deleted_at,
                    created_by, updated_by, created_at, updated_at
                ) VALUES (?1, ?2, ?3, ?4, ?5, 1, NULL, NULL, NULL, ?6, ?6)",
                params![
                    id,
                    request.name.trim(),
                    request.color.trim(),
                    request.project_id.as_deref(),
                    device_id,
                    now
                ],
            )?;
            append_change_log(
                &transaction,
                "labels",
                &id,
                "insert",
                Some(&serde_json::json!({
                    "name": request.name.trim(),
                    "color": request.color.trim(),
                    "project_id": request.project_id
                })),
                device_id,
                1,
            )?;
            transaction.commit()?;
        }

        self.fetch_label(&id)
    }

    pub fn delete_label(&self, label_id: &str, device_id: &str) -> Result<(), AppError> {
        let mut connection = self
            .writer
            .lock()
            .map_err(|_| AppError::State("database mutex poisoned".into()))?;
        let transaction = connection.transaction()?;
        let version =
            checked_increment_version(current_version(&transaction, "labels", label_id)?, "label")?;
        let now = now_ms();
        ensure_update_applied(
            transaction.execute(
                "UPDATE labels
                 SET deleted_at = ?1,
                     device_id = ?2,
                     version = ?3,
                     updated_at = ?4
                 WHERE id = ?5 AND deleted_at IS NULL",
                params![now, device_id, version, now, label_id],
            )?,
            "label",
            label_id,
        )?;
        append_change_log(
            &transaction,
            "labels",
            label_id,
            "delete",
            Some(&serde_json::json!({ "deleted_at": now })),
            device_id,
            version,
        )?;
        transaction.commit()?;
        Ok(())
    }

    pub fn list_milestones(&self) -> Result<Vec<MilestoneSummary>, AppError> {
        let connection = self.open_read_connection()?;
        let mut statement = connection.prepare(
            "SELECT id, project_id, title, due_date, status, created_at
             FROM milestones
             WHERE deleted_at IS NULL
             ORDER BY created_at DESC",
        )?;

        let rows = statement.query_map([], |row| {
            Ok(MilestoneSummary {
                id: row.get(0)?,
                project_id: row.get(1)?,
                title: row.get(2)?,
                due_date: row.get(3)?,
                status: row.get(4)?,
                created_at: row.get(5)?,
            })
        })?;

        rows.collect::<Result<Vec<_>, _>>().map_err(Into::into)
    }

    pub fn create_milestone(
        &self,
        request: MilestoneCreateRequest,
        device_id: &str,
    ) -> Result<MilestoneSummary, AppError> {
        if request.title.trim().is_empty() {
            return Err(AppError::InvalidInput("milestone title is required".into()));
        }

        let id = Uuid::new_v4().to_string();
        let now = now_ms();
        let status = request.status.unwrap_or_else(|| "pending".into());
        {
            let mut connection = self
                .writer
                .lock()
                .map_err(|_| AppError::State("database mutex poisoned".into()))?;
            let transaction = connection.transaction()?;
            ensure_project_exists(&transaction, &request.project_id)?;
            transaction.execute(
                "INSERT INTO milestones (
                    id, project_id, title, due_date, status, device_id,
                    version, deleted_at, created_by, updated_by, created_at
                ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, 1, NULL, NULL, NULL, ?7)",
                params![
                    id,
                    request.project_id.as_str(),
                    request.title.trim(),
                    request.due_date.as_deref(),
                    status.as_str(),
                    device_id,
                    now
                ],
            )?;
            append_change_log(
                &transaction,
                "milestones",
                &id,
                "insert",
                Some(&serde_json::json!({
                    "project_id": request.project_id,
                    "title": request.title.trim(),
                    "due_date": request.due_date,
                    "status": status
                })),
                device_id,
                1,
            )?;
            transaction.commit()?;
        }

        self.fetch_milestone(&id)
    }

    pub fn delete_milestone(&self, milestone_id: &str, device_id: &str) -> Result<(), AppError> {
        let mut connection = self
            .writer
            .lock()
            .map_err(|_| AppError::State("database mutex poisoned".into()))?;
        let transaction = connection.transaction()?;
        let version = checked_increment_version(
            current_version(&transaction, "milestones", milestone_id)?,
            "milestone",
        )?;
        let now = now_ms();
        ensure_update_applied(
            transaction.execute(
                "UPDATE milestones
                 SET deleted_at = ?1,
                     device_id = ?2,
                     version = ?3
                 WHERE id = ?4 AND deleted_at IS NULL",
                params![now, device_id, version, milestone_id],
            )?,
            "milestone",
            milestone_id,
        )?;
        append_change_log(
            &transaction,
            "milestones",
            milestone_id,
            "delete",
            Some(&serde_json::json!({ "deleted_at": now })),
            device_id,
            version,
        )?;
        transaction.commit()?;
        Ok(())
    }

    pub fn list_attachments(&self, project_id: &str) -> Result<Vec<AttachmentSummary>, AppError> {
        let connection = self.open_read_connection()?;
        ensure_project_exists(&connection, project_id)?;
        let attachment_root = attachment_storage_root(&self.path);
        let mut statement = connection.prepare(
            "SELECT a.id, a.project_id, a.task_id, t.title, a.file_name, a.media_type, a.byte_size,
                    a.sha256, a.created_at, a.updated_at
             FROM attachments a
             LEFT JOIN tasks t ON t.id = a.task_id AND t.deleted_at IS NULL
             WHERE a.project_id = ?1
               AND a.deleted_at IS NULL
             ORDER BY a.created_at DESC",
        )?;
        let rows = statement.query_map([project_id], |row| {
            let sha256 = row.get::<_, String>(7)?;
            Ok(AttachmentSummary {
                id: row.get(0)?,
                project_id: row.get(1)?,
                task_id: row.get(2)?,
                task_title: row.get(3)?,
                file_name: row.get(4)?,
                media_type: row.get(5)?,
                byte_size: row.get(6)?,
                storage_path: attachment_blob_path(&attachment_root, &sha256)
                    .display()
                    .to_string(),
                sha256,
                created_at: row.get(8)?,
                updated_at: row.get(9)?,
            })
        })?;
        rows.collect::<Result<Vec<_>, _>>().map_err(Into::into)
    }

    pub fn create_attachment(
        &self,
        request: AttachmentCreateRequest,
        device_id: &str,
    ) -> Result<AttachmentSummary, AppError> {
        if request.source_path.trim().is_empty() {
            return Err(AppError::InvalidInput(
                "attachment source path is required".into(),
            ));
        }

        let source_path = PathBuf::from(request.source_path.trim());
        if !source_path.is_file() {
            return Err(AppError::InvalidInput(format!(
                "attachment source file does not exist: {}",
                source_path.display()
            )));
        }

        let file_name = request
            .file_name
            .as_deref()
            .map(str::trim)
            .filter(|value| !value.is_empty())
            .map(ToOwned::to_owned)
            .or_else(|| {
                source_path
                    .file_name()
                    .map(|name| name.to_string_lossy().trim().to_string())
                    .filter(|value| !value.is_empty())
            })
            .ok_or_else(|| AppError::InvalidInput("attachment file name is required".into()))?;

        {
            let connection = self.open_read_connection()?;
            ensure_project_exists(&connection, &request.project_id)?;
            if let Some(task_id) = request.task_id.as_deref() {
                ensure_live_task_belongs_to_project(&connection, task_id, &request.project_id)?;
            }
        }

        let bytes = fs::read(&source_path)?;
        let sha256 = sha256_hex(&bytes);
        let media_type = infer_media_type(&source_path);

        let id = Uuid::new_v4().to_string();
        let now = now_ms();
        {
            let mut connection = self
                .writer
                .lock()
                .map_err(|_| AppError::State("database mutex poisoned".into()))?;
            let transaction = connection.transaction()?;
            ensure_project_exists(&transaction, &request.project_id)?;
            if let Some(task_id) = request.task_id.as_deref() {
                ensure_live_task_belongs_to_project(&transaction, task_id, &request.project_id)?;
            }
            transaction.execute(
                "INSERT INTO attachments (
                    id, project_id, task_id, file_name, media_type, byte_size, sha256, device_id,
                    version, deleted_at, created_by, updated_by, created_at, updated_at
                 ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, 1, NULL, NULL, NULL, ?9, ?9)",
                params![
                    id,
                    request.project_id.as_str(),
                    request.task_id.as_deref(),
                    file_name.as_str(),
                    media_type.as_deref(),
                    bytes.len() as i64,
                    sha256.as_str(),
                    device_id,
                    now
                ],
            )?;
            append_change_log(
                &transaction,
                "attachments",
                &id,
                "insert",
                Some(&serde_json::json!({
                    "project_id": request.project_id,
                    "task_id": request.task_id,
                    "file_name": file_name,
                    "media_type": media_type,
                    "byte_size": bytes.len(),
                    "sha256": sha256
                })),
                device_id,
                1,
            )?;
            write_attachment_blob(&self.path, &sha256, &bytes)?;
            transaction.commit()?;
        }

        self.fetch_attachment(&id)
    }

    pub fn update_attachment(
        &self,
        request: AttachmentUpdateRequest,
        device_id: &str,
    ) -> Result<AttachmentSummary, AppError> {
        let AttachmentUpdateRequest {
            id: attachment_id,
            project_id,
            task_id,
        } = request;
        let mut connection = self
            .writer
            .lock()
            .map_err(|_| AppError::State("database mutex poisoned".into()))?;
        let transaction = connection.transaction()?;
        let existing = fetch_attachment_record(&transaction, &attachment_id)?;

        if existing.deleted_at.is_some() {
            return Err(AppError::InvalidInput(format!(
                "attachment does not exist: {}",
                attachment_id
            )));
        }

        ensure_project_exists(&transaction, &project_id)?;
        if existing.project_id != project_id {
            return Err(AppError::InvalidInput(
                "attachment must remain within its original project".into(),
            ));
        }
        if let Some(task_id) = task_id.as_deref() {
            ensure_live_task_belongs_to_project(&transaction, task_id, &project_id)?;
        }

        let version = checked_increment_version(
            current_version(&transaction, "attachments", &attachment_id)?,
            "attachment",
        )?;
        let now = now_ms();
        ensure_update_applied(
            transaction.execute(
                "UPDATE attachments
                 SET task_id = ?1,
                     device_id = ?2,
                     version = ?3,
                     updated_at = ?4
                 WHERE id = ?5 AND deleted_at IS NULL",
                params![
                    task_id.as_deref(),
                    device_id,
                    version,
                    now,
                    attachment_id.as_str()
                ],
            )?,
            "attachment",
            &attachment_id,
        )?;
        let AttachmentRecord {
            project_id,
            file_name,
            media_type,
            byte_size,
            sha256,
            ..
        } = existing;
        append_change_log(
            &transaction,
            "attachments",
            &attachment_id,
            "update",
            Some(&serde_json::json!({
                "project_id": project_id,
                "task_id": task_id,
                "file_name": file_name,
                "media_type": media_type,
                "byte_size": byte_size,
                "sha256": sha256
            })),
            device_id,
            version,
        )?;
        transaction.commit()?;

        self.fetch_attachment(&attachment_id)
    }

    pub fn delete_attachment(&self, attachment_id: &str, device_id: &str) -> Result<(), AppError> {
        let mut connection = self
            .writer
            .lock()
            .map_err(|_| AppError::State("database mutex poisoned".into()))?;
        let transaction = connection.transaction()?;
        let version = checked_increment_version(
            current_version(&transaction, "attachments", attachment_id)?,
            "attachment",
        )?;
        let now = now_ms();
        ensure_update_applied(
            transaction.execute(
                "UPDATE attachments
                 SET deleted_at = ?1,
                     device_id = ?2,
                     version = ?3,
                     updated_at = ?4
                 WHERE id = ?5 AND deleted_at IS NULL",
                params![now, device_id, version, now, attachment_id],
            )?,
            "attachment",
            attachment_id,
        )?;
        append_change_log(
            &transaction,
            "attachments",
            attachment_id,
            "delete",
            Some(&serde_json::json!({ "deleted_at": now })),
            device_id,
            version,
        )?;
        transaction.commit()?;
        self.prune_orphan_attachment_blobs()?;
        Ok(())
    }

    pub fn preview_attachment(&self, attachment_id: &str) -> Result<AttachmentPreview, AppError> {
        let attachment = self.fetch_attachment(attachment_id)?;
        let path = PathBuf::from(&attachment.storage_path);
        if !path.exists() {
            return Err(AppError::State(format!(
                "attachment blob missing from local store: {}",
                path.display()
            )));
        }

        let media_type = attachment.media_type.as_deref();
        match classify_attachment_preview(&attachment.file_name, media_type) {
            AttachmentPreviewKind::Image | AttachmentPreviewKind::Pdf
                if attachment.byte_size > MAX_BINARY_ATTACHMENT_PREVIEW_BYTES as i64 =>
            {
                Ok(unavailable_attachment_preview(
                    &attachment.file_name,
                    media_type,
                    attachment.byte_size,
                    "too_large",
                ))
            }
            AttachmentPreviewKind::Unsupported(reason) => Ok(unavailable_attachment_preview(
                &attachment.file_name,
                media_type,
                attachment.byte_size,
                reason,
            )),
            AttachmentPreviewKind::Text => {
                let bytes = read_file_prefix(&path, MAX_TEXT_ATTACHMENT_PREVIEW_BYTES + 1)?;
                Ok(build_attachment_preview(
                    &attachment.file_name,
                    media_type,
                    attachment.byte_size,
                    &bytes,
                ))
            }
            AttachmentPreviewKind::Image | AttachmentPreviewKind::Pdf => {
                let bytes = fs::read(path)?;
                Ok(build_attachment_preview(
                    &attachment.file_name,
                    media_type,
                    attachment.byte_size,
                    &bytes,
                ))
            }
        }
    }

    pub fn open_attachment(&self, attachment_id: &str) -> Result<(), AppError> {
        let path = self.resolve_attachment_storage_path(attachment_id)?;
        open_path_with_default_app(&path)
    }

    pub fn reveal_attachment(&self, attachment_id: &str) -> Result<(), AppError> {
        let path = self.resolve_attachment_storage_path(attachment_id)?;
        reveal_path_in_file_manager(&path)
    }

    pub fn prune_orphan_attachment_blobs(&self) -> Result<(), AppError> {
        self.prune_orphan_attachment_blobs_with_count().map(|_| ())
    }

    pub fn prune_orphan_attachment_blobs_with_count(&self) -> Result<usize, AppError> {
        let connection = self.open_read_connection()?;
        let mut statement = connection.prepare(
            "SELECT DISTINCT sha256
             FROM attachments
             WHERE deleted_at IS NULL",
        )?;
        let live_rows = statement.query_map([], |row| row.get::<_, String>(0))?;
        let live_hashes = live_rows.collect::<Result<HashSet<_>, _>>()?;

        let blobs_root = attachment_storage_root(&self.path).join("blobs");
        if !blobs_root.exists() {
            return Ok(0);
        }

        let mut removed_count = 0usize;
        for prefix_entry in fs::read_dir(&blobs_root)? {
            let prefix_entry = prefix_entry?;
            let prefix_path = prefix_entry.path();
            if !prefix_path.is_dir() {
                continue;
            }

            for blob_entry in fs::read_dir(&prefix_path)? {
                let blob_entry = blob_entry?;
                let blob_path = blob_entry.path();
                if !blob_path.is_file() {
                    continue;
                }

                let sha256 = blob_entry.file_name().to_string_lossy().to_string();
                if !live_hashes.contains(&sha256) {
                    match fs::remove_file(&blob_path) {
                        Ok(()) => {
                            removed_count += 1;
                        }
                        Err(error) if error.kind() == ErrorKind::NotFound => {}
                        Err(error) => return Err(error.into()),
                    }
                }
            }

            remove_empty_dir_if_exists(&prefix_path)?;
        }

        remove_empty_dir_if_exists(&blobs_root)?;
        Ok(removed_count)
    }

    pub fn project_dashboard(&self, project_id: &str) -> Result<ProjectDashboard, AppError> {
        let connection = self.open_read_connection()?;
        ensure_project_exists(&connection, project_id)?;

        let total_tasks: i64 = connection.query_row(
            "SELECT COUNT(*) FROM tasks WHERE project_id = ?1 AND deleted_at IS NULL",
            [project_id],
            |row| row.get(0),
        )?;
        let completed_tasks: i64 = connection.query_row(
            "SELECT COUNT(*) FROM tasks
             WHERE project_id = ?1 AND deleted_at IS NULL AND status = 'done'",
            [project_id],
            |row| row.get(0),
        )?;
        let in_progress_tasks: i64 = connection.query_row(
            "SELECT COUNT(*) FROM tasks
             WHERE project_id = ?1 AND deleted_at IS NULL AND status IN ('todo', 'in_progress', 'review')",
            [project_id],
            |row| row.get(0),
        )?;
        let overdue_tasks: i64 = connection.query_row(
            "SELECT COUNT(*) FROM tasks
             WHERE project_id = ?1
               AND deleted_at IS NULL
               AND due_date IS NOT NULL
               AND due_date < date('now')
               AND status != 'done'",
            [project_id],
            |row| row.get(0),
        )?;
        let milestone_count: i64 = connection.query_row(
            "SELECT COUNT(*) FROM milestones WHERE project_id = ?1 AND deleted_at IS NULL",
            [project_id],
            |row| row.get(0),
        )?;
        let tracked_duration_ms: i64 = connection.query_row(
            "SELECT COALESCE(SUM(te.duration_ms), 0)
             FROM time_entries te
             INNER JOIN tasks t ON t.id = te.task_id
             WHERE t.project_id = ?1
               AND te.deleted_at IS NULL
               AND t.deleted_at IS NULL",
            [project_id],
            |row| row.get(0),
        )?;

        Ok(ProjectDashboard {
            project_id: project_id.into(),
            total_tasks: total_tasks as usize,
            completed_tasks: completed_tasks as usize,
            in_progress_tasks: in_progress_tasks as usize,
            overdue_tasks: overdue_tasks as usize,
            milestone_count: milestone_count as usize,
            tracked_duration_ms,
        })
    }

    pub fn project_report_snapshot(
        &self,
        project_id: &str,
    ) -> Result<ProjectReportSnapshot, AppError> {
        let connection = self.open_read_connection()?;
        self.build_project_report_snapshot(&connection, project_id)
    }

    pub fn project_schedule_summary(
        &self,
        project_id: &str,
    ) -> Result<ProjectScheduleSummary, AppError> {
        let connection = self.open_read_connection()?;
        let member_lookup = list_live_team_member_records(&connection)?
            .into_iter()
            .map(|member| (member.id, member.name))
            .collect::<HashMap<_, _>>();
        Ok(self
            .build_project_schedule_context(&connection, project_id, &member_lookup)?
            .summary)
    }

    pub fn project_budget_snapshot(
        &self,
        project_id: &str,
    ) -> Result<ProjectBudgetSnapshot, AppError> {
        let connection = self.open_read_connection()?;
        ensure_project_exists(&connection, project_id)?;
        let project = fetch_project_record(&connection, project_id)?;
        let category_records = list_budget_category_records(&connection, project_id)?;
        let allocation_records = list_budget_allocation_records(&connection, project_id)?;
        let expense_records = list_budget_expense_entry_records(&connection, project_id)?;
        let category_names = category_records
            .iter()
            .map(|category| (category.id.clone(), category.name.clone()))
            .collect::<HashMap<_, _>>();
        let linked_donor_names = allocation_records
            .iter()
            .map(|allocation| allocation.donor_name.clone())
            .collect::<HashSet<_>>();

        let mut allocated_by_category = HashMap::<String, i64>::new();
        let mut allocation_total_minor = 0_i64;
        let allocations = allocation_records
            .into_iter()
            .map(|allocation| {
                allocation_total_minor += allocation.amount_minor;
                *allocated_by_category
                    .entry(allocation.category_id.clone())
                    .or_insert(0) += allocation.amount_minor;

                BudgetAllocationSummary {
                    id: allocation.id,
                    project_id: allocation.project_id,
                    category_id: allocation.category_id.clone(),
                    category_name: category_names
                        .get(&allocation.category_id)
                        .cloned()
                        .unwrap_or_else(|| "Unlinked category".into()),
                    donor_name: allocation.donor_name,
                    amount_minor: allocation.amount_minor,
                    notes: allocation.notes,
                    created_at: allocation.created_at,
                    updated_at: allocation.updated_at,
                }
            })
            .collect::<Vec<_>>();

        let mut actual_by_category = HashMap::<String, i64>::new();
        let mut expense_count_by_category = HashMap::<String, i64>::new();
        let mut actual_total_minor = 0_i64;
        let mut donor_linked_actual_total_minor = 0_i64;
        let expenses = expense_records
            .into_iter()
            .map(|expense| {
                actual_total_minor += expense.amount_minor;
                *actual_by_category
                    .entry(expense.category_id.clone())
                    .or_insert(0) += expense.amount_minor;
                *expense_count_by_category
                    .entry(expense.category_id.clone())
                    .or_insert(0) += 1;
                if expense
                    .donor_name
                    .as_ref()
                    .is_some_and(|donor_name| linked_donor_names.contains(donor_name))
                {
                    donor_linked_actual_total_minor += expense.amount_minor;
                }

                BudgetExpenseEntrySummary {
                    id: expense.id,
                    project_id: expense.project_id,
                    category_id: expense.category_id.clone(),
                    category_name: category_names
                        .get(&expense.category_id)
                        .cloned()
                        .unwrap_or_else(|| "Unlinked category".into()),
                    donor_name: expense.donor_name,
                    description: expense.description,
                    amount_minor: expense.amount_minor,
                    spent_on: expense.spent_on,
                    notes: expense.notes,
                    created_at: expense.created_at,
                    updated_at: expense.updated_at,
                }
            })
            .collect::<Vec<_>>();

        let mut category_total_minor = 0_i64;
        let categories = category_records
            .into_iter()
            .map(|category| {
                category_total_minor += category.amount_minor;
                let allocated_minor = allocated_by_category
                    .get(&category.id)
                    .copied()
                    .unwrap_or_default();
                let actual_minor = actual_by_category
                    .get(&category.id)
                    .copied()
                    .unwrap_or_default();
                let expense_count = expense_count_by_category
                    .get(&category.id)
                    .copied()
                    .unwrap_or_default();

                BudgetCategorySummary {
                    id: category.id,
                    project_id: category.project_id,
                    name: category.name,
                    amount_minor: category.amount_minor,
                    notes: category.notes,
                    sort_order: category.sort_order,
                    allocated_minor,
                    remaining_minor: category.amount_minor - allocated_minor,
                    actual_minor,
                    variance_minor: category.amount_minor - actual_minor,
                    expense_count,
                    created_at: category.created_at,
                    updated_at: category.updated_at,
                }
            })
            .collect::<Vec<_>>();

        Ok(ProjectBudgetSnapshot {
            project_id: project_id.into(),
            budget_amount: project.budget_amount,
            budget_currency: project.budget_currency,
            category_total_minor,
            allocation_total_minor,
            actual_total_minor,
            donor_linked_actual_total_minor,
            unlinked_actual_total_minor: actual_total_minor - donor_linked_actual_total_minor,
            unassigned_minor: project
                .budget_amount
                .map(|budget_amount| budget_amount - category_total_minor),
            budget_variance_minor: project
                .budget_amount
                .map(|budget_amount| budget_amount - actual_total_minor),
            funding_variance_minor: allocation_total_minor - actual_total_minor,
            categories,
            allocations,
            expenses,
        })
    }

    pub fn upsert_project_work_calendar(
        &self,
        request: ProjectWorkCalendarUpsertRequest,
        device_id: &str,
    ) -> Result<ProjectScheduleSummary, AppError> {
        if request.name.trim().is_empty() {
            return Err(AppError::InvalidInput(
                "work calendar name is required".into(),
            ));
        }
        if request.default_daily_capacity_minutes < 0 {
            return Err(AppError::InvalidInput(
                "default daily capacity minutes must be zero or greater".into(),
            ));
        }

        let working_weekdays = normalize_work_calendar_weekdays(&request.working_weekdays)?;
        let holiday_dates = normalize_holiday_dates(&request.holiday_dates)?;
        let now = now_ms();

        {
            let mut connection = self
                .writer
                .lock()
                .map_err(|_| AppError::State("database mutex poisoned".into()))?;
            let transaction = connection.transaction()?;
            ensure_project_exists(&transaction, &request.project_id)?;
            let existing = fetch_project_work_calendar_record(&transaction, &request.project_id)?;
            let id = existing
                .as_ref()
                .map(|record| record.id.clone())
                .unwrap_or_else(|| format!("project-calendar:{}", request.project_id));
            let version = existing
                .as_ref()
                .map(|record| {
                    record.version.checked_add(1).ok_or_else(|| {
                        AppError::InvalidInput("work calendar version cannot be incremented".into())
                    })
                })
                .transpose()?
                .unwrap_or(1);
            let created_at = existing
                .as_ref()
                .map(|record| record.created_at)
                .unwrap_or(now);
            let record = ProjectWorkCalendarRecord {
                id: id.clone(),
                project_id: request.project_id.clone(),
                name: request.name.trim().to_string(),
                working_weekdays_json: serde_json::to_string(&working_weekdays)
                    .map_err(|error| AppError::State(error.to_string()))?,
                holiday_dates_json: serde_json::to_string(&holiday_dates)
                    .map_err(|error| AppError::State(error.to_string()))?,
                default_daily_capacity_minutes: request.default_daily_capacity_minutes,
                device_id: device_id.to_string(),
                version,
                deleted_at: None,
                created_by: None,
                updated_by: None,
                created_at,
                updated_at: now,
            };
            upsert_project_work_calendar_record(&transaction, &record)?;
            append_change_log(
                &transaction,
                "project_work_calendars",
                &id,
                if existing.is_some() {
                    "update"
                } else {
                    "insert"
                },
                Some(&serde_json::json!({
                    "name": record.name,
                    "working_weekdays": working_weekdays,
                    "holiday_dates": holiday_dates,
                    "default_daily_capacity_minutes": record.default_daily_capacity_minutes,
                })),
                device_id,
                version,
            )?;
            transaction.commit()?;
        }

        self.project_schedule_summary(&request.project_id)
    }

    pub fn upsert_project_capacity_profile(
        &self,
        request: ProjectCapacityProfileUpsertRequest,
        device_id: &str,
    ) -> Result<ProjectScheduleSummary, AppError> {
        if request.daily_capacity_minutes < 0 {
            return Err(AppError::InvalidInput(
                "daily capacity minutes must be zero or greater".into(),
            ));
        }

        let now = now_ms();
        {
            let mut connection = self
                .writer
                .lock()
                .map_err(|_| AppError::State("database mutex poisoned".into()))?;
            let transaction = connection.transaction()?;
            ensure_project_exists(&transaction, &request.project_id)?;
            ensure_team_member_exists(&transaction, &request.member_id)?;
            let existing = fetch_project_capacity_profile_record(
                &transaction,
                &request.project_id,
                &request.member_id,
            )?;
            let id = existing
                .as_ref()
                .map(|record| record.id.clone())
                .unwrap_or_else(|| {
                    format!(
                        "project-capacity:{}:{}",
                        request.project_id, request.member_id
                    )
                });
            let version = existing
                .as_ref()
                .map(|record| {
                    record.version.checked_add(1).ok_or_else(|| {
                        AppError::InvalidInput(
                            "capacity profile version cannot be incremented".into(),
                        )
                    })
                })
                .transpose()?
                .unwrap_or(1);
            let created_at = existing
                .as_ref()
                .map(|record| record.created_at)
                .unwrap_or(now);
            let record = ProjectCapacityProfileRecord {
                id: id.clone(),
                project_id: request.project_id.clone(),
                member_id: request.member_id.clone(),
                daily_capacity_minutes: request.daily_capacity_minutes,
                notes: normalize_optional_text(request.notes),
                device_id: device_id.to_string(),
                version,
                deleted_at: None,
                created_by: None,
                updated_by: None,
                created_at,
                updated_at: now,
            };
            upsert_project_capacity_profile_record(&transaction, &record)?;
            append_change_log(
                &transaction,
                "project_capacity_profiles",
                &id,
                if existing.is_some() {
                    "update"
                } else {
                    "insert"
                },
                Some(&serde_json::json!({
                    "member_id": record.member_id,
                    "daily_capacity_minutes": record.daily_capacity_minutes,
                    "notes": record.notes,
                })),
                device_id,
                version,
            )?;
            transaction.commit()?;
        }

        self.project_schedule_summary(&request.project_id)
    }

    pub fn delete_project_capacity_profile(
        &self,
        request: ProjectCapacityProfileDeleteRequest,
        device_id: &str,
    ) -> Result<ProjectScheduleSummary, AppError> {
        let now = now_ms();
        {
            let mut connection = self
                .writer
                .lock()
                .map_err(|_| AppError::State("database mutex poisoned".into()))?;
            let transaction = connection.transaction()?;
            ensure_project_exists(&transaction, &request.project_id)?;
            let existing = fetch_project_capacity_profile_record(
                &transaction,
                &request.project_id,
                &request.member_id,
            )?
            .ok_or_else(|| {
                AppError::InvalidInput(format!(
                    "project capacity profile does not exist for project {} and member {}",
                    request.project_id, request.member_id
                ))
            })?;
            let version = existing.version.checked_add(1).ok_or_else(|| {
                AppError::InvalidInput("capacity profile version cannot be incremented".into())
            })?;
            transaction.execute(
                "UPDATE project_capacity_profiles
                 SET deleted_at = ?1, device_id = ?2, version = ?3, updated_at = ?4
                 WHERE id = ?5",
                params![now, device_id, version, now, existing.id.as_str()],
            )?;
            append_change_log(
                &transaction,
                "project_capacity_profiles",
                &existing.id,
                "delete",
                Some(&serde_json::json!({ "deleted_at": now })),
                device_id,
                version,
            )?;
            transaction.commit()?;
        }

        self.project_schedule_summary(&request.project_id)
    }

    pub fn create_budget_category(
        &self,
        request: BudgetCategoryCreateRequest,
        device_id: &str,
    ) -> Result<BudgetCategorySummary, AppError> {
        if request.name.trim().is_empty() {
            return Err(AppError::InvalidInput(
                "budget category name is required".into(),
            ));
        }
        if request.amount_minor < 0 {
            return Err(AppError::InvalidInput(
                "budget category amount must be zero or greater".into(),
            ));
        }

        let id = Uuid::new_v4().to_string();
        let now = now_ms();
        {
            let mut connection = self
                .writer
                .lock()
                .map_err(|_| AppError::State("database mutex poisoned".into()))?;
            let transaction = connection.transaction()?;
            ensure_project_exists(&transaction, &request.project_id)?;
            let sort_order = next_budget_category_sort_order(&transaction, &request.project_id)?;
            transaction.execute(
                "INSERT INTO budget_categories (
                    id, project_id, name, amount_minor, notes, sort_order, device_id, version,
                    deleted_at, created_by, updated_by, created_at, updated_at
                 ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 1, NULL, NULL, NULL, ?8, ?8)",
                params![
                    id,
                    request.project_id.as_str(),
                    request.name.trim(),
                    request.amount_minor,
                    request.notes.as_deref(),
                    sort_order,
                    device_id,
                    now
                ],
            )?;
            append_change_log(
                &transaction,
                "budget_categories",
                &id,
                "insert",
                Some(&serde_json::json!({
                    "project_id": request.project_id,
                    "name": request.name.trim(),
                    "amount_minor": request.amount_minor,
                    "notes": request.notes,
                    "sort_order": sort_order
                })),
                device_id,
                1,
            )?;
            transaction.commit()?;
        }

        self.fetch_budget_category(&id)
    }

    pub fn delete_budget_category(
        &self,
        category_id: &str,
        device_id: &str,
    ) -> Result<(), AppError> {
        let now = now_ms();
        let mut connection = self
            .writer
            .lock()
            .map_err(|_| AppError::State("database mutex poisoned".into()))?;
        let transaction = connection.transaction()?;
        let expense_ids =
            list_live_budget_expense_entry_ids_for_category(&transaction, category_id)?;
        let allocation_ids =
            list_live_budget_allocation_ids_for_category(&transaction, category_id)?;

        for expense_id in expense_ids {
            let version = checked_increment_version(
                current_version(&transaction, "budget_expense_entries", &expense_id)?,
                "budget expense",
            )?;
            ensure_update_applied(
                transaction.execute(
                    "UPDATE budget_expense_entries
                     SET deleted_at = ?1,
                         device_id = ?2,
                         version = ?3,
                         updated_at = ?4
                     WHERE id = ?5 AND deleted_at IS NULL",
                    params![now, device_id, version, now, expense_id.as_str()],
                )?,
                "budget expense entry",
                &expense_id,
            )?;
            append_change_log(
                &transaction,
                "budget_expense_entries",
                &expense_id,
                "delete",
                Some(&serde_json::json!({ "deleted_at": now })),
                device_id,
                version,
            )?;
        }

        for allocation_id in allocation_ids {
            let version = checked_increment_version(
                current_version(&transaction, "budget_allocations", &allocation_id)?,
                "budget allocation",
            )?;
            ensure_update_applied(
                transaction.execute(
                    "UPDATE budget_allocations
                     SET deleted_at = ?1,
                         device_id = ?2,
                         version = ?3,
                         updated_at = ?4
                     WHERE id = ?5 AND deleted_at IS NULL",
                    params![now, device_id, version, now, allocation_id.as_str()],
                )?,
                "budget allocation",
                &allocation_id,
            )?;
            append_change_log(
                &transaction,
                "budget_allocations",
                &allocation_id,
                "delete",
                Some(&serde_json::json!({ "deleted_at": now })),
                device_id,
                version,
            )?;
        }

        let version = checked_increment_version(
            current_version(&transaction, "budget_categories", category_id)?,
            "budget category",
        )?;
        ensure_update_applied(
            transaction.execute(
                "UPDATE budget_categories
                 SET deleted_at = ?1,
                     device_id = ?2,
                     version = ?3,
                     updated_at = ?4
                 WHERE id = ?5 AND deleted_at IS NULL",
                params![now, device_id, version, now, category_id],
            )?,
            "budget category",
            category_id,
        )?;
        append_change_log(
            &transaction,
            "budget_categories",
            category_id,
            "delete",
            Some(&serde_json::json!({ "deleted_at": now })),
            device_id,
            version,
        )?;
        transaction.commit()?;
        Ok(())
    }

    pub fn create_budget_allocation(
        &self,
        request: BudgetAllocationCreateRequest,
        device_id: &str,
    ) -> Result<BudgetAllocationSummary, AppError> {
        if request.donor_name.trim().is_empty() {
            return Err(AppError::InvalidInput("donor name is required".into()));
        }
        if request.amount_minor < 0 {
            return Err(AppError::InvalidInput(
                "budget allocation amount must be zero or greater".into(),
            ));
        }

        let id = Uuid::new_v4().to_string();
        let now = now_ms();
        {
            let mut connection = self
                .writer
                .lock()
                .map_err(|_| AppError::State("database mutex poisoned".into()))?;
            let transaction = connection.transaction()?;
            let category = fetch_budget_category_record(&transaction, &request.category_id)?;
            if category.project_id != request.project_id {
                return Err(AppError::InvalidInput(
                    "budget allocations must stay within the same project".into(),
                ));
            }

            transaction.execute(
                "INSERT INTO budget_allocations (
                    id, project_id, category_id, donor_name, amount_minor, notes, device_id,
                    version, deleted_at, created_by, updated_by, created_at, updated_at
                 ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 1, NULL, NULL, NULL, ?8, ?8)",
                params![
                    id,
                    request.project_id.as_str(),
                    request.category_id.as_str(),
                    request.donor_name.trim(),
                    request.amount_minor,
                    request.notes.as_deref(),
                    device_id,
                    now
                ],
            )?;
            append_change_log(
                &transaction,
                "budget_allocations",
                &id,
                "insert",
                Some(&serde_json::json!({
                    "project_id": request.project_id,
                    "category_id": request.category_id,
                    "donor_name": request.donor_name.trim(),
                    "amount_minor": request.amount_minor,
                    "notes": request.notes
                })),
                device_id,
                1,
            )?;
            transaction.commit()?;
        }

        self.fetch_budget_allocation(&id)
    }

    pub fn delete_budget_allocation(
        &self,
        allocation_id: &str,
        device_id: &str,
    ) -> Result<(), AppError> {
        let mut connection = self
            .writer
            .lock()
            .map_err(|_| AppError::State("database mutex poisoned".into()))?;
        let transaction = connection.transaction()?;
        let version = checked_increment_version(
            current_version(&transaction, "budget_allocations", allocation_id)?,
            "budget allocation",
        )?;
        let now = now_ms();
        ensure_update_applied(
            transaction.execute(
                "UPDATE budget_allocations
                 SET deleted_at = ?1,
                     device_id = ?2,
                     version = ?3,
                     updated_at = ?4
                 WHERE id = ?5 AND deleted_at IS NULL",
                params![now, device_id, version, now, allocation_id],
            )?,
            "budget allocation",
            allocation_id,
        )?;
        append_change_log(
            &transaction,
            "budget_allocations",
            allocation_id,
            "delete",
            Some(&serde_json::json!({ "deleted_at": now })),
            device_id,
            version,
        )?;
        transaction.commit()?;
        Ok(())
    }

    pub fn create_budget_expense_entry(
        &self,
        request: BudgetExpenseEntryCreateRequest,
        device_id: &str,
    ) -> Result<BudgetExpenseEntrySummary, AppError> {
        let BudgetExpenseEntryCreateRequest {
            project_id,
            category_id,
            donor_name,
            description,
            amount_minor,
            spent_on,
            notes,
        } = request;
        let id = Uuid::new_v4().to_string();
        let now = now_ms();

        {
            let mut connection = self
                .writer
                .lock()
                .map_err(|_| AppError::State("database mutex poisoned".into()))?;
            let transaction = connection.transaction()?;
            let normalized = normalize_budget_expense_entry_fields(
                &transaction,
                &project_id,
                &category_id,
                donor_name,
                description,
                amount_minor,
                spent_on,
                notes,
                false,
            )?;

            transaction.execute(
                "INSERT INTO budget_expense_entries (
                    id, project_id, category_id, donor_name, description, amount_minor, spent_on,
                    notes, device_id, version, deleted_at, created_by, updated_by, created_at,
                    updated_at
                 ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, 1, NULL, NULL, NULL, ?10, ?10)",
                params![
                    id,
                    project_id.as_str(),
                    category_id.as_str(),
                    normalized.donor_name.as_deref(),
                    normalized.description.as_str(),
                    amount_minor,
                    normalized.spent_on.as_str(),
                    normalized.notes.as_deref(),
                    device_id,
                    now,
                ],
            )?;
            append_change_log(
                &transaction,
                "budget_expense_entries",
                &id,
                "insert",
                Some(&serde_json::json!({
                    "project_id": project_id,
                    "category_id": category_id,
                    "donor_name": normalized.donor_name,
                    "description": normalized.description,
                    "amount_minor": amount_minor,
                    "spent_on": normalized.spent_on,
                    "notes": normalized.notes,
                })),
                device_id,
                1,
            )?;
            transaction.commit()?;
        }

        self.fetch_budget_expense_entry(&id)
    }

    pub fn delete_budget_expense_entry(
        &self,
        expense_id: &str,
        device_id: &str,
    ) -> Result<(), AppError> {
        let mut connection = self
            .writer
            .lock()
            .map_err(|_| AppError::State("database mutex poisoned".into()))?;
        let transaction = connection.transaction()?;
        let version = checked_increment_version(
            current_version(&transaction, "budget_expense_entries", expense_id)?,
            "budget expense",
        )?;
        let now = now_ms();
        ensure_update_applied(
            transaction.execute(
                "UPDATE budget_expense_entries
                 SET deleted_at = ?1,
                     device_id = ?2,
                     version = ?3,
                     updated_at = ?4
                 WHERE id = ?5 AND deleted_at IS NULL",
                params![now, device_id, version, now, expense_id],
            )?,
            "budget expense entry",
            expense_id,
        )?;
        append_change_log(
            &transaction,
            "budget_expense_entries",
            expense_id,
            "delete",
            Some(&serde_json::json!({ "deleted_at": now })),
            device_id,
            version,
        )?;
        transaction.commit()?;
        Ok(())
    }

    fn build_project_report_snapshot(
        &self,
        connection: &Connection,
        project_id: &str,
    ) -> Result<ProjectReportSnapshot, AppError> {
        ensure_project_exists(connection, project_id)?;
        let project = fetch_project_record(connection, project_id)?;
        let dashboard = self.project_dashboard(project_id)?;
        let budget = self.project_budget_snapshot(project_id)?;
        let tasks = list_task_records(connection, project_id)?;
        let member_lookup = list_live_team_member_records(connection)?
            .into_iter()
            .map(|member| (member.id, member.name))
            .collect::<HashMap<_, _>>();
        let milestones = self
            .list_milestones()?
            .into_iter()
            .filter(|milestone| milestone.project_id == project_id)
            .collect::<Vec<_>>();
        let time_entries = self.list_time_entries(project_id)?;
        let task_ids = tasks
            .iter()
            .map(|task| task.id.clone())
            .collect::<HashSet<_>>();
        let task_history = list_change_log_records_for_entities(connection, "tasks", &task_ids)?;
        let progress = build_project_progress_report(&task_history)?;
        let schedule =
            self.build_project_schedule_context(connection, project_id, &member_lookup)?;
        let utilization = build_project_utilization_report(&time_entries, &schedule);
        let calendar_events = build_project_calendar_events(&tasks, &milestones, &member_lookup);
        let whatsapp_share_text = format_project_whatsapp_share(
            &project,
            &dashboard,
            &budget,
            &calendar_events,
            &utilization,
        );
        let budget_currency = budget.budget_currency.clone();

        Ok(ProjectReportSnapshot {
            project_id: project.id,
            project_name: project.name,
            project_status: project.status,
            generated_at: now_ms(),
            dashboard,
            budget_amount: budget.budget_amount,
            budget_currency,
            funded_minor: budget.allocation_total_minor,
            actual_minor: budget.actual_total_minor,
            budget_variance_minor: budget.budget_variance_minor,
            funding_variance_minor: budget.funding_variance_minor,
            budget,
            burndown: progress.burndown,
            burnup: progress.burnup,
            velocity: progress.velocity,
            schedule: schedule.summary,
            utilization,
            calendar_events,
            whatsapp_share_text,
        })
    }

    fn build_project_schedule_context(
        &self,
        connection: &Connection,
        project_id: &str,
        member_lookup: &HashMap<String, String>,
    ) -> Result<ProjectScheduleContext, AppError> {
        ensure_project_exists(connection, project_id)?;

        let window_end = today_utc_date();
        let window_start = window_end
            .checked_sub_days(Days::new(27))
            .unwrap_or(window_end);
        let calendar_record = fetch_project_work_calendar_record(connection, project_id)?;

        let (work_calendar, holiday_dates, window_holiday_dates) =
            if let Some(record) = calendar_record {
                let working_weekdays = parse_work_calendar_weekdays(&record.working_weekdays_json)?;
                let holiday_dates = parse_holiday_dates(&record.holiday_dates_json)?;
                let window_holiday_dates = holiday_dates
                    .iter()
                    .filter_map(|date| {
                        parse_iso_date(date)
                            .ok()
                            .filter(|value| *value >= window_start && *value <= window_end)
                            .map(|_| date.clone())
                    })
                    .collect::<Vec<_>>();
                (
                    ProjectWorkCalendarSummary {
                        id: Some(record.id),
                        project_id: record.project_id,
                        name: record.name,
                        working_weekdays,
                        holiday_dates: holiday_dates.clone(),
                        default_daily_capacity_minutes: record.default_daily_capacity_minutes,
                        is_default: false,
                        created_at: Some(record.created_at),
                        updated_at: Some(record.updated_at),
                    },
                    holiday_dates,
                    window_holiday_dates,
                )
            } else {
                (
                    ProjectWorkCalendarSummary {
                        id: None,
                        project_id: project_id.to_string(),
                        name: "Default work week".into(),
                        working_weekdays: default_work_calendar_weekdays(),
                        holiday_dates: Vec::new(),
                        default_daily_capacity_minutes: 8 * 60,
                        is_default: true,
                        created_at: None,
                        updated_at: None,
                    },
                    Vec::new(),
                    Vec::new(),
                )
            };

        let holiday_set = holiday_dates
            .iter()
            .filter_map(|date| parse_iso_date(date).ok())
            .collect::<HashSet<_>>();
        let working_day_count = working_day_count_for_calendar(
            window_start,
            window_end,
            &work_calendar.working_weekdays,
            &holiday_set,
        );
        let capacity_records = list_project_capacity_profile_records(connection, project_id)?;
        let mut capacity_minutes_by_member = HashMap::new();
        let mut capacity_profiles = capacity_records
            .into_iter()
            .map(|record| {
                capacity_minutes_by_member
                    .insert(record.member_id.clone(), record.daily_capacity_minutes);
                ProjectCapacityProfileSummary {
                    id: record.id,
                    project_id: record.project_id,
                    member_id: record.member_id.clone(),
                    member_name: member_lookup.get(&record.member_id).cloned(),
                    daily_capacity_minutes: record.daily_capacity_minutes,
                    notes: record.notes,
                    created_at: record.created_at,
                    updated_at: record.updated_at,
                }
            })
            .collect::<Vec<_>>();
        capacity_profiles.sort_by(|left, right| {
            left.member_name
                .as_deref()
                .unwrap_or(left.member_id.as_str())
                .cmp(
                    right
                        .member_name
                        .as_deref()
                        .unwrap_or(right.member_id.as_str()),
                )
        });

        Ok(ProjectScheduleContext {
            summary: ProjectScheduleSummary {
                project_id: project_id.to_string(),
                work_calendar,
                capacity_profiles,
                utilization_window_start: format_iso_date(window_start),
                utilization_window_end: format_iso_date(window_end),
                working_day_count,
                window_holiday_dates,
            },
            capacity_minutes_by_member,
        })
    }

    pub fn list_recurring_task_rules(
        &self,
        project_id: &str,
    ) -> Result<Vec<RecurringTaskRuleSummary>, AppError> {
        let connection = self.open_read_connection()?;
        ensure_project_exists(&connection, project_id)?;
        list_active_recurring_task_rules(&connection, project_id)
    }

    pub fn create_recurring_task_rule(
        &self,
        request: RecurringTaskRuleCreateRequest,
        device_id: &str,
    ) -> Result<RecurringTaskRuleSummary, AppError> {
        if request.title.trim().is_empty() {
            return Err(AppError::InvalidInput(
                "recurring task title is required".into(),
            ));
        }

        let interval_count = normalized_interval_count(request.interval_count)?;
        let next_run_date = parse_iso_date(&request.next_run_date)?;
        let start_date_offset_days = request.start_date_offset_days.unwrap_or(0);
        let due_date_offset_days = request.due_date_offset_days;
        validate_recurrence_offsets(start_date_offset_days, due_date_offset_days)?;

        let id = Uuid::new_v4().to_string();
        let now = now_ms();
        let status = request.status.unwrap_or_else(|| "backlog".into());
        let priority = request.priority.unwrap_or_else(|| "medium".into());
        {
            let mut connection = self
                .writer
                .lock()
                .map_err(|_| AppError::State("database mutex poisoned".into()))?;
            let transaction = connection.transaction()?;
            ensure_project_exists(&transaction, &request.project_id)?;
            if let Some(assignee_id) = request.assignee_id.as_deref() {
                ensure_team_member_exists(&transaction, assignee_id)?;
            }
            ensure_supported_recurrence_frequency(&request.frequency)?;
            transaction.execute(
                "INSERT INTO recurring_task_rules (
                    id, project_id, title, description, status, priority, assignee_id,
                    estimated_minutes, frequency, interval_count, next_run_date, last_run_date,
                    start_date_offset_days, due_date_offset_days, active, device_id, version,
                    deleted_at, created_by, updated_by, created_at, updated_at
                 ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, NULL, ?12, ?13, 1,
                           ?14, 1, NULL, NULL, NULL, ?15, ?15)",
                params![
                    id,
                    request.project_id.as_str(),
                    request.title.trim(),
                    request.description.as_deref(),
                    status.as_str(),
                    priority.as_str(),
                    request.assignee_id.as_deref(),
                    request.estimated_minutes,
                    request.frequency.as_str(),
                    interval_count,
                    format_iso_date(next_run_date),
                    start_date_offset_days,
                    due_date_offset_days,
                    device_id,
                    now
                ],
            )?;
            append_change_log(
                &transaction,
                "recurring_task_rules",
                &id,
                "insert",
                Some(&serde_json::json!({
                    "project_id": request.project_id,
                    "title": request.title.trim(),
                    "frequency": request.frequency,
                    "next_run_date": format_iso_date(next_run_date)
                })),
                device_id,
                1,
            )?;
            transaction.commit()?;
        }

        self.materialize_recurring_tasks(device_id)?;
        self.fetch_recurring_task_rule(&id)
    }

    pub fn delete_recurring_task_rule(
        &self,
        rule_id: &str,
        device_id: &str,
    ) -> Result<(), AppError> {
        let mut connection = self
            .writer
            .lock()
            .map_err(|_| AppError::State("database mutex poisoned".into()))?;
        let transaction = connection.transaction()?;
        let now = now_ms();
        let version = checked_increment_version(
            current_version(&transaction, "recurring_task_rules", rule_id)?,
            "recurring task rule",
        )?;
        ensure_update_applied(
            transaction.execute(
                "UPDATE recurring_task_rules
                 SET active = 0,
                     device_id = ?1,
                     version = ?2,
                     deleted_at = ?3,
                     updated_at = ?3
                 WHERE id = ?4 AND active = 1 AND deleted_at IS NULL",
                params![device_id, version, now, rule_id],
            )?,
            "recurring task rule",
            rule_id,
        )?;
        append_change_log(
            &transaction,
            "recurring_task_rules",
            rule_id,
            "delete",
            None,
            device_id,
            version,
        )?;
        transaction.commit()?;
        Ok(())
    }

    pub fn materialize_recurring_tasks(&self, device_id: &str) -> Result<usize, AppError> {
        let today = Local::now().date_naive();
        let today_iso = format_iso_date(today);
        let now = now_ms();
        let mut created_count = 0_usize;

        let mut connection = self
            .writer
            .lock()
            .map_err(|_| AppError::State("database mutex poisoned".into()))?;
        let transaction = connection.transaction()?;
        let rules = list_due_recurring_rules(&transaction, &today_iso)?;

        for rule in rules {
            let interval_count = normalized_interval_count(Some(rule.interval_count))?;
            validate_recurrence_offsets(rule.start_date_offset_days, rule.due_date_offset_days)?;
            let mut next_run_date = parse_iso_date(&rule.next_run_date)?;
            let mut last_run_date = rule.last_run_date.clone();
            let assignee_id = match rule.assignee_id.as_deref() {
                Some(candidate) if team_member_exists(&transaction, candidate)? => {
                    Some(candidate.to_string())
                }
                _ => None,
            };
            let mut catch_up_count = 0_usize;

            while next_run_date <= today {
                if catch_up_count >= MAX_RECURRENCE_CATCH_UP_TASKS {
                    return Err(AppError::State(
                        "recurring task materialization exceeded the catch-up guard".into(),
                    ));
                }
                catch_up_count += 1;

                let recurrence_key = format_iso_date(next_run_date);
                if !recurrence_task_exists(&transaction, &rule.id, &recurrence_key)? {
                    let task_id = Uuid::new_v4().to_string();
                    let next_position = next_task_position(&transaction, &rule.project_id)?;
                    let start_date = Some(format_iso_date(shift_date(
                        next_run_date,
                        rule.start_date_offset_days,
                    )?));
                    let due_date = rule
                        .due_date_offset_days
                        .map(|offset| shift_date(next_run_date, offset))
                        .transpose()?
                        .map(format_iso_date);

                    transaction.execute(
                        "INSERT INTO tasks (
                            id, project_id, parent_id, title, description, status, priority, position,
                            assignee_id, start_date, due_date, estimated_minutes, recurrence_rule_id,
                            recurrence_key, metadata, device_id, version, deleted_at, created_by,
                            updated_by, created_at, updated_at
                         ) VALUES (?1, ?2, NULL, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13,
                                   '{}', ?14, 1, NULL, NULL, NULL, ?15, ?15)",
                        params![
                            task_id,
                            rule.project_id.as_str(),
                            rule.title.as_str(),
                            rule.description.as_deref(),
                            rule.status.as_str(),
                            rule.priority.as_str(),
                            next_position,
                            assignee_id.as_deref(),
                            start_date.as_deref(),
                            due_date.as_deref(),
                            rule.estimated_minutes,
                            rule.id.as_str(),
                            recurrence_key.as_str(),
                            device_id,
                            now
                        ],
                    )?;
                    append_change_log(
                        &transaction,
                        "tasks",
                        &task_id,
                        "insert",
                        Some(&serde_json::json!({
                            "project_id": rule.project_id.clone(),
                            "parent_id": serde_json::Value::Null,
                            "title": rule.title.clone(),
                            "description": rule.description.clone(),
                            "status": rule.status.clone(),
                            "priority": rule.priority.clone(),
                            "position": next_position,
                            "assignee_id": assignee_id,
                            "start_date": start_date,
                            "due_date": due_date,
                            "estimated_minutes": rule.estimated_minutes,
                            "recurrence_rule_id": rule.id.clone(),
                            "recurrence_key": recurrence_key
                        })),
                        device_id,
                        1,
                    )?;
                    created_count += 1;
                }

                last_run_date = Some(recurrence_key);
                next_run_date =
                    advance_recurrence_date(next_run_date, &rule.frequency, interval_count)?;
            }

            let rule_version = checked_increment_version(
                current_version(&transaction, "recurring_task_rules", &rule.id)?,
                "recurring task rule",
            )?;
            transaction.execute(
                "UPDATE recurring_task_rules
                 SET next_run_date = ?1,
                     last_run_date = ?2,
                     device_id = ?3,
                     version = ?4,
                     updated_at = ?5
                 WHERE id = ?6",
                params![
                    format_iso_date(next_run_date),
                    last_run_date.as_deref(),
                    device_id,
                    rule_version,
                    now,
                    rule.id.as_str()
                ],
            )?;
            append_change_log(
                &transaction,
                "recurring_task_rules",
                &rule.id,
                "update",
                Some(&serde_json::json!({
                    "next_run_date": format_iso_date(next_run_date),
                    "last_run_date": last_run_date
                })),
                device_id,
                rule_version,
            )?;
        }

        transaction.commit()?;
        Ok(created_count)
    }

    pub fn list_project_templates(&self) -> Result<Vec<ProjectTemplateSummary>, AppError> {
        let connection = self.open_read_connection()?;
        let mut statement = connection.prepare(
            "SELECT id, name, description, sector, columns_json, default_labels_json
             FROM project_templates
             ORDER BY name ASC",
        )?;
        let rows = statement.query_map([], |row| {
            Ok(ProjectTemplateSummary {
                id: row.get(0)?,
                name: row.get(1)?,
                description: row.get(2)?,
                sector: row.get(3)?,
                columns_json: row.get(4)?,
                default_labels_json: row.get(5)?,
            })
        })?;
        rows.collect::<Result<Vec<_>, _>>().map_err(Into::into)
    }

    pub fn list_app_settings(&self) -> Result<Vec<AppSettingEntry>, AppError> {
        let connection = self.open_read_connection()?;
        let mut statement = connection.prepare(
            "SELECT key, value
             FROM app_settings
             WHERE key NOT LIKE 'app_lock.%'
             ORDER BY key ASC",
        )?;
        let rows = statement.query_map([], |row| {
            Ok(AppSettingEntry {
                key: row.get(0)?,
                value: row.get(1)?,
            })
        })?;
        rows.collect::<Result<Vec<_>, _>>().map_err(Into::into)
    }

    pub fn upsert_app_setting(
        &self,
        request: AppSettingUpsertRequest,
    ) -> Result<AppSettingEntry, AppError> {
        let key = request.key.trim();
        if key.is_empty() {
            return Err(AppError::InvalidInput("setting key is required".into()));
        }
        if key.starts_with("app_lock.") {
            return Err(AppError::InvalidInput(
                "app lock settings must use the dedicated app-lock command".into(),
            ));
        }

        let connection = self
            .writer
            .lock()
            .map_err(|_| AppError::State("database mutex poisoned".into()))?;
        connection.execute(
            "INSERT INTO app_settings (key, value)
             VALUES (?1, ?2)
             ON CONFLICT(key) DO UPDATE SET value = excluded.value",
            params![key, request.value.as_str()],
        )?;

        Ok(AppSettingEntry {
            key: key.into(),
            value: request.value,
        })
    }

    pub fn app_lock_status(&self) -> Result<AppLockStatus, AppError> {
        let connection = self.open_read_connection()?;
        let enabled = read_app_setting(&connection, "app_lock.enabled")?
            .map(|value| value == "true")
            .unwrap_or(false);

        Ok(AppLockStatus {
            enabled,
            locked: enabled,
        })
    }

    #[cfg(test)]
    pub fn app_lock_pin_hash(&self) -> Result<Option<String>, AppError> {
        let connection = self.open_read_connection()?;
        read_app_setting(&connection, "app_lock.pin_hash")
    }

    pub fn configure_app_lock(
        &self,
        request: AppLockConfigureRequest,
    ) -> Result<AppLockStatus, AppError> {
        if request.enabled
            && request
                .pin
                .as_deref()
                .is_none_or(|value| value.trim().is_empty())
        {
            return Err(AppError::InvalidInput(
                "a pin is required when enabling app lock".into(),
            ));
        }

        let mut connection = self
            .writer
            .lock()
            .map_err(|_| AppError::State("database mutex poisoned".into()))?;
        let transaction = connection.transaction()?;
        let currently_enabled = read_app_setting(&transaction, "app_lock.enabled")?
            .map(|value| value == "true")
            .unwrap_or(false);

        if currently_enabled {
            let stored = read_app_setting(&transaction, "app_lock.pin_hash")?.unwrap_or_default();
            let current_pin = request.current_pin.as_deref().unwrap_or_default().trim();
            if stored.is_empty()
                || current_pin.is_empty()
                || !verify_pin_against_stored(&stored, current_pin)
            {
                return Err(AppError::InvalidInput(
                    "current workspace pin is required to change app lock settings".into(),
                ));
            }
        }

        upsert_app_setting_value(
            &transaction,
            "app_lock.enabled",
            if request.enabled { "true" } else { "false" },
        )?;

        if request.enabled {
            let pin = request.pin.as_deref().unwrap_or_default().trim();
            let salt = Uuid::new_v4();
            let hash = compute_pin_hash(pin, salt.as_bytes(), APP_LOCK_PIN_ITERATIONS);
            let formatted = format!(
                "{}${}${}",
                APP_LOCK_PIN_ITERATIONS,
                hex_encode(salt.as_bytes()),
                hex_encode(&hash)
            );
            upsert_app_setting_value(&transaction, "app_lock.pin_hash", &formatted)?;
        } else {
            transaction.execute(
                "DELETE FROM app_settings WHERE key = ?1",
                ["app_lock.pin_hash"],
            )?;
        }

        transaction.commit()?;

        Ok(AppLockStatus {
            enabled: request.enabled,
            locked: request.enabled,
        })
    }

    pub fn verify_app_lock_pin(&self, candidate_pin: &str) -> Result<bool, AppError> {
        let connection = self.open_read_connection()?;
        let enabled = read_app_setting(&connection, "app_lock.enabled")?
            .map(|value| value == "true")
            .unwrap_or(false);

        if !enabled {
            return Ok(true);
        }

        let stored = read_app_setting(&connection, "app_lock.pin_hash")?.unwrap_or_default();
        Ok(!stored.is_empty() && verify_pin_against_stored(&stored, candidate_pin.trim()))
    }

    pub fn timer_state(&self) -> Result<Option<TimerStateSummary>, AppError> {
        let connection = self.open_read_connection()?;
        fetch_timer_state(&connection)
    }

    pub fn list_time_entries(&self, project_id: &str) -> Result<Vec<TimeEntrySummary>, AppError> {
        let connection = self.open_read_connection()?;
        ensure_project_exists(&connection, project_id)?;
        let mut statement = connection.prepare(
            "SELECT te.id, te.task_id, t.title, te.member_id, tm.name, te.started_at, te.ended_at,
                    COALESCE(te.duration_ms, 0), te.description
             FROM time_entries te
             INNER JOIN tasks t ON t.id = te.task_id
             LEFT JOIN team_members tm ON tm.id = te.member_id AND tm.deleted_at IS NULL
             WHERE t.project_id = ?1
               AND te.deleted_at IS NULL
               AND t.deleted_at IS NULL
             ORDER BY te.started_at DESC",
        )?;
        let rows = statement.query_map([project_id], map_time_entry_summary)?;
        rows.collect::<Result<Vec<_>, _>>().map_err(Into::into)
    }

    pub fn start_timer(
        &self,
        request: TimerStartRequest,
        _device_id: &str,
    ) -> Result<TimerStateSummary, AppError> {
        let now = now_ms();
        let mut connection = self
            .writer
            .lock()
            .map_err(|_| AppError::State("database mutex poisoned".into()))?;
        let transaction = connection.transaction()?;
        let task = self.fetch_task_in_transaction(&transaction, &request.task_id)?;
        if let Some(member_id) = request.member_id.as_deref() {
            ensure_team_member_exists(&transaction, member_id)?;
        }
        if fetch_timer_state(&transaction)?.is_some() {
            return Err(AppError::InvalidInput(
                "stop the current timer before starting a new one".into(),
            ));
        }
        transaction.execute(
            "INSERT INTO timer_state (id, task_id, member_id, state, started_at, paused_at, accumulated_ms)
             VALUES ('workspace-active', ?1, ?2, 'running', ?3, NULL, 0)",
            params![task.id, request.member_id.as_deref(), now],
        )?;
        transaction.commit()?;
        self.timer_state()?
            .ok_or_else(|| AppError::State("timer state should exist after start".into()))
    }

    pub fn pause_timer(&self) -> Result<TimerStateSummary, AppError> {
        let now = now_ms();
        let mut connection = self
            .writer
            .lock()
            .map_err(|_| AppError::State("database mutex poisoned".into()))?;
        let transaction = connection.transaction()?;
        let current = fetch_timer_state(&transaction)?
            .ok_or_else(|| AppError::InvalidInput("no active timer to pause".into()))?;
        if current.state != "running" {
            return Err(AppError::InvalidInput("timer is not running".into()));
        }
        let accumulated_ms = current.accumulated_ms + (now - current.started_at);
        transaction.execute(
            "UPDATE timer_state
             SET state = 'paused', paused_at = ?1, accumulated_ms = ?2
             WHERE id = 'workspace-active'",
            params![now, accumulated_ms],
        )?;
        transaction.commit()?;
        self.timer_state()?
            .ok_or_else(|| AppError::State("timer state should exist after pause".into()))
    }

    pub fn resume_timer(&self) -> Result<TimerStateSummary, AppError> {
        let now = now_ms();
        let mut connection = self
            .writer
            .lock()
            .map_err(|_| AppError::State("database mutex poisoned".into()))?;
        let transaction = connection.transaction()?;
        let current = fetch_timer_state(&transaction)?
            .ok_or_else(|| AppError::InvalidInput("no active timer to resume".into()))?;
        if current.state != "paused" {
            return Err(AppError::InvalidInput("timer is not paused".into()));
        }
        transaction.execute(
            "UPDATE timer_state
             SET state = 'running', started_at = ?1, paused_at = NULL
             WHERE id = 'workspace-active'",
            [now],
        )?;
        transaction.commit()?;
        self.timer_state()?
            .ok_or_else(|| AppError::State("timer state should exist after resume".into()))
    }

    pub fn stop_timer(
        &self,
        request: TimerStopRequest,
        device_id: &str,
    ) -> Result<TimeEntrySummary, AppError> {
        let now = now_ms();
        let entry_id = Uuid::new_v4().to_string();
        {
            let mut connection = self
                .writer
                .lock()
                .map_err(|_| AppError::State("database mutex poisoned".into()))?;
            let transaction = connection.transaction()?;
            let current = fetch_timer_state(&transaction)?
                .ok_or_else(|| AppError::InvalidInput("no active timer to stop".into()))?;
            let active_duration = if current.state == "running" {
                now - current.started_at
            } else {
                0
            };
            let duration_ms = current.accumulated_ms + active_duration;
            let started_at = now - duration_ms;
            transaction.execute(
                "INSERT INTO time_entries (
                    id, task_id, member_id, started_at, ended_at, duration_ms, description,
                    metadata, device_id, version, deleted_at, created_by, updated_by
                ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, '{}', ?8, 1, NULL, NULL, NULL)",
                params![
                    entry_id,
                    current.task_id,
                    current.member_id,
                    started_at,
                    now,
                    duration_ms,
                    request.description.as_deref(),
                    device_id
                ],
            )?;
            append_change_log(
                &transaction,
                "time_entries",
                &entry_id,
                "insert",
                Some(&serde_json::json!({
                    "task_id": current.task_id,
                    "member_id": current.member_id,
                    "started_at": started_at,
                    "ended_at": now,
                    "duration_ms": duration_ms,
                    "description": request.description,
                })),
                device_id,
                1,
            )?;
            transaction.execute("DELETE FROM timer_state WHERE id = 'workspace-active'", [])?;
            transaction.commit()?;
        }
        self.fetch_time_entry(&entry_id)
    }

    pub fn export_project_pdf(
        &self,
        request: ExportProjectPdfRequest,
    ) -> Result<ExportArtifact, AppError> {
        let snapshot = self.project_report_snapshot(&request.project_id)?;
        let report_lines = render_project_report_lines(&snapshot);
        let tasks = self.list_tasks(&request.project_id)?;
        let dependencies = self.list_task_dependencies(&request.project_id)?;
        let milestones = self
            .list_milestones()?
            .into_iter()
            .filter(|milestone| milestone.project_id == request.project_id)
            .collect::<Vec<_>>();
        let team_members = self.list_team_members()?;
        let output_path = PathBuf::from(&request.output_path);
        if let Some(parent) = output_path.parent() {
            fs::create_dir_all(parent)?;
        }
        let bytes = render_print_ready_pdf(
            ProjectPdfMode::ProjectPack,
            ProjectPdfRenderData {
                snapshot: &snapshot,
                report_lines: &report_lines,
                tasks: &tasks,
                dependencies: &dependencies,
                milestones: &milestones,
                team_members: &team_members,
            },
        );
        fs::write(&output_path, &bytes)?;

        Ok(ExportArtifact {
            path: output_path.display().to_string(),
            bytes_written: bytes.len(),
        })
    }

    pub fn export_project_report_csv(
        &self,
        request: ExportProjectReportCsvRequest,
    ) -> Result<ExportArtifact, AppError> {
        let snapshot = self.project_report_snapshot(&request.project_id)?;
        let bytes = render_project_report_csv(&snapshot).into_bytes();
        let output_path = PathBuf::from(&request.output_path);
        if let Some(parent) = output_path.parent() {
            fs::create_dir_all(parent)?;
        }
        fs::write(&output_path, &bytes)?;

        Ok(ExportArtifact {
            path: output_path.display().to_string(),
            bytes_written: bytes.len(),
        })
    }

    pub fn export_project_report_pdf(
        &self,
        request: ExportProjectPdfRequest,
    ) -> Result<ExportArtifact, AppError> {
        let snapshot = self.project_report_snapshot(&request.project_id)?;
        let lines = render_project_report_lines(&snapshot);
        let tasks = self.list_tasks(&request.project_id)?;
        let dependencies = self.list_task_dependencies(&request.project_id)?;
        let milestones = self
            .list_milestones()?
            .into_iter()
            .filter(|milestone| milestone.project_id == request.project_id)
            .collect::<Vec<_>>();
        let team_members = self.list_team_members()?;
        let output_path = PathBuf::from(&request.output_path);
        if let Some(parent) = output_path.parent() {
            fs::create_dir_all(parent)?;
        }
        let bytes = render_print_ready_pdf(
            ProjectPdfMode::ReportOnly,
            ProjectPdfRenderData {
                snapshot: &snapshot,
                report_lines: &lines,
                tasks: &tasks,
                dependencies: &dependencies,
                milestones: &milestones,
                team_members: &team_members,
            },
        );
        fs::write(&output_path, &bytes)?;

        Ok(ExportArtifact {
            path: output_path.display().to_string(),
            bytes_written: bytes.len(),
        })
    }

    pub fn workspace_backup(
        &self,
        request: WorkspaceBackupRequest,
    ) -> Result<ExportArtifact, AppError> {
        let output_path = PathBuf::from(&request.output_path);
        if paths_refer_to_same_location(&output_path, &self.path)? {
            return Err(AppError::InvalidInput(
                "backup output path must be different from the open workspace".into(),
            ));
        }
        if let Some(parent) = output_path.parent() {
            fs::create_dir_all(parent)?;
        }

        let mut destination = open_connection(
            &output_path,
            self.encrypted,
            self.passphrase.as_deref(),
            false,
        )?;
        apply_pragmas(&destination)?;

        let source = self
            .writer
            .lock()
            .map_err(|_| AppError::State("database mutex poisoned".into()))?;
        let backup = Backup::new(&source, &mut destination)?;
        backup.run_to_completion(25, Duration::from_millis(20), None)?;

        Ok(ExportArtifact {
            path: output_path.display().to_string(),
            bytes_written: fs::metadata(&output_path)?.len() as usize,
        })
    }

    pub fn workspace_integrity_audit(&self) -> Result<WorkspaceIntegrityAuditReport, AppError> {
        let connection = self.open_read_connection()?;
        let mut findings = Vec::new();
        collect_task_workspace_reference_findings(&connection, &mut findings)?;
        collect_task_hierarchy_cycle_findings(&connection, &mut findings)?;
        collect_dependency_workspace_reference_findings(&connection, &mut findings)?;
        collect_dependency_cycle_findings(&connection, &mut findings)?;
        collect_attachment_workspace_reference_findings(&connection, &mut findings)?;
        collect_attachment_blob_findings(&connection, &self.path, &mut findings)?;
        collect_time_entry_workspace_reference_findings(&connection, &mut findings)?;
        collect_timer_workspace_reference_findings(&connection, &mut findings)?;
        findings.sort_by(|left, right| left.code.cmp(&right.code));

        Ok(WorkspaceIntegrityAuditReport {
            format_version: 1,
            generated_at: now_ms(),
            healthy: findings.is_empty(),
            total_findings: findings.len(),
            blocking_finding_count: findings.iter().filter(|finding| finding.blocking).count(),
            repairable_finding_count: findings.iter().filter(|finding| finding.repairable).count(),
            findings,
        })
    }

    pub fn export_project_bundle(
        &self,
        request: ExportProjectBundleRequest,
    ) -> Result<ExportArtifact, AppError> {
        let payload = self.build_project_bundle_payload(&request.project_id)?;
        let payload_bytes = serde_json::to_vec_pretty(&payload)
            .map_err(|error| AppError::State(error.to_string()))?;
        let mut bundle_files = BTreeMap::new();
        bundle_files.insert("payload.json".to_string(), payload_bytes);
        for attachment in payload
            .attachments
            .iter()
            .filter(|record| record.deleted_at.is_none())
        {
            let archive_path = attachment_archive_path(&attachment.sha256);
            if bundle_files.contains_key(&archive_path) {
                continue;
            }
            let blob_path =
                attachment_blob_path(&attachment_storage_root(&self.path), &attachment.sha256);
            let blob = fs::read(&blob_path).map_err(|_| {
                AppError::InvalidInput(format!(
                    "attachment blob missing from local store: {}",
                    blob_path.display()
                ))
            })?;
            if sha256_hex(&blob) != attachment.sha256 {
                return Err(AppError::InvalidInput(format!(
                    "attachment blob checksum mismatch in local store: {}",
                    attachment.file_name
                )));
            }
            bundle_files.insert(archive_path, blob);
        }
        let manifest = ExportManifest {
            format_version: PROJECT_BUNDLE_FORMAT_VERSION,
            schema_version: LATEST_SCHEMA_VERSION as u32,
            project_id: payload.project.id.clone(),
            project_name: payload.project.name.clone(),
            exported_at: now_ms(),
            files: bundle_files
                .iter()
                .map(|(path, bytes)| ManifestFileEntry {
                    path: path.clone(),
                    sha256: sha256_hex(bytes),
                    bytes: bytes.len(),
                })
                .collect(),
        };
        let manifest_bytes = serde_json::to_vec_pretty(&manifest)
            .map_err(|error| AppError::State(error.to_string()))?;

        let output_path = PathBuf::from(&request.output_path);
        if let Some(parent) = output_path.parent() {
            fs::create_dir_all(parent)?;
        }

        write_bundle_archive(&output_path, &manifest_bytes, &bundle_files)?;

        Ok(ExportArtifact {
            path: output_path.display().to_string(),
            bytes_written: fs::metadata(&output_path)?.len() as usize,
        })
    }

    pub fn import_project_bundle(
        &self,
        request: ImportProjectBundleRequest,
        device_id: &str,
    ) -> Result<ImportProjectBundleResult, AppError> {
        let (manifest, payload, attachment_files) = read_bundle_archive(&request.input_path)?;
        validate_bundle_manifest(&manifest)?;
        validate_bundle_semantics(&manifest, &payload, &attachment_files)?;

        self.merge_project_bundle(payload, attachment_files, request.resolutions, device_id)
    }

    fn build_project_bundle_payload(
        &self,
        project_id: &str,
    ) -> Result<ProjectBundlePayload, AppError> {
        self.build_project_bundle_payload_with_hook(project_id, || {})
    }

    fn build_project_bundle_payload_with_hook<F>(
        &self,
        project_id: &str,
        after_snapshot_started: F,
    ) -> Result<ProjectBundlePayload, AppError>
    where
        F: FnOnce(),
    {
        let connection = self.open_read_connection()?;
        connection.execute_batch("BEGIN DEFERRED TRANSACTION")?;
        let project = fetch_project_record(&connection, project_id)?;
        after_snapshot_started();
        let tasks = list_task_records(&connection, project_id)?;
        let task_ids = tasks
            .iter()
            .map(|task| task.id.clone())
            .collect::<HashSet<_>>();
        let task_assignee_ids = tasks
            .iter()
            .filter_map(|task| task.assignee_id.clone())
            .collect::<HashSet<_>>();
        let time_entries = list_time_entry_records(&connection, &task_ids)?;
        let time_entry_member_ids = time_entries
            .iter()
            .filter_map(|entry| entry.member_id.clone())
            .collect::<HashSet<_>>();
        let recurring_task_rules = list_recurring_task_rule_records(&connection, project_id)?;
        let recurring_task_rule_ids = recurring_task_rules
            .iter()
            .map(|rule| rule.id.clone())
            .collect::<HashSet<_>>();
        let recurring_rule_member_ids = recurring_task_rules
            .iter()
            .filter_map(|rule| rule.assignee_id.clone())
            .collect::<HashSet<_>>();
        let project_work_calendars = list_project_work_calendar_records(&connection, project_id)?;
        let project_work_calendar_ids = project_work_calendars
            .iter()
            .map(|calendar| calendar.id.clone())
            .collect::<HashSet<_>>();
        let project_capacity_profiles =
            list_project_capacity_profile_records(&connection, project_id)?;
        let project_capacity_profile_ids = project_capacity_profiles
            .iter()
            .map(|profile| profile.id.clone())
            .collect::<HashSet<_>>();
        let capacity_profile_member_ids = project_capacity_profiles
            .iter()
            .map(|profile| profile.member_id.clone())
            .collect::<HashSet<_>>();
        let budget_categories = list_budget_category_records(&connection, project_id)?;
        let budget_category_ids = budget_categories
            .iter()
            .map(|category| category.id.clone())
            .collect::<HashSet<_>>();
        let budget_allocations = list_budget_allocation_records(&connection, project_id)?;
        let budget_allocation_ids = budget_allocations
            .iter()
            .map(|allocation| allocation.id.clone())
            .collect::<HashSet<_>>();
        let budget_expense_entries =
            list_budget_expense_entry_records_any(&connection, project_id)?;
        let budget_expense_entry_ids = budget_expense_entries
            .iter()
            .map(|expense| expense.id.clone())
            .collect::<HashSet<_>>();
        let referenced_member_ids = task_assignee_ids
            .union(&capacity_profile_member_ids)
            .cloned()
            .chain(time_entry_member_ids.iter().cloned())
            .chain(recurring_rule_member_ids.iter().cloned())
            .collect::<HashSet<_>>();
        let team_members = list_team_member_records_by_ids(&connection, &referenced_member_ids)?
            .into_iter()
            .collect::<Vec<_>>();
        let member_ids = team_members
            .iter()
            .map(|member| member.id.clone())
            .collect::<HashSet<_>>();
        let task_dependencies = list_task_dependency_records(&connection, &task_ids)?;
        let milestones = list_milestone_records(&connection, project_id)?;
        let task_labels = list_task_label_records(&connection, &task_ids)?;
        let referenced_label_ids = task_labels
            .iter()
            .map(|task_label| task_label.label_id.clone())
            .collect::<HashSet<_>>();
        let labels = list_label_records(&connection, project_id, &referenced_label_ids)?;
        let label_ids = labels
            .iter()
            .map(|label| label.id.clone())
            .collect::<HashSet<_>>();
        let attachments = list_attachment_records(&connection, project_id)?;
        let attachment_ids = attachments
            .iter()
            .map(|attachment| attachment.id.clone())
            .collect::<HashSet<_>>();
        let time_entry_ids = time_entries
            .iter()
            .map(|entry| entry.id.clone())
            .collect::<HashSet<_>>();
        let dependency_ids = task_dependencies
            .iter()
            .map(|dependency| dependency.id.clone())
            .collect::<HashSet<_>>();
        let milestone_ids = milestones
            .iter()
            .map(|milestone| milestone.id.clone())
            .collect::<HashSet<_>>();
        let change_log = list_change_log_records(
            &connection,
            project_id,
            &task_ids,
            &member_ids,
            &recurring_task_rule_ids,
            &project_work_calendar_ids,
            &project_capacity_profile_ids,
            &budget_category_ids,
            &budget_allocation_ids,
            &budget_expense_entry_ids,
            &label_ids,
            &milestone_ids,
            &dependency_ids,
            &time_entry_ids,
            &attachment_ids,
        )?;

        let payload = ProjectBundlePayload {
            project,
            team_members,
            tasks,
            recurring_task_rules,
            project_work_calendars,
            project_capacity_profiles,
            budget_categories,
            budget_allocations,
            budget_expense_entries,
            task_dependencies,
            milestones,
            labels,
            task_labels,
            time_entries,
            attachments,
            change_log,
        };
        connection.execute_batch("COMMIT")?;
        Ok(payload)
    }

    fn merge_project_bundle(
        &self,
        payload: ProjectBundlePayload,
        attachment_files: BTreeMap<String, Vec<u8>>,
        resolutions: Vec<ImportConflictResolution>,
        device_id: &str,
    ) -> Result<ImportProjectBundleResult, AppError> {
        self.merge_project_bundle_internal(payload, attachment_files, resolutions, device_id, false)
    }

    fn merge_project_bundle_internal(
        &self,
        payload: ProjectBundlePayload,
        attachment_files: BTreeMap<String, Vec<u8>>,
        resolutions: Vec<ImportConflictResolution>,
        device_id: &str,
        fail_after_blob_publication: bool,
    ) -> Result<ImportProjectBundleResult, AppError> {
        let mut connection = self
            .writer
            .lock()
            .map_err(|_| AppError::State("database mutex poisoned".into()))?;
        let transaction = connection.transaction()?;
        validate_target_bundle_collisions(&transaction, &payload)?;
        let incoming_history = group_change_log_records(&payload.change_log);
        let resolution_map = build_import_resolution_map(&resolutions)?;
        let mut used_resolutions = HashSet::new();
        let mut conflicts = Vec::new();
        let mut applied_entity_count = 0_usize;
        let mut skipped_entity_count = 0_usize;
        let mut imported_change_log_count = 0_usize;
        let mut resolved_entity_count = 0_usize;
        let project_key = history_key("projects", &payload.project.id);

        merge_project_record(
            &transaction,
            &payload.project,
            incoming_history.get(&project_key),
            resolution_map.get(&project_key),
            &mut used_resolutions,
            device_id,
            &mut conflicts,
            &mut applied_entity_count,
            &mut skipped_entity_count,
            &mut imported_change_log_count,
            &mut resolved_entity_count,
        )?;

        for member in &payload.team_members {
            let resolution_key = history_key("team_members", &member.id);
            merge_team_member_record(
                &transaction,
                member,
                incoming_history.get(&resolution_key),
                resolution_map.get(&resolution_key),
                &mut used_resolutions,
                device_id,
                &mut conflicts,
                &mut applied_entity_count,
                &mut skipped_entity_count,
                &mut imported_change_log_count,
                &mut resolved_entity_count,
            )?;
        }

        for rule in &payload.recurring_task_rules {
            let resolution_key = history_key("recurring_task_rules", &rule.id);
            merge_recurring_task_rule_record(
                &transaction,
                rule,
                incoming_history.get(&resolution_key),
                resolution_map.get(&resolution_key),
                &mut used_resolutions,
                device_id,
                &mut conflicts,
                &mut applied_entity_count,
                &mut skipped_entity_count,
                &mut imported_change_log_count,
                &mut resolved_entity_count,
            )?;
        }

        for calendar in &payload.project_work_calendars {
            let resolution_key = history_key("project_work_calendars", &calendar.id);
            merge_project_work_calendar_record(
                &transaction,
                calendar,
                incoming_history.get(&resolution_key),
                resolution_map.get(&resolution_key),
                &mut used_resolutions,
                device_id,
                &mut conflicts,
                &mut applied_entity_count,
                &mut skipped_entity_count,
                &mut imported_change_log_count,
                &mut resolved_entity_count,
            )?;
        }

        for profile in &payload.project_capacity_profiles {
            let resolution_key = history_key("project_capacity_profiles", &profile.id);
            merge_project_capacity_profile_record(
                &transaction,
                profile,
                incoming_history.get(&resolution_key),
                resolution_map.get(&resolution_key),
                &mut used_resolutions,
                device_id,
                &mut conflicts,
                &mut applied_entity_count,
                &mut skipped_entity_count,
                &mut imported_change_log_count,
                &mut resolved_entity_count,
            )?;
        }

        for category in &payload.budget_categories {
            let resolution_key = history_key("budget_categories", &category.id);
            merge_budget_category_record(
                &transaction,
                category,
                incoming_history.get(&resolution_key),
                resolution_map.get(&resolution_key),
                &mut used_resolutions,
                device_id,
                &mut conflicts,
                &mut applied_entity_count,
                &mut skipped_entity_count,
                &mut imported_change_log_count,
                &mut resolved_entity_count,
            )?;
        }

        for allocation in &payload.budget_allocations {
            let resolution_key = history_key("budget_allocations", &allocation.id);
            merge_budget_allocation_record(
                &transaction,
                allocation,
                incoming_history.get(&resolution_key),
                resolution_map.get(&resolution_key),
                &mut used_resolutions,
                device_id,
                &mut conflicts,
                &mut applied_entity_count,
                &mut skipped_entity_count,
                &mut imported_change_log_count,
                &mut resolved_entity_count,
            )?;
        }

        for expense in &payload.budget_expense_entries {
            let resolution_key = history_key("budget_expense_entries", &expense.id);
            merge_budget_expense_entry_record(
                &transaction,
                expense,
                incoming_history.get(&resolution_key),
                resolution_map.get(&resolution_key),
                &mut used_resolutions,
                device_id,
                &mut conflicts,
                &mut applied_entity_count,
                &mut skipped_entity_count,
                &mut imported_change_log_count,
                &mut resolved_entity_count,
            )?;
        }

        for label in &payload.labels {
            let resolution_key = history_key("labels", &label.id);
            merge_label_record(
                &transaction,
                label,
                incoming_history.get(&resolution_key),
                resolution_map.get(&resolution_key),
                &mut used_resolutions,
                device_id,
                &mut conflicts,
                &mut applied_entity_count,
                &mut skipped_entity_count,
                &mut imported_change_log_count,
                &mut resolved_entity_count,
            )?;
        }

        for task in &payload.tasks {
            let resolution_key = history_key("tasks", &task.id);
            merge_task_record(
                &transaction,
                task,
                incoming_history.get(&resolution_key),
                resolution_map.get(&resolution_key),
                &mut used_resolutions,
                device_id,
                &mut conflicts,
                &mut applied_entity_count,
                &mut skipped_entity_count,
                &mut imported_change_log_count,
                &mut resolved_entity_count,
            )?;
        }

        for task_label in &payload.task_labels {
            merge_task_label_record(
                &transaction,
                task_label,
                &mut applied_entity_count,
                &mut skipped_entity_count,
            )?;
        }

        for milestone in &payload.milestones {
            let resolution_key = history_key("milestones", &milestone.id);
            merge_milestone_record(
                &transaction,
                milestone,
                incoming_history.get(&resolution_key),
                resolution_map.get(&resolution_key),
                &mut used_resolutions,
                device_id,
                &mut conflicts,
                &mut applied_entity_count,
                &mut skipped_entity_count,
                &mut imported_change_log_count,
                &mut resolved_entity_count,
            )?;
        }

        for dependency in &payload.task_dependencies {
            let resolution_key = history_key("task_dependencies", &dependency.id);
            merge_task_dependency_record(
                &transaction,
                dependency,
                incoming_history.get(&resolution_key),
                resolution_map.get(&resolution_key),
                &mut used_resolutions,
                device_id,
                &mut conflicts,
                &mut applied_entity_count,
                &mut skipped_entity_count,
                &mut imported_change_log_count,
                &mut resolved_entity_count,
            )?;
        }

        for entry in &payload.time_entries {
            let resolution_key = history_key("time_entries", &entry.id);
            merge_time_entry_record(
                &transaction,
                entry,
                incoming_history.get(&resolution_key),
                resolution_map.get(&resolution_key),
                &mut used_resolutions,
                device_id,
                &mut conflicts,
                &mut applied_entity_count,
                &mut skipped_entity_count,
                &mut imported_change_log_count,
                &mut resolved_entity_count,
            )?;
        }

        for attachment in &payload.attachments {
            let resolution_key = history_key("attachments", &attachment.id);
            merge_attachment_record(
                &transaction,
                attachment,
                incoming_history.get(&resolution_key),
                resolution_map.get(&resolution_key),
                &mut used_resolutions,
                device_id,
                &mut conflicts,
                &mut applied_entity_count,
                &mut skipped_entity_count,
                &mut imported_change_log_count,
                &mut resolved_entity_count,
            )?;
        }

        let unused_resolutions = resolution_map
            .keys()
            .filter(|key| !used_resolutions.contains(*key))
            .cloned()
            .collect::<Vec<_>>();
        if !unused_resolutions.is_empty() {
            return Err(AppError::InvalidInput(format!(
                "import resolutions did not match current conflicts: {}",
                unused_resolutions.join(", ")
            )));
        }

        if !conflicts.is_empty() {
            return Ok(ImportProjectBundleResult {
                project_id: payload.project.id.clone(),
                project_name: payload.project.name.clone(),
                applied_entity_count: 0,
                skipped_entity_count: 0,
                imported_change_log_count: 0,
                resolved_entity_count: 0,
                conflicts,
            });
        }

        validate_task_parent_graph(&transaction, &payload.project.id)?;
        validate_task_dependency_graph(&transaction, &payload.project.id)?;

        let mut blob_publication = AttachmentBlobPublication::default();
        for attachment in list_attachment_records(&transaction, &payload.project.id)?
            .iter()
            .filter(|record| record.deleted_at.is_none())
        {
            let archive_path = attachment_archive_path(&attachment.sha256);
            let blob_path =
                attachment_blob_path(&attachment_storage_root(&self.path), &attachment.sha256);
            let needs_bundle_bytes = match fs::read(&blob_path) {
                Ok(existing_bytes) => sha256_hex(&existing_bytes) != attachment.sha256,
                Err(error) if error.kind() == ErrorKind::NotFound => true,
                Err(error) => return Err(error.into()),
            };

            if needs_bundle_bytes {
                let bytes = attachment_files.get(&archive_path).ok_or_else(|| {
                    AppError::InvalidInput(format!(
                        "bundle is missing attachment payload for {}",
                        attachment.file_name
                    ))
                })?;
                if sha256_hex(bytes) != attachment.sha256 {
                    return Err(AppError::InvalidInput(format!(
                        "attachment checksum mismatch for {}",
                        attachment.file_name
                    )));
                }
                blob_publication.stage(&self.path, &attachment.sha256, bytes)?;
            }
        }

        blob_publication.finalize()?;
        if fail_after_blob_publication {
            return Err(AppError::State(
                "injected import failure after attachment publication".into(),
            ));
        }
        transaction.commit()?;
        blob_publication.commit();

        Ok(ImportProjectBundleResult {
            project_id: payload.project.id,
            project_name: payload.project.name,
            applied_entity_count,
            skipped_entity_count,
            imported_change_log_count,
            resolved_entity_count,
            conflicts,
        })
    }

    fn fetch_project(&self, project_id: &str) -> Result<ProjectSummary, AppError> {
        let connection = self.open_read_connection()?;
        connection
            .query_row(
                "SELECT id, name, description, status, template_id, budget_amount, budget_currency, created_at, updated_at
                 FROM projects
                 WHERE id = ?1 AND deleted_at IS NULL",
                [project_id],
                map_project_summary,
            )
            .map_err(|_| AppError::InvalidInput(format!("project does not exist: {project_id}")))
    }

    fn fetch_task(&self, task_id: &str) -> Result<TaskSummary, AppError> {
        let connection = self.open_read_connection()?;
        connection
            .query_row(
                "SELECT id, project_id, parent_id, title, description, status, priority, position, assignee_id,
                        start_date, due_date, estimated_minutes, created_at, updated_at
                 FROM tasks
                 WHERE id = ?1 AND deleted_at IS NULL",
                [task_id],
                map_task_summary,
            )
            .map_err(|_| AppError::InvalidInput(format!("task does not exist: {task_id}")))
    }

    fn fetch_task_in_transaction(
        &self,
        transaction: &Transaction<'_>,
        task_id: &str,
    ) -> Result<TaskSummary, AppError> {
        transaction
            .query_row(
                "SELECT id, project_id, parent_id, title, description, status, priority, position, assignee_id,
                        start_date, due_date, estimated_minutes, created_at, updated_at
                 FROM tasks
                 WHERE id = ?1 AND deleted_at IS NULL",
                [task_id],
                map_task_summary,
            )
            .map_err(|_| AppError::InvalidInput(format!("task does not exist: {task_id}")))
    }

    fn fetch_task_dependency(
        &self,
        dependency_id: &str,
    ) -> Result<TaskDependencySummary, AppError> {
        let connection = self.open_read_connection()?;
        connection
            .query_row(
                "SELECT td.id, td.predecessor_id, predecessor.title, td.successor_id, successor.title,
                        td.dependency_type, td.lag_minutes, td.version
                 FROM task_dependencies td
                 INNER JOIN tasks predecessor ON predecessor.id = td.predecessor_id
                 INNER JOIN tasks successor ON successor.id = td.successor_id
                 WHERE td.id = ?1
                   AND td.deleted_at IS NULL
                   AND predecessor.deleted_at IS NULL
                   AND successor.deleted_at IS NULL",
                [dependency_id],
                |row| {
                    Ok(TaskDependencySummary {
                        id: row.get(0)?,
                        predecessor_id: row.get(1)?,
                        predecessor_title: row.get(2)?,
                        successor_id: row.get(3)?,
                        successor_title: row.get(4)?,
                        dependency_type: row.get(5)?,
                        lag_minutes: row.get(6)?,
                        version: row.get(7)?,
                    })
                },
            )
            .map_err(|_| AppError::InvalidInput(format!("task dependency does not exist: {dependency_id}")))
    }

    fn fetch_budget_category(&self, category_id: &str) -> Result<BudgetCategorySummary, AppError> {
        let connection = self.open_read_connection()?;
        connection
            .query_row(
                "SELECT bc.id, bc.project_id, bc.name, bc.amount_minor, bc.notes, bc.sort_order,
                        (
                            SELECT COALESCE(SUM(ba.amount_minor), 0)
                            FROM budget_allocations ba
                            WHERE ba.category_id = bc.id
                              AND ba.deleted_at IS NULL
                        ),
                        (
                            SELECT COALESCE(SUM(bee.amount_minor), 0)
                            FROM budget_expense_entries bee
                            WHERE bee.category_id = bc.id
                              AND bee.deleted_at IS NULL
                        ),
                        (
                            SELECT COUNT(*)
                            FROM budget_expense_entries bee
                            WHERE bee.category_id = bc.id
                              AND bee.deleted_at IS NULL
                        ),
                        bc.created_at, bc.updated_at
                 FROM budget_categories bc
                 WHERE bc.id = ?1
                   AND bc.deleted_at IS NULL",
                [category_id],
                |row| {
                    let amount_minor = row.get::<_, i64>(3)?;
                    let allocated_minor = row.get::<_, i64>(6)?;
                    let actual_minor = row.get::<_, i64>(7)?;
                    let expense_count = row.get::<_, i64>(8)?;

                    Ok(BudgetCategorySummary {
                        id: row.get(0)?,
                        project_id: row.get(1)?,
                        name: row.get(2)?,
                        amount_minor,
                        notes: row.get(4)?,
                        sort_order: row.get(5)?,
                        allocated_minor,
                        remaining_minor: amount_minor - allocated_minor,
                        actual_minor,
                        variance_minor: amount_minor - actual_minor,
                        expense_count,
                        created_at: row.get(9)?,
                        updated_at: row.get(10)?,
                    })
                },
            )
            .map_err(|_| {
                AppError::InvalidInput(format!("budget category does not exist: {category_id}"))
            })
    }

    fn fetch_budget_allocation(
        &self,
        allocation_id: &str,
    ) -> Result<BudgetAllocationSummary, AppError> {
        let connection = self.open_read_connection()?;
        connection
            .query_row(
                "SELECT ba.id, ba.project_id, ba.category_id, bc.name, ba.donor_name, ba.amount_minor,
                        ba.notes, ba.created_at, ba.updated_at
                 FROM budget_allocations ba
                 INNER JOIN budget_categories bc ON bc.id = ba.category_id
                 WHERE ba.id = ?1
                   AND ba.deleted_at IS NULL
                   AND bc.deleted_at IS NULL",
                [allocation_id],
                |row| {
                    Ok(BudgetAllocationSummary {
                        id: row.get(0)?,
                        project_id: row.get(1)?,
                        category_id: row.get(2)?,
                        category_name: row.get(3)?,
                        donor_name: row.get(4)?,
                        amount_minor: row.get(5)?,
                        notes: row.get(6)?,
                        created_at: row.get(7)?,
                        updated_at: row.get(8)?,
                    })
                },
            )
            .map_err(|_| AppError::InvalidInput(format!("budget allocation does not exist: {allocation_id}")))
    }

    fn fetch_budget_expense_entry(
        &self,
        expense_id: &str,
    ) -> Result<BudgetExpenseEntrySummary, AppError> {
        let connection = self.open_read_connection()?;
        connection
            .query_row(
                "SELECT bee.id, bee.project_id, bee.category_id, bc.name, bee.donor_name,
                        bee.description, bee.amount_minor, bee.spent_on, bee.notes,
                        bee.created_at, bee.updated_at
                 FROM budget_expense_entries bee
                 INNER JOIN budget_categories bc ON bc.id = bee.category_id
                 WHERE bee.id = ?1
                   AND bee.deleted_at IS NULL
                   AND bc.deleted_at IS NULL",
                [expense_id],
                |row| {
                    Ok(BudgetExpenseEntrySummary {
                        id: row.get(0)?,
                        project_id: row.get(1)?,
                        category_id: row.get(2)?,
                        category_name: row.get(3)?,
                        donor_name: row.get(4)?,
                        description: row.get(5)?,
                        amount_minor: row.get(6)?,
                        spent_on: row.get(7)?,
                        notes: row.get(8)?,
                        created_at: row.get(9)?,
                        updated_at: row.get(10)?,
                    })
                },
            )
            .map_err(|_| {
                AppError::InvalidInput(format!("budget expense entry does not exist: {expense_id}"))
            })
    }

    fn fetch_recurring_task_rule(
        &self,
        rule_id: &str,
    ) -> Result<RecurringTaskRuleSummary, AppError> {
        let connection = self.open_read_connection()?;
        connection
            .query_row(
                "SELECT id, project_id, title, description, status, priority, assignee_id,
                        estimated_minutes, frequency, interval_count, next_run_date, last_run_date,
                        start_date_offset_days, due_date_offset_days, active, created_at, updated_at
                 FROM recurring_task_rules
                 WHERE id = ?1",
                [rule_id],
                map_recurring_task_rule_summary,
            )
            .map_err(|_| {
                AppError::InvalidInput(format!("recurring task rule does not exist: {rule_id}"))
            })
    }

    fn fetch_team_member(&self, member_id: &str) -> Result<TeamMemberSummary, AppError> {
        let connection = self.open_read_connection()?;
        connection
            .query_row(
                "SELECT id, name, email, role, avatar_color, created_at
                 FROM team_members
                 WHERE id = ?1 AND deleted_at IS NULL",
                [member_id],
                |row| {
                    Ok(TeamMemberSummary {
                        id: row.get(0)?,
                        name: row.get(1)?,
                        email: row.get(2)?,
                        role: row.get(3)?,
                        avatar_color: row.get(4)?,
                        created_at: row.get(5)?,
                    })
                },
            )
            .map_err(|_| AppError::InvalidInput(format!("team member does not exist: {member_id}")))
    }

    fn fetch_label(&self, label_id: &str) -> Result<LabelSummary, AppError> {
        let connection = self.open_read_connection()?;
        connection
            .query_row(
                "SELECT id, name, color, project_id, created_at, updated_at
                 FROM labels
                 WHERE id = ?1 AND deleted_at IS NULL",
                [label_id],
                |row| {
                    Ok(LabelSummary {
                        id: row.get(0)?,
                        name: row.get(1)?,
                        color: row.get(2)?,
                        project_id: row.get(3)?,
                        created_at: row.get(4)?,
                        updated_at: row.get(5)?,
                    })
                },
            )
            .map_err(|_| AppError::InvalidInput(format!("label does not exist: {label_id}")))
    }

    fn fetch_milestone(&self, milestone_id: &str) -> Result<MilestoneSummary, AppError> {
        let connection = self.open_read_connection()?;
        connection
            .query_row(
                "SELECT id, project_id, title, due_date, status, created_at
                 FROM milestones
                 WHERE id = ?1 AND deleted_at IS NULL",
                [milestone_id],
                |row| {
                    Ok(MilestoneSummary {
                        id: row.get(0)?,
                        project_id: row.get(1)?,
                        title: row.get(2)?,
                        due_date: row.get(3)?,
                        status: row.get(4)?,
                        created_at: row.get(5)?,
                    })
                },
            )
            .map_err(|_| {
                AppError::InvalidInput(format!("milestone does not exist: {milestone_id}"))
            })
    }

    fn fetch_attachment(&self, attachment_id: &str) -> Result<AttachmentSummary, AppError> {
        let connection = self.open_read_connection()?;
        let attachment_root = attachment_storage_root(&self.path);
        connection
            .query_row(
                "SELECT a.id, a.project_id, a.task_id, t.title, a.file_name, a.media_type,
                        a.byte_size, a.sha256, a.created_at, a.updated_at
                 FROM attachments a
                 LEFT JOIN tasks t ON t.id = a.task_id AND t.deleted_at IS NULL
                 WHERE a.id = ?1 AND a.deleted_at IS NULL",
                [attachment_id],
                |row| {
                    let sha256 = row.get::<_, String>(7)?;
                    Ok(AttachmentSummary {
                        id: row.get(0)?,
                        project_id: row.get(1)?,
                        task_id: row.get(2)?,
                        task_title: row.get(3)?,
                        file_name: row.get(4)?,
                        media_type: row.get(5)?,
                        byte_size: row.get(6)?,
                        storage_path: attachment_blob_path(&attachment_root, &sha256)
                            .display()
                            .to_string(),
                        sha256,
                        created_at: row.get(8)?,
                        updated_at: row.get(9)?,
                    })
                },
            )
            .map_err(|_| {
                AppError::InvalidInput(format!("attachment does not exist: {attachment_id}"))
            })
    }

    fn resolve_attachment_storage_path(&self, attachment_id: &str) -> Result<PathBuf, AppError> {
        let attachment = self.fetch_attachment(attachment_id)?;
        let path = PathBuf::from(attachment.storage_path);
        if !path.is_file() {
            return Err(AppError::InvalidInput(format!(
                "attachment blob missing from local store: {}",
                path.display()
            )));
        }
        Ok(path)
    }

    fn fetch_time_entry(&self, entry_id: &str) -> Result<TimeEntrySummary, AppError> {
        let connection = self.open_read_connection()?;
        connection
            .query_row(
                "SELECT te.id, te.task_id, t.title, te.member_id, tm.name, te.started_at, te.ended_at,
                        COALESCE(te.duration_ms, 0), te.description
                 FROM time_entries te
                 INNER JOIN tasks t ON t.id = te.task_id
                 LEFT JOIN team_members tm ON tm.id = te.member_id AND tm.deleted_at IS NULL
                 WHERE te.id = ?1 AND te.deleted_at IS NULL",
                [entry_id],
                map_time_entry_summary,
            )
            .map_err(|_| AppError::InvalidInput(format!("time entry does not exist: {entry_id}")))
    }

    fn open_read_connection(&self) -> Result<Connection, AppError> {
        let connection =
            open_connection(&self.path, self.encrypted, self.passphrase.as_deref(), true)?;
        apply_pragmas(&connection)?;
        Ok(connection)
    }
}

enum MergeDecision {
    ApplyFrom(usize),
    Skip,
    Conflict(String),
}

fn build_import_resolution_map(
    resolutions: &[ImportConflictResolution],
) -> Result<HashMap<String, ImportConflictResolution>, AppError> {
    let mut map = HashMap::new();
    for resolution in resolutions {
        let key = history_key(&resolution.entity_type, &resolution.entity_id);
        if map.insert(key.clone(), resolution.clone()).is_some() {
            return Err(AppError::InvalidInput(format!(
                "duplicate import resolution for {key}"
            )));
        }
    }
    Ok(map)
}

fn history_key(entity_type: &str, entity_id: &str) -> String {
    format!("{entity_type}:{entity_id}")
}

fn group_change_log_records(
    entries: &[ChangeLogEntryRecord],
) -> HashMap<String, Vec<ChangeLogEntryRecord>> {
    let mut grouped = HashMap::new();
    for entry in entries {
        grouped
            .entry(history_key(&entry.entity_type, &entry.entity_id))
            .or_insert_with(Vec::new)
            .push(entry.clone());
    }
    for history in grouped.values_mut() {
        history.sort_by_key(|entry| (entry.version, entry.timestamp));
    }
    grouped
}

fn decide_merge(
    local_history: &[ChangeLogEntryRecord],
    incoming_history: &[ChangeLogEntryRecord],
    local_exists: bool,
) -> MergeDecision {
    if incoming_history.is_empty() {
        return if local_exists {
            MergeDecision::Skip
        } else {
            MergeDecision::ApplyFrom(0)
        };
    }

    if local_history.is_empty() {
        return if local_exists {
            MergeDecision::Conflict("no_common_ancestor".into())
        } else {
            MergeDecision::ApplyFrom(0)
        };
    }

    if was_previously_resolved_against_same_incoming(local_history, incoming_history) {
        return MergeDecision::Skip;
    }

    let local_index_by_id = local_history
        .iter()
        .enumerate()
        .map(|(index, entry)| (entry.id.as_str(), index))
        .collect::<HashMap<_, _>>();
    let mut lca = None;
    for (incoming_index, entry) in incoming_history.iter().enumerate().rev() {
        if let Some(local_index) = local_index_by_id.get(entry.id.as_str()) {
            lca = Some((*local_index, incoming_index));
            break;
        }
    }

    let Some((local_index, incoming_index)) = lca else {
        return MergeDecision::Conflict("no_common_ancestor".into());
    };

    let local_after = &local_history[local_index + 1..];
    let incoming_after = &incoming_history[incoming_index + 1..];

    match (local_after.is_empty(), incoming_after.is_empty()) {
        (true, true) => MergeDecision::Skip,
        (true, false) => MergeDecision::ApplyFrom(incoming_index + 1),
        (false, true) => MergeDecision::Skip,
        (false, false) => {
            let local_latest = local_after.last().expect("local_after non-empty");
            let incoming_latest = incoming_after.last().expect("incoming_after non-empty");
            if local_latest.operation == "delete" || incoming_latest.operation == "delete" {
                MergeDecision::Conflict("delete_vs_edit".into())
            } else {
                MergeDecision::Conflict("edit_vs_edit".into())
            }
        }
    }
}

fn local_version_from_history(
    local_history: &[ChangeLogEntryRecord],
    fallback_version: Option<i64>,
) -> Option<i64> {
    local_history
        .last()
        .map(|entry| entry.version)
        .or(fallback_version)
}

fn next_resolution_version(
    local_history: &[ChangeLogEntryRecord],
    incoming_version: i64,
    fallback_version: Option<i64>,
) -> Result<i64, AppError> {
    local_version_from_history(local_history, fallback_version)
        .unwrap_or(0)
        .max(incoming_version)
        .checked_add(1)
        .ok_or_else(|| AppError::InvalidInput("record version cannot be incremented safely".into()))
}

fn resolved_incoming_change_id(entry: &ChangeLogEntryRecord) -> Option<String> {
    serde_json::from_str::<serde_json::Value>(entry.field_changes.as_deref()?)
        .ok()
        .and_then(|value| {
            value
                .get("resolved_incoming_change_id")
                .and_then(serde_json::Value::as_str)
                .map(str::to_owned)
        })
}

fn was_previously_resolved_against_same_incoming(
    local_history: &[ChangeLogEntryRecord],
    incoming_history: &[ChangeLogEntryRecord],
) -> bool {
    let Some(local_latest) = local_history.last() else {
        return false;
    };
    let Some(incoming_latest) = incoming_history.last() else {
        return false;
    };

    resolved_incoming_change_id(local_latest).as_deref() == Some(incoming_latest.id.as_str())
}

fn merge_resolution_field_changes(
    resolution: &ImportConflictResolution,
    reason: &str,
    local_change_id: Option<&str>,
    local_version: Option<i64>,
    incoming_change_id: Option<&str>,
    incoming_version: i64,
) -> serde_json::Value {
    serde_json::json!({
        "strategy": resolution.strategy,
        "reason": reason,
        "resolved_local_change_id": local_change_id,
        "resolved_local_version": local_version,
        "resolved_incoming_change_id": incoming_change_id,
        "resolved_incoming_version": incoming_version,
    })
}

fn validate_import_resolution(
    resolution: &ImportConflictResolution,
    entity_type: &str,
    entity_id: &str,
    reason: &str,
    local_version: Option<i64>,
    incoming_version: i64,
    local_change_id: Option<&str>,
    incoming_change_id: Option<&str>,
) -> Result<(), AppError> {
    if resolution.entity_type != entity_type || resolution.entity_id != entity_id {
        return Err(AppError::InvalidInput(format!(
            "import resolution entity mismatch for {}:{}",
            entity_type, entity_id
        )));
    }
    if resolution.reason != reason {
        return Err(AppError::InvalidInput(format!(
            "import resolution reason mismatch for {}:{}: expected {}, got {}",
            entity_type, entity_id, reason, resolution.reason
        )));
    }
    if resolution.local_version != local_version {
        return Err(AppError::InvalidInput(format!(
            "import resolution local version mismatch for {}:{}",
            entity_type, entity_id
        )));
    }
    if resolution.incoming_version != incoming_version {
        return Err(AppError::InvalidInput(format!(
            "import resolution incoming version mismatch for {}:{}",
            entity_type, entity_id
        )));
    }
    if resolution.local_change_id.as_deref() != local_change_id {
        return Err(AppError::InvalidInput(format!(
            "import resolution local change mismatch for {}:{}",
            entity_type, entity_id
        )));
    }
    if resolution.incoming_change_id.as_deref() != incoming_change_id {
        return Err(AppError::InvalidInput(format!(
            "import resolution incoming change mismatch for {}:{}",
            entity_type, entity_id
        )));
    }

    Ok(())
}

fn prepare_attachment_resolution_record(
    mut record: AttachmentRecord,
    version: i64,
    local_device_id: &str,
    now: i64,
) -> AttachmentRecord {
    record.device_id = local_device_id.to_string();
    record.version = version;
    record.updated_by = None;
    record.updated_at = now;
    record
}

fn attachment_has_content_changes(local: &AttachmentRecord, incoming: &AttachmentRecord) -> bool {
    local.sha256 != incoming.sha256
        || local.byte_size != incoming.byte_size
        || local.media_type != incoming.media_type
}

fn attachment_has_metadata_changes(local: &AttachmentRecord, incoming: &AttachmentRecord) -> bool {
    local.file_name != incoming.file_name || local.task_id != incoming.task_id
}

fn attachment_supports_hybrid_resolution(
    local: &AttachmentRecord,
    incoming: &AttachmentRecord,
    reason: &str,
    local_operation: Option<&str>,
    incoming_operation: Option<&str>,
) -> bool {
    reason == "edit_vs_edit"
        && local.deleted_at.is_none()
        && incoming.deleted_at.is_none()
        && local_operation != Some("delete")
        && incoming_operation != Some("delete")
        && attachment_has_content_changes(local, incoming)
        && attachment_has_metadata_changes(local, incoming)
}

fn resolve_attachment_conflict_record(
    local: &AttachmentRecord,
    incoming: &AttachmentRecord,
    strategy: &ImportConflictResolutionStrategy,
    reason: &str,
    local_operation: Option<&str>,
    incoming_operation: Option<&str>,
    version: i64,
    local_device_id: &str,
    now: i64,
) -> Result<AttachmentRecord, AppError> {
    let resolved = match strategy {
        ImportConflictResolutionStrategy::KeepLocal => {
            prepare_attachment_resolution_record(local.clone(), version, local_device_id, now)
        }
        ImportConflictResolutionStrategy::UseIncoming => {
            prepare_attachment_resolution_record(incoming.clone(), version, local_device_id, now)
        }
        ImportConflictResolutionStrategy::KeepLocalFile => {
            if !attachment_supports_hybrid_resolution(
                local,
                incoming,
                reason,
                local_operation,
                incoming_operation,
            ) {
                return Err(AppError::InvalidInput(
                    "attachment hybrid resolution requires live edit conflicts with both file and metadata differences".into(),
                ));
            }

            let mut merged = incoming.clone();
            merged.media_type = local.media_type.clone();
            merged.byte_size = local.byte_size;
            merged.sha256 = local.sha256.clone();
            prepare_attachment_resolution_record(merged, version, local_device_id, now)
        }
        ImportConflictResolutionStrategy::UseIncomingFile => {
            if !attachment_supports_hybrid_resolution(
                local,
                incoming,
                reason,
                local_operation,
                incoming_operation,
            ) {
                return Err(AppError::InvalidInput(
                    "attachment hybrid resolution requires live edit conflicts with both file and metadata differences".into(),
                ));
            }

            let mut merged = local.clone();
            merged.media_type = incoming.media_type.clone();
            merged.byte_size = incoming.byte_size;
            merged.sha256 = incoming.sha256.clone();
            prepare_attachment_resolution_record(merged, version, local_device_id, now)
        }
    };

    Ok(resolved)
}

#[derive(Debug, Clone)]
struct ConflictRecordField {
    field: &'static str,
    label: &'static str,
    value: Option<String>,
}

#[derive(Debug, Clone)]
struct ConflictRecordPreview {
    display_name: Option<String>,
    project_id: Option<String>,
    related_task_id: Option<String>,
    incoming_attachment: Option<AttachmentConflictPreview>,
    fields: Vec<ConflictRecordField>,
}

fn conflict_field(
    field: &'static str,
    label: &'static str,
    value: Option<String>,
) -> ConflictRecordField {
    ConflictRecordField {
        field,
        label,
        value,
    }
}

fn build_conflict_field_diffs(
    local_preview: Option<&ConflictRecordPreview>,
    incoming_preview: &ConflictRecordPreview,
    local_operation: Option<&str>,
    incoming_operation: Option<&str>,
) -> Vec<ConflictFieldDiff> {
    let mut ordered_fields = Vec::new();

    if let Some(local_preview) = local_preview {
        for field in &local_preview.fields {
            ordered_fields.push((field.field, field.label));
        }
    }

    for field in &incoming_preview.fields {
        if !ordered_fields
            .iter()
            .any(|(existing_field, _)| *existing_field == field.field)
        {
            ordered_fields.push((field.field, field.label));
        }
    }

    ordered_fields
        .into_iter()
        .filter_map(|(field_name, label)| {
            let local_value = if matches!(local_operation, Some("delete")) {
                None
            } else {
                local_preview
                    .and_then(|preview| {
                        preview
                            .fields
                            .iter()
                            .find(|field| field.field == field_name)
                    })
                    .and_then(|field| field.value.clone())
            };
            let incoming_value = if matches!(incoming_operation, Some("delete")) {
                None
            } else {
                incoming_preview
                    .fields
                    .iter()
                    .find(|field| field.field == field_name)
                    .and_then(|field| field.value.clone())
            };

            if local_value == incoming_value {
                None
            } else {
                Some(ConflictFieldDiff {
                    field: field_name.to_string(),
                    label: label.to_string(),
                    local_value,
                    incoming_value,
                })
            }
        })
        .collect()
}

fn build_conflict_summary(
    entity_type: &str,
    entity_id: &str,
    reason: String,
    local_version: Option<i64>,
    incoming_version: i64,
    local_change_id: Option<&str>,
    incoming_change_id: Option<&str>,
    local_operation: Option<&str>,
    incoming_operation: Option<&str>,
    local_preview: Option<&ConflictRecordPreview>,
    incoming_preview: &ConflictRecordPreview,
) -> ConflictSummary {
    let display_name = if matches!(local_operation, Some("delete")) {
        incoming_preview
            .display_name
            .clone()
            .or_else(|| local_preview.and_then(|preview| preview.display_name.clone()))
    } else {
        local_preview
            .and_then(|preview| preview.display_name.clone())
            .or_else(|| incoming_preview.display_name.clone())
    };

    ConflictSummary {
        entity_type: entity_type.into(),
        entity_id: entity_id.into(),
        reason,
        local_version,
        incoming_version,
        local_change_id: local_change_id.map(str::to_owned),
        incoming_change_id: incoming_change_id.map(str::to_owned),
        local_operation: local_operation.map(str::to_owned),
        incoming_operation: incoming_operation.map(str::to_owned),
        display_name,
        project_id: local_preview
            .and_then(|preview| preview.project_id.clone())
            .or_else(|| incoming_preview.project_id.clone()),
        related_task_id: local_preview
            .and_then(|preview| preview.related_task_id.clone())
            .or_else(|| incoming_preview.related_task_id.clone()),
        incoming_attachment: incoming_preview.incoming_attachment.clone(),
        field_diffs: build_conflict_field_diffs(
            local_preview,
            incoming_preview,
            local_operation,
            incoming_operation,
        ),
    }
}

fn preview_project_record(
    _connection: &Connection,
    project: &ProjectRecord,
) -> Result<ConflictRecordPreview, AppError> {
    Ok(ConflictRecordPreview {
        display_name: Some(project.name.clone()),
        project_id: Some(project.id.clone()),
        related_task_id: None,
        incoming_attachment: None,
        fields: vec![
            conflict_field("name", "Name", Some(project.name.clone())),
            conflict_field("description", "Description", project.description.clone()),
            conflict_field("status", "Status", Some(project.status.clone())),
            conflict_field("template_id", "Template", project.template_id.clone()),
            conflict_field(
                "budget_amount",
                "Budget amount",
                project.budget_amount.map(|value| value.to_string()),
            ),
            conflict_field(
                "budget_currency",
                "Budget currency",
                project.budget_currency.clone(),
            ),
        ],
    })
}

fn preview_team_member_record(
    _connection: &Connection,
    member: &TeamMemberRecord,
) -> Result<ConflictRecordPreview, AppError> {
    Ok(ConflictRecordPreview {
        display_name: Some(member.name.clone()),
        project_id: None,
        related_task_id: None,
        incoming_attachment: None,
        fields: vec![
            conflict_field("name", "Name", Some(member.name.clone())),
            conflict_field("email", "Email", member.email.clone()),
            conflict_field("role", "Role", Some(member.role.clone())),
            conflict_field("avatar_color", "Avatar color", member.avatar_color.clone()),
        ],
    })
}

fn preview_recurring_task_rule_record(
    _connection: &Connection,
    rule: &RecurringTaskRuleRecord,
) -> Result<ConflictRecordPreview, AppError> {
    Ok(ConflictRecordPreview {
        display_name: Some(rule.title.clone()),
        project_id: Some(rule.project_id.clone()),
        related_task_id: None,
        incoming_attachment: None,
        fields: vec![
            conflict_field("title", "Title", Some(rule.title.clone())),
            conflict_field("frequency", "Frequency", Some(rule.frequency.clone())),
            conflict_field(
                "next_run_date",
                "Next run",
                Some(rule.next_run_date.clone()),
            ),
            conflict_field("assignee_id", "Assignee ID", rule.assignee_id.clone()),
        ],
    })
}

fn preview_budget_category_record(
    _connection: &Connection,
    category: &BudgetCategoryRecord,
) -> Result<ConflictRecordPreview, AppError> {
    Ok(ConflictRecordPreview {
        display_name: Some(category.name.clone()),
        project_id: Some(category.project_id.clone()),
        related_task_id: None,
        incoming_attachment: None,
        fields: vec![
            conflict_field("name", "Name", Some(category.name.clone())),
            conflict_field(
                "amount_minor",
                "Amount (minor units)",
                Some(category.amount_minor.to_string()),
            ),
            conflict_field("notes", "Notes", category.notes.clone()),
            conflict_field(
                "sort_order",
                "Sort order",
                Some(category.sort_order.to_string()),
            ),
        ],
    })
}

fn preview_budget_allocation_record(
    _connection: &Connection,
    allocation: &BudgetAllocationRecord,
) -> Result<ConflictRecordPreview, AppError> {
    Ok(ConflictRecordPreview {
        display_name: Some(allocation.donor_name.clone()),
        project_id: Some(allocation.project_id.clone()),
        related_task_id: None,
        incoming_attachment: None,
        fields: vec![
            conflict_field("donor_name", "Donor", Some(allocation.donor_name.clone())),
            conflict_field(
                "category_id",
                "Category ID",
                Some(allocation.category_id.clone()),
            ),
            conflict_field(
                "amount_minor",
                "Amount (minor units)",
                Some(allocation.amount_minor.to_string()),
            ),
            conflict_field("notes", "Notes", allocation.notes.clone()),
        ],
    })
}

fn preview_budget_expense_entry_record(
    connection: &Connection,
    expense: &BudgetExpenseEntryRecord,
) -> Result<ConflictRecordPreview, AppError> {
    let category_name = lookup_budget_category_name(connection, &expense.category_id)
        .unwrap_or_else(|| expense.category_id.clone());
    Ok(ConflictRecordPreview {
        display_name: Some(expense.description.clone()),
        project_id: Some(expense.project_id.clone()),
        related_task_id: None,
        incoming_attachment: None,
        fields: vec![
            conflict_field("category_id", "Category", Some(category_name)),
            conflict_field("donor_name", "Donor", expense.donor_name.clone()),
            conflict_field(
                "description",
                "Description",
                Some(expense.description.clone()),
            ),
            conflict_field(
                "amount_minor",
                "Amount (minor units)",
                Some(expense.amount_minor.to_string()),
            ),
            conflict_field("spent_on", "Spent on", Some(expense.spent_on.clone())),
            conflict_field("notes", "Notes", expense.notes.clone()),
        ],
    })
}

fn preview_project_work_calendar_record(
    _connection: &Connection,
    calendar: &ProjectWorkCalendarRecord,
) -> Result<ConflictRecordPreview, AppError> {
    let working_weekdays = parse_work_calendar_weekdays(&calendar.working_weekdays_json)?;
    let holiday_dates = parse_holiday_dates(&calendar.holiday_dates_json)?;
    Ok(ConflictRecordPreview {
        display_name: Some(calendar.name.clone()),
        project_id: Some(calendar.project_id.clone()),
        related_task_id: None,
        incoming_attachment: None,
        fields: vec![
            conflict_field("name", "Name", Some(calendar.name.clone())),
            conflict_field(
                "working_weekdays",
                "Working weekdays",
                Some(format_working_weekday_labels(&working_weekdays)),
            ),
            conflict_field(
                "holiday_dates",
                "Holiday dates",
                Some(holiday_dates.join(", ")),
            ),
            conflict_field(
                "default_daily_capacity_minutes",
                "Default daily capacity (minutes)",
                Some(calendar.default_daily_capacity_minutes.to_string()),
            ),
        ],
    })
}

fn preview_project_capacity_profile_record(
    _connection: &Connection,
    profile: &ProjectCapacityProfileRecord,
) -> Result<ConflictRecordPreview, AppError> {
    Ok(ConflictRecordPreview {
        display_name: Some(profile.member_id.clone()),
        project_id: Some(profile.project_id.clone()),
        related_task_id: None,
        incoming_attachment: None,
        fields: vec![
            conflict_field("member_id", "Member ID", Some(profile.member_id.clone())),
            conflict_field(
                "daily_capacity_minutes",
                "Daily capacity (minutes)",
                Some(profile.daily_capacity_minutes.to_string()),
            ),
            conflict_field("notes", "Notes", profile.notes.clone()),
        ],
    })
}

fn preview_label_record(
    _connection: &Connection,
    label: &LabelRecord,
) -> Result<ConflictRecordPreview, AppError> {
    Ok(ConflictRecordPreview {
        display_name: Some(label.name.clone()),
        project_id: label.project_id.clone(),
        related_task_id: None,
        incoming_attachment: None,
        fields: vec![
            conflict_field("name", "Name", Some(label.name.clone())),
            conflict_field("color", "Color", Some(label.color.clone())),
            conflict_field("project_id", "Project scope", label.project_id.clone()),
        ],
    })
}

fn preview_task_record(
    _connection: &Connection,
    task: &TaskRecord,
) -> Result<ConflictRecordPreview, AppError> {
    Ok(ConflictRecordPreview {
        display_name: Some(task.title.clone()),
        project_id: Some(task.project_id.clone()),
        related_task_id: Some(task.id.clone()),
        incoming_attachment: None,
        fields: vec![
            conflict_field("parent_id", "Parent task", task.parent_id.clone()),
            conflict_field("title", "Title", Some(task.title.clone())),
            conflict_field("description", "Description", task.description.clone()),
            conflict_field("status", "Status", Some(task.status.clone())),
            conflict_field("priority", "Priority", Some(task.priority.clone())),
            conflict_field("assignee_id", "Assignee", task.assignee_id.clone()),
            conflict_field("start_date", "Start date", task.start_date.clone()),
            conflict_field("due_date", "Due date", task.due_date.clone()),
            conflict_field(
                "estimated_minutes",
                "Estimate (minutes)",
                task.estimated_minutes.map(|value| value.to_string()),
            ),
            conflict_field(
                "recurrence_rule_id",
                "Recurrence rule",
                task.recurrence_rule_id.clone(),
            ),
        ],
    })
}

fn preview_milestone_record(
    _connection: &Connection,
    milestone: &MilestoneRecord,
) -> Result<ConflictRecordPreview, AppError> {
    Ok(ConflictRecordPreview {
        display_name: Some(milestone.title.clone()),
        project_id: Some(milestone.project_id.clone()),
        related_task_id: None,
        incoming_attachment: None,
        fields: vec![
            conflict_field("title", "Title", Some(milestone.title.clone())),
            conflict_field("due_date", "Due date", milestone.due_date.clone()),
            conflict_field("status", "Status", Some(milestone.status.clone())),
        ],
    })
}

fn preview_task_dependency_record(
    connection: &Connection,
    dependency: &TaskDependencyRecord,
) -> Result<ConflictRecordPreview, AppError> {
    let project_id = lookup_task_project_id(connection, &dependency.successor_id)?.or(
        lookup_task_project_id(connection, &dependency.predecessor_id)?,
    );
    Ok(ConflictRecordPreview {
        display_name: Some(format!(
            "{} -> {}",
            dependency.predecessor_id, dependency.successor_id
        )),
        project_id,
        related_task_id: Some(dependency.successor_id.clone()),
        incoming_attachment: None,
        fields: vec![
            conflict_field(
                "predecessor_id",
                "Predecessor task",
                Some(dependency.predecessor_id.clone()),
            ),
            conflict_field(
                "successor_id",
                "Successor task",
                Some(dependency.successor_id.clone()),
            ),
            conflict_field(
                "dependency_type",
                "Dependency type",
                Some(dependency.dependency_type.clone()),
            ),
            conflict_field(
                "lag_minutes",
                "Lag minutes",
                Some(dependency.lag_minutes.to_string()),
            ),
        ],
    })
}

fn preview_time_entry_record(
    connection: &Connection,
    entry: &TimeEntryRecord,
) -> Result<ConflictRecordPreview, AppError> {
    Ok(ConflictRecordPreview {
        display_name: entry.description.clone(),
        project_id: lookup_task_project_id(connection, &entry.task_id)?,
        related_task_id: Some(entry.task_id.clone()),
        incoming_attachment: None,
        fields: vec![
            conflict_field("task_id", "Task ID", Some(entry.task_id.clone())),
            conflict_field("member_id", "Member ID", entry.member_id.clone()),
            conflict_field(
                "started_at",
                "Started at (ms)",
                Some(entry.started_at.to_string()),
            ),
            conflict_field(
                "ended_at",
                "Ended at (ms)",
                entry.ended_at.map(|value| value.to_string()),
            ),
            conflict_field(
                "duration_ms",
                "Duration (ms)",
                entry.duration_ms.map(|value| value.to_string()),
            ),
            conflict_field("description", "Description", entry.description.clone()),
        ],
    })
}

fn preview_attachment_record(
    _connection: &Connection,
    attachment: &AttachmentRecord,
) -> Result<ConflictRecordPreview, AppError> {
    Ok(ConflictRecordPreview {
        display_name: Some(attachment.file_name.clone()),
        project_id: Some(attachment.project_id.clone()),
        related_task_id: attachment.task_id.clone(),
        incoming_attachment: attachment
            .deleted_at
            .is_none()
            .then(|| AttachmentConflictPreview {
                file_name: attachment.file_name.clone(),
                media_type: attachment.media_type.clone(),
                byte_size: attachment.byte_size,
                sha256: attachment.sha256.clone(),
            }),
        fields: vec![
            conflict_field("file_name", "File name", Some(attachment.file_name.clone())),
            conflict_field("media_type", "Media type", attachment.media_type.clone()),
            conflict_field(
                "byte_size",
                "Byte size",
                Some(attachment.byte_size.to_string()),
            ),
            conflict_field("task_id", "Task ID", attachment.task_id.clone()),
            conflict_field("sha256", "SHA-256", Some(attachment.sha256.clone())),
        ],
    })
}

fn lookup_task_project_id(
    connection: &Connection,
    task_id: &str,
) -> Result<Option<String>, AppError> {
    connection
        .query_row(
            "SELECT project_id FROM tasks WHERE id = ?1",
            [task_id],
            |row| row.get(0),
        )
        .optional()
        .map_err(AppError::from)
}

fn lookup_budget_category_name(connection: &Connection, category_id: &str) -> Option<String> {
    connection
        .query_row(
            "SELECT name FROM budget_categories WHERE id = ?1",
            [category_id],
            |row| row.get(0),
        )
        .optional()
        .ok()
        .flatten()
}

fn merge_entity<T, ApplyRecord, FetchLocalRecord, PrepareResolvedRecord, BuildConflictPreview>(
    connection: &Connection,
    entity_type: &str,
    entity_id: &str,
    incoming_version: i64,
    incoming_history: Option<&Vec<ChangeLogEntryRecord>>,
    local_exists: bool,
    local_version: Option<i64>,
    incoming_record: &T,
    fetch_local_record: FetchLocalRecord,
    prepare_resolved_record: PrepareResolvedRecord,
    apply_record: ApplyRecord,
    build_conflict_preview: BuildConflictPreview,
    resolution: Option<&ImportConflictResolution>,
    used_resolutions: &mut HashSet<String>,
    device_id: &str,
    conflicts: &mut Vec<ConflictSummary>,
    applied_entity_count: &mut usize,
    skipped_entity_count: &mut usize,
    imported_change_log_count: &mut usize,
    resolved_entity_count: &mut usize,
) -> Result<(), AppError>
where
    T: Clone,
    ApplyRecord: Fn(&Connection, &T) -> Result<(), AppError>,
    FetchLocalRecord: Fn(&Connection) -> Result<T, AppError>,
    PrepareResolvedRecord: Fn(T, i64, &str, i64) -> T,
    BuildConflictPreview: Fn(&Connection, &T) -> Result<ConflictRecordPreview, AppError>,
{
    let incoming_history = incoming_history.cloned().unwrap_or_default();
    let local_history = fetch_change_log_history(connection, entity_type, entity_id)?;
    match decide_merge(&local_history, &incoming_history, local_exists) {
        MergeDecision::ApplyFrom(index) => {
            apply_record(connection, incoming_record)?;
            for entry in incoming_history.iter().skip(index) {
                insert_change_log_record(connection, entry)?;
                *imported_change_log_count += 1;
            }
            *applied_entity_count += 1;
        }
        MergeDecision::Skip => {
            *skipped_entity_count += 1;
        }
        MergeDecision::Conflict(reason) => {
            let local_latest = local_history.last();
            let incoming_latest = incoming_history.last();
            let conflict_local_version = local_version_from_history(&local_history, local_version);
            let local_change_id = local_latest.map(|entry| entry.id.as_str());
            let incoming_change_id = incoming_latest.map(|entry| entry.id.as_str());
            let local_operation = local_latest.map(|entry| entry.operation.clone());
            let incoming_operation = incoming_latest.map(|entry| entry.operation.clone());
            let local_record = if local_exists {
                Some(fetch_local_record(connection)?)
            } else {
                None
            };
            let local_preview = local_record
                .as_ref()
                .map(|record| build_conflict_preview(connection, record))
                .transpose()?;
            let incoming_preview = build_conflict_preview(connection, incoming_record)?;
            if let Some(resolution) = resolution {
                validate_import_resolution(
                    resolution,
                    entity_type,
                    entity_id,
                    &reason,
                    conflict_local_version,
                    incoming_version,
                    local_change_id,
                    incoming_change_id,
                )?;

                let now = now_ms();
                let resolution_version =
                    next_resolution_version(&local_history, incoming_version, local_version)?;
                let base_record = match resolution.strategy {
                    ImportConflictResolutionStrategy::KeepLocal => {
                        local_record.clone().ok_or_else(|| {
                            AppError::InvalidInput(format!(
                                "local record no longer exists for {}:{}",
                                entity_type, entity_id
                            ))
                        })?
                    }
                    ImportConflictResolutionStrategy::UseIncoming => incoming_record.clone(),
                    ImportConflictResolutionStrategy::KeepLocalFile
                    | ImportConflictResolutionStrategy::UseIncomingFile => {
                        return Err(AppError::InvalidInput(format!(
                            "attachment hybrid resolution is only supported for attachments, not {}:{}",
                            entity_type, entity_id
                        )));
                    }
                };
                let resolved_record =
                    prepare_resolved_record(base_record, resolution_version, device_id, now);
                apply_record(connection, &resolved_record)?;

                let field_changes = merge_resolution_field_changes(
                    resolution,
                    &reason,
                    local_change_id,
                    conflict_local_version,
                    incoming_change_id,
                    incoming_version,
                );
                append_change_log(
                    connection,
                    entity_type,
                    entity_id,
                    "update",
                    Some(&field_changes),
                    device_id,
                    resolution_version,
                )?;
                used_resolutions.insert(history_key(entity_type, entity_id));
                *resolved_entity_count += 1;
            } else {
                conflicts.push(build_conflict_summary(
                    entity_type,
                    entity_id,
                    reason,
                    conflict_local_version,
                    incoming_version,
                    local_change_id,
                    incoming_change_id,
                    local_operation.as_deref(),
                    incoming_operation.as_deref(),
                    local_preview.as_ref(),
                    &incoming_preview,
                ));
            }
        }
    }

    Ok(())
}

fn merge_project_record(
    connection: &Connection,
    project: &ProjectRecord,
    incoming_history: Option<&Vec<ChangeLogEntryRecord>>,
    resolution: Option<&ImportConflictResolution>,
    used_resolutions: &mut HashSet<String>,
    device_id: &str,
    conflicts: &mut Vec<ConflictSummary>,
    applied_entity_count: &mut usize,
    skipped_entity_count: &mut usize,
    imported_change_log_count: &mut usize,
    resolved_entity_count: &mut usize,
) -> Result<(), AppError> {
    let local_version = existing_entity_version(connection, "projects", &project.id)?;
    merge_entity(
        connection,
        "projects",
        &project.id,
        project.version,
        incoming_history,
        local_version.is_some(),
        local_version,
        project,
        |connection| fetch_project_record(connection, &project.id),
        |record, version, local_device_id, now| ProjectRecord {
            device_id: local_device_id.to_string(),
            version,
            updated_by: None,
            updated_at: now,
            ..record
        },
        upsert_project_record,
        preview_project_record,
        resolution,
        used_resolutions,
        device_id,
        conflicts,
        applied_entity_count,
        skipped_entity_count,
        imported_change_log_count,
        resolved_entity_count,
    )
}

fn merge_team_member_record(
    connection: &Connection,
    member: &TeamMemberRecord,
    incoming_history: Option<&Vec<ChangeLogEntryRecord>>,
    resolution: Option<&ImportConflictResolution>,
    used_resolutions: &mut HashSet<String>,
    device_id: &str,
    conflicts: &mut Vec<ConflictSummary>,
    applied_entity_count: &mut usize,
    skipped_entity_count: &mut usize,
    imported_change_log_count: &mut usize,
    resolved_entity_count: &mut usize,
) -> Result<(), AppError> {
    let local_version = existing_entity_version(connection, "team_members", &member.id)?;
    merge_entity(
        connection,
        "team_members",
        &member.id,
        member.version,
        incoming_history,
        local_version.is_some(),
        local_version,
        member,
        |connection| fetch_team_member_record(connection, &member.id),
        |record, version, local_device_id, _now| TeamMemberRecord {
            device_id: local_device_id.to_string(),
            version,
            updated_by: None,
            ..record
        },
        upsert_team_member_record,
        preview_team_member_record,
        resolution,
        used_resolutions,
        device_id,
        conflicts,
        applied_entity_count,
        skipped_entity_count,
        imported_change_log_count,
        resolved_entity_count,
    )
}

fn merge_recurring_task_rule_record(
    connection: &Connection,
    rule: &RecurringTaskRuleRecord,
    incoming_history: Option<&Vec<ChangeLogEntryRecord>>,
    resolution: Option<&ImportConflictResolution>,
    used_resolutions: &mut HashSet<String>,
    device_id: &str,
    conflicts: &mut Vec<ConflictSummary>,
    applied_entity_count: &mut usize,
    skipped_entity_count: &mut usize,
    imported_change_log_count: &mut usize,
    resolved_entity_count: &mut usize,
) -> Result<(), AppError> {
    let local_version = existing_entity_version(connection, "recurring_task_rules", &rule.id)?;
    merge_entity(
        connection,
        "recurring_task_rules",
        &rule.id,
        rule.version,
        incoming_history,
        local_version.is_some(),
        local_version,
        rule,
        |connection| fetch_recurring_task_rule_record(connection, &rule.id),
        |record, version, local_device_id, now| RecurringTaskRuleRecord {
            device_id: local_device_id.to_string(),
            version,
            updated_by: None,
            updated_at: now,
            ..record
        },
        upsert_recurring_task_rule_record,
        preview_recurring_task_rule_record,
        resolution,
        used_resolutions,
        device_id,
        conflicts,
        applied_entity_count,
        skipped_entity_count,
        imported_change_log_count,
        resolved_entity_count,
    )
}

fn merge_budget_category_record(
    connection: &Connection,
    category: &BudgetCategoryRecord,
    incoming_history: Option<&Vec<ChangeLogEntryRecord>>,
    resolution: Option<&ImportConflictResolution>,
    used_resolutions: &mut HashSet<String>,
    device_id: &str,
    conflicts: &mut Vec<ConflictSummary>,
    applied_entity_count: &mut usize,
    skipped_entity_count: &mut usize,
    imported_change_log_count: &mut usize,
    resolved_entity_count: &mut usize,
) -> Result<(), AppError> {
    let local_version = existing_entity_version(connection, "budget_categories", &category.id)?;
    merge_entity(
        connection,
        "budget_categories",
        &category.id,
        category.version,
        incoming_history,
        local_version.is_some(),
        local_version,
        category,
        |connection| fetch_budget_category_record_any(connection, &category.id),
        |record, version, local_device_id, now| BudgetCategoryRecord {
            device_id: local_device_id.to_string(),
            version,
            updated_by: None,
            updated_at: now,
            ..record
        },
        upsert_budget_category_record,
        preview_budget_category_record,
        resolution,
        used_resolutions,
        device_id,
        conflicts,
        applied_entity_count,
        skipped_entity_count,
        imported_change_log_count,
        resolved_entity_count,
    )
}

fn merge_project_work_calendar_record(
    connection: &Connection,
    calendar: &ProjectWorkCalendarRecord,
    incoming_history: Option<&Vec<ChangeLogEntryRecord>>,
    resolution: Option<&ImportConflictResolution>,
    used_resolutions: &mut HashSet<String>,
    device_id: &str,
    conflicts: &mut Vec<ConflictSummary>,
    applied_entity_count: &mut usize,
    skipped_entity_count: &mut usize,
    imported_change_log_count: &mut usize,
    resolved_entity_count: &mut usize,
) -> Result<(), AppError> {
    let local_version =
        existing_entity_version(connection, "project_work_calendars", &calendar.id)?;
    merge_entity(
        connection,
        "project_work_calendars",
        &calendar.id,
        calendar.version,
        incoming_history,
        local_version.is_some(),
        local_version,
        calendar,
        |connection| fetch_project_work_calendar_record_any(connection, &calendar.id),
        |record, version, local_device_id, now| ProjectWorkCalendarRecord {
            device_id: local_device_id.to_string(),
            version,
            updated_by: None,
            updated_at: now,
            ..record
        },
        upsert_project_work_calendar_record,
        preview_project_work_calendar_record,
        resolution,
        used_resolutions,
        device_id,
        conflicts,
        applied_entity_count,
        skipped_entity_count,
        imported_change_log_count,
        resolved_entity_count,
    )
}

fn merge_project_capacity_profile_record(
    connection: &Connection,
    profile: &ProjectCapacityProfileRecord,
    incoming_history: Option<&Vec<ChangeLogEntryRecord>>,
    resolution: Option<&ImportConflictResolution>,
    used_resolutions: &mut HashSet<String>,
    device_id: &str,
    conflicts: &mut Vec<ConflictSummary>,
    applied_entity_count: &mut usize,
    skipped_entity_count: &mut usize,
    imported_change_log_count: &mut usize,
    resolved_entity_count: &mut usize,
) -> Result<(), AppError> {
    let local_version =
        existing_entity_version(connection, "project_capacity_profiles", &profile.id)?;
    merge_entity(
        connection,
        "project_capacity_profiles",
        &profile.id,
        profile.version,
        incoming_history,
        local_version.is_some(),
        local_version,
        profile,
        |connection| fetch_project_capacity_profile_record_any(connection, &profile.id),
        |record, version, local_device_id, now| ProjectCapacityProfileRecord {
            device_id: local_device_id.to_string(),
            version,
            updated_by: None,
            updated_at: now,
            ..record
        },
        upsert_project_capacity_profile_record,
        preview_project_capacity_profile_record,
        resolution,
        used_resolutions,
        device_id,
        conflicts,
        applied_entity_count,
        skipped_entity_count,
        imported_change_log_count,
        resolved_entity_count,
    )
}

fn merge_budget_allocation_record(
    connection: &Connection,
    allocation: &BudgetAllocationRecord,
    incoming_history: Option<&Vec<ChangeLogEntryRecord>>,
    resolution: Option<&ImportConflictResolution>,
    used_resolutions: &mut HashSet<String>,
    device_id: &str,
    conflicts: &mut Vec<ConflictSummary>,
    applied_entity_count: &mut usize,
    skipped_entity_count: &mut usize,
    imported_change_log_count: &mut usize,
    resolved_entity_count: &mut usize,
) -> Result<(), AppError> {
    let local_version = existing_entity_version(connection, "budget_allocations", &allocation.id)?;
    merge_entity(
        connection,
        "budget_allocations",
        &allocation.id,
        allocation.version,
        incoming_history,
        local_version.is_some(),
        local_version,
        allocation,
        |connection| fetch_budget_allocation_record(connection, &allocation.id),
        |record, version, local_device_id, now| BudgetAllocationRecord {
            device_id: local_device_id.to_string(),
            version,
            updated_by: None,
            updated_at: now,
            ..record
        },
        upsert_budget_allocation_record,
        preview_budget_allocation_record,
        resolution,
        used_resolutions,
        device_id,
        conflicts,
        applied_entity_count,
        skipped_entity_count,
        imported_change_log_count,
        resolved_entity_count,
    )
}

fn merge_budget_expense_entry_record(
    connection: &Connection,
    expense: &BudgetExpenseEntryRecord,
    incoming_history: Option<&Vec<ChangeLogEntryRecord>>,
    resolution: Option<&ImportConflictResolution>,
    used_resolutions: &mut HashSet<String>,
    device_id: &str,
    conflicts: &mut Vec<ConflictSummary>,
    applied_entity_count: &mut usize,
    skipped_entity_count: &mut usize,
    imported_change_log_count: &mut usize,
    resolved_entity_count: &mut usize,
) -> Result<(), AppError> {
    let local_version = existing_entity_version(connection, "budget_expense_entries", &expense.id)?;
    merge_entity(
        connection,
        "budget_expense_entries",
        &expense.id,
        expense.version,
        incoming_history,
        local_version.is_some(),
        local_version,
        expense,
        |connection| fetch_budget_expense_entry_record(connection, &expense.id),
        |record, version, local_device_id, now| BudgetExpenseEntryRecord {
            device_id: local_device_id.to_string(),
            version,
            updated_by: None,
            updated_at: now,
            ..record
        },
        upsert_budget_expense_entry_record,
        preview_budget_expense_entry_record,
        resolution,
        used_resolutions,
        device_id,
        conflicts,
        applied_entity_count,
        skipped_entity_count,
        imported_change_log_count,
        resolved_entity_count,
    )
}

fn merge_label_record(
    connection: &Connection,
    label: &LabelRecord,
    incoming_history: Option<&Vec<ChangeLogEntryRecord>>,
    resolution: Option<&ImportConflictResolution>,
    used_resolutions: &mut HashSet<String>,
    device_id: &str,
    conflicts: &mut Vec<ConflictSummary>,
    applied_entity_count: &mut usize,
    skipped_entity_count: &mut usize,
    imported_change_log_count: &mut usize,
    resolved_entity_count: &mut usize,
) -> Result<(), AppError> {
    let local_version = existing_entity_version(connection, "labels", &label.id)?;
    merge_entity(
        connection,
        "labels",
        &label.id,
        label.version,
        incoming_history,
        local_version.is_some(),
        local_version,
        label,
        |connection| fetch_label_record(connection, &label.id),
        |record, version, local_device_id, now| LabelRecord {
            device_id: local_device_id.to_string(),
            version,
            updated_by: None,
            updated_at: now,
            ..record
        },
        upsert_label_record,
        preview_label_record,
        resolution,
        used_resolutions,
        device_id,
        conflicts,
        applied_entity_count,
        skipped_entity_count,
        imported_change_log_count,
        resolved_entity_count,
    )
}

fn merge_task_record(
    connection: &Connection,
    task: &TaskRecord,
    incoming_history: Option<&Vec<ChangeLogEntryRecord>>,
    resolution: Option<&ImportConflictResolution>,
    used_resolutions: &mut HashSet<String>,
    device_id: &str,
    conflicts: &mut Vec<ConflictSummary>,
    applied_entity_count: &mut usize,
    skipped_entity_count: &mut usize,
    imported_change_log_count: &mut usize,
    resolved_entity_count: &mut usize,
) -> Result<(), AppError> {
    let local_version = existing_entity_version(connection, "tasks", &task.id)?;
    merge_entity(
        connection,
        "tasks",
        &task.id,
        task.version,
        incoming_history,
        local_version.is_some(),
        local_version,
        task,
        |connection| fetch_task_record(connection, &task.id),
        |record, version, local_device_id, now| TaskRecord {
            device_id: local_device_id.to_string(),
            version,
            updated_by: None,
            updated_at: now,
            ..record
        },
        upsert_task_record,
        preview_task_record,
        resolution,
        used_resolutions,
        device_id,
        conflicts,
        applied_entity_count,
        skipped_entity_count,
        imported_change_log_count,
        resolved_entity_count,
    )
}

fn merge_milestone_record(
    connection: &Connection,
    milestone: &MilestoneRecord,
    incoming_history: Option<&Vec<ChangeLogEntryRecord>>,
    resolution: Option<&ImportConflictResolution>,
    used_resolutions: &mut HashSet<String>,
    device_id: &str,
    conflicts: &mut Vec<ConflictSummary>,
    applied_entity_count: &mut usize,
    skipped_entity_count: &mut usize,
    imported_change_log_count: &mut usize,
    resolved_entity_count: &mut usize,
) -> Result<(), AppError> {
    let local_version = existing_entity_version(connection, "milestones", &milestone.id)?;
    merge_entity(
        connection,
        "milestones",
        &milestone.id,
        milestone.version,
        incoming_history,
        local_version.is_some(),
        local_version,
        milestone,
        |connection| fetch_milestone_record(connection, &milestone.id),
        |record, version, local_device_id, _now| MilestoneRecord {
            device_id: local_device_id.to_string(),
            version,
            updated_by: None,
            ..record
        },
        upsert_milestone_record,
        preview_milestone_record,
        resolution,
        used_resolutions,
        device_id,
        conflicts,
        applied_entity_count,
        skipped_entity_count,
        imported_change_log_count,
        resolved_entity_count,
    )
}

fn merge_task_dependency_record(
    connection: &Connection,
    dependency: &TaskDependencyRecord,
    incoming_history: Option<&Vec<ChangeLogEntryRecord>>,
    resolution: Option<&ImportConflictResolution>,
    used_resolutions: &mut HashSet<String>,
    device_id: &str,
    conflicts: &mut Vec<ConflictSummary>,
    applied_entity_count: &mut usize,
    skipped_entity_count: &mut usize,
    imported_change_log_count: &mut usize,
    resolved_entity_count: &mut usize,
) -> Result<(), AppError> {
    let local_version = existing_entity_version(connection, "task_dependencies", &dependency.id)?;
    merge_entity(
        connection,
        "task_dependencies",
        &dependency.id,
        dependency.version,
        incoming_history,
        local_version.is_some(),
        local_version,
        dependency,
        |connection| fetch_task_dependency_record(connection, &dependency.id),
        |record, version, local_device_id, _now| TaskDependencyRecord {
            device_id: local_device_id.to_string(),
            version,
            updated_by: None,
            ..record
        },
        upsert_task_dependency_record,
        preview_task_dependency_record,
        resolution,
        used_resolutions,
        device_id,
        conflicts,
        applied_entity_count,
        skipped_entity_count,
        imported_change_log_count,
        resolved_entity_count,
    )
}

fn merge_time_entry_record(
    connection: &Connection,
    entry: &TimeEntryRecord,
    incoming_history: Option<&Vec<ChangeLogEntryRecord>>,
    resolution: Option<&ImportConflictResolution>,
    used_resolutions: &mut HashSet<String>,
    device_id: &str,
    conflicts: &mut Vec<ConflictSummary>,
    applied_entity_count: &mut usize,
    skipped_entity_count: &mut usize,
    imported_change_log_count: &mut usize,
    resolved_entity_count: &mut usize,
) -> Result<(), AppError> {
    let local_version = existing_entity_version(connection, "time_entries", &entry.id)?;
    merge_entity(
        connection,
        "time_entries",
        &entry.id,
        entry.version,
        incoming_history,
        local_version.is_some(),
        local_version,
        entry,
        |connection| fetch_time_entry_record(connection, &entry.id),
        |record, version, local_device_id, _now| TimeEntryRecord {
            device_id: local_device_id.to_string(),
            version,
            updated_by: None,
            ..record
        },
        upsert_time_entry_record,
        preview_time_entry_record,
        resolution,
        used_resolutions,
        device_id,
        conflicts,
        applied_entity_count,
        skipped_entity_count,
        imported_change_log_count,
        resolved_entity_count,
    )
}

fn merge_attachment_record(
    connection: &Connection,
    attachment: &AttachmentRecord,
    incoming_history: Option<&Vec<ChangeLogEntryRecord>>,
    resolution: Option<&ImportConflictResolution>,
    used_resolutions: &mut HashSet<String>,
    device_id: &str,
    conflicts: &mut Vec<ConflictSummary>,
    applied_entity_count: &mut usize,
    skipped_entity_count: &mut usize,
    imported_change_log_count: &mut usize,
    resolved_entity_count: &mut usize,
) -> Result<(), AppError> {
    let local_version = existing_entity_version(connection, "attachments", &attachment.id)?;
    let incoming_history = incoming_history.cloned().unwrap_or_default();
    let local_history = fetch_change_log_history(connection, "attachments", &attachment.id)?;

    match decide_merge(&local_history, &incoming_history, local_version.is_some()) {
        MergeDecision::ApplyFrom(index) => {
            upsert_attachment_record(connection, attachment)?;
            for entry in incoming_history.iter().skip(index) {
                insert_change_log_record(connection, entry)?;
                *imported_change_log_count += 1;
            }
            *applied_entity_count += 1;
        }
        MergeDecision::Skip => {
            *skipped_entity_count += 1;
        }
        MergeDecision::Conflict(reason) => {
            let local_latest = local_history.last();
            let incoming_latest = incoming_history.last();
            let conflict_local_version = local_version_from_history(&local_history, local_version);
            let local_change_id = local_latest.map(|entry| entry.id.as_str());
            let incoming_change_id = incoming_latest.map(|entry| entry.id.as_str());
            let local_operation = local_latest.map(|entry| entry.operation.clone());
            let incoming_operation = incoming_latest.map(|entry| entry.operation.clone());
            let local_record = if local_version.is_some() {
                Some(fetch_attachment_record(connection, &attachment.id)?)
            } else {
                None
            };
            let local_preview = local_record
                .as_ref()
                .map(|record| preview_attachment_record(connection, record))
                .transpose()?;
            let incoming_preview = preview_attachment_record(connection, attachment)?;

            if let Some(resolution) = resolution {
                validate_import_resolution(
                    resolution,
                    "attachments",
                    &attachment.id,
                    &reason,
                    conflict_local_version,
                    attachment.version,
                    local_change_id,
                    incoming_change_id,
                )?;

                let local_record = local_record.ok_or_else(|| {
                    AppError::InvalidInput(format!(
                        "local attachment no longer exists for attachments:{}",
                        attachment.id
                    ))
                })?;
                let now = now_ms();
                let resolution_version =
                    next_resolution_version(&local_history, attachment.version, local_version)?;
                let resolved_record = resolve_attachment_conflict_record(
                    &local_record,
                    attachment,
                    &resolution.strategy,
                    &reason,
                    local_operation.as_deref(),
                    incoming_operation.as_deref(),
                    resolution_version,
                    device_id,
                    now,
                )?;
                upsert_attachment_record(connection, &resolved_record)?;

                let field_changes = merge_resolution_field_changes(
                    resolution,
                    &reason,
                    local_change_id,
                    conflict_local_version,
                    incoming_change_id,
                    attachment.version,
                );
                append_change_log(
                    connection,
                    "attachments",
                    &attachment.id,
                    "update",
                    Some(&field_changes),
                    device_id,
                    resolution_version,
                )?;
                used_resolutions.insert(history_key("attachments", &attachment.id));
                *resolved_entity_count += 1;
            } else {
                conflicts.push(build_conflict_summary(
                    "attachments",
                    &attachment.id,
                    reason,
                    conflict_local_version,
                    attachment.version,
                    local_change_id,
                    incoming_change_id,
                    local_operation.as_deref(),
                    incoming_operation.as_deref(),
                    local_preview.as_ref(),
                    &incoming_preview,
                ));
            }
        }
    }

    Ok(())
}

fn existing_entity_version(
    connection: &Connection,
    table: &str,
    entity_id: &str,
) -> Result<Option<i64>, AppError> {
    let sql = format!("SELECT version FROM {table} WHERE id = ?1");
    connection
        .query_row(sql.as_str(), [entity_id], |row| row.get(0))
        .optional()
        .map_err(Into::into)
}

fn fetch_change_log_history(
    connection: &Connection,
    entity_type: &str,
    entity_id: &str,
) -> Result<Vec<ChangeLogEntryRecord>, AppError> {
    let mut statement = connection.prepare(
        "SELECT id, entity_type, entity_id, operation, field_changes, device_id, actor_id, timestamp, version
         FROM change_log
         WHERE entity_type = ?1 AND entity_id = ?2
         ORDER BY version ASC, timestamp ASC",
    )?;
    let rows = statement.query_map(params![entity_type, entity_id], map_change_log_record)?;
    rows.collect::<Result<Vec<_>, _>>().map_err(Into::into)
}

fn insert_change_log_record(
    connection: &Connection,
    entry: &ChangeLogEntryRecord,
) -> Result<(), AppError> {
    connection.execute(
        "INSERT OR IGNORE INTO change_log (
            id, entity_type, entity_id, operation, field_changes, device_id, actor_id, timestamp, version
         ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
        params![
            entry.id,
            entry.entity_type,
            entry.entity_id,
            entry.operation,
            entry.field_changes,
            entry.device_id,
            entry.actor_id,
            entry.timestamp,
            entry.version
        ],
    )?;
    Ok(())
}

fn read_bundle_archive(
    input_path: &str,
) -> Result<
    (
        ExportManifest,
        ProjectBundlePayload,
        BTreeMap<String, Vec<u8>>,
    ),
    AppError,
> {
    let mut archive = open_bundle_archive(Path::new(input_path))?;
    let manifest = read_validated_bundle_manifest(&mut archive)?;

    let mut bundle_files = BTreeMap::new();
    let mut total_expanded_bytes = 0usize;
    for entry in &manifest.files {
        let bytes = read_zip_entry_limited(
            &mut archive,
            &entry.path,
            Some(entry.bytes),
            MAX_BUNDLE_ENTRY_BYTES,
        )?;
        total_expanded_bytes = total_expanded_bytes
            .checked_add(bytes.len())
            .ok_or_else(|| AppError::InvalidInput("bundle expanded size overflow".into()))?;
        if total_expanded_bytes > MAX_BUNDLE_TOTAL_EXPANDED_BYTES {
            return Err(AppError::InvalidInput(format!(
                "bundle expanded size exceeds {} bytes",
                MAX_BUNDLE_TOTAL_EXPANDED_BYTES
            )));
        }
        if entry.sha256 != sha256_hex(&bytes) {
            return Err(AppError::InvalidInput(format!(
                "bundle checksum validation failed for {}",
                entry.path
            )));
        }
        bundle_files.insert(entry.path.clone(), bytes);
    }

    let payload_bytes = bundle_files
        .get("payload.json")
        .ok_or_else(|| AppError::InvalidInput("bundle manifest is missing payload.json".into()))?;
    let payload: ProjectBundlePayload = serde_json::from_slice(&payload_bytes)
        .map_err(|error| AppError::InvalidInput(error.to_string()))?;
    Ok((manifest, payload, bundle_files))
}

fn validate_bundle_manifest(manifest: &ExportManifest) -> Result<(), AppError> {
    if manifest.format_version != PROJECT_BUNDLE_FORMAT_VERSION {
        return Err(AppError::InvalidInput(format!(
            "unsupported bundle format version: {}",
            manifest.format_version
        )));
    }
    if manifest.schema_version > LATEST_SCHEMA_VERSION as u32 {
        return Err(AppError::InvalidInput(format!(
            "bundle schema version {} is newer than this app supports ({})",
            manifest.schema_version, LATEST_SCHEMA_VERSION
        )));
    }

    if manifest.files.len() > MAX_BUNDLE_FILE_ENTRIES {
        return Err(AppError::InvalidInput(format!(
            "bundle manifest contains more than {MAX_BUNDLE_FILE_ENTRIES} files"
        )));
    }

    let mut paths = HashSet::new();
    let mut total_declared_bytes = 0usize;
    for entry in &manifest.files {
        validate_bundle_entry_path(&entry.path)?;
        if !paths.insert(entry.path.as_str()) {
            return Err(AppError::InvalidInput(format!(
                "bundle manifest contains duplicate path: {}",
                entry.path
            )));
        }
        if entry.bytes > MAX_BUNDLE_ENTRY_BYTES {
            return Err(AppError::InvalidInput(format!(
                "bundle entry exceeds {} expanded bytes: {}",
                MAX_BUNDLE_ENTRY_BYTES, entry.path
            )));
        }
        total_declared_bytes = total_declared_bytes
            .checked_add(entry.bytes)
            .ok_or_else(|| AppError::InvalidInput("bundle declared size overflow".into()))?;
        if total_declared_bytes > MAX_BUNDLE_TOTAL_EXPANDED_BYTES {
            return Err(AppError::InvalidInput(format!(
                "bundle declared size exceeds {} bytes",
                MAX_BUNDLE_TOTAL_EXPANDED_BYTES
            )));
        }
        ensure_valid_sha256_hex(&entry.sha256)?;
    }

    if !paths.contains("payload.json") {
        return Err(AppError::InvalidInput(
            "bundle manifest is missing payload.json".into(),
        ));
    }

    Ok(())
}

fn validate_bundle_semantics(
    manifest: &ExportManifest,
    payload: &ProjectBundlePayload,
    bundle_files: &BTreeMap<String, Vec<u8>>,
) -> Result<(), AppError> {
    if manifest.project_id != payload.project.id {
        return Err(AppError::InvalidInput(
            "bundle manifest project id does not match payload".into(),
        ));
    }
    if manifest.project_name != payload.project.name {
        return Err(AppError::InvalidInput(
            "bundle manifest project name does not match payload".into(),
        ));
    }
    let project_id = payload.project.id.as_str();
    let max_timestamp = now_ms()
        .checked_add(MAX_IMPORT_CLOCK_SKEW_MS)
        .ok_or_else(|| AppError::State("timestamp bound overflow".into()))?;
    validate_created_updated_deleted(
        "projects",
        project_id,
        payload.project.created_at,
        payload.project.updated_at,
        payload.project.deleted_at,
        max_timestamp,
    )?;
    validate_import_timestamps(
        "manifest",
        project_id,
        max_timestamp,
        &[("exported_at", manifest.exported_at)],
        None,
    )?;
    if payload.project.name.trim().is_empty() {
        return Err(AppError::InvalidInput(
            "project name must not be blank".into(),
        ));
    }
    validate_json_object_field(
        "projects",
        project_id,
        "metadata",
        &payload.project.metadata,
    )?;

    let member_ids = collect_unique_bundle_ids(
        "team_members",
        payload.team_members.iter().map(|record| record.id.as_str()),
    )?;
    let task_ids = collect_unique_bundle_ids(
        "tasks",
        payload.tasks.iter().map(|record| record.id.as_str()),
    )?;
    let recurring_task_rule_ids = collect_unique_bundle_ids(
        "recurring_task_rules",
        payload
            .recurring_task_rules
            .iter()
            .map(|record| record.id.as_str()),
    )?;
    let calendar_ids = collect_unique_bundle_ids(
        "project_work_calendars",
        payload
            .project_work_calendars
            .iter()
            .map(|record| record.id.as_str()),
    )?;
    let profile_ids = collect_unique_bundle_ids(
        "project_capacity_profiles",
        payload
            .project_capacity_profiles
            .iter()
            .map(|record| record.id.as_str()),
    )?;
    let category_ids = collect_unique_bundle_ids(
        "budget_categories",
        payload
            .budget_categories
            .iter()
            .map(|record| record.id.as_str()),
    )?;
    let allocation_ids = collect_unique_bundle_ids(
        "budget_allocations",
        payload
            .budget_allocations
            .iter()
            .map(|record| record.id.as_str()),
    )?;
    let expense_ids = collect_unique_bundle_ids(
        "budget_expense_entries",
        payload
            .budget_expense_entries
            .iter()
            .map(|record| record.id.as_str()),
    )?;
    let dependency_ids = collect_unique_bundle_ids(
        "task_dependencies",
        payload
            .task_dependencies
            .iter()
            .map(|record| record.id.as_str()),
    )?;
    let milestone_ids = collect_unique_bundle_ids(
        "milestones",
        payload.milestones.iter().map(|record| record.id.as_str()),
    )?;
    let label_ids = collect_unique_bundle_ids(
        "labels",
        payload.labels.iter().map(|record| record.id.as_str()),
    )?;
    let time_entry_ids = collect_unique_bundle_ids(
        "time_entries",
        payload.time_entries.iter().map(|record| record.id.as_str()),
    )?;
    let attachment_ids = collect_unique_bundle_ids(
        "attachments",
        payload.attachments.iter().map(|record| record.id.as_str()),
    )?;
    let live_task_ids = payload
        .tasks
        .iter()
        .filter(|record| record.deleted_at.is_none())
        .map(|record| record.id.clone())
        .collect::<HashSet<_>>();
    let live_category_ids = payload
        .budget_categories
        .iter()
        .filter(|record| record.deleted_at.is_none())
        .map(|record| record.id.clone())
        .collect::<HashSet<_>>();

    let mut entity_versions = HashMap::<String, i64>::new();
    validate_import_record(
        &mut entity_versions,
        "projects",
        project_id,
        payload.project.version,
    )?;
    for member in &payload.team_members {
        validate_import_record(
            &mut entity_versions,
            "team_members",
            &member.id,
            member.version,
        )?;
        validate_import_timestamps(
            "team_members",
            &member.id,
            max_timestamp,
            &[("created_at", member.created_at)],
            member.deleted_at,
        )?;
        validate_created_deleted(
            "team_members",
            &member.id,
            member.created_at,
            member.deleted_at,
        )?;
        if member.name.trim().is_empty() {
            return Err(AppError::InvalidInput(format!(
                "team member name must not be blank: {}",
                member.id
            )));
        }
        validate_json_object_field("team_members", &member.id, "metadata", &member.metadata)?;
    }
    for rule in &payload.recurring_task_rules {
        ensure_bundle_project(
            "recurring_task_rules",
            &rule.id,
            &rule.project_id,
            project_id,
        )?;
        validate_import_record(
            &mut entity_versions,
            "recurring_task_rules",
            &rule.id,
            rule.version,
        )?;
        validate_created_updated_deleted(
            "recurring_task_rules",
            &rule.id,
            rule.created_at,
            rule.updated_at,
            rule.deleted_at,
            max_timestamp,
        )?;
        if rule.title.trim().is_empty() {
            return Err(AppError::InvalidInput(format!(
                "recurring task title must not be blank: {}",
                rule.id
            )));
        }
        ensure_supported_recurrence_frequency(&rule.frequency)?;
        normalized_interval_count(Some(rule.interval_count))?;
        validate_recurrence_offsets(rule.start_date_offset_days, rule.due_date_offset_days)?;
        parse_iso_date(&rule.next_run_date)?;
        if let Some(last_run_date) = rule.last_run_date.as_deref() {
            parse_iso_date(last_run_date)?;
        }
        if let Some(assignee_id) = rule.assignee_id.as_deref() {
            ensure_bundle_endpoint(
                "recurring rule assignee",
                &rule.id,
                assignee_id,
                &member_ids,
            )?;
        }
        if rule.active != rule.deleted_at.is_none() {
            return Err(AppError::InvalidInput(format!(
                "recurring task active/deleted state is inconsistent: {}",
                rule.id
            )));
        }
    }
    let mut parent_map = HashMap::new();
    for task in &payload.tasks {
        ensure_bundle_project("tasks", &task.id, &task.project_id, project_id)?;
        validate_import_record(&mut entity_versions, "tasks", &task.id, task.version)?;
        validate_created_updated_deleted(
            "tasks",
            &task.id,
            task.created_at,
            task.updated_at,
            task.deleted_at,
            max_timestamp,
        )?;
        if task.title.trim().is_empty() {
            return Err(AppError::InvalidInput(format!(
                "task title must not be blank: {}",
                task.id
            )));
        }
        validate_json_object_field("tasks", &task.id, "metadata", &task.metadata)?;
        for date in [task.start_date.as_deref(), task.due_date.as_deref()]
            .into_iter()
            .flatten()
        {
            parse_iso_date(date)?;
        }
        match (
            task.recurrence_rule_id.as_deref(),
            task.recurrence_key.as_deref(),
        ) {
            (Some(rule_id), Some(key)) => {
                parse_iso_date(key)?;
                if manifest.schema_version >= 6 || recurring_task_rule_ids.contains(rule_id) {
                    ensure_bundle_endpoint(
                        "task recurrence rule",
                        &task.id,
                        rule_id,
                        &recurring_task_rule_ids,
                    )?;
                }
            }
            (None, None) => {}
            _ => {
                return Err(AppError::InvalidInput(format!(
                    "task recurrence rule and key must be provided together: {}",
                    task.id
                )))
            }
        }
        if let Some(parent_id) = task.parent_id.as_deref() {
            ensure_bundle_endpoint(
                "task parent",
                &task.id,
                parent_id,
                if task.deleted_at.is_none() {
                    &live_task_ids
                } else {
                    &task_ids
                },
            )?;
        }
        if let Some(member_id) = task.assignee_id.as_deref() {
            ensure_bundle_endpoint("task assignee", &task.id, member_id, &member_ids)?;
        }
        parent_map.insert(task.id.clone(), task.parent_id.clone());
    }
    validate_task_parent_map(&parent_map)?;

    macro_rules! validate_project_records {
        ($records:expr, $entity:literal, $ids:expr) => {
            for record in $records {
                ensure_bundle_project($entity, &record.id, &record.project_id, project_id)?;
                validate_import_record(&mut entity_versions, $entity, &record.id, record.version)?;
                let _ = &$ids;
            }
        };
    }
    validate_project_records!(
        &payload.project_work_calendars,
        "project_work_calendars",
        calendar_ids
    );
    validate_project_records!(
        &payload.project_capacity_profiles,
        "project_capacity_profiles",
        profile_ids
    );
    validate_project_records!(
        &payload.budget_categories,
        "budget_categories",
        category_ids
    );
    validate_project_records!(
        &payload.budget_allocations,
        "budget_allocations",
        allocation_ids
    );
    validate_project_records!(
        &payload.budget_expense_entries,
        "budget_expense_entries",
        expense_ids
    );
    validate_project_records!(&payload.milestones, "milestones", milestone_ids);
    validate_project_records!(&payload.attachments, "attachments", attachment_ids);

    for profile in &payload.project_capacity_profiles {
        ensure_bundle_endpoint(
            "capacity profile member",
            &profile.id,
            &profile.member_id,
            &member_ids,
        )?;
        validate_created_updated_deleted(
            "project_capacity_profiles",
            &profile.id,
            profile.created_at,
            profile.updated_at,
            profile.deleted_at,
            max_timestamp,
        )?;
        if profile.daily_capacity_minutes < 0 {
            return Err(AppError::InvalidInput(format!(
                "capacity profile minutes must be nonnegative: {}",
                profile.id
            )));
        }
    }
    for calendar in &payload.project_work_calendars {
        validate_created_updated_deleted(
            "project_work_calendars",
            &calendar.id,
            calendar.created_at,
            calendar.updated_at,
            calendar.deleted_at,
            max_timestamp,
        )?;
        if calendar.name.trim().is_empty() {
            return Err(AppError::InvalidInput(format!(
                "work calendar name must not be blank: {}",
                calendar.id
            )));
        }
        if calendar.default_daily_capacity_minutes < 0 {
            return Err(AppError::InvalidInput(format!(
                "work calendar capacity must be nonnegative: {}",
                calendar.id
            )));
        }
        parse_work_calendar_weekdays(&calendar.working_weekdays_json)?;
        parse_holiday_dates(&calendar.holiday_dates_json)?;
    }
    for category in &payload.budget_categories {
        validate_created_updated_deleted(
            "budget_categories",
            &category.id,
            category.created_at,
            category.updated_at,
            category.deleted_at,
            max_timestamp,
        )?;
        if category.name.trim().is_empty() || category.amount_minor < 0 {
            return Err(AppError::InvalidInput(format!(
                "budget category name/amount is invalid: {}",
                category.id
            )));
        }
    }
    for allocation in &payload.budget_allocations {
        ensure_bundle_endpoint(
            "budget allocation category",
            &allocation.id,
            &allocation.category_id,
            if allocation.deleted_at.is_none() {
                &live_category_ids
            } else {
                &category_ids
            },
        )?;
        validate_created_updated_deleted(
            "budget_allocations",
            &allocation.id,
            allocation.created_at,
            allocation.updated_at,
            allocation.deleted_at,
            max_timestamp,
        )?;
        if allocation.donor_name.trim().is_empty() || allocation.amount_minor < 0 {
            return Err(AppError::InvalidInput(format!(
                "budget allocation donor/amount is invalid: {}",
                allocation.id
            )));
        }
    }
    for expense in &payload.budget_expense_entries {
        ensure_bundle_endpoint(
            "budget expense category",
            &expense.id,
            &expense.category_id,
            if expense.deleted_at.is_none() {
                &live_category_ids
            } else {
                &category_ids
            },
        )?;
        validate_created_updated_deleted(
            "budget_expense_entries",
            &expense.id,
            expense.created_at,
            expense.updated_at,
            expense.deleted_at,
            max_timestamp,
        )?;
        if expense.description.trim().is_empty() || expense.amount_minor < 0 {
            return Err(AppError::InvalidInput(format!(
                "budget expense description/amount is invalid: {}",
                expense.id
            )));
        }
        parse_iso_date(expense.spent_on.trim()).map_err(|_| {
            AppError::InvalidInput(format!("budget expense date is invalid: {}", expense.id))
        })?;
    }
    for dependency in &payload.task_dependencies {
        validate_import_record(
            &mut entity_versions,
            "task_dependencies",
            &dependency.id,
            dependency.version,
        )?;
        ensure_bundle_endpoint(
            "dependency predecessor",
            &dependency.id,
            &dependency.predecessor_id,
            if dependency.deleted_at.is_none() {
                &live_task_ids
            } else {
                &task_ids
            },
        )?;
        ensure_bundle_endpoint(
            "dependency successor",
            &dependency.id,
            &dependency.successor_id,
            if dependency.deleted_at.is_none() {
                &live_task_ids
            } else {
                &task_ids
            },
        )?;
        validate_import_timestamps(
            "task_dependencies",
            &dependency.id,
            max_timestamp,
            &[],
            dependency.deleted_at,
        )?;
        if dependency.predecessor_id == dependency.successor_id
            || !matches!(
                dependency.dependency_type.as_str(),
                "finish_to_start" | "start_to_start" | "finish_to_finish" | "start_to_finish"
            )
        {
            return Err(AppError::InvalidInput(format!(
                "task dependency type/endpoints are invalid: {}",
                dependency.id
            )));
        }
    }
    for milestone in &payload.milestones {
        validate_import_timestamps(
            "milestones",
            &milestone.id,
            max_timestamp,
            &[("created_at", milestone.created_at)],
            milestone.deleted_at,
        )?;
        validate_created_deleted(
            "milestones",
            &milestone.id,
            milestone.created_at,
            milestone.deleted_at,
        )?;
        if milestone.title.trim().is_empty() {
            return Err(AppError::InvalidInput(format!(
                "milestone title must not be blank: {}",
                milestone.id
            )));
        }
        if let Some(due_date) = milestone.due_date.as_deref() {
            parse_iso_date(due_date)?;
        }
    }
    for label in &payload.labels {
        if label
            .project_id
            .as_deref()
            .is_some_and(|scope| scope != project_id)
        {
            return Err(AppError::InvalidInput(format!(
                "label scope does not match bundle project: {}",
                label.id
            )));
        }
        validate_import_record(&mut entity_versions, "labels", &label.id, label.version)?;
        validate_created_updated_deleted(
            "labels",
            &label.id,
            label.created_at,
            label.updated_at,
            label.deleted_at,
            max_timestamp,
        )?;
        if label.name.trim().is_empty() || label.color.trim().is_empty() {
            return Err(AppError::InvalidInput(format!(
                "label name/color must not be blank: {}",
                label.id
            )));
        }
    }
    let mut task_label_keys = HashSet::new();
    for task_label in &payload.task_labels {
        if !task_label_keys.insert((task_label.task_id.as_str(), task_label.label_id.as_str())) {
            return Err(AppError::InvalidInput(format!(
                "bundle contains duplicate task-label key: {}:{}",
                task_label.task_id, task_label.label_id
            )));
        }
        ensure_bundle_endpoint(
            "task label task",
            &task_label.task_id,
            &task_label.task_id,
            if task_label.deleted_at.is_none() {
                &live_task_ids
            } else {
                &task_ids
            },
        )?;
        ensure_bundle_endpoint(
            "task label label",
            &task_label.task_id,
            &task_label.label_id,
            &label_ids,
        )?;
        validate_positive_import_version("task_labels", &task_label.task_id, task_label.version)?;
        validate_created_updated_deleted(
            "task_labels",
            &task_label.task_id,
            task_label.created_at,
            task_label.updated_at,
            task_label.deleted_at,
            max_timestamp,
        )?;
    }
    for entry in &payload.time_entries {
        validate_import_record(
            &mut entity_versions,
            "time_entries",
            &entry.id,
            entry.version,
        )?;
        ensure_bundle_endpoint(
            "time entry task",
            &entry.id,
            &entry.task_id,
            if entry.deleted_at.is_none() {
                &live_task_ids
            } else {
                &task_ids
            },
        )?;
        if let Some(member_id) = entry.member_id.as_deref() {
            ensure_bundle_endpoint("time entry member", &entry.id, member_id, &member_ids)?;
        }
        validate_import_timestamps(
            "time_entries",
            &entry.id,
            max_timestamp,
            &[("started_at", entry.started_at)],
            entry.deleted_at,
        )?;
        if entry.deleted_at.is_some_and(|deleted_at| {
            deleted_at < entry.started_at || entry.ended_at.is_some_and(|ended| deleted_at < ended)
        }) {
            return Err(AppError::InvalidInput(format!(
                "time entry deletion predates its activity: {}",
                entry.id
            )));
        }
        if let Some(ended_at) = entry.ended_at {
            validate_import_timestamps(
                "time_entries",
                &entry.id,
                max_timestamp,
                &[("ended_at", ended_at)],
                None,
            )?;
            if ended_at < entry.started_at {
                return Err(AppError::InvalidInput(format!(
                    "time entry ends before it starts: {}",
                    entry.id
                )));
            }
        }
        if entry.duration_ms.is_some_and(|duration| duration < 0) {
            return Err(AppError::InvalidInput(format!(
                "time entry duration must be nonnegative: {}",
                entry.id
            )));
        }
        validate_json_object_field("time_entries", &entry.id, "metadata", &entry.metadata)?;
    }

    let mut expected_attachment_paths = HashSet::new();
    for attachment in &payload.attachments {
        if let Some(task_id) = attachment.task_id.as_deref() {
            ensure_bundle_endpoint(
                "attachment task",
                &attachment.id,
                task_id,
                if attachment.deleted_at.is_none() {
                    &live_task_ids
                } else {
                    &task_ids
                },
            )?;
        }
        validate_created_updated_deleted(
            "attachments",
            &attachment.id,
            attachment.created_at,
            attachment.updated_at,
            attachment.deleted_at,
            max_timestamp,
        )?;
        ensure_valid_sha256_hex(&attachment.sha256)?;
        if attachment.byte_size < 0 {
            return Err(AppError::InvalidInput(format!(
                "attachment byte size must be nonnegative: {}",
                attachment.id
            )));
        }
        if attachment.file_name.trim().is_empty() {
            return Err(AppError::InvalidInput(format!(
                "attachment file name must not be blank: {}",
                attachment.id
            )));
        }
        if attachment.deleted_at.is_none() {
            let path = attachment_archive_path(&attachment.sha256);
            let bytes = bundle_files.get(&path).ok_or_else(|| {
                AppError::InvalidInput(format!(
                    "bundle is missing attachment inventory entry: {}",
                    attachment.id
                ))
            })?;
            if bytes.len() as i64 != attachment.byte_size || sha256_hex(bytes) != attachment.sha256
            {
                return Err(AppError::InvalidInput(format!(
                    "attachment inventory size or checksum mismatch: {}",
                    attachment.id
                )));
            }
            expected_attachment_paths.insert(path);
        }
    }
    let actual_attachment_paths = bundle_files
        .keys()
        .filter(|path| path.starts_with("attachments/"))
        .cloned()
        .collect::<HashSet<_>>();
    if actual_attachment_paths != expected_attachment_paths {
        return Err(AppError::InvalidInput(
            "bundle attachment inventory contains unreferenced or missing blobs".into(),
        ));
    }

    let mut change_ids = HashMap::<&str, &ChangeLogEntryRecord>::new();
    let mut history_versions = HashSet::new();
    let mut histories = HashMap::<String, Vec<&ChangeLogEntryRecord>>::new();
    for change in &payload.change_log {
        if change_ids.insert(change.id.as_str(), change).is_some() {
            return Err(AppError::InvalidInput(format!(
                "bundle contains duplicate change-log id: {}",
                change.id
            )));
        }
        validate_positive_import_version("change_log", &change.id, change.version)?;
        validate_import_timestamps(
            "change_log",
            &change.id,
            max_timestamp,
            &[("timestamp", change.timestamp)],
            None,
        )?;
        let key = history_key(&change.entity_type, &change.entity_id);
        let record_version = entity_versions.get(&key).ok_or_else(|| {
            AppError::InvalidInput(format!(
                "change-log entry references an entity outside the bundle: {}:{}",
                change.entity_type, change.entity_id
            ))
        })?;
        if change.version > *record_version {
            return Err(AppError::InvalidInput(format!(
                "change-log version exceeds bundled record version: {}",
                change.id
            )));
        }
        if !matches!(change.operation.as_str(), "insert" | "update" | "delete") {
            return Err(AppError::InvalidInput(format!(
                "unsupported change-log operation: {}",
                change.operation
            )));
        }
        if let Some(field_changes) = change.field_changes.as_deref() {
            serde_json::from_str::<serde_json::Value>(field_changes).map_err(|_| {
                AppError::InvalidInput(format!(
                    "change-log field_changes is malformed JSON: {}",
                    change.id
                ))
            })?;
        }
        if !history_versions.insert((key.clone(), change.version)) {
            return Err(AppError::InvalidInput(format!(
                "bundle contains duplicate history version for {key}: {}",
                change.version
            )));
        }
        histories.entry(key).or_default().push(change);
    }

    for (key, record_version) in &entity_versions {
        let Some(history) = histories.get_mut(key) else {
            continue;
        };
        history.sort_by_key(|entry| (entry.version, entry.timestamp));
        let terminal = history.last().expect("nonempty history");
        if terminal.version != *record_version {
            return Err(AppError::InvalidInput(format!(
                "terminal history version does not match bundled record for {key}"
            )));
        }
        let record_deleted = bundled_entity_is_deleted(payload, key)?;
        if (terminal.operation == "delete") != record_deleted {
            return Err(AppError::InvalidInput(format!(
                "terminal history operation does not match bundled deletion state for {key}"
            )));
        }
    }

    let _ = (
        calendar_ids,
        profile_ids,
        allocation_ids,
        expense_ids,
        dependency_ids,
        milestone_ids,
        time_entry_ids,
        attachment_ids,
    );
    Ok(())
}

fn collect_unique_bundle_ids<'a>(
    entity: &str,
    ids: impl Iterator<Item = &'a str>,
) -> Result<HashSet<String>, AppError> {
    let mut unique = HashSet::new();
    for id in ids {
        if id.trim().is_empty() || !unique.insert(id.to_string()) {
            return Err(AppError::InvalidInput(format!(
                "bundle contains an empty or duplicate {entity} id: {id}"
            )));
        }
    }
    Ok(unique)
}

fn ensure_bundle_project(
    entity: &str,
    id: &str,
    actual_project_id: &str,
    expected_project_id: &str,
) -> Result<(), AppError> {
    if actual_project_id != expected_project_id {
        return Err(AppError::InvalidInput(format!(
            "{entity} record belongs to a different project: {id}"
        )));
    }
    Ok(())
}

fn ensure_bundle_endpoint(
    relationship: &str,
    owner_id: &str,
    endpoint_id: &str,
    available_ids: &HashSet<String>,
) -> Result<(), AppError> {
    if !available_ids.contains(endpoint_id) {
        return Err(AppError::InvalidInput(format!(
            "{relationship} endpoint is missing from the bundle for {owner_id}: {endpoint_id}"
        )));
    }
    Ok(())
}

fn validate_positive_import_version(entity: &str, id: &str, version: i64) -> Result<(), AppError> {
    if version <= 0 || version == i64::MAX {
        return Err(AppError::InvalidInput(format!(
            "{entity} version must be positive and safely incrementable: {id}"
        )));
    }
    Ok(())
}

fn validate_import_record(
    versions: &mut HashMap<String, i64>,
    entity: &str,
    id: &str,
    version: i64,
) -> Result<(), AppError> {
    validate_positive_import_version(entity, id, version)?;
    versions.insert(history_key(entity, id), version);
    Ok(())
}

fn validate_import_timestamps(
    entity: &str,
    id: &str,
    max_timestamp: i64,
    timestamps: &[(&str, i64)],
    deleted_at: Option<i64>,
) -> Result<(), AppError> {
    for (field, value) in timestamps
        .iter()
        .copied()
        .chain(deleted_at.map(|value| ("deleted_at", value)))
    {
        if !(MIN_IMPORT_TIMESTAMP_MS..=max_timestamp).contains(&value) {
            return Err(AppError::InvalidInput(format!(
                "{entity}.{field} is outside plausible import bounds for {id}"
            )));
        }
    }
    Ok(())
}

fn validate_created_updated_deleted(
    entity: &str,
    id: &str,
    created_at: i64,
    updated_at: i64,
    deleted_at: Option<i64>,
    max_timestamp: i64,
) -> Result<(), AppError> {
    validate_import_timestamps(
        entity,
        id,
        max_timestamp,
        &[("created_at", created_at), ("updated_at", updated_at)],
        deleted_at,
    )?;
    if updated_at < created_at {
        return Err(AppError::InvalidInput(format!(
            "{entity} updated_at predates created_at: {id}"
        )));
    }
    if deleted_at.is_some_and(|deleted_at| deleted_at < created_at || deleted_at < updated_at) {
        return Err(AppError::InvalidInput(format!(
            "{entity} deleted_at predates creation/update: {id}"
        )));
    }
    Ok(())
}

fn validate_created_deleted(
    entity: &str,
    id: &str,
    created_at: i64,
    deleted_at: Option<i64>,
) -> Result<(), AppError> {
    if deleted_at.is_some_and(|deleted_at| deleted_at < created_at) {
        return Err(AppError::InvalidInput(format!(
            "{entity} deleted_at predates creation: {id}"
        )));
    }
    Ok(())
}

fn validate_json_object_field(
    entity: &str,
    id: &str,
    field: &str,
    raw: &str,
) -> Result<(), AppError> {
    let value = serde_json::from_str::<serde_json::Value>(raw).map_err(|_| {
        AppError::InvalidInput(format!("{entity}.{field} is malformed JSON for {id}"))
    })?;
    if !value.is_object() {
        return Err(AppError::InvalidInput(format!(
            "{entity}.{field} must be a JSON object for {id}"
        )));
    }
    Ok(())
}

fn validate_target_bundle_collisions(
    connection: &Connection,
    payload: &ProjectBundlePayload,
) -> Result<(), AppError> {
    let project_id = payload.project.id.as_str();
    macro_rules! direct_project_collisions {
        ($table:literal, $entity:literal, $records:expr) => {
            for record in $records {
                let sql = concat!("SELECT project_id FROM ", $table, " WHERE id = ?1");
                let existing_project = connection
                    .query_row(sql, [record.id.as_str()], |row| row.get::<_, String>(0))
                    .optional()?;
                if existing_project
                    .as_deref()
                    .is_some_and(|owner| owner != project_id)
                {
                    return Err(AppError::InvalidInput(format!(
                        "incoming {} id collides with a target record owned by another project: {}",
                        $entity, record.id
                    )));
                }
            }
        };
    }
    direct_project_collisions!("tasks", "task", &payload.tasks);
    direct_project_collisions!(
        "recurring_task_rules",
        "recurring task rule",
        &payload.recurring_task_rules
    );
    direct_project_collisions!(
        "project_work_calendars",
        "work calendar",
        &payload.project_work_calendars
    );
    direct_project_collisions!(
        "project_capacity_profiles",
        "capacity profile",
        &payload.project_capacity_profiles
    );
    direct_project_collisions!(
        "budget_categories",
        "budget category",
        &payload.budget_categories
    );
    direct_project_collisions!(
        "budget_allocations",
        "budget allocation",
        &payload.budget_allocations
    );
    direct_project_collisions!(
        "budget_expense_entries",
        "budget expense",
        &payload.budget_expense_entries
    );
    direct_project_collisions!("milestones", "milestone", &payload.milestones);
    direct_project_collisions!("attachments", "attachment", &payload.attachments);

    for dependency in &payload.task_dependencies {
        let existing_project = connection
            .query_row(
                "SELECT t.project_id
                 FROM task_dependencies d
                 INNER JOIN tasks t ON t.id = d.predecessor_id
                 WHERE d.id = ?1",
                [dependency.id.as_str()],
                |row| row.get::<_, String>(0),
            )
            .optional()?;
        if existing_project
            .as_deref()
            .is_some_and(|owner| owner != project_id)
        {
            return Err(AppError::InvalidInput(format!(
                "incoming dependency id collides with another project: {}",
                dependency.id
            )));
        }
    }
    for entry in &payload.time_entries {
        let existing_project = connection
            .query_row(
                "SELECT t.project_id
                 FROM time_entries te
                 INNER JOIN tasks t ON t.id = te.task_id
                 WHERE te.id = ?1",
                [entry.id.as_str()],
                |row| row.get::<_, String>(0),
            )
            .optional()?;
        if existing_project
            .as_deref()
            .is_some_and(|owner| owner != project_id)
        {
            return Err(AppError::InvalidInput(format!(
                "incoming time entry id collides with another project: {}",
                entry.id
            )));
        }
    }
    for label in &payload.labels {
        let existing_scope = connection
            .query_row(
                "SELECT project_id FROM labels WHERE id = ?1",
                [label.id.as_str()],
                |row| row.get::<_, Option<String>>(0),
            )
            .optional()?;
        if let Some(scope) = existing_scope {
            if scope != label.project_id {
                return Err(AppError::InvalidInput(format!(
                    "incoming label id collides with a different target scope: {}",
                    label.id
                )));
            }
        }
    }
    for change in &payload.change_log {
        let existing = connection
            .query_row(
                "SELECT id, entity_type, entity_id, operation, field_changes, device_id, actor_id,
                        timestamp, version
                 FROM change_log WHERE id = ?1",
                [change.id.as_str()],
                map_change_log_record,
            )
            .optional()?;
        if existing
            .as_ref()
            .is_some_and(|existing| !change_log_records_match(existing, change))
        {
            return Err(AppError::InvalidInput(format!(
                "incoming change-log id collides with a different immutable target record: {}",
                change.id
            )));
        }
    }
    Ok(())
}

fn change_log_records_match(left: &ChangeLogEntryRecord, right: &ChangeLogEntryRecord) -> bool {
    left.id == right.id
        && left.entity_type == right.entity_type
        && left.entity_id == right.entity_id
        && left.operation == right.operation
        && left.field_changes == right.field_changes
        && left.device_id == right.device_id
        && left.actor_id == right.actor_id
        && left.timestamp == right.timestamp
        && left.version == right.version
}

fn bundled_entity_is_deleted(payload: &ProjectBundlePayload, key: &str) -> Result<bool, AppError> {
    let (entity_type, entity_id) = key
        .split_once(':')
        .ok_or_else(|| AppError::InvalidInput(format!("invalid bundled history key: {key}")))?;
    macro_rules! deleted_from {
        ($records:expr) => {
            $records
                .iter()
                .find(|record| record.id == entity_id)
                .map(|record| record.deleted_at.is_some())
        };
    }
    let deleted = match entity_type {
        "projects" => {
            (payload.project.id == entity_id).then(|| payload.project.deleted_at.is_some())
        }
        "team_members" => deleted_from!(payload.team_members),
        "recurring_task_rules" => deleted_from!(payload.recurring_task_rules),
        "tasks" => deleted_from!(payload.tasks),
        "project_work_calendars" => deleted_from!(payload.project_work_calendars),
        "project_capacity_profiles" => deleted_from!(payload.project_capacity_profiles),
        "budget_categories" => deleted_from!(payload.budget_categories),
        "budget_allocations" => deleted_from!(payload.budget_allocations),
        "budget_expense_entries" => deleted_from!(payload.budget_expense_entries),
        "task_dependencies" => deleted_from!(payload.task_dependencies),
        "milestones" => deleted_from!(payload.milestones),
        "labels" => deleted_from!(payload.labels),
        "time_entries" => deleted_from!(payload.time_entries),
        "attachments" => deleted_from!(payload.attachments),
        _ => None,
    };
    deleted.ok_or_else(|| {
        AppError::InvalidInput(format!(
            "history references unsupported bundled entity: {key}"
        ))
    })
}

fn read_validated_bundle_manifest<R: Read + std::io::Seek>(
    archive: &mut ZipArchive<R>,
) -> Result<ExportManifest, AppError> {
    let archive_paths = archive_paths(archive)?;

    let manifest_bytes =
        read_zip_entry_limited(archive, "manifest.json", None, MAX_BUNDLE_MANIFEST_BYTES)?;
    let manifest: ExportManifest = serde_json::from_slice(&manifest_bytes)
        .map_err(|error| AppError::InvalidInput(error.to_string()))?;
    validate_bundle_manifest(&manifest)?;

    let expected_paths = std::iter::once("manifest.json".to_string())
        .chain(manifest.files.iter().map(|entry| entry.path.clone()))
        .collect::<HashSet<_>>();
    validate_archive_inventory(&archive_paths, &expected_paths)?;

    Ok(manifest)
}

fn sha256_hex(bytes: &[u8]) -> String {
    let mut hasher = Sha256::new();
    hasher.update(bytes);
    let digest = hasher.finalize();
    digest.iter().map(|byte| format!("{byte:02x}")).collect()
}

fn attachment_storage_root(workspace_path: &Path) -> PathBuf {
    PathBuf::from(format!("{}.attachments", workspace_path.display()))
}

fn attachment_blob_path(root: &Path, sha256: &str) -> PathBuf {
    let prefix = sha256.get(0..2).unwrap_or("xx");
    root.join("blobs").join(prefix).join(sha256)
}

fn attachment_archive_path(sha256: &str) -> String {
    format!("attachments/{sha256}")
}

struct AttachmentBlobPublicationEntry {
    final_path: PathBuf,
    staged_path: PathBuf,
    backup_path: Option<PathBuf>,
    finalized: bool,
}

#[derive(Default)]
struct AttachmentBlobPublication {
    entries: Vec<AttachmentBlobPublicationEntry>,
    committed: bool,
}

impl AttachmentBlobPublication {
    fn stage(&mut self, workspace_path: &Path, sha256: &str, bytes: &[u8]) -> Result<(), AppError> {
        self.stage_with_writer(workspace_path, sha256, bytes, |path, bytes| {
            fs::write(path, bytes)
        })
    }

    fn stage_with_writer<F>(
        &mut self,
        workspace_path: &Path,
        sha256: &str,
        bytes: &[u8],
        write_staged: F,
    ) -> Result<(), AppError>
    where
        F: FnOnce(&Path, &[u8]) -> std::io::Result<()>,
    {
        if sha256_hex(bytes) != sha256 {
            return Err(AppError::InvalidInput(format!(
                "attachment checksum mismatch while staging: {sha256}"
            )));
        }
        let final_path = attachment_blob_path(&attachment_storage_root(workspace_path), sha256);
        if let Some(parent) = final_path.parent() {
            fs::create_dir_all(parent)?;
        }
        let staged_path = final_path.with_extension(format!("import-{}.stage", Uuid::new_v4()));
        self.entries.push(AttachmentBlobPublicationEntry {
            final_path,
            staged_path: staged_path.clone(),
            backup_path: None,
            finalized: false,
        });
        if let Err(error) = write_staged(&staged_path, bytes) {
            let _ = fs::remove_file(&staged_path);
            self.entries.pop();
            return Err(error.into());
        }
        Ok(())
    }

    fn finalize(&mut self) -> Result<(), AppError> {
        for entry in &mut self.entries {
            if entry.final_path.exists() {
                let backup_path = entry
                    .final_path
                    .with_extension(format!("import-{}.backup", Uuid::new_v4()));
                fs::rename(&entry.final_path, &backup_path)?;
                entry.backup_path = Some(backup_path);
            }
            if let Err(error) = fs::rename(&entry.staged_path, &entry.final_path) {
                if let Some(backup_path) = entry.backup_path.take() {
                    let _ = fs::rename(backup_path, &entry.final_path);
                }
                return Err(error.into());
            }
            entry.finalized = true;
        }
        Ok(())
    }

    fn commit(&mut self) {
        self.committed = true;
        for entry in &mut self.entries {
            if let Some(backup_path) = entry.backup_path.take() {
                let _ = fs::remove_file(backup_path);
            }
        }
    }

    fn rollback(&mut self) {
        for entry in self.entries.iter_mut().rev() {
            if entry.finalized {
                let _ = fs::remove_file(&entry.final_path);
                if let Some(backup_path) = entry.backup_path.take() {
                    let _ = fs::rename(backup_path, &entry.final_path);
                }
            } else {
                let _ = fs::remove_file(&entry.staged_path);
                if let Some(backup_path) = entry.backup_path.take() {
                    let _ = fs::rename(backup_path, &entry.final_path);
                }
            }
        }
    }
}

impl Drop for AttachmentBlobPublication {
    fn drop(&mut self) {
        if !self.committed {
            self.rollback();
        }
    }
}

fn paths_refer_to_same_location(left: &Path, right: &Path) -> Result<bool, AppError> {
    if left == right {
        return Ok(true);
    }

    if let (Ok(left_metadata), Ok(right_metadata)) = (fs::metadata(left), fs::metadata(right)) {
        #[cfg(unix)]
        {
            use std::os::unix::fs::MetadataExt;

            if left_metadata.dev() == right_metadata.dev()
                && left_metadata.ino() == right_metadata.ino()
            {
                return Ok(true);
            }
        }
    }

    Ok(normalize_macos_var_alias(normalize_path_for_compare(left)?)
        == normalize_macos_var_alias(normalize_path_for_compare(right)?))
}

fn normalize_path_for_compare(path: &Path) -> Result<PathBuf, AppError> {
    if let Ok(canonical) = fs::canonicalize(path) {
        return Ok(canonical);
    }

    let absolute = if path.is_absolute() {
        path.to_path_buf()
    } else {
        std::env::current_dir()?.join(path)
    };

    if let (Some(parent), Some(file_name)) = (absolute.parent(), absolute.file_name()) {
        if let Ok(canonical_parent) = fs::canonicalize(parent) {
            return Ok(canonical_parent.join(file_name));
        }
    }

    Ok(absolute)
}

fn normalize_macos_var_alias(path: PathBuf) -> PathBuf {
    if let Ok(suffix) = path.strip_prefix("/private/var") {
        return PathBuf::from("/var").join(suffix);
    }

    path
}

fn write_attachment_blob(
    workspace_path: &Path,
    sha256: &str,
    bytes: &[u8],
) -> Result<(), AppError> {
    let path = attachment_blob_path(&attachment_storage_root(workspace_path), sha256);
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)?;
    }
    if path.exists() {
        let existing = fs::read(&path)?;
        if sha256_hex(&existing) == sha256 {
            return Ok(());
        }
    }
    fs::write(path, bytes)?;
    Ok(())
}

const MAX_TEXT_ATTACHMENT_PREVIEW_BYTES: usize = 128 * 1024;
const MAX_BINARY_ATTACHMENT_PREVIEW_BYTES: usize = 5 * 1024 * 1024;

const TEXT_LIKE_ATTACHMENT_SUFFIXES: &[&str] = &[
    ".txt",
    ".text",
    ".md",
    ".markdown",
    ".csv",
    ".tsv",
    ".json",
    ".jsonl",
    ".ndjson",
    ".yaml",
    ".yml",
    ".toml",
    ".xml",
    ".log",
    ".ini",
    ".cfg",
    ".conf",
    ".env",
    ".properties",
    ".html",
    ".htm",
    ".css",
    ".js",
    ".mjs",
    ".cjs",
    ".jsx",
    ".ts",
    ".tsx",
    ".sql",
    ".sh",
    ".svg",
];
const TEXT_LIKE_ATTACHMENT_MEDIA_TYPES: &[&str] = &[
    "application/json",
    "application/ld+json",
    "application/x-ndjson",
    "application/xml",
    "application/yaml",
    "application/x-yaml",
    "application/toml",
    "application/javascript",
    "application/typescript",
    "application/x-sh",
];
const OFFICE_ATTACHMENT_SUFFIXES: &[&str] = &[
    ".doc", ".docx", ".xls", ".xlsx", ".ppt", ".pptx", ".odt", ".ods", ".odp", ".rtf",
];
const OFFICE_ATTACHMENT_MEDIA_TYPES: &[&str] = &[
    "application/msword",
    "application/vnd.ms-excel",
    "application/vnd.ms-powerpoint",
    "application/rtf",
];
const OFFICE_ATTACHMENT_MEDIA_PREFIXES: &[&str] = &[
    "application/vnd.openxmlformats-officedocument.",
    "application/vnd.oasis.opendocument.",
];
const ARCHIVE_ATTACHMENT_SUFFIXES: &[&str] =
    &[".zip", ".tar", ".tgz", ".gz", ".bz2", ".xz", ".7z", ".rar"];
const ARCHIVE_ATTACHMENT_MEDIA_TYPES: &[&str] = &[
    "application/zip",
    "application/x-zip-compressed",
    "application/x-tar",
    "application/gzip",
    "application/x-gzip",
    "application/x-bzip2",
    "application/x-xz",
    "application/x-7z-compressed",
    "application/vnd.rar",
    "application/x-rar-compressed",
];
const MEDIA_ATTACHMENT_SUFFIXES: &[&str] = &[
    ".mp3", ".wav", ".ogg", ".m4a", ".aac", ".flac", ".mp4", ".m4v", ".mov", ".avi", ".mkv",
    ".webm",
];

enum AttachmentPreviewKind {
    Image,
    Pdf,
    Text,
    Unsupported(&'static str),
}

fn lower_media_type_matches(lower_media_type: Option<&str>, values: &[&str]) -> bool {
    lower_media_type.is_some_and(|value| values.iter().any(|candidate| value == *candidate))
}

fn lower_media_type_has_prefix(lower_media_type: Option<&str>, prefixes: &[&str]) -> bool {
    lower_media_type.is_some_and(|value| prefixes.iter().any(|prefix| value.starts_with(prefix)))
}

fn lower_file_name_has_suffix(lower_file_name: &str, suffixes: &[&str]) -> bool {
    suffixes
        .iter()
        .any(|suffix| lower_file_name.ends_with(suffix))
}

fn classify_attachment_preview(file_name: &str, media_type: Option<&str>) -> AttachmentPreviewKind {
    let lower_media_type = media_type.map(|value| value.to_ascii_lowercase());
    let lower_file_name = file_name.to_ascii_lowercase();

    if lower_media_type.as_deref().is_some_and(|value| {
        matches!(
            value,
            "image/png" | "image/jpeg" | "image/gif" | "image/webp" | "image/bmp" | "image/avif"
        )
    }) {
        return AttachmentPreviewKind::Image;
    }
    if lower_media_type
        .as_deref()
        .is_some_and(|value| value.starts_with("image/"))
    {
        return AttachmentPreviewKind::Unsupported("active_content");
    }
    if lower_media_type.as_deref() == Some("application/pdf") {
        return AttachmentPreviewKind::Pdf;
    }
    if lower_file_name.ends_with(".pdf") {
        return if lower_media_type.is_none() {
            AttachmentPreviewKind::Pdf
        } else {
            AttachmentPreviewKind::Unsupported("media_type_mismatch")
        };
    }
    if lower_media_type.as_deref().is_some_and(|value| {
        value.starts_with("text/") || value.ends_with("+json") || value.ends_with("+xml")
    }) || lower_media_type_matches(
        lower_media_type.as_deref(),
        TEXT_LIKE_ATTACHMENT_MEDIA_TYPES,
    ) || lower_file_name_has_suffix(&lower_file_name, TEXT_LIKE_ATTACHMENT_SUFFIXES)
    {
        return AttachmentPreviewKind::Text;
    }
    if lower_media_type_matches(lower_media_type.as_deref(), OFFICE_ATTACHMENT_MEDIA_TYPES)
        || lower_media_type_has_prefix(
            lower_media_type.as_deref(),
            OFFICE_ATTACHMENT_MEDIA_PREFIXES,
        )
        || lower_file_name_has_suffix(&lower_file_name, OFFICE_ATTACHMENT_SUFFIXES)
    {
        return AttachmentPreviewKind::Unsupported("office_document");
    }
    if lower_media_type_matches(lower_media_type.as_deref(), ARCHIVE_ATTACHMENT_MEDIA_TYPES)
        || lower_file_name_has_suffix(&lower_file_name, ARCHIVE_ATTACHMENT_SUFFIXES)
    {
        return AttachmentPreviewKind::Unsupported("archive_file");
    }
    if lower_media_type
        .as_deref()
        .is_some_and(|value| value.starts_with("audio/") || value.starts_with("video/"))
        || lower_file_name_has_suffix(&lower_file_name, MEDIA_ATTACHMENT_SUFFIXES)
    {
        return AttachmentPreviewKind::Unsupported("media_file");
    }

    AttachmentPreviewKind::Unsupported("unsupported_type")
}

fn unavailable_attachment_preview(
    display_name: &str,
    media_type: Option<&str>,
    byte_size: i64,
    reason: &str,
) -> AttachmentPreview {
    AttachmentPreview {
        display_name: display_name.into(),
        media_type: media_type.map(str::to_owned),
        byte_size,
        kind: "unsupported".into(),
        reason: Some(reason.into()),
        data_url: None,
        text_content: None,
        truncated: false,
    }
}

fn read_preview_prefix<R: Read>(reader: &mut R, byte_limit: usize) -> Result<Vec<u8>, AppError> {
    let mut bytes = Vec::new();
    reader.take(byte_limit as u64).read_to_end(&mut bytes)?;
    Ok(bytes)
}

fn read_file_prefix(path: &Path, byte_limit: usize) -> Result<Vec<u8>, AppError> {
    let mut file = fs::File::open(path)?;
    read_preview_prefix(&mut file, byte_limit)
}

fn ensure_valid_sha256_hex(sha256: &str) -> Result<(), AppError> {
    if sha256.len() != 64 || !sha256.bytes().all(|byte| byte.is_ascii_hexdigit()) {
        return Err(AppError::InvalidInput(format!(
            "invalid attachment checksum: {sha256}"
        )));
    }

    Ok(())
}

fn build_attachment_preview(
    display_name: &str,
    media_type: Option<&str>,
    byte_size: i64,
    bytes: &[u8],
) -> AttachmentPreview {
    match classify_attachment_preview(display_name, media_type) {
        AttachmentPreviewKind::Image => {
            if bytes.len() > MAX_BINARY_ATTACHMENT_PREVIEW_BYTES {
                return AttachmentPreview {
                    display_name: display_name.into(),
                    media_type: media_type.map(str::to_owned),
                    byte_size,
                    kind: "unsupported".into(),
                    reason: Some("too_large".into()),
                    data_url: None,
                    text_content: None,
                    truncated: false,
                };
            }

            AttachmentPreview {
                display_name: display_name.into(),
                media_type: media_type.map(str::to_owned),
                byte_size,
                kind: "image".into(),
                reason: None,
                data_url: Some(format!(
                    "data:{};base64,{}",
                    media_type.unwrap_or("application/octet-stream"),
                    BASE64_STANDARD.encode(bytes)
                )),
                text_content: None,
                truncated: false,
            }
        }
        AttachmentPreviewKind::Pdf => {
            if bytes.len() > MAX_BINARY_ATTACHMENT_PREVIEW_BYTES {
                return AttachmentPreview {
                    display_name: display_name.into(),
                    media_type: media_type.map(str::to_owned),
                    byte_size,
                    kind: "unsupported".into(),
                    reason: Some("too_large".into()),
                    data_url: None,
                    text_content: None,
                    truncated: false,
                };
            }

            AttachmentPreview {
                display_name: display_name.into(),
                media_type: Some("application/pdf".into()),
                byte_size,
                kind: "pdf".into(),
                reason: None,
                data_url: Some(format!(
                    "data:application/pdf;base64,{}",
                    BASE64_STANDARD.encode(bytes)
                )),
                text_content: None,
                truncated: false,
            }
        }
        AttachmentPreviewKind::Text => {
            let truncated = bytes.len() > MAX_TEXT_ATTACHMENT_PREVIEW_BYTES;
            let preview_bytes = if truncated {
                &bytes[..MAX_TEXT_ATTACHMENT_PREVIEW_BYTES]
            } else {
                bytes
            };
            let is_valid_utf8 = std::str::from_utf8(preview_bytes).is_ok();
            let text_content = String::from_utf8_lossy(preview_bytes).into_owned();
            let reason = if is_valid_utf8 {
                None
            } else {
                Some("binary_text".into())
            };

            AttachmentPreview {
                display_name: display_name.into(),
                media_type: media_type.map(str::to_owned),
                byte_size,
                kind: "text".into(),
                reason,
                data_url: None,
                text_content: Some(text_content),
                truncated,
            }
        }
        AttachmentPreviewKind::Unsupported(reason) => AttachmentPreview {
            display_name: display_name.into(),
            media_type: media_type.map(str::to_owned),
            byte_size,
            kind: "unsupported".into(),
            reason: Some(reason.into()),
            data_url: None,
            text_content: None,
            truncated: false,
        },
    }
}

pub(crate) fn read_bundle_attachment_bytes(
    input_path: &Path,
    sha256: &str,
) -> Result<Vec<u8>, AppError> {
    ensure_valid_sha256_hex(sha256)?;
    let mut archive = open_bundle_archive(input_path)?;
    let manifest = read_validated_bundle_manifest(&mut archive)?;

    let archive_path = attachment_archive_path(sha256);
    let manifest_entry = manifest
        .files
        .iter()
        .find(|entry| entry.path == archive_path)
        .ok_or_else(|| {
            AppError::InvalidInput(format!(
                "bundle manifest is missing attachment payload for {sha256}"
            ))
        })?;
    ensure_valid_sha256_hex(&manifest_entry.sha256)?;
    let bytes = read_zip_entry_limited(
        &mut archive,
        &archive_path,
        Some(manifest_entry.bytes),
        MAX_BUNDLE_ENTRY_BYTES,
    )?;
    let actual_sha256 = sha256_hex(&bytes);
    if manifest_entry.sha256 != actual_sha256 || actual_sha256 != sha256 {
        return Err(AppError::InvalidInput(format!(
            "attachment checksum mismatch for {sha256}"
        )));
    }

    Ok(bytes)
}

fn read_bundle_attachment_prefix(
    input_path: &Path,
    sha256: &str,
    byte_limit: usize,
) -> Result<Vec<u8>, AppError> {
    ensure_valid_sha256_hex(sha256)?;
    let mut archive = open_bundle_archive(input_path)?;
    let manifest = read_validated_bundle_manifest(&mut archive)?;

    let archive_path = attachment_archive_path(sha256);
    let manifest_entry = manifest
        .files
        .iter()
        .find(|entry| entry.path == archive_path)
        .ok_or_else(|| {
            AppError::InvalidInput(format!(
                "bundle manifest is missing attachment payload for {sha256}"
            ))
        })?;
    ensure_valid_sha256_hex(&manifest_entry.sha256)?;
    if manifest_entry.sha256 != sha256 {
        return Err(AppError::InvalidInput(format!(
            "attachment checksum mismatch for {sha256}"
        )));
    }
    read_zip_entry_prefix_limited(
        &mut archive,
        &archive_path,
        manifest_entry.bytes,
        byte_limit,
    )
}

fn sanitize_attachment_file_name(file_name: &str) -> String {
    let sanitized = file_name
        .chars()
        .map(|character| {
            if character.is_ascii_alphanumeric() || matches!(character, '.' | '-' | '_') {
                character
            } else {
                '_'
            }
        })
        .collect::<String>();

    if sanitized.is_empty() {
        "attachment-preview".into()
    } else {
        sanitized
    }
}

pub(crate) fn materialize_bundle_attachment(
    input_path: &Path,
    attachment: &AttachmentConflictPreview,
) -> Result<PathBuf, AppError> {
    ensure_valid_sha256_hex(&attachment.sha256)?;
    let bytes = read_bundle_attachment_bytes(input_path, &attachment.sha256)?;
    let preview_root = std::env::temp_dir().join("900project-import-preview");
    fs::create_dir_all(&preview_root)?;
    let file_name = sanitize_attachment_file_name(&attachment.file_name);
    let preview_path = preview_root.join(format!("{}-{}", attachment.sha256, file_name));

    if preview_path.exists() {
        let existing = fs::read(&preview_path)?;
        if sha256_hex(&existing) == attachment.sha256 {
            return Ok(preview_path);
        }
    }

    fs::write(&preview_path, bytes)?;
    Ok(preview_path)
}

pub(crate) fn build_bundle_attachment_preview(
    input_path: &Path,
    attachment: &AttachmentConflictPreview,
) -> Result<AttachmentPreview, AppError> {
    ensure_valid_sha256_hex(&attachment.sha256)?;
    let media_type = attachment.media_type.as_deref();
    match classify_attachment_preview(&attachment.file_name, media_type) {
        AttachmentPreviewKind::Image | AttachmentPreviewKind::Pdf
            if attachment.byte_size > MAX_BINARY_ATTACHMENT_PREVIEW_BYTES as i64 =>
        {
            Ok(unavailable_attachment_preview(
                &attachment.file_name,
                media_type,
                attachment.byte_size,
                "too_large",
            ))
        }
        AttachmentPreviewKind::Unsupported(reason) => Ok(unavailable_attachment_preview(
            &attachment.file_name,
            media_type,
            attachment.byte_size,
            reason,
        )),
        AttachmentPreviewKind::Text
            if attachment.byte_size > MAX_TEXT_ATTACHMENT_PREVIEW_BYTES as i64 =>
        {
            let bytes = read_bundle_attachment_prefix(
                input_path,
                &attachment.sha256,
                MAX_TEXT_ATTACHMENT_PREVIEW_BYTES + 1,
            )?;
            Ok(build_attachment_preview(
                &attachment.file_name,
                media_type,
                attachment.byte_size,
                &bytes,
            ))
        }
        AttachmentPreviewKind::Text | AttachmentPreviewKind::Image | AttachmentPreviewKind::Pdf => {
            let bytes = read_bundle_attachment_bytes(input_path, &attachment.sha256)?;
            Ok(build_attachment_preview(
                &attachment.file_name,
                media_type,
                attachment.byte_size,
                &bytes,
            ))
        }
    }
}

pub(crate) fn open_path_with_default_app(path: &Path) -> Result<(), AppError> {
    let mut command = if cfg!(target_os = "macos") {
        let mut command = Command::new("open");
        command.arg(path);
        command
    } else if cfg!(target_os = "windows") {
        let mut command = Command::new("explorer");
        command.arg(path);
        command
    } else {
        let mut command = Command::new("xdg-open");
        command.arg(path);
        command
    };

    run_external_command(&mut command, "open attachment")
}

pub(crate) fn reveal_path_in_file_manager(path: &Path) -> Result<(), AppError> {
    let mut command = if cfg!(target_os = "macos") {
        let mut command = Command::new("open");
        command.arg("-R").arg(path);
        command
    } else if cfg!(target_os = "windows") {
        let mut command = Command::new("explorer");
        command.arg(format!("/select,{}", path.display()));
        command
    } else {
        let parent = path.parent().ok_or_else(|| {
            AppError::State(format!(
                "cannot open containing folder for attachment path: {}",
                path.display()
            ))
        })?;
        let mut command = Command::new("xdg-open");
        command.arg(parent);
        command
    };

    run_external_command(&mut command, "show attachment in folder")
}

fn run_external_command(command: &mut Command, action: &str) -> Result<(), AppError> {
    let status = command.status()?;
    if status.success() {
        return Ok(());
    }

    Err(AppError::State(format!(
        "failed to {action}: process exited with status {status}"
    )))
}

fn remove_empty_dir_if_exists(path: &Path) -> Result<(), AppError> {
    match fs::remove_dir(path) {
        Ok(()) => Ok(()),
        Err(error)
            if matches!(
                error.kind(),
                ErrorKind::NotFound | ErrorKind::DirectoryNotEmpty
            ) =>
        {
            Ok(())
        }
        Err(error) => Err(error.into()),
    }
}

fn infer_media_type(path: &Path) -> Option<String> {
    let extension = path.extension()?.to_string_lossy().to_ascii_lowercase();
    let media_type = match extension.as_str() {
        "pdf" => "application/pdf",
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "gif" => "image/gif",
        "svg" => "image/svg+xml",
        "txt" => "text/plain",
        "md" | "markdown" => "text/markdown",
        "csv" => "text/csv",
        "tsv" => "text/tab-separated-values",
        "json" => "application/json",
        "jsonl" | "ndjson" => "application/x-ndjson",
        "yaml" | "yml" => "application/yaml",
        "toml" => "application/toml",
        "xml" => "application/xml",
        "log" | "ini" | "cfg" | "conf" | "env" | "properties" => "text/plain",
        "html" | "htm" => "text/html",
        "css" => "text/css",
        "js" | "mjs" | "cjs" => "application/javascript",
        "ts" => "application/typescript",
        "jsx" | "tsx" => "text/plain",
        "sql" => "text/plain",
        "sh" => "application/x-sh",
        "doc" => "application/msword",
        "docx" => "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "xls" => "application/vnd.ms-excel",
        "xlsx" => "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "ppt" => "application/vnd.ms-powerpoint",
        "pptx" => "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        "odt" => "application/vnd.oasis.opendocument.text",
        "ods" => "application/vnd.oasis.opendocument.spreadsheet",
        "odp" => "application/vnd.oasis.opendocument.presentation",
        "rtf" => "application/rtf",
        "zip" => "application/zip",
        "tar" => "application/x-tar",
        "tgz" | "gz" => "application/gzip",
        "bz2" => "application/x-bzip2",
        "xz" => "application/x-xz",
        "7z" => "application/x-7z-compressed",
        "rar" => "application/vnd.rar",
        "mp3" => "audio/mpeg",
        "wav" => "audio/wav",
        "ogg" => "audio/ogg",
        "m4a" | "aac" => "audio/aac",
        "flac" => "audio/flac",
        "mp4" | "m4v" => "video/mp4",
        "mov" => "video/quicktime",
        "avi" => "video/x-msvideo",
        "mkv" => "video/x-matroska",
        "webm" => "video/webm",
        _ => return None,
    };

    Some(media_type.to_string())
}

fn fetch_project_record(
    connection: &Connection,
    project_id: &str,
) -> Result<ProjectRecord, AppError> {
    connection
        .query_row(
            "SELECT id, name, description, status, template_id, budget_amount, budget_currency, metadata,
                    device_id, version, deleted_at, created_by, updated_by, created_at, updated_at
             FROM projects
             WHERE id = ?1",
            [project_id],
            |row| {
                Ok(ProjectRecord {
                    id: row.get(0)?,
                    name: row.get(1)?,
                    description: row.get(2)?,
                    status: row.get(3)?,
                    template_id: row.get(4)?,
                    budget_amount: row.get(5)?,
                    budget_currency: row.get(6)?,
                    metadata: row.get(7)?,
                    device_id: row.get(8)?,
                    version: row.get(9)?,
                    deleted_at: row.get(10)?,
                    created_by: row.get(11)?,
                    updated_by: row.get(12)?,
                    created_at: row.get(13)?,
                    updated_at: row.get(14)?,
                })
            },
        )
        .map_err(|_| AppError::InvalidInput(format!("project does not exist: {project_id}")))
}

fn fetch_project_work_calendar_record(
    connection: &Connection,
    project_id: &str,
) -> Result<Option<ProjectWorkCalendarRecord>, AppError> {
    connection
        .query_row(
            "SELECT id, project_id, name, working_weekdays_json, holiday_dates_json,
                    default_daily_capacity_minutes, device_id, version, deleted_at, created_by,
                    updated_by, created_at, updated_at
             FROM project_work_calendars
             WHERE project_id = ?1 AND deleted_at IS NULL",
            [project_id],
            |row| {
                Ok(ProjectWorkCalendarRecord {
                    id: row.get(0)?,
                    project_id: row.get(1)?,
                    name: row.get(2)?,
                    working_weekdays_json: row.get(3)?,
                    holiday_dates_json: row.get(4)?,
                    default_daily_capacity_minutes: row.get(5)?,
                    device_id: row.get(6)?,
                    version: row.get(7)?,
                    deleted_at: row.get(8)?,
                    created_by: row.get(9)?,
                    updated_by: row.get(10)?,
                    created_at: row.get(11)?,
                    updated_at: row.get(12)?,
                })
            },
        )
        .optional()
        .map_err(Into::into)
}

fn fetch_project_work_calendar_record_any(
    connection: &Connection,
    calendar_id: &str,
) -> Result<ProjectWorkCalendarRecord, AppError> {
    connection
        .query_row(
            "SELECT id, project_id, name, working_weekdays_json, holiday_dates_json,
                    default_daily_capacity_minutes, device_id, version, deleted_at, created_by,
                    updated_by, created_at, updated_at
             FROM project_work_calendars
             WHERE id = ?1",
            [calendar_id],
            |row| {
                Ok(ProjectWorkCalendarRecord {
                    id: row.get(0)?,
                    project_id: row.get(1)?,
                    name: row.get(2)?,
                    working_weekdays_json: row.get(3)?,
                    holiday_dates_json: row.get(4)?,
                    default_daily_capacity_minutes: row.get(5)?,
                    device_id: row.get(6)?,
                    version: row.get(7)?,
                    deleted_at: row.get(8)?,
                    created_by: row.get(9)?,
                    updated_by: row.get(10)?,
                    created_at: row.get(11)?,
                    updated_at: row.get(12)?,
                })
            },
        )
        .map_err(|_| {
            AppError::InvalidInput(format!(
                "project work calendar does not exist: {calendar_id}"
            ))
        })
}

fn fetch_project_capacity_profile_record(
    connection: &Connection,
    project_id: &str,
    member_id: &str,
) -> Result<Option<ProjectCapacityProfileRecord>, AppError> {
    connection
        .query_row(
            "SELECT id, project_id, member_id, daily_capacity_minutes, notes, device_id, version,
                    deleted_at, created_by, updated_by, created_at, updated_at
             FROM project_capacity_profiles
             WHERE project_id = ?1 AND member_id = ?2 AND deleted_at IS NULL",
            params![project_id, member_id],
            |row| {
                Ok(ProjectCapacityProfileRecord {
                    id: row.get(0)?,
                    project_id: row.get(1)?,
                    member_id: row.get(2)?,
                    daily_capacity_minutes: row.get(3)?,
                    notes: row.get(4)?,
                    device_id: row.get(5)?,
                    version: row.get(6)?,
                    deleted_at: row.get(7)?,
                    created_by: row.get(8)?,
                    updated_by: row.get(9)?,
                    created_at: row.get(10)?,
                    updated_at: row.get(11)?,
                })
            },
        )
        .optional()
        .map_err(Into::into)
}

fn fetch_project_capacity_profile_record_any(
    connection: &Connection,
    profile_id: &str,
) -> Result<ProjectCapacityProfileRecord, AppError> {
    connection
        .query_row(
            "SELECT id, project_id, member_id, daily_capacity_minutes, notes, device_id, version,
                    deleted_at, created_by, updated_by, created_at, updated_at
             FROM project_capacity_profiles
             WHERE id = ?1",
            [profile_id],
            |row| {
                Ok(ProjectCapacityProfileRecord {
                    id: row.get(0)?,
                    project_id: row.get(1)?,
                    member_id: row.get(2)?,
                    daily_capacity_minutes: row.get(3)?,
                    notes: row.get(4)?,
                    device_id: row.get(5)?,
                    version: row.get(6)?,
                    deleted_at: row.get(7)?,
                    created_by: row.get(8)?,
                    updated_by: row.get(9)?,
                    created_at: row.get(10)?,
                    updated_at: row.get(11)?,
                })
            },
        )
        .map_err(|_| {
            AppError::InvalidInput(format!(
                "project capacity profile does not exist: {profile_id}"
            ))
        })
}

fn fetch_task_record(connection: &Connection, task_id: &str) -> Result<TaskRecord, AppError> {
    connection
        .query_row(
            "SELECT id, project_id, parent_id, title, description, status, priority, position, assignee_id,
                    start_date, due_date, estimated_minutes, recurrence_rule_id, recurrence_key,
                    metadata, device_id, version, deleted_at, created_by, updated_by, created_at,
                    updated_at
             FROM tasks
             WHERE id = ?1",
            [task_id],
            |row| {
                Ok(TaskRecord {
                    id: row.get(0)?,
                    project_id: row.get(1)?,
                    parent_id: row.get(2)?,
                    title: row.get(3)?,
                    description: row.get(4)?,
                    status: row.get(5)?,
                    priority: row.get(6)?,
                    position: row.get(7)?,
                    assignee_id: row.get(8)?,
                    start_date: row.get(9)?,
                    due_date: row.get(10)?,
                    estimated_minutes: row.get(11)?,
                    recurrence_rule_id: row.get(12)?,
                    recurrence_key: row.get(13)?,
                    metadata: row.get(14)?,
                    device_id: row.get(15)?,
                    version: row.get(16)?,
                    deleted_at: row.get(17)?,
                    created_by: row.get(18)?,
                    updated_by: row.get(19)?,
                    created_at: row.get(20)?,
                    updated_at: row.get(21)?,
                })
            },
        )
        .map_err(|_| AppError::InvalidInput(format!("task does not exist: {task_id}")))
}

fn fetch_team_member_record(
    connection: &Connection,
    member_id: &str,
) -> Result<TeamMemberRecord, AppError> {
    connection
        .query_row(
            "SELECT id, name, email, role, avatar_color, metadata, device_id, version,
                    deleted_at, created_by, updated_by, created_at
             FROM team_members
             WHERE id = ?1",
            [member_id],
            |row| {
                Ok(TeamMemberRecord {
                    id: row.get(0)?,
                    name: row.get(1)?,
                    email: row.get(2)?,
                    role: row.get(3)?,
                    avatar_color: row.get(4)?,
                    metadata: row.get(5)?,
                    device_id: row.get(6)?,
                    version: row.get(7)?,
                    deleted_at: row.get(8)?,
                    created_by: row.get(9)?,
                    updated_by: row.get(10)?,
                    created_at: row.get(11)?,
                })
            },
        )
        .map_err(|_| AppError::InvalidInput(format!("team member does not exist: {member_id}")))
}

fn fetch_task_dependency_record(
    connection: &Connection,
    dependency_id: &str,
) -> Result<TaskDependencyRecord, AppError> {
    connection
        .query_row(
            "SELECT id, predecessor_id, successor_id, dependency_type, lag_minutes, device_id, version,
                    deleted_at, created_by, updated_by
             FROM task_dependencies
             WHERE id = ?1",
            [dependency_id],
            |row| {
                Ok(TaskDependencyRecord {
                    id: row.get(0)?,
                    predecessor_id: row.get(1)?,
                    successor_id: row.get(2)?,
                    dependency_type: row.get(3)?,
                    lag_minutes: row.get(4)?,
                    device_id: row.get(5)?,
                    version: row.get(6)?,
                    deleted_at: row.get(7)?,
                    created_by: row.get(8)?,
                    updated_by: row.get(9)?,
                })
            },
        )
        .map_err(|_| {
            AppError::InvalidInput(format!("task dependency does not exist: {dependency_id}"))
        })
}

fn fetch_milestone_record(
    connection: &Connection,
    milestone_id: &str,
) -> Result<MilestoneRecord, AppError> {
    connection
        .query_row(
            "SELECT id, project_id, title, due_date, status, device_id, version, deleted_at,
                    created_by, updated_by, created_at
             FROM milestones
             WHERE id = ?1",
            [milestone_id],
            |row| {
                Ok(MilestoneRecord {
                    id: row.get(0)?,
                    project_id: row.get(1)?,
                    title: row.get(2)?,
                    due_date: row.get(3)?,
                    status: row.get(4)?,
                    device_id: row.get(5)?,
                    version: row.get(6)?,
                    deleted_at: row.get(7)?,
                    created_by: row.get(8)?,
                    updated_by: row.get(9)?,
                    created_at: row.get(10)?,
                })
            },
        )
        .map_err(|_| AppError::InvalidInput(format!("milestone does not exist: {milestone_id}")))
}

fn fetch_label_record(connection: &Connection, label_id: &str) -> Result<LabelRecord, AppError> {
    connection
        .query_row(
            "SELECT id, name, color, project_id, device_id, version, deleted_at, created_by,
                    updated_by, created_at, updated_at
             FROM labels
             WHERE id = ?1",
            [label_id],
            |row| {
                Ok(LabelRecord {
                    id: row.get(0)?,
                    name: row.get(1)?,
                    color: row.get(2)?,
                    project_id: row.get(3)?,
                    device_id: row.get(4)?,
                    version: row.get(5)?,
                    deleted_at: row.get(6)?,
                    created_by: row.get(7)?,
                    updated_by: row.get(8)?,
                    created_at: row.get(9)?,
                    updated_at: row.get(10)?,
                })
            },
        )
        .map_err(|_| AppError::InvalidInput(format!("label does not exist: {label_id}")))
}

fn fetch_time_entry_record(
    connection: &Connection,
    entry_id: &str,
) -> Result<TimeEntryRecord, AppError> {
    connection
        .query_row(
            "SELECT id, task_id, member_id, started_at, ended_at, duration_ms, description, metadata,
                    device_id, version, deleted_at, created_by, updated_by
             FROM time_entries
             WHERE id = ?1",
            [entry_id],
            |row| {
                Ok(TimeEntryRecord {
                    id: row.get(0)?,
                    task_id: row.get(1)?,
                    member_id: row.get(2)?,
                    started_at: row.get(3)?,
                    ended_at: row.get(4)?,
                    duration_ms: row.get(5)?,
                    description: row.get(6)?,
                    metadata: row.get(7)?,
                    device_id: row.get(8)?,
                    version: row.get(9)?,
                    deleted_at: row.get(10)?,
                    created_by: row.get(11)?,
                    updated_by: row.get(12)?,
                })
            },
        )
        .map_err(|_| AppError::InvalidInput(format!("time entry does not exist: {entry_id}")))
}

fn fetch_attachment_record(
    connection: &Connection,
    attachment_id: &str,
) -> Result<AttachmentRecord, AppError> {
    connection
        .query_row(
            "SELECT id, project_id, task_id, file_name, media_type, byte_size, sha256, device_id,
                    version, deleted_at, created_by, updated_by, created_at, updated_at
             FROM attachments
             WHERE id = ?1",
            [attachment_id],
            |row| {
                Ok(AttachmentRecord {
                    id: row.get(0)?,
                    project_id: row.get(1)?,
                    task_id: row.get(2)?,
                    file_name: row.get(3)?,
                    media_type: row.get(4)?,
                    byte_size: row.get(5)?,
                    sha256: row.get(6)?,
                    device_id: row.get(7)?,
                    version: row.get(8)?,
                    deleted_at: row.get(9)?,
                    created_by: row.get(10)?,
                    updated_by: row.get(11)?,
                    created_at: row.get(12)?,
                    updated_at: row.get(13)?,
                })
            },
        )
        .map_err(|_| AppError::InvalidInput(format!("attachment does not exist: {attachment_id}")))
}

fn list_task_records(
    connection: &Connection,
    project_id: &str,
) -> Result<Vec<TaskRecord>, AppError> {
    let mut statement = connection.prepare(
        "SELECT id, project_id, parent_id, title, description, status, priority, position, assignee_id,
                start_date, due_date, estimated_minutes, recurrence_rule_id, recurrence_key,
                metadata, device_id, version, deleted_at, created_by, updated_by, created_at,
                updated_at
         FROM tasks
         WHERE project_id = ?1
         ORDER BY position ASC, created_at ASC",
    )?;
    let rows = statement.query_map([project_id], |row| {
        Ok(TaskRecord {
            id: row.get(0)?,
            project_id: row.get(1)?,
            parent_id: row.get(2)?,
            title: row.get(3)?,
            description: row.get(4)?,
            status: row.get(5)?,
            priority: row.get(6)?,
            position: row.get(7)?,
            assignee_id: row.get(8)?,
            start_date: row.get(9)?,
            due_date: row.get(10)?,
            estimated_minutes: row.get(11)?,
            recurrence_rule_id: row.get(12)?,
            recurrence_key: row.get(13)?,
            metadata: row.get(14)?,
            device_id: row.get(15)?,
            version: row.get(16)?,
            deleted_at: row.get(17)?,
            created_by: row.get(18)?,
            updated_by: row.get(19)?,
            created_at: row.get(20)?,
            updated_at: row.get(21)?,
        })
    })?;
    rows.collect::<Result<Vec<_>, _>>().map_err(Into::into)
}

fn list_live_team_member_records(
    connection: &Connection,
) -> Result<Vec<TeamMemberRecord>, AppError> {
    let mut statement = connection.prepare(
        "SELECT id, name, email, role, avatar_color, metadata, device_id, version, deleted_at,
                created_by, updated_by, created_at
         FROM team_members
         WHERE deleted_at IS NULL
         ORDER BY created_at ASC",
    )?;
    let rows = statement.query_map([], |row| {
        Ok(TeamMemberRecord {
            id: row.get(0)?,
            name: row.get(1)?,
            email: row.get(2)?,
            role: row.get(3)?,
            avatar_color: row.get(4)?,
            metadata: row.get(5)?,
            device_id: row.get(6)?,
            version: row.get(7)?,
            deleted_at: row.get(8)?,
            created_by: row.get(9)?,
            updated_by: row.get(10)?,
            created_at: row.get(11)?,
        })
    })?;
    rows.collect::<Result<Vec<_>, _>>().map_err(Into::into)
}

fn list_team_member_records_by_ids(
    connection: &Connection,
    member_ids: &HashSet<String>,
) -> Result<Vec<TeamMemberRecord>, AppError> {
    if member_ids.is_empty() {
        return Ok(Vec::new());
    }
    let ids = member_ids.iter().cloned().collect::<Vec<_>>();
    let sql = format!(
        "SELECT id, name, email, role, avatar_color, metadata, device_id, version, deleted_at,
                created_by, updated_by, created_at
         FROM team_members
         WHERE id IN ({})
         ORDER BY created_at ASC",
        repeat_vars(ids.len())
    );
    let mut statement = connection.prepare(&sql)?;
    let rows = statement.query_map(rusqlite::params_from_iter(ids), |row| {
        Ok(TeamMemberRecord {
            id: row.get(0)?,
            name: row.get(1)?,
            email: row.get(2)?,
            role: row.get(3)?,
            avatar_color: row.get(4)?,
            metadata: row.get(5)?,
            device_id: row.get(6)?,
            version: row.get(7)?,
            deleted_at: row.get(8)?,
            created_by: row.get(9)?,
            updated_by: row.get(10)?,
            created_at: row.get(11)?,
        })
    })?;
    rows.collect::<Result<Vec<_>, _>>().map_err(Into::into)
}

fn list_project_work_calendar_records(
    connection: &Connection,
    project_id: &str,
) -> Result<Vec<ProjectWorkCalendarRecord>, AppError> {
    let mut statement = connection.prepare(
        "SELECT id, project_id, name, working_weekdays_json, holiday_dates_json,
                default_daily_capacity_minutes, device_id, version, deleted_at, created_by,
                updated_by, created_at, updated_at
         FROM project_work_calendars
         WHERE project_id = ?1
         ORDER BY created_at ASC",
    )?;
    let rows = statement.query_map([project_id], |row| {
        Ok(ProjectWorkCalendarRecord {
            id: row.get(0)?,
            project_id: row.get(1)?,
            name: row.get(2)?,
            working_weekdays_json: row.get(3)?,
            holiday_dates_json: row.get(4)?,
            default_daily_capacity_minutes: row.get(5)?,
            device_id: row.get(6)?,
            version: row.get(7)?,
            deleted_at: row.get(8)?,
            created_by: row.get(9)?,
            updated_by: row.get(10)?,
            created_at: row.get(11)?,
            updated_at: row.get(12)?,
        })
    })?;
    rows.collect::<Result<Vec<_>, _>>().map_err(Into::into)
}

fn list_project_capacity_profile_records(
    connection: &Connection,
    project_id: &str,
) -> Result<Vec<ProjectCapacityProfileRecord>, AppError> {
    let mut statement = connection.prepare(
        "SELECT id, project_id, member_id, daily_capacity_minutes, notes, device_id, version,
                deleted_at, created_by, updated_by, created_at, updated_at
         FROM project_capacity_profiles
         WHERE project_id = ?1
         ORDER BY created_at ASC",
    )?;
    let rows = statement.query_map([project_id], |row| {
        Ok(ProjectCapacityProfileRecord {
            id: row.get(0)?,
            project_id: row.get(1)?,
            member_id: row.get(2)?,
            daily_capacity_minutes: row.get(3)?,
            notes: row.get(4)?,
            device_id: row.get(5)?,
            version: row.get(6)?,
            deleted_at: row.get(7)?,
            created_by: row.get(8)?,
            updated_by: row.get(9)?,
            created_at: row.get(10)?,
            updated_at: row.get(11)?,
        })
    })?;
    rows.collect::<Result<Vec<_>, _>>().map_err(Into::into)
}

fn list_task_dependency_records(
    connection: &Connection,
    task_ids: &HashSet<String>,
) -> Result<Vec<TaskDependencyRecord>, AppError> {
    if task_ids.is_empty() {
        return Ok(Vec::new());
    }
    let ids = task_ids.iter().cloned().collect::<Vec<_>>();
    let placeholders = repeat_vars(ids.len());
    let sql = format!(
        "SELECT id, predecessor_id, successor_id, dependency_type, lag_minutes, device_id, version,
                deleted_at, created_by, updated_by
         FROM task_dependencies
         WHERE predecessor_id IN ({placeholders}) OR successor_id IN ({placeholders})"
    );
    let params = ids
        .iter()
        .cloned()
        .chain(ids.iter().cloned())
        .collect::<Vec<_>>();
    let mut statement = connection.prepare(sql.as_str())?;
    let rows = statement.query_map(rusqlite::params_from_iter(params), |row| {
        Ok(TaskDependencyRecord {
            id: row.get(0)?,
            predecessor_id: row.get(1)?,
            successor_id: row.get(2)?,
            dependency_type: row.get(3)?,
            lag_minutes: row.get(4)?,
            device_id: row.get(5)?,
            version: row.get(6)?,
            deleted_at: row.get(7)?,
            created_by: row.get(8)?,
            updated_by: row.get(9)?,
        })
    })?;
    rows.collect::<Result<Vec<_>, _>>().map_err(Into::into)
}

fn list_milestone_records(
    connection: &Connection,
    project_id: &str,
) -> Result<Vec<MilestoneRecord>, AppError> {
    let mut statement = connection.prepare(
        "SELECT id, project_id, title, due_date, status, device_id, version, deleted_at, created_by, updated_by, created_at
         FROM milestones
         WHERE project_id = ?1
         ORDER BY created_at ASC",
    )?;
    let rows = statement.query_map([project_id], |row| {
        Ok(MilestoneRecord {
            id: row.get(0)?,
            project_id: row.get(1)?,
            title: row.get(2)?,
            due_date: row.get(3)?,
            status: row.get(4)?,
            device_id: row.get(5)?,
            version: row.get(6)?,
            deleted_at: row.get(7)?,
            created_by: row.get(8)?,
            updated_by: row.get(9)?,
            created_at: row.get(10)?,
        })
    })?;
    rows.collect::<Result<Vec<_>, _>>().map_err(Into::into)
}

fn list_label_records(
    connection: &Connection,
    project_id: &str,
    referenced_label_ids: &HashSet<String>,
) -> Result<Vec<LabelRecord>, AppError> {
    let ids = referenced_label_ids.iter().cloned().collect::<Vec<_>>();
    let placeholders = repeat_vars(ids.len());
    let sql = if ids.is_empty() {
        "SELECT id, name, color, project_id, device_id, version, deleted_at, created_by, updated_by, created_at, updated_at
         FROM labels
         WHERE project_id = ?1
         ORDER BY created_at ASC"
            .to_string()
    } else {
        format!(
            "SELECT id, name, color, project_id, device_id, version, deleted_at, created_by, updated_by, created_at, updated_at
             FROM labels
             WHERE project_id = ?1 OR id IN ({placeholders})
             ORDER BY created_at ASC"
        )
    };
    let mut params = vec![project_id.to_string()];
    params.extend(ids);
    let mut statement = connection.prepare(&sql)?;
    let rows = statement.query_map(rusqlite::params_from_iter(params), |row| {
        Ok(LabelRecord {
            id: row.get(0)?,
            name: row.get(1)?,
            color: row.get(2)?,
            project_id: row.get(3)?,
            device_id: row.get(4)?,
            version: row.get(5)?,
            deleted_at: row.get(6)?,
            created_by: row.get(7)?,
            updated_by: row.get(8)?,
            created_at: row.get(9)?,
            updated_at: row.get(10)?,
        })
    })?;
    rows.collect::<Result<Vec<_>, _>>().map_err(Into::into)
}

fn list_task_label_records(
    connection: &Connection,
    task_ids: &HashSet<String>,
) -> Result<Vec<TaskLabelRecord>, AppError> {
    if task_ids.is_empty() {
        return Ok(Vec::new());
    }
    let ids = task_ids.iter().cloned().collect::<Vec<_>>();
    let placeholders = repeat_vars(ids.len());
    let sql = format!(
        "SELECT task_id, label_id, device_id, version, deleted_at, created_by, updated_by, created_at, updated_at
         FROM task_labels
         WHERE task_id IN ({placeholders})
         ORDER BY created_at ASC"
    );
    let mut statement = connection.prepare(sql.as_str())?;
    let rows = statement.query_map(rusqlite::params_from_iter(ids), |row| {
        Ok(TaskLabelRecord {
            task_id: row.get(0)?,
            label_id: row.get(1)?,
            device_id: row.get(2)?,
            version: row.get(3)?,
            deleted_at: row.get(4)?,
            created_by: row.get(5)?,
            updated_by: row.get(6)?,
            created_at: row.get(7)?,
            updated_at: row.get(8)?,
        })
    })?;
    rows.collect::<Result<Vec<_>, _>>().map_err(Into::into)
}

fn list_time_entry_records(
    connection: &Connection,
    task_ids: &HashSet<String>,
) -> Result<Vec<TimeEntryRecord>, AppError> {
    if task_ids.is_empty() {
        return Ok(Vec::new());
    }
    let ids = task_ids.iter().cloned().collect::<Vec<_>>();
    let placeholders = repeat_vars(ids.len());
    let sql = format!(
        "SELECT id, task_id, member_id, started_at, ended_at, duration_ms, description, metadata,
                device_id, version, deleted_at, created_by, updated_by
         FROM time_entries
         WHERE task_id IN ({placeholders})
         ORDER BY started_at ASC"
    );
    let mut statement = connection.prepare(sql.as_str())?;
    let rows = statement.query_map(rusqlite::params_from_iter(ids), |row| {
        Ok(TimeEntryRecord {
            id: row.get(0)?,
            task_id: row.get(1)?,
            member_id: row.get(2)?,
            started_at: row.get(3)?,
            ended_at: row.get(4)?,
            duration_ms: row.get(5)?,
            description: row.get(6)?,
            metadata: row.get(7)?,
            device_id: row.get(8)?,
            version: row.get(9)?,
            deleted_at: row.get(10)?,
            created_by: row.get(11)?,
            updated_by: row.get(12)?,
        })
    })?;
    rows.collect::<Result<Vec<_>, _>>().map_err(Into::into)
}

fn list_attachment_records(
    connection: &Connection,
    project_id: &str,
) -> Result<Vec<AttachmentRecord>, AppError> {
    let mut statement = connection.prepare(
        "SELECT id, project_id, task_id, file_name, media_type, byte_size, sha256, device_id,
                version, deleted_at, created_by, updated_by, created_at, updated_at
         FROM attachments
         WHERE project_id = ?1
         ORDER BY created_at ASC",
    )?;
    let rows = statement.query_map([project_id], |row| {
        Ok(AttachmentRecord {
            id: row.get(0)?,
            project_id: row.get(1)?,
            task_id: row.get(2)?,
            file_name: row.get(3)?,
            media_type: row.get(4)?,
            byte_size: row.get(5)?,
            sha256: row.get(6)?,
            device_id: row.get(7)?,
            version: row.get(8)?,
            deleted_at: row.get(9)?,
            created_by: row.get(10)?,
            updated_by: row.get(11)?,
            created_at: row.get(12)?,
            updated_at: row.get(13)?,
        })
    })?;
    rows.collect::<Result<Vec<_>, _>>().map_err(Into::into)
}

fn list_change_log_records(
    connection: &Connection,
    project_id: &str,
    task_ids: &HashSet<String>,
    member_ids: &HashSet<String>,
    recurring_task_rule_ids: &HashSet<String>,
    project_work_calendar_ids: &HashSet<String>,
    project_capacity_profile_ids: &HashSet<String>,
    budget_category_ids: &HashSet<String>,
    budget_allocation_ids: &HashSet<String>,
    budget_expense_entry_ids: &HashSet<String>,
    label_ids: &HashSet<String>,
    milestone_ids: &HashSet<String>,
    dependency_ids: &HashSet<String>,
    time_entry_ids: &HashSet<String>,
    attachment_ids: &HashSet<String>,
) -> Result<Vec<ChangeLogEntryRecord>, AppError> {
    let project_id = project_id.to_string();
    let mut statement = connection.prepare(
        "SELECT id, entity_type, entity_id, operation, field_changes, device_id, actor_id, timestamp, version
         FROM change_log
         ORDER BY timestamp ASC, version ASC",
    )?;
    let rows = statement.query_map([], map_change_log_record)?;
    rows.filter_map(|row| match row {
        Ok(entry)
            if (entry.entity_type == "projects" && entry.entity_id == project_id)
                || (entry.entity_type == "tasks" && task_ids.contains(&entry.entity_id))
                || (entry.entity_type == "team_members"
                    && member_ids.contains(&entry.entity_id))
                || (entry.entity_type == "recurring_task_rules"
                    && recurring_task_rule_ids.contains(&entry.entity_id))
                || (entry.entity_type == "project_work_calendars"
                    && project_work_calendar_ids.contains(&entry.entity_id))
                || (entry.entity_type == "project_capacity_profiles"
                    && project_capacity_profile_ids.contains(&entry.entity_id))
                || (entry.entity_type == "budget_categories"
                    && budget_category_ids.contains(&entry.entity_id))
                || (entry.entity_type == "budget_allocations"
                    && budget_allocation_ids.contains(&entry.entity_id))
                || (entry.entity_type == "budget_expense_entries"
                    && budget_expense_entry_ids.contains(&entry.entity_id))
                || (entry.entity_type == "labels" && label_ids.contains(&entry.entity_id))
                || (entry.entity_type == "milestones"
                    && milestone_ids.contains(&entry.entity_id))
                || (entry.entity_type == "task_dependencies"
                    && dependency_ids.contains(&entry.entity_id))
                || (entry.entity_type == "time_entries"
                    && time_entry_ids.contains(&entry.entity_id))
                || (entry.entity_type == "attachments"
                    && attachment_ids.contains(&entry.entity_id)) =>
        {
            Some(Ok(entry))
        }
        Ok(_) => None,
        Err(error) => Some(Err(error)),
    })
    .collect::<Result<Vec<_>, _>>()
    .map_err(Into::into)
}

fn upsert_project_record(connection: &Connection, record: &ProjectRecord) -> Result<(), AppError> {
    connection.execute(
        "INSERT INTO projects (
            id, name, description, status, template_id, budget_amount, budget_currency, metadata,
            device_id, version, deleted_at, created_by, updated_by, created_at, updated_at
         ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15)
         ON CONFLICT(id) DO UPDATE SET
            name = excluded.name,
            description = excluded.description,
            status = excluded.status,
            template_id = excluded.template_id,
            budget_amount = excluded.budget_amount,
            budget_currency = excluded.budget_currency,
            metadata = excluded.metadata,
            device_id = excluded.device_id,
            version = excluded.version,
            deleted_at = excluded.deleted_at,
            created_by = excluded.created_by,
            updated_by = excluded.updated_by,
            created_at = excluded.created_at,
            updated_at = excluded.updated_at",
        params![
            record.id,
            record.name,
            record.description,
            record.status,
            record.template_id,
            record.budget_amount,
            record.budget_currency,
            record.metadata,
            record.device_id,
            record.version,
            record.deleted_at,
            record.created_by,
            record.updated_by,
            record.created_at,
            record.updated_at
        ],
    )?;
    Ok(())
}

fn upsert_team_member_record(
    connection: &Connection,
    record: &TeamMemberRecord,
) -> Result<(), AppError> {
    connection.execute(
        "INSERT INTO team_members (
            id, name, email, role, avatar_color, metadata, device_id, version, deleted_at,
            created_by, updated_by, created_at
         ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)
         ON CONFLICT(id) DO UPDATE SET
            name = excluded.name,
            email = excluded.email,
            role = excluded.role,
            avatar_color = excluded.avatar_color,
            metadata = excluded.metadata,
            device_id = excluded.device_id,
            version = excluded.version,
            deleted_at = excluded.deleted_at,
            created_by = excluded.created_by,
            updated_by = excluded.updated_by,
            created_at = excluded.created_at",
        params![
            record.id,
            record.name,
            record.email,
            record.role,
            record.avatar_color,
            record.metadata,
            record.device_id,
            record.version,
            record.deleted_at,
            record.created_by,
            record.updated_by,
            record.created_at
        ],
    )?;
    Ok(())
}

fn upsert_recurring_task_rule_record(
    connection: &Connection,
    record: &RecurringTaskRuleRecord,
) -> Result<(), AppError> {
    connection.execute(
        "INSERT INTO recurring_task_rules (
            id, project_id, title, description, status, priority, assignee_id, estimated_minutes,
            frequency, interval_count, next_run_date, last_run_date, start_date_offset_days,
            due_date_offset_days, active, device_id, version, deleted_at, created_by, updated_by,
            created_at, updated_at
         ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16,
                   ?17, ?18, ?19, ?20, ?21, ?22)
         ON CONFLICT(id) DO UPDATE SET
            project_id = excluded.project_id,
            title = excluded.title,
            description = excluded.description,
            status = excluded.status,
            priority = excluded.priority,
            assignee_id = excluded.assignee_id,
            estimated_minutes = excluded.estimated_minutes,
            frequency = excluded.frequency,
            interval_count = excluded.interval_count,
            next_run_date = excluded.next_run_date,
            last_run_date = excluded.last_run_date,
            start_date_offset_days = excluded.start_date_offset_days,
            due_date_offset_days = excluded.due_date_offset_days,
            active = excluded.active,
            device_id = excluded.device_id,
            version = excluded.version,
            deleted_at = excluded.deleted_at,
            created_by = excluded.created_by,
            updated_by = excluded.updated_by,
            created_at = excluded.created_at,
            updated_at = excluded.updated_at",
        params![
            record.id,
            record.project_id,
            record.title,
            record.description,
            record.status,
            record.priority,
            record.assignee_id,
            record.estimated_minutes,
            record.frequency,
            record.interval_count,
            record.next_run_date,
            record.last_run_date,
            record.start_date_offset_days,
            record.due_date_offset_days,
            record.active,
            record.device_id,
            record.version,
            record.deleted_at,
            record.created_by,
            record.updated_by,
            record.created_at,
            record.updated_at
        ],
    )?;
    Ok(())
}

fn upsert_budget_category_record(
    connection: &Connection,
    record: &BudgetCategoryRecord,
) -> Result<(), AppError> {
    connection.execute(
        "INSERT INTO budget_categories (
            id, project_id, name, amount_minor, notes, sort_order, device_id, version, deleted_at,
            created_by, updated_by, created_at, updated_at
         ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)
         ON CONFLICT(id) DO UPDATE SET
            project_id = excluded.project_id,
            name = excluded.name,
            amount_minor = excluded.amount_minor,
            notes = excluded.notes,
            sort_order = excluded.sort_order,
            device_id = excluded.device_id,
            version = excluded.version,
            deleted_at = excluded.deleted_at,
            created_by = excluded.created_by,
            updated_by = excluded.updated_by,
            created_at = excluded.created_at,
            updated_at = excluded.updated_at",
        params![
            record.id,
            record.project_id,
            record.name,
            record.amount_minor,
            record.notes,
            record.sort_order,
            record.device_id,
            record.version,
            record.deleted_at,
            record.created_by,
            record.updated_by,
            record.created_at,
            record.updated_at
        ],
    )?;
    Ok(())
}

fn upsert_budget_allocation_record(
    connection: &Connection,
    record: &BudgetAllocationRecord,
) -> Result<(), AppError> {
    connection.execute(
        "INSERT INTO budget_allocations (
            id, project_id, category_id, donor_name, amount_minor, notes, device_id, version,
            deleted_at, created_by, updated_by, created_at, updated_at
         ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)
         ON CONFLICT(id) DO UPDATE SET
            project_id = excluded.project_id,
            category_id = excluded.category_id,
            donor_name = excluded.donor_name,
            amount_minor = excluded.amount_minor,
            notes = excluded.notes,
            device_id = excluded.device_id,
            version = excluded.version,
            deleted_at = excluded.deleted_at,
            created_by = excluded.created_by,
            updated_by = excluded.updated_by,
            created_at = excluded.created_at,
            updated_at = excluded.updated_at",
        params![
            record.id,
            record.project_id,
            record.category_id,
            record.donor_name,
            record.amount_minor,
            record.notes,
            record.device_id,
            record.version,
            record.deleted_at,
            record.created_by,
            record.updated_by,
            record.created_at,
            record.updated_at
        ],
    )?;
    Ok(())
}

fn upsert_budget_expense_entry_record(
    connection: &Connection,
    record: &BudgetExpenseEntryRecord,
) -> Result<(), AppError> {
    let normalized = normalize_budget_expense_entry_fields(
        connection,
        &record.project_id,
        &record.category_id,
        record.donor_name.clone(),
        record.description.clone(),
        record.amount_minor,
        record.spent_on.clone(),
        record.notes.clone(),
        record.deleted_at.is_some(),
    )?;
    connection.execute(
        "INSERT INTO budget_expense_entries (
            id, project_id, category_id, donor_name, description, amount_minor, spent_on, notes,
            device_id, version, deleted_at, created_by, updated_by, created_at, updated_at
         ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15)
         ON CONFLICT(id) DO UPDATE SET
            project_id = excluded.project_id,
            category_id = excluded.category_id,
            donor_name = excluded.donor_name,
            description = excluded.description,
            amount_minor = excluded.amount_minor,
            spent_on = excluded.spent_on,
            notes = excluded.notes,
            device_id = excluded.device_id,
            version = excluded.version,
            deleted_at = excluded.deleted_at,
            created_by = excluded.created_by,
            updated_by = excluded.updated_by,
            created_at = excluded.created_at,
            updated_at = excluded.updated_at",
        params![
            record.id,
            record.project_id,
            record.category_id,
            normalized.donor_name,
            normalized.description,
            record.amount_minor,
            normalized.spent_on,
            normalized.notes,
            record.device_id,
            record.version,
            record.deleted_at,
            record.created_by,
            record.updated_by,
            record.created_at,
            record.updated_at
        ],
    )?;
    Ok(())
}

fn upsert_project_work_calendar_record(
    connection: &Connection,
    record: &ProjectWorkCalendarRecord,
) -> Result<(), AppError> {
    connection.execute(
        "INSERT INTO project_work_calendars (
            id, project_id, name, working_weekdays_json, holiday_dates_json,
            default_daily_capacity_minutes, device_id, version, deleted_at, created_by,
            updated_by, created_at, updated_at
         ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)
         ON CONFLICT(id) DO UPDATE SET
            project_id = excluded.project_id,
            name = excluded.name,
            working_weekdays_json = excluded.working_weekdays_json,
            holiday_dates_json = excluded.holiday_dates_json,
            default_daily_capacity_minutes = excluded.default_daily_capacity_minutes,
            device_id = excluded.device_id,
            version = excluded.version,
            deleted_at = excluded.deleted_at,
            created_by = excluded.created_by,
            updated_by = excluded.updated_by,
            created_at = excluded.created_at,
            updated_at = excluded.updated_at",
        params![
            record.id,
            record.project_id,
            record.name,
            record.working_weekdays_json,
            record.holiday_dates_json,
            record.default_daily_capacity_minutes,
            record.device_id,
            record.version,
            record.deleted_at,
            record.created_by,
            record.updated_by,
            record.created_at,
            record.updated_at
        ],
    )?;
    Ok(())
}

fn upsert_project_capacity_profile_record(
    connection: &Connection,
    record: &ProjectCapacityProfileRecord,
) -> Result<(), AppError> {
    connection.execute(
        "INSERT INTO project_capacity_profiles (
            id, project_id, member_id, daily_capacity_minutes, notes, device_id, version,
            deleted_at, created_by, updated_by, created_at, updated_at
         ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)
         ON CONFLICT(id) DO UPDATE SET
            project_id = excluded.project_id,
            member_id = excluded.member_id,
            daily_capacity_minutes = excluded.daily_capacity_minutes,
            notes = excluded.notes,
            device_id = excluded.device_id,
            version = excluded.version,
            deleted_at = excluded.deleted_at,
            created_by = excluded.created_by,
            updated_by = excluded.updated_by,
            created_at = excluded.created_at,
            updated_at = excluded.updated_at",
        params![
            record.id,
            record.project_id,
            record.member_id,
            record.daily_capacity_minutes,
            record.notes,
            record.device_id,
            record.version,
            record.deleted_at,
            record.created_by,
            record.updated_by,
            record.created_at,
            record.updated_at
        ],
    )?;
    Ok(())
}

fn upsert_task_record(connection: &Connection, record: &TaskRecord) -> Result<(), AppError> {
    connection.execute(
        "INSERT INTO tasks (
            id, project_id, parent_id, title, description, status, priority, position, assignee_id,
            start_date, due_date, estimated_minutes, recurrence_rule_id, recurrence_key, metadata,
            device_id, version, deleted_at, created_by, updated_by, created_at, updated_at
         ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19, ?20, ?21, ?22)
         ON CONFLICT(id) DO UPDATE SET
            project_id = excluded.project_id,
            parent_id = excluded.parent_id,
            title = excluded.title,
            description = excluded.description,
            status = excluded.status,
            priority = excluded.priority,
            position = excluded.position,
            assignee_id = excluded.assignee_id,
            start_date = excluded.start_date,
            due_date = excluded.due_date,
            estimated_minutes = excluded.estimated_minutes,
            recurrence_rule_id = excluded.recurrence_rule_id,
            recurrence_key = excluded.recurrence_key,
            metadata = excluded.metadata,
            device_id = excluded.device_id,
            version = excluded.version,
            deleted_at = excluded.deleted_at,
            created_by = excluded.created_by,
            updated_by = excluded.updated_by,
            created_at = excluded.created_at,
            updated_at = excluded.updated_at",
        params![
            record.id,
            record.project_id,
            record.parent_id,
            record.title,
            record.description,
            record.status,
            record.priority,
            record.position,
            record.assignee_id,
            record.start_date,
            record.due_date,
            record.estimated_minutes,
            record.recurrence_rule_id,
            record.recurrence_key,
            record.metadata,
            record.device_id,
            record.version,
            record.deleted_at,
            record.created_by,
            record.updated_by,
            record.created_at,
            record.updated_at
        ],
    )?;
    Ok(())
}

fn upsert_task_dependency_record(
    connection: &Connection,
    record: &TaskDependencyRecord,
) -> Result<(), AppError> {
    connection.execute(
        "INSERT INTO task_dependencies (
            id, predecessor_id, successor_id, dependency_type, lag_minutes, device_id, version,
            deleted_at, created_by, updated_by
         ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)
         ON CONFLICT(id) DO UPDATE SET
            predecessor_id = excluded.predecessor_id,
            successor_id = excluded.successor_id,
            dependency_type = excluded.dependency_type,
            lag_minutes = excluded.lag_minutes,
            device_id = excluded.device_id,
            version = excluded.version,
            deleted_at = excluded.deleted_at,
            created_by = excluded.created_by,
            updated_by = excluded.updated_by",
        params![
            record.id,
            record.predecessor_id,
            record.successor_id,
            record.dependency_type,
            record.lag_minutes,
            record.device_id,
            record.version,
            record.deleted_at,
            record.created_by,
            record.updated_by
        ],
    )?;
    Ok(())
}

fn upsert_milestone_record(
    connection: &Connection,
    record: &MilestoneRecord,
) -> Result<(), AppError> {
    connection.execute(
        "INSERT INTO milestones (
            id, project_id, title, due_date, status, device_id, version, deleted_at, created_by,
            updated_by, created_at
         ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)
         ON CONFLICT(id) DO UPDATE SET
            project_id = excluded.project_id,
            title = excluded.title,
            due_date = excluded.due_date,
            status = excluded.status,
            device_id = excluded.device_id,
            version = excluded.version,
            deleted_at = excluded.deleted_at,
            created_by = excluded.created_by,
            updated_by = excluded.updated_by,
            created_at = excluded.created_at",
        params![
            record.id,
            record.project_id,
            record.title,
            record.due_date,
            record.status,
            record.device_id,
            record.version,
            record.deleted_at,
            record.created_by,
            record.updated_by,
            record.created_at
        ],
    )?;
    Ok(())
}

fn upsert_label_record(connection: &Connection, record: &LabelRecord) -> Result<(), AppError> {
    connection.execute(
        "INSERT INTO labels (
            id, name, color, project_id, device_id, version, deleted_at, created_by, updated_by,
            created_at, updated_at
         ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)
         ON CONFLICT(id) DO UPDATE SET
            name = excluded.name,
            color = excluded.color,
            project_id = excluded.project_id,
            device_id = excluded.device_id,
            version = excluded.version,
            deleted_at = excluded.deleted_at,
            created_by = excluded.created_by,
            updated_by = excluded.updated_by,
            created_at = excluded.created_at,
            updated_at = excluded.updated_at",
        params![
            record.id,
            record.name,
            record.color,
            record.project_id,
            record.device_id,
            record.version,
            record.deleted_at,
            record.created_by,
            record.updated_by,
            record.created_at,
            record.updated_at
        ],
    )?;
    Ok(())
}

fn upsert_time_entry_record(
    connection: &Connection,
    record: &TimeEntryRecord,
) -> Result<(), AppError> {
    connection.execute(
        "INSERT INTO time_entries (
            id, task_id, member_id, started_at, ended_at, duration_ms, description, metadata,
            device_id, version, deleted_at, created_by, updated_by
         ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)
         ON CONFLICT(id) DO UPDATE SET
            task_id = excluded.task_id,
            member_id = excluded.member_id,
            started_at = excluded.started_at,
            ended_at = excluded.ended_at,
            duration_ms = excluded.duration_ms,
            description = excluded.description,
            metadata = excluded.metadata,
            device_id = excluded.device_id,
            version = excluded.version,
            deleted_at = excluded.deleted_at,
            created_by = excluded.created_by,
            updated_by = excluded.updated_by",
        params![
            record.id,
            record.task_id,
            record.member_id,
            record.started_at,
            record.ended_at,
            record.duration_ms,
            record.description,
            record.metadata,
            record.device_id,
            record.version,
            record.deleted_at,
            record.created_by,
            record.updated_by
        ],
    )?;
    Ok(())
}

fn upsert_attachment_record(
    connection: &Connection,
    record: &AttachmentRecord,
) -> Result<(), AppError> {
    connection.execute(
        "INSERT INTO attachments (
            id, project_id, task_id, file_name, media_type, byte_size, sha256, device_id,
            version, deleted_at, created_by, updated_by, created_at, updated_at
         ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14)
         ON CONFLICT(id) DO UPDATE SET
            project_id = excluded.project_id,
            task_id = excluded.task_id,
            file_name = excluded.file_name,
            media_type = excluded.media_type,
            byte_size = excluded.byte_size,
            sha256 = excluded.sha256,
            device_id = excluded.device_id,
            version = excluded.version,
            deleted_at = excluded.deleted_at,
            created_by = excluded.created_by,
            updated_by = excluded.updated_by,
            created_at = excluded.created_at,
            updated_at = excluded.updated_at",
        params![
            record.id,
            record.project_id,
            record.task_id,
            record.file_name,
            record.media_type,
            record.byte_size,
            record.sha256,
            record.device_id,
            record.version,
            record.deleted_at,
            record.created_by,
            record.updated_by,
            record.created_at,
            record.updated_at
        ],
    )?;
    Ok(())
}

fn upsert_task_label_record(
    connection: &Connection,
    record: &TaskLabelRecord,
) -> Result<(), AppError> {
    connection.execute(
        "INSERT INTO task_labels (
            task_id, label_id, device_id, version, deleted_at, created_by, updated_by, created_at, updated_at
         ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)
         ON CONFLICT(task_id, label_id) DO UPDATE SET
            device_id = excluded.device_id,
            version = excluded.version,
            deleted_at = excluded.deleted_at,
            created_by = excluded.created_by,
            updated_by = excluded.updated_by,
            created_at = excluded.created_at,
            updated_at = excluded.updated_at",
        params![
            record.task_id,
            record.label_id,
            record.device_id,
            record.version,
            record.deleted_at,
            record.created_by,
            record.updated_by,
            record.created_at,
            record.updated_at
        ],
    )?;
    Ok(())
}

fn fetch_task_label_record(
    connection: &Connection,
    task_id: &str,
    label_id: &str,
) -> Result<Option<TaskLabelRecord>, AppError> {
    connection
        .query_row(
            "SELECT task_id, label_id, device_id, version, deleted_at, created_by, updated_by,
                    created_at, updated_at
             FROM task_labels
             WHERE task_id = ?1 AND label_id = ?2",
            params![task_id, label_id],
            |row| {
                Ok(TaskLabelRecord {
                    task_id: row.get(0)?,
                    label_id: row.get(1)?,
                    device_id: row.get(2)?,
                    version: row.get(3)?,
                    deleted_at: row.get(4)?,
                    created_by: row.get(5)?,
                    updated_by: row.get(6)?,
                    created_at: row.get(7)?,
                    updated_at: row.get(8)?,
                })
            },
        )
        .optional()
        .map_err(Into::into)
}

fn task_label_records_match(left: &TaskLabelRecord, right: &TaskLabelRecord) -> bool {
    left.task_id == right.task_id
        && left.label_id == right.label_id
        && left.device_id == right.device_id
        && left.version == right.version
        && left.deleted_at == right.deleted_at
        && left.created_by == right.created_by
        && left.updated_by == right.updated_by
        && left.created_at == right.created_at
        && left.updated_at == right.updated_at
}

fn merge_task_label_record(
    connection: &Connection,
    incoming: &TaskLabelRecord,
    applied_entity_count: &mut usize,
    skipped_entity_count: &mut usize,
) -> Result<(), AppError> {
    match fetch_task_label_record(connection, &incoming.task_id, &incoming.label_id)? {
        None => {
            upsert_task_label_record(connection, incoming)?;
            *applied_entity_count += 1;
        }
        Some(local) if incoming.version > local.version => {
            upsert_task_label_record(connection, incoming)?;
            *applied_entity_count += 1;
        }
        Some(local) if incoming.version < local.version => {
            *skipped_entity_count += 1;
        }
        Some(local) if task_label_records_match(&local, incoming) => {
            *skipped_entity_count += 1;
        }
        Some(_) => {
            return Err(AppError::InvalidInput(format!(
                "equal-version task-label state diverges for {}:{}",
                incoming.task_id, incoming.label_id
            )))
        }
    }
    Ok(())
}

fn map_change_log_record(row: &Row<'_>) -> rusqlite::Result<ChangeLogEntryRecord> {
    Ok(ChangeLogEntryRecord {
        id: row.get(0)?,
        entity_type: row.get(1)?,
        entity_id: row.get(2)?,
        operation: row.get(3)?,
        field_changes: row.get(4)?,
        device_id: row.get(5)?,
        actor_id: row.get(6)?,
        timestamp: row.get(7)?,
        version: row.get(8)?,
    })
}

fn repeat_vars(count: usize) -> String {
    std::iter::repeat("?")
        .take(count)
        .collect::<Vec<_>>()
        .join(", ")
}

fn map_project_summary(row: &Row<'_>) -> rusqlite::Result<ProjectSummary> {
    Ok(ProjectSummary {
        id: row.get(0)?,
        name: row.get(1)?,
        description: row.get(2)?,
        status: row.get(3)?,
        template_id: row.get(4)?,
        budget_amount: row.get(5)?,
        budget_currency: row.get(6)?,
        created_at: row.get(7)?,
        updated_at: row.get(8)?,
    })
}

fn map_task_summary(row: &Row<'_>) -> rusqlite::Result<TaskSummary> {
    Ok(TaskSummary {
        id: row.get(0)?,
        project_id: row.get(1)?,
        parent_id: row.get(2)?,
        title: row.get(3)?,
        description: row.get(4)?,
        status: row.get(5)?,
        priority: row.get(6)?,
        position: row.get(7)?,
        assignee_id: row.get(8)?,
        start_date: row.get(9)?,
        due_date: row.get(10)?,
        estimated_minutes: row.get(11)?,
        created_at: row.get(12)?,
        updated_at: row.get(13)?,
    })
}

fn map_time_entry_summary(row: &Row<'_>) -> rusqlite::Result<TimeEntrySummary> {
    Ok(TimeEntrySummary {
        id: row.get(0)?,
        task_id: row.get(1)?,
        task_title: row.get(2)?,
        member_id: row.get(3)?,
        member_name: row.get(4)?,
        started_at: row.get(5)?,
        ended_at: row.get(6)?,
        duration_ms: row.get(7)?,
        description: row.get(8)?,
    })
}

fn ensure_project_exists(connection: &Connection, project_id: &str) -> Result<(), AppError> {
    let exists: Option<String> = connection
        .query_row(
            "SELECT id FROM projects WHERE id = ?1 AND deleted_at IS NULL",
            [project_id],
            |row| row.get(0),
        )
        .optional()?;

    if exists.is_none() {
        return Err(AppError::InvalidInput(format!(
            "project does not exist: {project_id}"
        )));
    }

    Ok(())
}

fn ensure_team_member_exists(connection: &Connection, member_id: &str) -> Result<(), AppError> {
    let exists: Option<String> = connection
        .query_row(
            "SELECT id FROM team_members WHERE id = ?1 AND deleted_at IS NULL",
            [member_id],
            |row| row.get(0),
        )
        .optional()?;

    if exists.is_none() {
        return Err(AppError::InvalidInput(format!(
            "team member does not exist: {member_id}"
        )));
    }

    Ok(())
}

fn ensure_live_task_belongs_to_project(
    connection: &Connection,
    task_id: &str,
    project_id: &str,
) -> Result<(), AppError> {
    let task_project_id: String = connection
        .query_row(
            "SELECT project_id FROM tasks WHERE id = ?1 AND deleted_at IS NULL",
            [task_id],
            |row| row.get(0),
        )
        .map_err(|_| AppError::InvalidInput(format!("task does not exist: {task_id}")))?;

    if task_project_id != project_id {
        return Err(AppError::InvalidInput(
            "task must belong to the selected project".into(),
        ));
    }

    Ok(())
}

fn ensure_task_parent_update_is_acyclic(
    connection: &Connection,
    task_id: &str,
    parent_id: &str,
) -> Result<(), AppError> {
    let mut seen = HashSet::new();
    let mut cursor = Some(parent_id.to_string());

    while let Some(current_id) = cursor {
        if current_id == task_id {
            return Err(AppError::InvalidInput(
                "task parent update would create a hierarchy cycle".into(),
            ));
        }
        if !seen.insert(current_id.clone()) {
            return Err(AppError::InvalidInput(
                "task hierarchy already contains a cycle".into(),
            ));
        }

        cursor = connection
            .query_row(
                "SELECT parent_id FROM tasks WHERE id = ?1 AND deleted_at IS NULL",
                [current_id.as_str()],
                |row| row.get(0),
            )
            .optional()?
            .flatten();
    }

    Ok(())
}

fn ensure_dependency_create_is_acyclic(
    connection: &Connection,
    project_id: &str,
    predecessor_id: &str,
    successor_id: &str,
) -> Result<(), AppError> {
    let adjacency = live_dependency_adjacency(connection, project_id)?;
    if dependency_path_exists(&adjacency, successor_id, predecessor_id) {
        return Err(AppError::InvalidInput(
            "task dependency would create a cycle".into(),
        ));
    }

    Ok(())
}

fn ensure_no_active_timer_for_task(connection: &Connection, task_id: &str) -> Result<(), AppError> {
    let active_task_id: Option<String> = connection
        .query_row(
            "SELECT task_id FROM timer_state WHERE id = 'workspace-active' AND task_id = ?1",
            [task_id],
            |row| row.get(0),
        )
        .optional()?;

    if active_task_id.is_some() {
        return Err(AppError::InvalidInput(
            "stop the active timer before deleting this task".into(),
        ));
    }

    Ok(())
}

fn ensure_no_active_timer_for_project(
    connection: &Connection,
    project_id: &str,
) -> Result<(), AppError> {
    let active_task_id: Option<String> = connection
        .query_row(
            "SELECT ts.task_id
             FROM timer_state ts
             INNER JOIN tasks t ON t.id = ts.task_id
             WHERE ts.id = 'workspace-active'
               AND t.project_id = ?1
               AND t.deleted_at IS NULL",
            [project_id],
            |row| row.get(0),
        )
        .optional()?;

    if active_task_id.is_some() {
        return Err(AppError::InvalidInput(
            "stop the active timer before deleting this project".into(),
        ));
    }

    Ok(())
}

fn validate_task_parent_graph(connection: &Connection, project_id: &str) -> Result<(), AppError> {
    let mut statement = connection.prepare(
        "SELECT id, parent_id
         FROM tasks
         WHERE project_id = ?1 AND deleted_at IS NULL",
    )?;
    let rows = statement.query_map([project_id], |row| {
        Ok((row.get::<_, String>(0)?, row.get::<_, Option<String>>(1)?))
    })?;
    let parents = rows
        .collect::<Result<Vec<_>, _>>()?
        .into_iter()
        .collect::<HashMap<_, _>>();
    validate_task_parent_map(&parents)
}

fn validate_task_parent_map(parents: &HashMap<String, Option<String>>) -> Result<(), AppError> {
    let mut resolved_depths = HashMap::<String, usize>::new();
    for task_id in parents.keys() {
        if resolved_depths.contains_key(task_id) {
            continue;
        }
        let mut chain = Vec::new();
        let mut chain_positions = HashMap::new();
        let mut cursor = task_id.clone();
        let base_depth;

        loop {
            if let Some(depth) = resolved_depths.get(&cursor).copied() {
                base_depth = depth;
                break;
            }
            if chain_positions
                .insert(cursor.clone(), chain.len())
                .is_some()
            {
                return Err(AppError::InvalidInput(
                    "task hierarchy contains a cycle".into(),
                ));
            }
            chain.push(cursor.clone());
            let Some(parent_id) = parents.get(&cursor).and_then(Clone::clone) else {
                base_depth = 0;
                break;
            };
            if !parents.contains_key(&parent_id) {
                return Err(AppError::InvalidInput(format!(
                    "task parent is not live in the same project: {parent_id}"
                )));
            }
            cursor = parent_id;
        }

        let mut depth = base_depth;
        for resolved_id in chain.into_iter().rev() {
            depth = depth
                .checked_add(1)
                .ok_or_else(|| AppError::InvalidInput("task hierarchy depth overflow".into()))?;
            if depth > MAX_TASK_PARENT_DEPTH {
                return Err(AppError::InvalidInput(format!(
                    "task hierarchy exceeds the maximum depth of {MAX_TASK_PARENT_DEPTH}"
                )));
            }
            resolved_depths.insert(resolved_id, depth);
        }
    }

    Ok(())
}

fn validate_task_dependency_graph(
    connection: &Connection,
    project_id: &str,
) -> Result<(), AppError> {
    let task_ids = live_project_task_ids(connection, project_id)?;
    let adjacency = live_dependency_adjacency(connection, project_id)?;
    let mut indegree = task_ids
        .iter()
        .map(|task_id| (task_id.clone(), 0_usize))
        .collect::<HashMap<_, _>>();

    for successors in adjacency.values() {
        for successor_id in successors {
            if let Some(value) = indegree.get_mut(successor_id) {
                *value += 1;
            }
        }
    }

    let mut queue = indegree
        .iter()
        .filter_map(|(task_id, degree)| (*degree == 0).then(|| task_id.clone()))
        .collect::<Vec<_>>();
    let mut visited_count = 0_usize;

    while let Some(task_id) = queue.pop() {
        visited_count += 1;
        for successor_id in adjacency.get(&task_id).into_iter().flatten() {
            if let Some(value) = indegree.get_mut(successor_id) {
                *value -= 1;
                if *value == 0 {
                    queue.push(successor_id.clone());
                }
            }
        }
    }

    if visited_count != indegree.len() {
        return Err(AppError::InvalidInput(
            "task dependency graph contains a cycle".into(),
        ));
    }

    Ok(())
}

fn live_project_task_ids(
    connection: &Connection,
    project_id: &str,
) -> Result<HashSet<String>, AppError> {
    let mut statement = connection.prepare(
        "SELECT id
         FROM tasks
         WHERE project_id = ?1 AND deleted_at IS NULL",
    )?;
    let rows = statement.query_map([project_id], |row| row.get(0))?;
    rows.collect::<Result<HashSet<_>, _>>().map_err(Into::into)
}

fn live_dependency_adjacency(
    connection: &Connection,
    project_id: &str,
) -> Result<HashMap<String, Vec<String>>, AppError> {
    let mut statement = connection.prepare(
        "SELECT td.predecessor_id, td.successor_id, predecessor.project_id, successor.project_id
         FROM task_dependencies td
         INNER JOIN tasks predecessor
           ON predecessor.id = td.predecessor_id
          AND predecessor.deleted_at IS NULL
         INNER JOIN tasks successor
           ON successor.id = td.successor_id
          AND successor.deleted_at IS NULL
         WHERE td.deleted_at IS NULL
           AND (predecessor.project_id = ?1 OR successor.project_id = ?1)",
    )?;
    let rows = statement.query_map([project_id], |row| {
        Ok((
            row.get::<_, String>(0)?,
            row.get::<_, String>(1)?,
            row.get::<_, String>(2)?,
            row.get::<_, String>(3)?,
        ))
    })?;
    let mut adjacency = HashMap::<String, Vec<String>>::new();

    for row in rows {
        let (predecessor_id, successor_id, predecessor_project_id, successor_project_id) = row?;
        if predecessor_project_id != successor_project_id || predecessor_project_id != project_id {
            return Err(AppError::InvalidInput(
                "task dependencies must stay within the same project".into(),
            ));
        }
        adjacency
            .entry(predecessor_id)
            .or_default()
            .push(successor_id);
    }

    Ok(adjacency)
}

fn dependency_path_exists(
    adjacency: &HashMap<String, Vec<String>>,
    start_id: &str,
    target_id: &str,
) -> bool {
    let mut stack = vec![start_id.to_string()];
    let mut seen = HashSet::new();

    while let Some(task_id) = stack.pop() {
        if task_id == target_id {
            return true;
        }
        if !seen.insert(task_id.clone()) {
            continue;
        }
        if let Some(successors) = adjacency.get(&task_id) {
            stack.extend(successors.iter().cloned());
        }
    }

    false
}

fn current_version(connection: &Connection, table: &str, entity_id: &str) -> Result<i64, AppError> {
    let sql = format!("SELECT version FROM {table} WHERE id = ?1 AND deleted_at IS NULL");
    connection
        .query_row(sql.as_str(), [entity_id], |row| row.get(0))
        .map_err(|_| AppError::InvalidInput(format!("{table} entity does not exist: {entity_id}")))
}

fn checked_increment_version(version: i64, entity: &str) -> Result<i64, AppError> {
    version.checked_add(1).ok_or_else(|| {
        AppError::InvalidInput(format!("{entity} version cannot be incremented safely"))
    })
}

fn next_task_position(connection: &Connection, project_id: &str) -> Result<i64, AppError> {
    connection
        .query_row(
            "SELECT COALESCE(MAX(position), 0) + 1000 FROM tasks WHERE project_id = ?1 AND deleted_at IS NULL",
            [project_id],
            |row| row.get(0),
        )
        .optional()?
        .unwrap_or(1000)
        .pipe(Ok)
}

fn ensure_update_applied(
    rows_affected: usize,
    entity_name: &str,
    entity_id: &str,
) -> Result<(), AppError> {
    if rows_affected == 0 {
        return Err(AppError::InvalidInput(format!(
            "{entity_name} does not exist: {entity_id}"
        )));
    }

    Ok(())
}

fn append_change_log(
    connection: &Connection,
    entity_type: &str,
    entity_id: &str,
    operation: &str,
    field_changes: Option<&serde_json::Value>,
    device_id: &str,
    version: i64,
) -> Result<(), AppError> {
    connection.execute(
        "INSERT INTO change_log (
            id, entity_type, entity_id, operation, field_changes, device_id, actor_id, timestamp, version
         ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, NULL, ?7, ?8)",
        params![
            Uuid::new_v4().to_string(),
            entity_type,
            entity_id,
            operation,
            field_changes.map(|value| value.to_string()),
            device_id,
            now_ms(),
            version
        ],
    )?;
    Ok(())
}

fn run_migrations(connection: &Connection) -> Result<(), AppError> {
    let current_version: i64 = connection.query_row("PRAGMA user_version", [], |row| row.get(0))?;
    if current_version < 1 {
        connection.execute_batch(MIGRATION_0001)?;
        connection.pragma_update(None, "user_version", 1_i64)?;
    }
    if current_version < 2 {
        reject_legacy_placeholder_recurring_rules(connection)?;
        connection.execute_batch(MIGRATION_0002)?;
        connection.pragma_update(None, "user_version", 2_i64)?;
    }
    if current_version < 3 {
        connection.execute_batch(MIGRATION_0003)?;
        connection.pragma_update(None, "user_version", 3_i64)?;
    }
    if current_version < 4 {
        connection.execute_batch(MIGRATION_0004)?;
        connection.pragma_update(None, "user_version", 4_i64)?;
    }
    if current_version < 5 {
        connection.execute_batch(MIGRATION_0005)?;
        connection.pragma_update(None, "user_version", 5_i64)?;
    }
    if current_version < 6 {
        connection.execute_batch(MIGRATION_0006)?;
        connection.pragma_update(None, "user_version", LATEST_SCHEMA_VERSION)?;
    }
    seed_project_templates(connection)?;
    Ok(())
}

fn reject_legacy_placeholder_recurring_rules(connection: &Connection) -> Result<(), AppError> {
    let recurring_rule_count: i64 =
        connection.query_row("SELECT COUNT(*) FROM recurring_task_rules", [], |row| {
            row.get(0)
        })?;
    if recurring_rule_count > 0 {
        return Err(AppError::InvalidInput(
            "workspace schema 1 contains placeholder recurring_task_rules rows that cannot be migrated automatically".into(),
        ));
    }
    Ok(())
}

fn seed_project_templates(connection: &Connection) -> Result<(), AppError> {
    let templates: [(
        &str,
        &str,
        Option<&str>,
        Option<&str>,
        &str,
        Option<&str>,
        serde_json::Value,
    ); 6] = [
        (
            "blank",
            "Blank",
            Some("Start from an empty delivery workspace."),
            Some("general"),
            r#"["backlog","todo","in_progress","review","done"]"#,
            Some(r##"[{"name":"Priority","color":"#f4c76c"},{"name":"Field","color":"#2aa7b5"}]"##),
            serde_json::json!({
                "starter_tasks": [],
                "starter_milestones": []
            }),
        ),
        (
            "software-sprint",
            "Software Sprint",
            Some("Backlog, implementation, QA, and release scaffolding."),
            Some("software"),
            r#"["backlog","todo","in_progress","review","done"]"#,
            Some(
                r##"[{"name":"Bug","color":"#e76f51"},{"name":"Feature","color":"#2aa7b5"},{"name":"QA","color":"#7ecfbe"}]"##,
            ),
            serde_json::json!({
                "starter_tasks": [
                    {"title":"Sprint planning", "status":"todo", "priority":"high"},
                    {"title":"Implementation", "status":"in_progress", "priority":"medium"},
                    {"title":"QA sweep", "status":"review", "priority":"medium"}
                ],
                "starter_milestones": [
                    {"title":"Sprint demo", "status":"pending"},
                    {"title":"Release readiness", "status":"pending"}
                ]
            }),
        ),
        (
            "ngo",
            "NGO Program",
            Some("Field delivery, donor reporting, and milestone scaffolding."),
            Some("ngo"),
            r#"["backlog","todo","in_progress","review","done"]"#,
            Some(
                r##"[{"name":"Donor","color":"#f4c76c"},{"name":"Field","color":"#2aa7b5"},{"name":"Report","color":"#7ecfbe"}]"##,
            ),
            serde_json::json!({
                "starter_tasks": [
                    {"title":"Community kickoff", "status":"todo", "priority":"high"},
                    {"title":"Field execution", "status":"in_progress", "priority":"medium"},
                    {"title":"Donor report draft", "status":"review", "priority":"high"}
                ],
                "starter_milestones": [
                    {"title":"Field launch", "status":"pending"},
                    {"title":"Donor submission", "status":"pending"}
                ]
            }),
        ),
        (
            "construction",
            "Construction Delivery",
            Some("Site planning, procurement, and handover scaffolding."),
            Some("construction"),
            r#"["backlog","todo","in_progress","review","done"]"#,
            Some(
                r##"[{"name":"Site","color":"#f4c76c"},{"name":"Procurement","color":"#2aa7b5"},{"name":"Safety","color":"#e76f51"}]"##,
            ),
            serde_json::json!({
                "starter_tasks": [
                    {"title":"Site mobilization", "status":"todo", "priority":"high"},
                    {"title":"Material procurement", "status":"in_progress", "priority":"high"},
                    {"title":"Quality inspection", "status":"review", "priority":"medium"}
                ],
                "starter_milestones": [
                    {"title":"Foundation complete", "status":"pending"},
                    {"title":"Client handover", "status":"pending"}
                ]
            }),
        ),
        (
            "agriculture",
            "Agriculture Program",
            Some("Season planning, field execution, and harvest reporting."),
            Some("agriculture"),
            r#"["backlog","todo","in_progress","review","done"]"#,
            Some(
                r##"[{"name":"Field","color":"#2aa7b5"},{"name":"Input","color":"#7ecfbe"},{"name":"Harvest","color":"#f4c76c"}]"##,
            ),
            serde_json::json!({
                "starter_tasks": [
                    {"title":"Season kickoff", "status":"todo", "priority":"high"},
                    {"title":"Field monitoring", "status":"in_progress", "priority":"medium"},
                    {"title":"Yield review", "status":"review", "priority":"medium"}
                ],
                "starter_milestones": [
                    {"title":"Planting complete", "status":"pending"},
                    {"title":"Harvest report", "status":"pending"}
                ]
            }),
        ),
        (
            "government",
            "Government Delivery",
            Some("Approval gates, implementation tracking, and public reporting."),
            Some("government"),
            r#"["backlog","todo","in_progress","review","done"]"#,
            Some(
                r##"[{"name":"Approval","color":"#f4c76c"},{"name":"Policy","color":"#7ecfbe"},{"name":"Field","color":"#2aa7b5"}]"##,
            ),
            serde_json::json!({
                "starter_tasks": [
                    {"title":"Stakeholder alignment", "status":"todo", "priority":"high"},
                    {"title":"Implementation rollout", "status":"in_progress", "priority":"medium"},
                    {"title":"Public status brief", "status":"review", "priority":"medium"}
                ],
                "starter_milestones": [
                    {"title":"Approval received", "status":"pending"},
                    {"title":"Public launch", "status":"pending"}
                ]
            }),
        ),
    ];

    for (id, name, description, sector, columns_json, default_labels_json, metadata) in templates {
        connection.execute(
            "INSERT OR IGNORE INTO project_templates (
                id, name, description, sector, columns_json, default_labels_json, metadata
             ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
            params![
                id,
                name,
                description,
                sector,
                columns_json,
                default_labels_json,
                metadata.to_string()
            ],
        )?;
    }

    Ok(())
}

fn apply_project_template(
    connection: &Connection,
    project_id: &str,
    template_id: &str,
    device_id: &str,
    now: i64,
) -> Result<(), AppError> {
    let template: (Option<String>, String) = connection
        .query_row(
            "SELECT default_labels_json, metadata FROM project_templates WHERE id = ?1",
            [template_id],
            |row| Ok((row.get(0)?, row.get(1)?)),
        )
        .map_err(|_| AppError::InvalidInput(format!("template does not exist: {template_id}")))?;

    if let Some(default_labels_json) = template.0 {
        let labels: Vec<serde_json::Value> =
            serde_json::from_str(&default_labels_json).unwrap_or_default();
        for label in labels {
            let label_id = Uuid::new_v4().to_string();
            let name = label
                .get("name")
                .and_then(serde_json::Value::as_str)
                .unwrap_or("Template label");
            let color = label
                .get("color")
                .and_then(serde_json::Value::as_str)
                .unwrap_or("#7ecfbe");
            connection.execute(
                "INSERT INTO labels (
                    id, name, color, project_id, device_id, version, deleted_at,
                    created_by, updated_by, created_at, updated_at
                ) VALUES (?1, ?2, ?3, ?4, ?5, 1, NULL, NULL, NULL, ?6, ?6)",
                params![label_id, name, color, project_id, device_id, now],
            )?;
            append_change_log(
                connection,
                "labels",
                &label_id,
                "insert",
                Some(&serde_json::json!({
                    "name": name,
                    "color": color,
                    "project_id": project_id
                })),
                device_id,
                1,
            )?;
        }
    }

    let metadata: serde_json::Value = serde_json::from_str(&template.1).unwrap_or_default();
    if let Some(tasks) = metadata
        .get("starter_tasks")
        .and_then(serde_json::Value::as_array)
    {
        let mut next_position = next_task_position(connection, project_id)?;
        for task in tasks {
            let task_id = Uuid::new_v4().to_string();
            let title = task
                .get("title")
                .and_then(serde_json::Value::as_str)
                .unwrap_or("Template task");
            let status = task
                .get("status")
                .and_then(serde_json::Value::as_str)
                .unwrap_or("backlog");
            let priority = task
                .get("priority")
                .and_then(serde_json::Value::as_str)
                .unwrap_or("medium");
            connection.execute(
                "INSERT INTO tasks (
                    id, project_id, parent_id, title, description, status, priority, position,
                    assignee_id, start_date, due_date, estimated_minutes, recurrence_rule_id,
                    recurrence_key, metadata, device_id, version, deleted_at, created_by,
                    updated_by, created_at, updated_at
                ) VALUES (?1, ?2, NULL, ?3, NULL, ?4, ?5, ?6, NULL, NULL, NULL, NULL, NULL, NULL, '{}', ?7, 1, NULL, NULL, NULL, ?8, ?8)",
                params![task_id, project_id, title, status, priority, next_position, device_id, now],
            )?;
            append_change_log(
                connection,
                "tasks",
                &task_id,
                "insert",
                Some(&serde_json::json!({
                    "project_id": project_id,
                    "parent_id": serde_json::Value::Null,
                    "title": title,
                    "description": serde_json::Value::Null,
                    "status": status,
                    "priority": priority,
                    "position": next_position
                })),
                device_id,
                1,
            )?;
            next_position += 1000;
        }
    }

    if let Some(milestones) = metadata
        .get("starter_milestones")
        .and_then(serde_json::Value::as_array)
    {
        for milestone in milestones {
            let milestone_id = Uuid::new_v4().to_string();
            let title = milestone
                .get("title")
                .and_then(serde_json::Value::as_str)
                .unwrap_or("Template milestone");
            let status = milestone
                .get("status")
                .and_then(serde_json::Value::as_str)
                .unwrap_or("pending");
            connection.execute(
                "INSERT INTO milestones (
                    id, project_id, title, due_date, status, device_id,
                    version, deleted_at, created_by, updated_by, created_at
                ) VALUES (?1, ?2, ?3, NULL, ?4, ?5, 1, NULL, NULL, NULL, ?6)",
                params![milestone_id, project_id, title, status, device_id, now],
            )?;
            append_change_log(
                connection,
                "milestones",
                &milestone_id,
                "insert",
                Some(&serde_json::json!({
                    "project_id": project_id,
                    "title": title,
                    "due_date": serde_json::Value::Null,
                    "status": status
                })),
                device_id,
                1,
            )?;
        }
    }

    Ok(())
}

fn fetch_timer_state(connection: &Connection) -> Result<Option<TimerStateSummary>, AppError> {
    connection
        .query_row(
            "SELECT ts.task_id, t.title, ts.member_id, ts.state, ts.started_at, ts.paused_at, ts.accumulated_ms
             FROM timer_state ts
             INNER JOIN tasks t ON t.id = ts.task_id
             WHERE ts.id = 'workspace-active'",
            [],
            |row| {
                Ok(TimerStateSummary {
                    task_id: row.get(0)?,
                    task_title: row.get(1)?,
                    member_id: row.get(2)?,
                    state: row.get(3)?,
                    started_at: row.get(4)?,
                    paused_at: row.get(5)?,
                    accumulated_ms: row.get(6)?,
                })
            },
        )
        .optional()
        .map_err(Into::into)
}

fn read_app_setting(connection: &Connection, key: &str) -> Result<Option<String>, AppError> {
    connection
        .query_row(
            "SELECT value FROM app_settings WHERE key = ?1",
            [key],
            |row| row.get(0),
        )
        .optional()
        .map_err(Into::into)
}

fn upsert_app_setting_value(
    connection: &Connection,
    key: &str,
    value: &str,
) -> Result<(), AppError> {
    connection.execute(
        "INSERT INTO app_settings (key, value)
         VALUES (?1, ?2)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value",
        params![key, value],
    )?;

    Ok(())
}

const APP_LOCK_PIN_ITERATIONS: u32 = 100_000;

fn hex_encode(bytes: &[u8]) -> String {
    let mut out = String::with_capacity(bytes.len() * 2);
    for byte in bytes {
        out.push_str(&format!("{byte:02x}"));
    }
    out
}

fn hex_value(byte: u8) -> Option<u8> {
    match byte {
        b'0'..=b'9' => Some(byte - b'0'),
        b'a'..=b'f' => Some(byte - b'a' + 10),
        b'A'..=b'F' => Some(byte - b'A' + 10),
        _ => None,
    }
}

fn hex_decode(value: &str) -> Option<Vec<u8>> {
    let bytes = value.as_bytes();
    if bytes.len() % 2 != 0 {
        return None;
    }
    let mut out = Vec::with_capacity(bytes.len() / 2);
    for chunk in bytes.chunks_exact(2) {
        let high = hex_value(chunk[0])?;
        let low = hex_value(chunk[1])?;
        out.push((high << 4) | low);
    }
    Some(out)
}

fn compute_pin_hash(pin: &str, salt: &[u8], iterations: u32) -> [u8; 32] {
    let mut current = {
        let mut digest = Sha256::new();
        digest.update(salt);
        digest.update(pin.as_bytes());
        digest.finalize()
    };
    for _ in 1..iterations {
        let mut digest = Sha256::new();
        digest.update(&current);
        current = digest.finalize();
    }
    let mut out = [0u8; 32];
    out.copy_from_slice(&current);
    out
}

fn constant_time_eq(a: &[u8], b: &[u8]) -> bool {
    let mut diff = 0u8;
    let shared = a.len().min(b.len());
    for index in 0..shared {
        diff |= a[index] ^ b[index];
    }
    diff |= u8::from(a.len() != b.len());
    diff == 0
}

fn verify_pin_against_stored(stored: &str, candidate: &str) -> bool {
    let parts: Vec<&str> = stored.split('$').collect();
    if parts.len() != 3 {
        return false;
    }
    let iterations = match parts[0].parse::<u32>() {
        Ok(value) => value,
        Err(_) => return false,
    };
    let salt = match hex_decode(parts[1]) {
        Some(value) if !value.is_empty() => value,
        _ => return false,
    };
    let expected = match hex_decode(parts[2]) {
        Some(value) => value,
        None => return false,
    };
    let computed = compute_pin_hash(candidate, &salt, iterations);
    constant_time_eq(&computed, &expected)
}

fn list_budget_category_records(
    connection: &Connection,
    project_id: &str,
) -> Result<Vec<BudgetCategoryRecord>, AppError> {
    let mut statement = connection.prepare(
        "SELECT id, project_id, name, amount_minor, notes, sort_order, device_id, version,
                deleted_at, created_by, updated_by, created_at, updated_at
         FROM budget_categories
         WHERE project_id = ?1
         ORDER BY sort_order ASC, created_at ASC",
    )?;
    let rows = statement.query_map([project_id], |row| {
        Ok(BudgetCategoryRecord {
            id: row.get(0)?,
            project_id: row.get(1)?,
            name: row.get(2)?,
            amount_minor: row.get(3)?,
            notes: row.get(4)?,
            sort_order: row.get(5)?,
            device_id: row.get(6)?,
            version: row.get(7)?,
            deleted_at: row.get(8)?,
            created_by: row.get(9)?,
            updated_by: row.get(10)?,
            created_at: row.get(11)?,
            updated_at: row.get(12)?,
        })
    })?;
    rows.collect::<Result<Vec<_>, _>>().map_err(Into::into)
}

fn list_budget_allocation_records(
    connection: &Connection,
    project_id: &str,
) -> Result<Vec<BudgetAllocationRecord>, AppError> {
    let mut statement = connection.prepare(
        "SELECT id, project_id, category_id, donor_name, amount_minor, notes, device_id, version,
                deleted_at, created_by, updated_by, created_at, updated_at
         FROM budget_allocations
         WHERE project_id = ?1
         ORDER BY created_at ASC, donor_name ASC",
    )?;
    let rows = statement.query_map([project_id], |row| {
        Ok(BudgetAllocationRecord {
            id: row.get(0)?,
            project_id: row.get(1)?,
            category_id: row.get(2)?,
            donor_name: row.get(3)?,
            amount_minor: row.get(4)?,
            notes: row.get(5)?,
            device_id: row.get(6)?,
            version: row.get(7)?,
            deleted_at: row.get(8)?,
            created_by: row.get(9)?,
            updated_by: row.get(10)?,
            created_at: row.get(11)?,
            updated_at: row.get(12)?,
        })
    })?;
    rows.collect::<Result<Vec<_>, _>>().map_err(Into::into)
}

fn list_budget_expense_entry_records(
    connection: &Connection,
    project_id: &str,
) -> Result<Vec<BudgetExpenseEntryRecord>, AppError> {
    let mut statement = connection.prepare(
        "SELECT id, project_id, category_id, donor_name, description, amount_minor, spent_on,
                notes, device_id, version, deleted_at, created_by, updated_by, created_at,
                updated_at
         FROM budget_expense_entries
         WHERE project_id = ?1 AND deleted_at IS NULL
         ORDER BY spent_on DESC, created_at DESC",
    )?;
    let rows = statement.query_map([project_id], |row| {
        Ok(BudgetExpenseEntryRecord {
            id: row.get(0)?,
            project_id: row.get(1)?,
            category_id: row.get(2)?,
            donor_name: row.get(3)?,
            description: row.get(4)?,
            amount_minor: row.get(5)?,
            spent_on: row.get(6)?,
            notes: row.get(7)?,
            device_id: row.get(8)?,
            version: row.get(9)?,
            deleted_at: row.get(10)?,
            created_by: row.get(11)?,
            updated_by: row.get(12)?,
            created_at: row.get(13)?,
            updated_at: row.get(14)?,
        })
    })?;
    rows.collect::<Result<Vec<_>, _>>().map_err(Into::into)
}

fn list_budget_expense_entry_records_any(
    connection: &Connection,
    project_id: &str,
) -> Result<Vec<BudgetExpenseEntryRecord>, AppError> {
    let mut statement = connection.prepare(
        "SELECT id, project_id, category_id, donor_name, description, amount_minor, spent_on,
                notes, device_id, version, deleted_at, created_by, updated_by, created_at,
                updated_at
         FROM budget_expense_entries
         WHERE project_id = ?1
         ORDER BY spent_on DESC, created_at DESC",
    )?;
    let rows = statement.query_map([project_id], |row| {
        Ok(BudgetExpenseEntryRecord {
            id: row.get(0)?,
            project_id: row.get(1)?,
            category_id: row.get(2)?,
            donor_name: row.get(3)?,
            description: row.get(4)?,
            amount_minor: row.get(5)?,
            spent_on: row.get(6)?,
            notes: row.get(7)?,
            device_id: row.get(8)?,
            version: row.get(9)?,
            deleted_at: row.get(10)?,
            created_by: row.get(11)?,
            updated_by: row.get(12)?,
            created_at: row.get(13)?,
            updated_at: row.get(14)?,
        })
    })?;
    rows.collect::<Result<Vec<_>, _>>().map_err(Into::into)
}

fn list_live_budget_allocation_ids_for_category(
    connection: &Connection,
    category_id: &str,
) -> Result<Vec<String>, AppError> {
    let mut statement = connection.prepare(
        "SELECT id
         FROM budget_allocations
         WHERE category_id = ?1 AND deleted_at IS NULL
         ORDER BY created_at ASC",
    )?;
    let rows = statement.query_map([category_id], |row| row.get(0))?;
    rows.collect::<Result<Vec<_>, _>>().map_err(Into::into)
}

fn list_live_budget_expense_entry_ids_for_category(
    connection: &Connection,
    category_id: &str,
) -> Result<Vec<String>, AppError> {
    let mut statement = connection.prepare(
        "SELECT id
         FROM budget_expense_entries
         WHERE category_id = ?1 AND deleted_at IS NULL
         ORDER BY spent_on DESC, created_at DESC",
    )?;
    let rows = statement.query_map([category_id], |row| row.get(0))?;
    rows.collect::<Result<Vec<_>, _>>().map_err(Into::into)
}

fn fetch_budget_category_record(
    connection: &Connection,
    category_id: &str,
) -> Result<BudgetCategoryRecord, AppError> {
    connection
        .query_row(
            "SELECT id, project_id, name, amount_minor, notes, sort_order, device_id, version,
                    deleted_at, created_by, updated_by, created_at, updated_at
             FROM budget_categories
             WHERE id = ?1 AND deleted_at IS NULL",
            [category_id],
            |row| {
                Ok(BudgetCategoryRecord {
                    id: row.get(0)?,
                    project_id: row.get(1)?,
                    name: row.get(2)?,
                    amount_minor: row.get(3)?,
                    notes: row.get(4)?,
                    sort_order: row.get(5)?,
                    device_id: row.get(6)?,
                    version: row.get(7)?,
                    deleted_at: row.get(8)?,
                    created_by: row.get(9)?,
                    updated_by: row.get(10)?,
                    created_at: row.get(11)?,
                    updated_at: row.get(12)?,
                })
            },
        )
        .map_err(|_| {
            AppError::InvalidInput(format!("budget category does not exist: {category_id}"))
        })
}

fn fetch_budget_category_record_any(
    connection: &Connection,
    category_id: &str,
) -> Result<BudgetCategoryRecord, AppError> {
    connection
        .query_row(
            "SELECT id, project_id, name, amount_minor, notes, sort_order, device_id, version,
                    deleted_at, created_by, updated_by, created_at, updated_at
             FROM budget_categories
             WHERE id = ?1",
            [category_id],
            |row| {
                Ok(BudgetCategoryRecord {
                    id: row.get(0)?,
                    project_id: row.get(1)?,
                    name: row.get(2)?,
                    amount_minor: row.get(3)?,
                    notes: row.get(4)?,
                    sort_order: row.get(5)?,
                    device_id: row.get(6)?,
                    version: row.get(7)?,
                    deleted_at: row.get(8)?,
                    created_by: row.get(9)?,
                    updated_by: row.get(10)?,
                    created_at: row.get(11)?,
                    updated_at: row.get(12)?,
                })
            },
        )
        .map_err(|_| {
            AppError::InvalidInput(format!("budget category does not exist: {category_id}"))
        })
}

fn fetch_budget_allocation_record(
    connection: &Connection,
    allocation_id: &str,
) -> Result<BudgetAllocationRecord, AppError> {
    connection
        .query_row(
            "SELECT id, project_id, category_id, donor_name, amount_minor, notes, device_id, version,
                    deleted_at, created_by, updated_by, created_at, updated_at
             FROM budget_allocations
             WHERE id = ?1",
            [allocation_id],
            |row| {
                Ok(BudgetAllocationRecord {
                    id: row.get(0)?,
                    project_id: row.get(1)?,
                    category_id: row.get(2)?,
                    donor_name: row.get(3)?,
                    amount_minor: row.get(4)?,
                    notes: row.get(5)?,
                    device_id: row.get(6)?,
                    version: row.get(7)?,
                    deleted_at: row.get(8)?,
                    created_by: row.get(9)?,
                    updated_by: row.get(10)?,
                    created_at: row.get(11)?,
                    updated_at: row.get(12)?,
                })
            },
        )
            .map_err(|_| {
            AppError::InvalidInput(format!("budget allocation does not exist: {allocation_id}"))
        })
}

fn fetch_budget_expense_entry_record(
    connection: &Connection,
    expense_id: &str,
) -> Result<BudgetExpenseEntryRecord, AppError> {
    connection
        .query_row(
            "SELECT id, project_id, category_id, donor_name, description, amount_minor, spent_on,
                    notes, device_id, version, deleted_at, created_by, updated_by, created_at,
                    updated_at
             FROM budget_expense_entries
             WHERE id = ?1",
            [expense_id],
            |row| {
                Ok(BudgetExpenseEntryRecord {
                    id: row.get(0)?,
                    project_id: row.get(1)?,
                    category_id: row.get(2)?,
                    donor_name: row.get(3)?,
                    description: row.get(4)?,
                    amount_minor: row.get(5)?,
                    spent_on: row.get(6)?,
                    notes: row.get(7)?,
                    device_id: row.get(8)?,
                    version: row.get(9)?,
                    deleted_at: row.get(10)?,
                    created_by: row.get(11)?,
                    updated_by: row.get(12)?,
                    created_at: row.get(13)?,
                    updated_at: row.get(14)?,
                })
            },
        )
        .map_err(|_| {
            AppError::InvalidInput(format!("budget expense entry does not exist: {expense_id}"))
        })
}

fn list_active_recurring_task_rules(
    connection: &Connection,
    project_id: &str,
) -> Result<Vec<RecurringTaskRuleSummary>, AppError> {
    let mut statement = connection.prepare(
        "SELECT id, project_id, title, description, status, priority, assignee_id,
                estimated_minutes, frequency, interval_count, next_run_date, last_run_date,
                start_date_offset_days, due_date_offset_days, active, created_at, updated_at
         FROM recurring_task_rules
         WHERE project_id = ?1 AND active = 1
         ORDER BY next_run_date ASC, created_at ASC",
    )?;
    let rows = statement.query_map([project_id], map_recurring_task_rule_summary)?;
    rows.collect::<Result<Vec<_>, _>>().map_err(Into::into)
}

fn list_recurring_task_rule_records(
    connection: &Connection,
    project_id: &str,
) -> Result<Vec<RecurringTaskRuleRecord>, AppError> {
    let mut statement = connection.prepare(
        "SELECT id, project_id, title, description, status, priority, assignee_id,
                estimated_minutes, frequency, interval_count, next_run_date, last_run_date,
                start_date_offset_days, due_date_offset_days, active, device_id, version,
                deleted_at, created_by, updated_by, created_at, updated_at
         FROM recurring_task_rules
         WHERE project_id = ?1
         ORDER BY created_at ASC",
    )?;
    let rows = statement.query_map([project_id], map_recurring_task_rule_record)?;
    rows.collect::<Result<Vec<_>, _>>().map_err(Into::into)
}

fn fetch_recurring_task_rule_record(
    connection: &Connection,
    rule_id: &str,
) -> Result<RecurringTaskRuleRecord, AppError> {
    connection
        .query_row(
            "SELECT id, project_id, title, description, status, priority, assignee_id,
                    estimated_minutes, frequency, interval_count, next_run_date, last_run_date,
                    start_date_offset_days, due_date_offset_days, active, device_id, version,
                    deleted_at, created_by, updated_by, created_at, updated_at
             FROM recurring_task_rules
             WHERE id = ?1",
            [rule_id],
            map_recurring_task_rule_record,
        )
        .map_err(|_| {
            AppError::InvalidInput(format!("recurring task rule does not exist: {rule_id}"))
        })
}

fn map_recurring_task_rule_record(row: &Row<'_>) -> rusqlite::Result<RecurringTaskRuleRecord> {
    Ok(RecurringTaskRuleRecord {
        id: row.get(0)?,
        project_id: row.get(1)?,
        title: row.get(2)?,
        description: row.get(3)?,
        status: row.get(4)?,
        priority: row.get(5)?,
        assignee_id: row.get(6)?,
        estimated_minutes: row.get(7)?,
        frequency: row.get(8)?,
        interval_count: row.get(9)?,
        next_run_date: row.get(10)?,
        last_run_date: row.get(11)?,
        start_date_offset_days: row.get(12)?,
        due_date_offset_days: row.get(13)?,
        active: row.get::<_, i64>(14)? != 0,
        device_id: row.get(15)?,
        version: row.get(16)?,
        deleted_at: row.get(17)?,
        created_by: row.get(18)?,
        updated_by: row.get(19)?,
        created_at: row.get(20)?,
        updated_at: row.get(21)?,
    })
}

fn list_due_recurring_rules(
    connection: &Connection,
    today_iso: &str,
) -> Result<Vec<RecurringTaskRuleSummary>, AppError> {
    let mut statement = connection.prepare(
        "SELECT r.id, r.project_id, r.title, r.description, r.status, r.priority, r.assignee_id,
                r.estimated_minutes, r.frequency, r.interval_count, r.next_run_date,
                r.last_run_date, r.start_date_offset_days, r.due_date_offset_days, r.active,
                r.created_at, r.updated_at
         FROM recurring_task_rules r
         INNER JOIN projects p ON p.id = r.project_id
         WHERE r.active = 1
           AND r.next_run_date <= ?1
           AND p.deleted_at IS NULL
         ORDER BY r.next_run_date ASC, r.created_at ASC",
    )?;
    let rows = statement.query_map([today_iso], map_recurring_task_rule_summary)?;
    rows.collect::<Result<Vec<_>, _>>().map_err(Into::into)
}

fn next_budget_category_sort_order(
    connection: &Connection,
    project_id: &str,
) -> Result<i64, AppError> {
    connection
        .query_row(
            "SELECT COALESCE(MAX(sort_order), -1) + 1
             FROM budget_categories
             WHERE project_id = ?1 AND deleted_at IS NULL",
            [project_id],
            |row| row.get(0),
        )
        .map_err(Into::into)
}

fn team_member_exists(connection: &Connection, member_id: &str) -> Result<bool, AppError> {
    connection
        .query_row(
            "SELECT 1 FROM team_members WHERE id = ?1 AND deleted_at IS NULL",
            [member_id],
            |_row| Ok(true),
        )
        .optional()
        .map(|result| result.unwrap_or(false))
        .map_err(Into::into)
}

fn recurrence_task_exists(
    connection: &Connection,
    rule_id: &str,
    recurrence_key: &str,
) -> Result<bool, AppError> {
    connection
        .query_row(
            "SELECT 1
             FROM tasks
             WHERE recurrence_rule_id = ?1
               AND recurrence_key = ?2
               AND deleted_at IS NULL",
            params![rule_id, recurrence_key],
            |_row| Ok(true),
        )
        .optional()
        .map(|result| result.unwrap_or(false))
        .map_err(Into::into)
}

fn ensure_supported_recurrence_frequency(frequency: &str) -> Result<(), AppError> {
    if matches!(frequency, "daily" | "weekly" | "monthly") {
        Ok(())
    } else {
        Err(AppError::InvalidInput(format!(
            "unsupported recurrence frequency: {frequency}"
        )))
    }
}

fn normalized_interval_count(interval_count: Option<i64>) -> Result<i64, AppError> {
    let value = interval_count.unwrap_or(1);
    if value <= 0 {
        Err(AppError::InvalidInput(
            "recurrence interval must be greater than zero".into(),
        ))
    } else {
        Ok(value)
    }
}

fn validate_recurrence_offsets(
    start_date_offset_days: i64,
    due_date_offset_days: Option<i64>,
) -> Result<(), AppError> {
    if let Some(due_date_offset_days) = due_date_offset_days {
        if due_date_offset_days < start_date_offset_days {
            return Err(AppError::InvalidInput(
                "due-date offset must not be earlier than the start-date offset".into(),
            ));
        }
    }

    Ok(())
}

fn parse_iso_date(value: &str) -> Result<NaiveDate, AppError> {
    NaiveDate::parse_from_str(value, "%Y-%m-%d")
        .map_err(|_| AppError::InvalidInput(format!("invalid ISO date: {value}")))
}

fn format_iso_date(value: NaiveDate) -> String {
    value.format("%Y-%m-%d").to_string()
}

fn shift_date(value: NaiveDate, offset_days: i64) -> Result<NaiveDate, AppError> {
    if offset_days >= 0 {
        value
            .checked_add_days(Days::new(offset_days as u64))
            .ok_or_else(|| AppError::State("date overflow while shifting recurrence".into()))
    } else {
        value
            .checked_sub_days(Days::new(offset_days.unsigned_abs()))
            .ok_or_else(|| AppError::State("date underflow while shifting recurrence".into()))
    }
}

fn advance_recurrence_date(
    value: NaiveDate,
    frequency: &str,
    interval_count: i64,
) -> Result<NaiveDate, AppError> {
    ensure_supported_recurrence_frequency(frequency)?;
    match frequency {
        "daily" => shift_date(value, interval_count),
        "weekly" => shift_date(
            value,
            interval_count.checked_mul(7).ok_or_else(|| {
                AppError::InvalidInput("weekly recurrence interval is too large".into())
            })?,
        ),
        "monthly" => value
            .checked_add_months(Months::new(u32::try_from(interval_count).map_err(
                |_| AppError::InvalidInput("monthly recurrence interval is too large".into()),
            )?))
            .ok_or_else(|| {
                AppError::State("date overflow while advancing monthly recurrence".into())
            }),
        _ => Err(AppError::InvalidInput(format!(
            "unsupported recurrence frequency: {frequency}"
        ))),
    }
}

fn map_recurring_task_rule_summary(row: &Row<'_>) -> rusqlite::Result<RecurringTaskRuleSummary> {
    Ok(RecurringTaskRuleSummary {
        id: row.get(0)?,
        project_id: row.get(1)?,
        title: row.get(2)?,
        description: row.get(3)?,
        status: row.get(4)?,
        priority: row.get(5)?,
        assignee_id: row.get(6)?,
        estimated_minutes: row.get(7)?,
        frequency: row.get(8)?,
        interval_count: row.get(9)?,
        next_run_date: row.get(10)?,
        last_run_date: row.get(11)?,
        start_date_offset_days: row.get(12)?,
        due_date_offset_days: row.get(13)?,
        active: row.get::<_, i64>(14)? != 0,
        created_at: row.get(15)?,
        updated_at: row.get(16)?,
    })
}

#[derive(Default)]
struct ReportTaskState {
    in_scope: bool,
    completed: bool,
    estimated_minutes: i64,
    last_completion_date: Option<NaiveDate>,
    last_completion_estimated_minutes: i64,
}

struct ProjectProgressReport {
    burndown: Vec<BurndownPoint>,
    burnup: Vec<BurnupPoint>,
    velocity: Vec<VelocityBucket>,
}

fn build_project_progress_report(
    entries: &[ChangeLogEntryRecord],
) -> Result<ProjectProgressReport, AppError> {
    let mut states = HashMap::<String, ReportTaskState>::new();
    let mut daily_deltas = BTreeMap::<NaiveDate, (i64, i64)>::new();

    for entry in entries {
        let event_date = utc_date_from_timestamp_ms(entry.timestamp)?;
        let payload = entry
            .field_changes
            .as_deref()
            .map(serde_json::from_str::<serde_json::Value>)
            .transpose()
            .map_err(|error| {
                AppError::State(format!(
                    "invalid task change-log payload for report reconstruction: {error}"
                ))
            })?;
        let state = states.entry(entry.entity_id.clone()).or_default();
        let payload_estimated = payload
            .as_ref()
            .and_then(|value| value.get("estimated_minutes"))
            .and_then(serde_json::Value::as_i64);
        if let Some(estimated_minutes) = payload_estimated {
            state.estimated_minutes = estimated_minutes.max(0);
            if state.completed {
                state.last_completion_estimated_minutes = state.estimated_minutes;
            }
        }

        match entry.operation.as_str() {
            "insert" => {
                let status = payload
                    .as_ref()
                    .and_then(|value| value.get("status"))
                    .and_then(serde_json::Value::as_str)
                    .unwrap_or("backlog");
                let completed = status == "done";
                let delta = daily_deltas.entry(event_date).or_insert((0, 0));
                if !state.in_scope {
                    delta.0 += 1;
                }
                if completed {
                    delta.1 += 1;
                    state.last_completion_date = Some(event_date);
                    state.last_completion_estimated_minutes = state.estimated_minutes;
                } else {
                    state.last_completion_date = None;
                    state.last_completion_estimated_minutes = 0;
                }
                state.in_scope = true;
                state.completed = completed;
            }
            "update" => {
                let maybe_status = payload
                    .as_ref()
                    .and_then(|value| value.get("status"))
                    .and_then(serde_json::Value::as_str);
                if let Some(status) = maybe_status {
                    let completed = status == "done";
                    if completed != state.completed {
                        let delta = daily_deltas.entry(event_date).or_insert((0, 0));
                        delta.1 += if completed { 1 } else { -1 };
                        state.completed = completed;
                        if completed {
                            state.last_completion_date = Some(event_date);
                            state.last_completion_estimated_minutes = state.estimated_minutes;
                        } else {
                            state.last_completion_date = None;
                            state.last_completion_estimated_minutes = 0;
                        }
                    }
                }
            }
            "delete" => {
                if state.in_scope {
                    let delta = daily_deltas.entry(event_date).or_insert((0, 0));
                    delta.0 -= 1;
                    if state.completed {
                        delta.1 -= 1;
                    }
                }
                state.in_scope = false;
                state.completed = false;
                state.last_completion_date = None;
                state.last_completion_estimated_minutes = 0;
            }
            _ => {}
        }
    }

    let today = today_utc_date();
    let mut burndown = Vec::new();
    let mut burnup = Vec::new();
    if let Some(first_date) = daily_deltas.keys().next().copied() {
        let last_date = daily_deltas
            .keys()
            .next_back()
            .copied()
            .map(|value| if value > today { value } else { today })
            .unwrap_or(today);
        let timeline_start = if last_date.signed_duration_since(first_date).num_days()
            >= MAX_REPORT_TIMELINE_DAYS as i64
        {
            last_date
                .checked_sub_days(Days::new(MAX_REPORT_TIMELINE_DAYS - 1))
                .ok_or_else(|| {
                    AppError::State("date underflow while capping report timeline".into())
                })?
        } else {
            first_date
        };
        let mut cursor = timeline_start;
        let mut scope_total = 0_i64;
        let mut completed_total = 0_i64;
        for (_, (scope_delta, completed_delta)) in daily_deltas.range(..timeline_start) {
            scope_total += scope_delta;
            completed_total += completed_delta;
        }
        loop {
            if let Some((scope_delta, completed_delta)) = daily_deltas.get(&cursor) {
                scope_total += scope_delta;
                completed_total += completed_delta;
            }
            burnup.push(BurnupPoint {
                date: format_iso_date(cursor),
                scope_total,
                completed_total,
            });
            burndown.push(BurndownPoint {
                date: format_iso_date(cursor),
                remaining_tasks: scope_total - completed_total,
            });
            if cursor >= last_date {
                break;
            }
            cursor = cursor
                .checked_add_days(Days::new(1))
                .ok_or_else(|| AppError::State("date overflow while building burndown".into()))?;
        }
    }

    let mut velocity_by_week = BTreeMap::<NaiveDate, (i64, i64)>::new();
    for state in states.values() {
        if state.in_scope && state.completed {
            if let Some(completion_date) = state.last_completion_date {
                let week_start = start_of_week(completion_date)?;
                let bucket = velocity_by_week.entry(week_start).or_insert((0, 0));
                bucket.0 += 1;
                bucket.1 += state.last_completion_estimated_minutes.max(0);
            }
        }
    }

    let current_week = start_of_week(today)?;
    let mut velocity = Vec::new();
    for index in (0_u64..8).rev() {
        let week_start = current_week
            .checked_sub_days(Days::new(index * 7))
            .ok_or_else(|| AppError::State("date underflow while building velocity".into()))?;
        let week_end = week_start
            .checked_add_days(Days::new(6))
            .ok_or_else(|| AppError::State("date overflow while building velocity".into()))?;
        let (completed_task_count, completed_estimated_minutes) =
            velocity_by_week.get(&week_start).copied().unwrap_or((0, 0));
        velocity.push(VelocityBucket {
            week_start: format_iso_date(week_start),
            week_end: format_iso_date(week_end),
            completed_task_count,
            completed_estimated_minutes,
        });
    }

    Ok(ProjectProgressReport {
        burndown,
        burnup,
        velocity,
    })
}

fn build_project_utilization_report(
    time_entries: &[TimeEntrySummary],
    schedule: &ProjectScheduleContext,
) -> Vec<UtilizationSummary> {
    let window_start = parse_iso_date(&schedule.summary.utilization_window_start)
        .unwrap_or_else(|_| today_utc_date());
    let window_end =
        parse_iso_date(&schedule.summary.utilization_window_end).unwrap_or(window_start);
    let default_available_minutes = schedule.summary.working_day_count
        * schedule
            .summary
            .work_calendar
            .default_daily_capacity_minutes;
    let mut totals = HashMap::<String, UtilizationSummary>::new();
    let profile_name_lookup = schedule
        .summary
        .capacity_profiles
        .iter()
        .map(|profile| {
            (
                profile.member_id.clone(),
                profile
                    .member_name
                    .clone()
                    .unwrap_or_else(|| profile.member_id.clone()),
            )
        })
        .collect::<HashMap<_, _>>();

    for profile in &schedule.summary.capacity_profiles {
        totals
            .entry(profile.member_id.clone())
            .or_insert_with(|| UtilizationSummary {
                member_id: Some(profile.member_id.clone()),
                member_name: profile
                    .member_name
                    .clone()
                    .unwrap_or_else(|| profile.member_id.clone()),
                tracked_minutes: 0,
                available_minutes: schedule.summary.working_day_count
                    * profile.daily_capacity_minutes,
                utilization_ratio: 0.0,
            });
    }

    for entry in time_entries {
        let Ok(entry_date) = utc_date_from_timestamp_ms(entry.started_at) else {
            continue;
        };
        if entry_date < window_start || entry_date > window_end {
            continue;
        }

        let key = entry
            .member_id
            .clone()
            .unwrap_or_else(|| "unassigned".into());
        let member_name = entry.member_name.clone().unwrap_or_else(|| {
            entry
                .member_id
                .as_ref()
                .and_then(|member_id| profile_name_lookup.get(member_id))
                .cloned()
                .unwrap_or_else(|| "Unassigned".into())
        });
        let tracked_minutes = (entry.duration_ms / 60_000).max(0);
        let bucket = totals.entry(key).or_insert_with(|| UtilizationSummary {
            member_id: entry.member_id.clone(),
            member_name,
            tracked_minutes: 0,
            available_minutes: if entry.member_id.is_some() {
                entry
                    .member_id
                    .as_ref()
                    .and_then(|member_id| schedule.capacity_minutes_by_member.get(member_id))
                    .copied()
                    .map(|minutes| schedule.summary.working_day_count * minutes)
                    .unwrap_or(default_available_minutes)
            } else {
                0
            },
            utilization_ratio: 0.0,
        });
        bucket.tracked_minutes += tracked_minutes;
    }

    let mut summaries = totals.into_values().collect::<Vec<_>>();
    for summary in &mut summaries {
        summary.utilization_ratio = if summary.available_minutes > 0 {
            summary.tracked_minutes as f64 / summary.available_minutes as f64
        } else {
            0.0
        };
    }
    summaries.sort_by(|left, right| {
        right
            .tracked_minutes
            .cmp(&left.tracked_minutes)
            .then_with(|| left.member_name.cmp(&right.member_name))
    });
    summaries
}

fn build_project_calendar_events(
    tasks: &[TaskRecord],
    milestones: &[MilestoneSummary],
    member_lookup: &HashMap<String, String>,
) -> Vec<CalendarEventSummary> {
    let mut events = Vec::new();

    for task in tasks.iter().filter(|task| task.deleted_at.is_none()) {
        let assignee_name = task
            .assignee_id
            .as_ref()
            .and_then(|assignee_id| member_lookup.get(assignee_id))
            .cloned();
        if let Some(start_date) = task.start_date.as_ref() {
            events.push(CalendarEventSummary {
                id: format!("{}:start", task.id),
                source_type: "task_start".into(),
                source_id: task.id.clone(),
                title: task.title.clone(),
                date: start_date.clone(),
                status: task.status.clone(),
                assignee_name: assignee_name.clone(),
                priority: Some(task.priority.clone()),
            });
        }
        if let Some(due_date) = task.due_date.as_ref() {
            events.push(CalendarEventSummary {
                id: format!("{}:due", task.id),
                source_type: "task_due".into(),
                source_id: task.id.clone(),
                title: task.title.clone(),
                date: due_date.clone(),
                status: task.status.clone(),
                assignee_name,
                priority: Some(task.priority.clone()),
            });
        }
    }

    for milestone in milestones
        .iter()
        .filter(|milestone| milestone.due_date.is_some())
    {
        events.push(CalendarEventSummary {
            id: format!("{}:milestone", milestone.id),
            source_type: "milestone".into(),
            source_id: milestone.id.clone(),
            title: milestone.title.clone(),
            date: milestone.due_date.clone().unwrap_or_default(),
            status: milestone.status.clone(),
            assignee_name: None,
            priority: None,
        });
    }

    events.sort_by(|left, right| {
        left.date
            .cmp(&right.date)
            .then_with(|| left.source_type.cmp(&right.source_type))
            .then_with(|| left.title.cmp(&right.title))
    });
    events
}

fn format_project_whatsapp_share(
    project: &ProjectRecord,
    dashboard: &ProjectDashboard,
    budget: &ProjectBudgetSnapshot,
    calendar_events: &[CalendarEventSummary],
    utilization: &[UtilizationSummary],
) -> String {
    let today = today_utc_date();
    let horizon = today.checked_add_days(Days::new(14)).unwrap_or(today);
    let upcoming = calendar_events
        .iter()
        .filter_map(|event| {
            parse_iso_date(&event.date)
                .ok()
                .filter(|date| *date >= today && *date <= horizon)
                .map(|date| (date, event))
        })
        .take(5)
        .collect::<Vec<_>>();
    let tracked_minutes_total = utilization
        .iter()
        .map(|summary| summary.tracked_minutes)
        .sum::<i64>();

    let mut lines = vec![
        format!("900Project update: {}", project.name),
        format!("Status: {}", project.status),
        format!(
            "Progress: {}/{} tasks done, {} in progress, {} overdue",
            dashboard.completed_tasks,
            dashboard.total_tasks,
            dashboard.in_progress_tasks,
            dashboard.overdue_tasks
        ),
        format!(
            "Tracked time (last 28d): {}",
            format_compact_minutes(tracked_minutes_total)
        ),
    ];

    if let (Some(amount), Some(currency)) = (budget.budget_amount, budget.budget_currency.clone()) {
        lines.push(format!(
            "Budget: {} {} planned, {} funded, {} spent",
            amount, currency, budget.allocation_total_minor, budget.actual_total_minor
        ));
        lines.push(format!(
            "Variance: {} budget, {} funding",
            budget.budget_variance_minor.unwrap_or_default(),
            budget.funding_variance_minor
        ));
    } else if budget.actual_total_minor > 0 || budget.allocation_total_minor > 0 {
        lines.push(format!(
            "Budget: {} funded, {} spent",
            budget.allocation_total_minor, budget.actual_total_minor
        ));
    }

    if budget.actual_total_minor > 0 {
        lines.push(format!(
            "Actual mix: {} donor-linked, {} unlinked",
            budget.donor_linked_actual_total_minor, budget.unlinked_actual_total_minor
        ));
    }

    if let Some(top_member) = utilization.first() {
        lines.push(format!(
            "Top utilization: {} at {}",
            top_member.member_name,
            format_ratio_percent(top_member.utilization_ratio)
        ));
    }

    if upcoming.is_empty() {
        lines.push("Upcoming: no dated tasks or milestones in the next 14 days.".into());
    } else {
        lines.push("Upcoming:".into());
        for (date, event) in upcoming {
            lines.push(format!(
                "- {}: {} ({})",
                format_iso_date(date),
                event.title,
                calendar_event_label(event)
            ));
        }
    }

    lines.join("\n")
}

fn render_project_report_lines(snapshot: &ProjectReportSnapshot) -> Vec<String> {
    let mut lines = vec![
        format!("900Project Report: {}", snapshot.project_name),
        format!(
            "Generated at: {}",
            format_report_timestamp(snapshot.generated_at)
        ),
        format!("Status: {}", snapshot.project_status),
        format!(
            "Tasks: total {}, completed {}, in progress {}, overdue {}",
            snapshot.dashboard.total_tasks,
            snapshot.dashboard.completed_tasks,
            snapshot.dashboard.in_progress_tasks,
            snapshot.dashboard.overdue_tasks
        ),
        format!(
            "Tracked time (ms): {}",
            snapshot.dashboard.tracked_duration_ms
        ),
    ];
    if let (Some(amount), Some(currency)) =
        (snapshot.budget_amount, snapshot.budget_currency.clone())
    {
        lines.push(format!(
            "Budget: {} {} planned, {} funded, {} spent",
            amount, currency, snapshot.funded_minor, snapshot.actual_minor
        ));
        lines.push(format!(
            "Budget variance: {} | Funding variance: {}",
            snapshot.budget_variance_minor.unwrap_or_default(),
            snapshot.funding_variance_minor
        ));
    } else if snapshot.actual_minor > 0 || snapshot.funded_minor > 0 {
        lines.push(format!(
            "Budget: {} funded, {} spent",
            snapshot.funded_minor, snapshot.actual_minor
        ));
        lines.push(format!(
            "Funding variance: {}",
            snapshot.funding_variance_minor
        ));
    }
    if snapshot.actual_minor > 0 {
        lines.push(format!(
            "Actual mix: {} donor-linked, {} unlinked",
            snapshot.budget.donor_linked_actual_total_minor,
            snapshot.budget.unlinked_actual_total_minor
        ));
    }

    if !snapshot.budget.categories.is_empty() {
        lines.push("Budget categories:".into());
        for category in snapshot.budget.categories.iter().take(6) {
            lines.push(format!(
                "- {}: planned {}, funded {}, spent {}, variance {}, expenses {}",
                category.name,
                category.amount_minor,
                category.allocated_minor,
                category.actual_minor,
                category.variance_minor,
                category.expense_count
            ));
        }
    }

    if !snapshot.budget.expenses.is_empty() {
        lines.push("Recent expenses:".into());
        for expense in snapshot.budget.expenses.iter().take(6) {
            lines.push(format!(
                "- {} {} {} ({})",
                expense.spent_on,
                expense.amount_minor,
                expense.description,
                expense
                    .donor_name
                    .clone()
                    .unwrap_or_else(|| expense.category_name.clone())
            ));
        }
    }

    lines.push(format!(
        "Capacity basis: {} working days, {} default minutes/day, weekdays {}",
        snapshot.schedule.working_day_count,
        snapshot
            .schedule
            .work_calendar
            .default_daily_capacity_minutes,
        format_working_weekday_labels(&snapshot.schedule.work_calendar.working_weekdays)
    ));
    if !snapshot.schedule.window_holiday_dates.is_empty() {
        lines.push(format!(
            "Window holidays: {}",
            snapshot.schedule.window_holiday_dates.join(", ")
        ));
    }
    if !snapshot.schedule.capacity_profiles.is_empty() {
        lines.push("Capacity overrides:".into());
        for profile in snapshot.schedule.capacity_profiles.iter().take(6) {
            lines.push(format!(
                "- {}: {} minutes/day",
                profile
                    .member_name
                    .as_deref()
                    .unwrap_or(profile.member_id.as_str()),
                profile.daily_capacity_minutes
            ));
        }
    }

    lines.push("Burndown:".into());
    for point in snapshot
        .burndown
        .iter()
        .rev()
        .take(7)
        .collect::<Vec<_>>()
        .into_iter()
        .rev()
    {
        lines.push(format!(
            "- {} remaining {}",
            point.date, point.remaining_tasks
        ));
    }

    lines.push("Velocity:".into());
    for bucket in snapshot
        .velocity
        .iter()
        .rev()
        .take(6)
        .collect::<Vec<_>>()
        .into_iter()
        .rev()
    {
        lines.push(format!(
            "- {} to {}: {} tasks, {} estimated minutes",
            bucket.week_start,
            bucket.week_end,
            bucket.completed_task_count,
            bucket.completed_estimated_minutes
        ));
    }

    lines.push("Utilization:".into());
    for summary in snapshot.utilization.iter().take(6) {
        lines.push(format!(
            "- {}: {} tracked minutes ({})",
            summary.member_name,
            summary.tracked_minutes,
            format_ratio_percent(summary.utilization_ratio)
        ));
    }

    lines.push("Upcoming:".into());
    for event in snapshot.calendar_events.iter().take(8) {
        lines.push(format!(
            "- {} {} ({})",
            event.date,
            event.title,
            calendar_event_label(event)
        ));
    }

    lines
}

fn render_project_report_csv(snapshot: &ProjectReportSnapshot) -> String {
    let mut output = String::new();
    let budget_amount = snapshot
        .budget_amount
        .map(|value| value.to_string())
        .unwrap_or_default();
    let budget_variance_minor = snapshot
        .budget_variance_minor
        .map(|value| value.to_string())
        .unwrap_or_default();

    output.push_str("Summary\n");
    push_csv_row(&mut output, &["metric", "value"]);
    push_csv_row(&mut output, &["project_name", &snapshot.project_name]);
    push_csv_row(
        &mut output,
        &["generated_at", &snapshot.generated_at.to_string()],
    );
    push_csv_row(
        &mut output,
        &["total_tasks", &snapshot.dashboard.total_tasks.to_string()],
    );
    push_csv_row(
        &mut output,
        &[
            "completed_tasks",
            &snapshot.dashboard.completed_tasks.to_string(),
        ],
    );
    push_csv_row(
        &mut output,
        &[
            "in_progress_tasks",
            &snapshot.dashboard.in_progress_tasks.to_string(),
        ],
    );
    push_csv_row(
        &mut output,
        &[
            "overdue_tasks",
            &snapshot.dashboard.overdue_tasks.to_string(),
        ],
    );
    push_csv_row(
        &mut output,
        &[
            "tracked_duration_ms",
            &snapshot.dashboard.tracked_duration_ms.to_string(),
        ],
    );
    push_csv_row(&mut output, &["budget_amount", &budget_amount]);
    push_csv_row(
        &mut output,
        &[
            "budget_currency",
            snapshot.budget_currency.as_deref().unwrap_or(""),
        ],
    );
    push_csv_row(
        &mut output,
        &["funded_minor", &snapshot.funded_minor.to_string()],
    );
    push_csv_row(
        &mut output,
        &["actual_minor", &snapshot.actual_minor.to_string()],
    );
    push_csv_row(
        &mut output,
        &["budget_variance_minor", &budget_variance_minor],
    );
    push_csv_row(
        &mut output,
        &[
            "funding_variance_minor",
            &snapshot.funding_variance_minor.to_string(),
        ],
    );
    push_csv_row(
        &mut output,
        &[
            "donor_linked_actual_total_minor",
            &snapshot.budget.donor_linked_actual_total_minor.to_string(),
        ],
    );
    push_csv_row(
        &mut output,
        &[
            "unlinked_actual_total_minor",
            &snapshot.budget.unlinked_actual_total_minor.to_string(),
        ],
    );
    output.push('\n');

    output.push_str("Budget categories\n");
    push_csv_row(
        &mut output,
        &[
            "name",
            "planned_minor",
            "funded_minor",
            "remaining_minor",
            "actual_minor",
            "variance_minor",
            "expense_count",
            "notes",
        ],
    );
    for category in &snapshot.budget.categories {
        push_csv_row(
            &mut output,
            &[
                category.name.as_str(),
                &category.amount_minor.to_string(),
                &category.allocated_minor.to_string(),
                &category.remaining_minor.to_string(),
                &category.actual_minor.to_string(),
                &category.variance_minor.to_string(),
                &category.expense_count.to_string(),
                category.notes.as_deref().unwrap_or(""),
            ],
        );
    }
    output.push('\n');

    output.push_str("Budget allocations\n");
    push_csv_row(
        &mut output,
        &["donor_name", "category_name", "amount_minor", "notes"],
    );
    for allocation in &snapshot.budget.allocations {
        push_csv_row(
            &mut output,
            &[
                allocation.donor_name.as_str(),
                allocation.category_name.as_str(),
                &allocation.amount_minor.to_string(),
                allocation.notes.as_deref().unwrap_or(""),
            ],
        );
    }
    output.push('\n');

    output.push_str("Budget expenses\n");
    push_csv_row(
        &mut output,
        &[
            "spent_on",
            "category_name",
            "donor_name",
            "description",
            "amount_minor",
            "notes",
        ],
    );
    for expense in &snapshot.budget.expenses {
        push_csv_row(
            &mut output,
            &[
                expense.spent_on.as_str(),
                expense.category_name.as_str(),
                expense.donor_name.as_deref().unwrap_or(""),
                expense.description.as_str(),
                &expense.amount_minor.to_string(),
                expense.notes.as_deref().unwrap_or(""),
            ],
        );
    }
    output.push('\n');

    output.push_str("Schedule\n");
    push_csv_row(&mut output, &["metric", "value"]);
    push_csv_row(
        &mut output,
        &[
            "calendar_name",
            snapshot.schedule.work_calendar.name.as_str(),
        ],
    );
    push_csv_row(
        &mut output,
        &[
            "working_weekdays",
            &format_working_weekday_labels(&snapshot.schedule.work_calendar.working_weekdays),
        ],
    );
    push_csv_row(
        &mut output,
        &[
            "default_daily_capacity_minutes",
            &snapshot
                .schedule
                .work_calendar
                .default_daily_capacity_minutes
                .to_string(),
        ],
    );
    push_csv_row(
        &mut output,
        &[
            "utilization_window_start",
            snapshot.schedule.utilization_window_start.as_str(),
        ],
    );
    push_csv_row(
        &mut output,
        &[
            "utilization_window_end",
            snapshot.schedule.utilization_window_end.as_str(),
        ],
    );
    push_csv_row(
        &mut output,
        &[
            "working_day_count",
            &snapshot.schedule.working_day_count.to_string(),
        ],
    );
    push_csv_row(
        &mut output,
        &[
            "window_holiday_dates",
            &snapshot.schedule.window_holiday_dates.join(" | "),
        ],
    );
    output.push('\n');

    output.push_str("Capacity profiles\n");
    push_csv_row(
        &mut output,
        &[
            "member_name",
            "member_id",
            "daily_capacity_minutes",
            "notes",
        ],
    );
    for profile in &snapshot.schedule.capacity_profiles {
        push_csv_row(
            &mut output,
            &[
                profile.member_name.as_deref().unwrap_or(""),
                profile.member_id.as_str(),
                &profile.daily_capacity_minutes.to_string(),
                profile.notes.as_deref().unwrap_or(""),
            ],
        );
    }
    output.push('\n');

    output.push_str("Burndown\n");
    push_csv_row(&mut output, &["date", "remaining_tasks"]);
    for point in &snapshot.burndown {
        push_csv_row(
            &mut output,
            &[point.date.as_str(), &point.remaining_tasks.to_string()],
        );
    }
    output.push('\n');

    output.push_str("Burnup\n");
    push_csv_row(&mut output, &["date", "scope_total", "completed_total"]);
    for point in &snapshot.burnup {
        push_csv_row(
            &mut output,
            &[
                point.date.as_str(),
                &point.scope_total.to_string(),
                &point.completed_total.to_string(),
            ],
        );
    }
    output.push('\n');

    output.push_str("Velocity\n");
    push_csv_row(
        &mut output,
        &[
            "week_start",
            "week_end",
            "completed_task_count",
            "completed_estimated_minutes",
        ],
    );
    for bucket in &snapshot.velocity {
        push_csv_row(
            &mut output,
            &[
                bucket.week_start.as_str(),
                bucket.week_end.as_str(),
                &bucket.completed_task_count.to_string(),
                &bucket.completed_estimated_minutes.to_string(),
            ],
        );
    }
    output.push('\n');

    output.push_str("Utilization\n");
    push_csv_row(
        &mut output,
        &[
            "member_name",
            "tracked_minutes",
            "available_minutes",
            "utilization_ratio",
        ],
    );
    for summary in &snapshot.utilization {
        push_csv_row(
            &mut output,
            &[
                summary.member_name.as_str(),
                &summary.tracked_minutes.to_string(),
                &summary.available_minutes.to_string(),
                &summary.utilization_ratio.to_string(),
            ],
        );
    }
    output.push('\n');

    output.push_str("Calendar\n");
    push_csv_row(
        &mut output,
        &[
            "date",
            "source_type",
            "title",
            "status",
            "assignee_name",
            "priority",
        ],
    );
    for event in &snapshot.calendar_events {
        push_csv_row(
            &mut output,
            &[
                event.date.as_str(),
                event.source_type.as_str(),
                event.title.as_str(),
                event.status.as_str(),
                event.assignee_name.as_deref().unwrap_or(""),
                event.priority.as_deref().unwrap_or(""),
            ],
        );
    }
    output.push('\n');

    output.push_str("WhatsApp share\n");
    push_csv_row(&mut output, &["message"]);
    push_csv_row(&mut output, &[snapshot.whatsapp_share_text.as_str()]);

    output
}

fn push_csv_row(output: &mut String, columns: &[&str]) {
    let line = columns
        .iter()
        .map(|value| csv_escape(value))
        .collect::<Vec<_>>()
        .join(",");
    output.push_str(&line);
    output.push('\n');
}

fn csv_escape(value: &str) -> String {
    let first_meaningful = value
        .trim_start_matches(|character: char| character.is_whitespace() || character.is_control())
        .chars()
        .next();
    let typed_negative_number = value.starts_with('-')
        && (value.parse::<i128>().is_ok()
            || value.parse::<f64>().is_ok_and(|number| number.is_finite()));
    let sanitized = if first_meaningful.is_some_and(|character| {
        matches!(character, '=' | '+' | '@') || (character == '-' && !typed_negative_number)
    }) {
        format!("'{value}")
    } else {
        value.to_string()
    };

    if sanitized.contains([',', '"', '\n', '\r']) {
        format!("\"{}\"", sanitized.replace('"', "\"\""))
    } else {
        sanitized
    }
}

fn calendar_event_label(event: &CalendarEventSummary) -> &'static str {
    match event.source_type.as_str() {
        "task_start" => "task start",
        "task_due" => "task due",
        "milestone" => "milestone",
        _ => "event",
    }
}

fn format_compact_minutes(total_minutes: i64) -> String {
    let hours = total_minutes / 60;
    let minutes = total_minutes % 60;
    if hours > 0 {
        format!("{hours}h {minutes}m")
    } else {
        format!("{minutes}m")
    }
}

fn format_ratio_percent(ratio: f64) -> String {
    format!("{:.0}%", ratio * 100.0)
}

fn format_report_timestamp(timestamp: i64) -> String {
    chrono::DateTime::<Utc>::from_timestamp_millis(timestamp)
        .map(|value| value.format("%Y-%m-%d %H:%M UTC").to_string())
        .unwrap_or_else(|| timestamp.to_string())
}

fn list_change_log_records_for_entities(
    connection: &Connection,
    entity_type: &str,
    entity_ids: &HashSet<String>,
) -> Result<Vec<ChangeLogEntryRecord>, AppError> {
    if entity_ids.is_empty() {
        return Ok(Vec::new());
    }

    let ids = entity_ids.iter().cloned().collect::<Vec<_>>();
    let placeholders = repeat_vars(ids.len());
    let sql = format!(
        "SELECT id, entity_type, entity_id, operation, field_changes, device_id, actor_id, timestamp, version
         FROM change_log
         WHERE entity_type = ?1
           AND entity_id IN ({placeholders})
         ORDER BY timestamp ASC, version ASC, id ASC"
    );
    let mut statement = connection.prepare(sql.as_str())?;
    let rows = statement.query_map(
        rusqlite::params_from_iter(std::iter::once(entity_type.to_string()).chain(ids.into_iter())),
        map_change_log_record,
    )?;
    rows.collect::<Result<Vec<_>, _>>().map_err(Into::into)
}

fn utc_date_from_timestamp_ms(timestamp: i64) -> Result<NaiveDate, AppError> {
    chrono::DateTime::from_timestamp_millis(timestamp)
        .map(|value| value.date_naive())
        .ok_or_else(|| AppError::State(format!("invalid report timestamp: {timestamp}")))
}

fn today_utc_date() -> NaiveDate {
    Utc::now().date_naive()
}

fn start_of_week(date: NaiveDate) -> Result<NaiveDate, AppError> {
    let offset = i64::from(date.weekday().num_days_from_monday());
    date.checked_sub_days(Days::new(offset as u64))
        .ok_or_else(|| AppError::State("date underflow while calculating week start".into()))
}

fn default_work_calendar_weekdays() -> Vec<u8> {
    vec![0, 1, 2, 3, 4]
}

fn normalize_work_calendar_weekdays(weekdays: &[u8]) -> Result<Vec<u8>, AppError> {
    let mut normalized = weekdays.to_vec();
    normalized.sort_unstable();
    normalized.dedup();
    if normalized.is_empty() {
        return Err(AppError::InvalidInput(
            "work calendar must include at least one working weekday".into(),
        ));
    }
    if normalized.iter().any(|day| *day > 6) {
        return Err(AppError::InvalidInput(
            "working weekdays must use Monday-based values from 0 to 6".into(),
        ));
    }
    Ok(normalized)
}

fn parse_work_calendar_weekdays(weekdays_json: &str) -> Result<Vec<u8>, AppError> {
    let weekdays = serde_json::from_str::<Vec<u8>>(weekdays_json)
        .map_err(|error| AppError::InvalidInput(error.to_string()))?;
    normalize_work_calendar_weekdays(&weekdays)
}

fn normalize_holiday_dates(holiday_dates: &[String]) -> Result<Vec<String>, AppError> {
    let mut normalized = holiday_dates
        .iter()
        .filter_map(|value| {
            let trimmed = value.trim();
            (!trimmed.is_empty()).then(|| trimmed.to_string())
        })
        .map(|value| parse_iso_date(&value).map(format_iso_date))
        .collect::<Result<Vec<_>, _>>()?;
    normalized.sort();
    normalized.dedup();
    Ok(normalized)
}

fn parse_holiday_dates(holiday_dates_json: &str) -> Result<Vec<String>, AppError> {
    let holiday_dates = serde_json::from_str::<Vec<String>>(holiday_dates_json)
        .map_err(|error| AppError::InvalidInput(error.to_string()))?;
    normalize_holiday_dates(&holiday_dates)
}

fn working_day_count_for_calendar(
    start: NaiveDate,
    end: NaiveDate,
    working_weekdays: &[u8],
    holidays: &HashSet<NaiveDate>,
) -> i64 {
    let working_weekday_set = working_weekdays.iter().copied().collect::<HashSet<_>>();
    let mut count = 0_i64;
    let mut cursor = start;
    while cursor <= end {
        let weekday = cursor.weekday().num_days_from_monday() as u8;
        if working_weekday_set.contains(&weekday) && !holidays.contains(&cursor) {
            count += 1;
        }
        let Some(next_day) = cursor.checked_add_days(Days::new(1)) else {
            break;
        };
        cursor = next_day;
    }
    count
}

fn format_working_weekday_labels(working_weekdays: &[u8]) -> String {
    let labels = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
    working_weekdays
        .iter()
        .filter_map(|day| labels.get(*day as usize).copied())
        .collect::<Vec<_>>()
        .join(", ")
}

fn normalize_optional_text(value: Option<String>) -> Option<String> {
    value.and_then(|value| {
        let trimmed = value.trim();
        (!trimmed.is_empty()).then(|| trimmed.to_string())
    })
}

struct NormalizedBudgetExpenseEntryFields {
    donor_name: Option<String>,
    description: String,
    spent_on: String,
    notes: Option<String>,
}

fn normalize_budget_expense_entry_fields(
    connection: &Connection,
    project_id: &str,
    category_id: &str,
    donor_name: Option<String>,
    description: String,
    amount_minor: i64,
    spent_on: String,
    notes: Option<String>,
    allow_deleted_category: bool,
) -> Result<NormalizedBudgetExpenseEntryFields, AppError> {
    let description = description.trim().to_string();
    if description.is_empty() {
        return Err(AppError::InvalidInput(
            "budget expense description is required".into(),
        ));
    }
    if amount_minor < 0 {
        return Err(AppError::InvalidInput(
            "budget expense amount must be zero or greater".into(),
        ));
    }

    let spent_on = parse_iso_date(spent_on.trim())
        .map(format_iso_date)
        .map_err(|_| AppError::InvalidInput("budget expense date must use YYYY-MM-DD".into()))?;
    let category = if allow_deleted_category {
        fetch_budget_category_record_any(connection, category_id)?
    } else {
        fetch_budget_category_record(connection, category_id)?
    };
    if category.project_id != project_id {
        return Err(AppError::InvalidInput(
            "budget expense entries must stay within the same project".into(),
        ));
    }

    Ok(NormalizedBudgetExpenseEntryFields {
        donor_name: normalize_optional_text(donor_name),
        description,
        spent_on,
        notes: normalize_optional_text(notes),
    })
}

fn integrity_evidence(
    subject_type: &str,
    subject_id: impl Into<String>,
    detail: impl Into<String>,
) -> WorkspaceIntegrityFindingEvidence {
    WorkspaceIntegrityFindingEvidence {
        subject_type: subject_type.into(),
        subject_id: subject_id.into(),
        detail: detail.into(),
    }
}

fn push_integrity_finding(
    findings: &mut Vec<WorkspaceIntegrityFinding>,
    code: &str,
    level: &str,
    blocking: bool,
    repair_action: Option<&str>,
    message: &str,
    evidence: Vec<WorkspaceIntegrityFindingEvidence>,
) {
    if evidence.is_empty() {
        return;
    }

    findings.push(WorkspaceIntegrityFinding {
        code: code.into(),
        level: level.into(),
        blocking,
        repairable: repair_action.is_some(),
        repair_action: repair_action.map(str::to_string),
        message: message.into(),
        evidence,
    });
}

fn collect_task_workspace_reference_findings(
    connection: &Connection,
    findings: &mut Vec<WorkspaceIntegrityFinding>,
) -> Result<(), AppError> {
    let mut project_statement = connection.prepare(
        "SELECT t.id, t.project_id
         FROM tasks t
         LEFT JOIN projects p ON p.id = t.project_id AND p.deleted_at IS NULL
         WHERE t.deleted_at IS NULL
           AND p.id IS NULL
         ORDER BY t.id ASC",
    )?;
    let deleted_project = project_statement.query_map([], |row| {
        let task_id = row.get::<_, String>(0)?;
        let project_id = row.get::<_, String>(1)?;
        Ok(integrity_evidence(
            "task",
            task_id,
            format!("live task references missing or deleted project {project_id}"),
        ))
    })?;
    push_integrity_finding(
        findings,
        "task_project_missing_or_deleted",
        "error",
        true,
        None,
        "Live tasks reference a missing or deleted project.",
        deleted_project.collect::<Result<Vec<_>, _>>()?,
    );

    let mut parent_statement = connection.prepare(
        "SELECT child.id, child.parent_id
         FROM tasks child
         LEFT JOIN tasks parent ON parent.id = child.parent_id AND parent.deleted_at IS NULL
         WHERE child.deleted_at IS NULL
           AND child.parent_id IS NOT NULL
           AND parent.id IS NULL
         ORDER BY child.id ASC",
    )?;
    let missing_parent = parent_statement.query_map([], |row| {
        let task_id = row.get::<_, String>(0)?;
        let parent_id = row.get::<_, String>(1)?;
        Ok(integrity_evidence(
            "task",
            task_id,
            format!("parent task {parent_id} is missing or deleted"),
        ))
    })?;
    push_integrity_finding(
        findings,
        "task_parent_missing_or_deleted",
        "error",
        true,
        None,
        "Live tasks reference a missing or deleted parent task.",
        missing_parent.collect::<Result<Vec<_>, _>>()?,
    );

    let mut parent_project_statement = connection.prepare(
        "SELECT child.id, child.project_id, parent.id, parent.project_id
         FROM tasks child
         INNER JOIN tasks parent ON parent.id = child.parent_id AND parent.deleted_at IS NULL
         WHERE child.deleted_at IS NULL
           AND child.parent_id IS NOT NULL
           AND child.project_id != parent.project_id
         ORDER BY child.id ASC",
    )?;
    let cross_project_parent = parent_project_statement.query_map([], |row| {
        let task_id = row.get::<_, String>(0)?;
        let child_project_id = row.get::<_, String>(1)?;
        let parent_id = row.get::<_, String>(2)?;
        let parent_project_id = row.get::<_, String>(3)?;
        Ok(integrity_evidence(
            "task",
            task_id,
            format!(
                "task project {child_project_id} points at parent task {parent_id} in project {parent_project_id}"
            ),
        ))
    })?;
    push_integrity_finding(
        findings,
        "task_parent_cross_project",
        "error",
        true,
        None,
        "Live tasks point at parent tasks in another project.",
        cross_project_parent.collect::<Result<Vec<_>, _>>()?,
    );

    Ok(())
}

fn collect_task_hierarchy_cycle_findings(
    connection: &Connection,
    findings: &mut Vec<WorkspaceIntegrityFinding>,
) -> Result<(), AppError> {
    let mut project_statement = connection.prepare(
        "SELECT DISTINCT project_id
         FROM tasks
         WHERE deleted_at IS NULL
         ORDER BY project_id ASC",
    )?;
    let project_rows = project_statement.query_map([], |row| row.get::<_, String>(0))?;
    let mut evidence = Vec::new();
    for project_id in project_rows.collect::<Result<Vec<_>, _>>()? {
        if validate_task_parent_graph(connection, &project_id).is_err() {
            evidence.push(integrity_evidence(
                "project",
                project_id,
                "live task hierarchy contains a cycle",
            ));
        }
    }
    push_integrity_finding(
        findings,
        "task_hierarchy_cycle",
        "error",
        true,
        None,
        "One or more project task trees contain a cycle.",
        evidence,
    );
    Ok(())
}

fn collect_dependency_workspace_reference_findings(
    connection: &Connection,
    findings: &mut Vec<WorkspaceIntegrityFinding>,
) -> Result<(), AppError> {
    let mut missing_statement = connection.prepare(
        "SELECT td.id, td.predecessor_id, td.successor_id
         FROM task_dependencies td
         LEFT JOIN tasks predecessor ON predecessor.id = td.predecessor_id AND predecessor.deleted_at IS NULL
         LEFT JOIN tasks successor ON successor.id = td.successor_id AND successor.deleted_at IS NULL
         WHERE td.deleted_at IS NULL
           AND (predecessor.id IS NULL OR successor.id IS NULL)
         ORDER BY td.id ASC",
    )?;
    let missing_dependency = missing_statement.query_map([], |row| {
        let dependency_id = row.get::<_, String>(0)?;
        let predecessor_id = row.get::<_, String>(1)?;
        let successor_id = row.get::<_, String>(2)?;
        Ok(integrity_evidence(
            "task_dependency",
            dependency_id,
            format!(
                "dependency references missing or deleted task(s): predecessor {predecessor_id}, successor {successor_id}"
            ),
        ))
    })?;
    push_integrity_finding(
        findings,
        "task_dependency_missing_or_deleted",
        "error",
        true,
        None,
        "Live task dependencies reference a missing or deleted task.",
        missing_dependency.collect::<Result<Vec<_>, _>>()?,
    );

    let mut project_statement = connection.prepare(
        "SELECT td.id, td.predecessor_id, predecessor.project_id, td.successor_id, successor.project_id
         FROM task_dependencies td
         INNER JOIN tasks predecessor ON predecessor.id = td.predecessor_id AND predecessor.deleted_at IS NULL
         INNER JOIN tasks successor ON successor.id = td.successor_id AND successor.deleted_at IS NULL
         WHERE td.deleted_at IS NULL
           AND predecessor.project_id != successor.project_id
         ORDER BY td.id ASC",
    )?;
    let cross_project_dependency = project_statement.query_map([], |row| {
        let dependency_id = row.get::<_, String>(0)?;
        let predecessor_id = row.get::<_, String>(1)?;
        let predecessor_project = row.get::<_, String>(2)?;
        let successor_id = row.get::<_, String>(3)?;
        let successor_project = row.get::<_, String>(4)?;
        Ok(integrity_evidence(
            "task_dependency",
            dependency_id,
            format!(
                "dependency links predecessor {predecessor_id} in project {predecessor_project} to successor {successor_id} in project {successor_project}"
            ),
        ))
    })?;
    push_integrity_finding(
        findings,
        "task_dependency_cross_project",
        "error",
        true,
        None,
        "Live task dependencies span more than one project.",
        cross_project_dependency.collect::<Result<Vec<_>, _>>()?,
    );

    Ok(())
}

fn collect_dependency_cycle_findings(
    connection: &Connection,
    findings: &mut Vec<WorkspaceIntegrityFinding>,
) -> Result<(), AppError> {
    let mut project_statement = connection.prepare(
        "SELECT DISTINCT predecessor.project_id
         FROM task_dependencies td
         INNER JOIN tasks predecessor ON predecessor.id = td.predecessor_id AND predecessor.deleted_at IS NULL
         WHERE td.deleted_at IS NULL
         ORDER BY predecessor.project_id ASC",
    )?;
    let project_rows = project_statement.query_map([], |row| row.get::<_, String>(0))?;
    let mut evidence = Vec::new();
    for project_id in project_rows.collect::<Result<Vec<_>, _>>()? {
        if validate_task_dependency_graph(connection, &project_id).is_err() {
            evidence.push(integrity_evidence(
                "project",
                project_id,
                "live task dependency graph contains a cycle",
            ));
        }
    }
    push_integrity_finding(
        findings,
        "task_dependency_cycle",
        "error",
        true,
        None,
        "One or more project dependency graphs contain a cycle.",
        evidence,
    );
    Ok(())
}

fn collect_attachment_workspace_reference_findings(
    connection: &Connection,
    findings: &mut Vec<WorkspaceIntegrityFinding>,
) -> Result<(), AppError> {
    let mut project_statement = connection.prepare(
        "SELECT a.id, a.project_id
         FROM attachments a
         LEFT JOIN projects p ON p.id = a.project_id AND p.deleted_at IS NULL
         WHERE a.deleted_at IS NULL
           AND p.id IS NULL
         ORDER BY a.id ASC",
    )?;
    let deleted_project = project_statement.query_map([], |row| {
        let attachment_id = row.get::<_, String>(0)?;
        let project_id = row.get::<_, String>(1)?;
        Ok(integrity_evidence(
            "attachment",
            attachment_id,
            format!("live attachment references missing or deleted project {project_id}"),
        ))
    })?;
    push_integrity_finding(
        findings,
        "attachment_project_missing_or_deleted",
        "error",
        true,
        None,
        "Live attachments reference a missing or deleted project.",
        deleted_project.collect::<Result<Vec<_>, _>>()?,
    );

    let mut task_statement = connection.prepare(
        "SELECT a.id, a.task_id
         FROM attachments a
         LEFT JOIN tasks t ON t.id = a.task_id AND t.deleted_at IS NULL
         WHERE a.deleted_at IS NULL
           AND a.task_id IS NOT NULL
           AND t.id IS NULL
         ORDER BY a.id ASC",
    )?;
    let missing_task = task_statement.query_map([], |row| {
        let attachment_id = row.get::<_, String>(0)?;
        let task_id = row.get::<_, String>(1)?;
        Ok(integrity_evidence(
            "attachment",
            attachment_id,
            format!("attachment references missing or deleted task {task_id}"),
        ))
    })?;
    push_integrity_finding(
        findings,
        "attachment_task_missing_or_deleted",
        "error",
        true,
        None,
        "Live attachments reference a missing or deleted task.",
        missing_task.collect::<Result<Vec<_>, _>>()?,
    );

    let mut task_project_statement = connection.prepare(
        "SELECT a.id, a.project_id, a.task_id, t.project_id
         FROM attachments a
         INNER JOIN tasks t ON t.id = a.task_id AND t.deleted_at IS NULL
         WHERE a.deleted_at IS NULL
           AND a.task_id IS NOT NULL
           AND a.project_id != t.project_id
         ORDER BY a.id ASC",
    )?;
    let cross_project_task = task_project_statement.query_map([], |row| {
        let attachment_id = row.get::<_, String>(0)?;
        let attachment_project_id = row.get::<_, String>(1)?;
        let task_id = row.get::<_, String>(2)?;
        let task_project_id = row.get::<_, String>(3)?;
        Ok(integrity_evidence(
            "attachment",
            attachment_id,
            format!(
                "attachment project {attachment_project_id} does not match task {task_id} project {task_project_id}"
            ),
        ))
    })?;
    push_integrity_finding(
        findings,
        "attachment_task_cross_project",
        "error",
        true,
        None,
        "Live attachments point at tasks in another project.",
        cross_project_task.collect::<Result<Vec<_>, _>>()?,
    );

    Ok(())
}

fn collect_attachment_blob_findings(
    connection: &Connection,
    workspace_path: &Path,
    findings: &mut Vec<WorkspaceIntegrityFinding>,
) -> Result<(), AppError> {
    let mut statement = connection.prepare(
        "SELECT id, file_name, sha256
         FROM attachments
         WHERE deleted_at IS NULL
         ORDER BY id ASC",
    )?;
    let rows = statement.query_map([], |row| {
        Ok((
            row.get::<_, String>(0)?,
            row.get::<_, String>(1)?,
            row.get::<_, String>(2)?,
        ))
    })?;

    let attachment_root = attachment_storage_root(workspace_path);
    let mut missing_blob_evidence = Vec::new();
    let mut checksum_mismatch_evidence = Vec::new();
    let mut live_hashes = HashSet::new();

    for row in rows.collect::<Result<Vec<_>, _>>()? {
        let (attachment_id, file_name, sha256) = row;
        live_hashes.insert(sha256.clone());
        let blob_path = attachment_blob_path(&attachment_root, &sha256);
        match fs::read(&blob_path) {
            Ok(bytes) => {
                if sha256_hex(&bytes) != sha256 {
                    checksum_mismatch_evidence.push(integrity_evidence(
                        "attachment",
                        attachment_id,
                        format!("blob checksum mismatch for {file_name} ({sha256})"),
                    ));
                }
            }
            Err(error) if error.kind() == ErrorKind::NotFound => {
                missing_blob_evidence.push(integrity_evidence(
                    "attachment",
                    attachment_id,
                    format!("blob {sha256} is missing from the workspace attachment store"),
                ));
            }
            Err(error) => {
                missing_blob_evidence.push(integrity_evidence(
                    "attachment",
                    attachment_id,
                    format!("blob {sha256} could not be read: {error}"),
                ));
            }
        }
    }

    push_integrity_finding(
        findings,
        "attachment_blob_missing",
        "error",
        true,
        None,
        "Live attachments reference blobs that are missing from the workspace attachment store.",
        missing_blob_evidence,
    );
    push_integrity_finding(
        findings,
        "attachment_blob_checksum_mismatch",
        "error",
        true,
        None,
        "Live attachments reference blobs whose bytes no longer match the recorded SHA-256.",
        checksum_mismatch_evidence,
    );

    let blobs_root = attachment_root.join("blobs");
    let mut orphaned_blob_evidence = Vec::new();
    if blobs_root.exists() {
        for prefix_entry in fs::read_dir(&blobs_root)? {
            let prefix_entry = prefix_entry?;
            let prefix_path = prefix_entry.path();
            if !prefix_path.is_dir() {
                continue;
            }

            for blob_entry in fs::read_dir(&prefix_path)? {
                let blob_entry = blob_entry?;
                let blob_path = blob_entry.path();
                if !blob_path.is_file() {
                    continue;
                }

                let sha256 = blob_entry.file_name().to_string_lossy().to_string();
                if !live_hashes.contains(&sha256) {
                    orphaned_blob_evidence.push(integrity_evidence(
                        "attachment_blob",
                        sha256.clone(),
                        "blob exists in the workspace store but no live attachment references it",
                    ));
                }
            }
        }
    }

    push_integrity_finding(
        findings,
        "orphaned_attachment_blob",
        "warning",
        false,
        Some("prune_orphan_attachment_blobs"),
        "The workspace attachment store contains blobs with no live attachment rows.",
        orphaned_blob_evidence,
    );

    Ok(())
}

fn collect_time_entry_workspace_reference_findings(
    connection: &Connection,
    findings: &mut Vec<WorkspaceIntegrityFinding>,
) -> Result<(), AppError> {
    let mut task_statement = connection.prepare(
        "SELECT te.id, te.task_id
         FROM time_entries te
         LEFT JOIN tasks t ON t.id = te.task_id AND t.deleted_at IS NULL
         WHERE te.deleted_at IS NULL
           AND t.id IS NULL
         ORDER BY te.id ASC",
    )?;
    let missing_task = task_statement.query_map([], |row| {
        let time_entry_id = row.get::<_, String>(0)?;
        let task_id = row.get::<_, String>(1)?;
        Ok(integrity_evidence(
            "time_entry",
            time_entry_id,
            format!("time entry references missing or deleted task {task_id}"),
        ))
    })?;
    push_integrity_finding(
        findings,
        "time_entry_task_missing_or_deleted",
        "error",
        true,
        None,
        "Live time entries reference a missing or deleted task.",
        missing_task.collect::<Result<Vec<_>, _>>()?,
    );

    let mut project_statement = connection.prepare(
        "SELECT te.id, te.task_id, t.project_id
         FROM time_entries te
         INNER JOIN tasks t ON t.id = te.task_id AND t.deleted_at IS NULL
         LEFT JOIN projects p ON p.id = t.project_id AND p.deleted_at IS NULL
         WHERE te.deleted_at IS NULL
           AND p.id IS NULL
         ORDER BY te.id ASC",
    )?;
    let deleted_project = project_statement.query_map([], |row| {
        let time_entry_id = row.get::<_, String>(0)?;
        let task_id = row.get::<_, String>(1)?;
        let project_id = row.get::<_, String>(2)?;
        Ok(integrity_evidence(
            "time_entry",
            time_entry_id,
            format!("time entry task {task_id} belongs to missing or deleted project {project_id}"),
        ))
    })?;
    push_integrity_finding(
        findings,
        "time_entry_project_missing_or_deleted",
        "error",
        true,
        None,
        "Live time entries belong to a missing or deleted project.",
        deleted_project.collect::<Result<Vec<_>, _>>()?,
    );

    Ok(())
}

fn collect_timer_workspace_reference_findings(
    connection: &Connection,
    findings: &mut Vec<WorkspaceIntegrityFinding>,
) -> Result<(), AppError> {
    let mut task_statement = connection.prepare(
        "SELECT ts.id, ts.task_id
         FROM timer_state ts
         LEFT JOIN tasks t ON t.id = ts.task_id AND t.deleted_at IS NULL
         WHERE t.id IS NULL
         ORDER BY ts.id ASC",
    )?;
    let missing_task = task_statement.query_map([], |row| {
        let timer_id = row.get::<_, String>(0)?;
        let task_id = row.get::<_, String>(1)?;
        Ok(integrity_evidence(
            "timer_state",
            timer_id,
            format!("timer references missing or deleted task {task_id}"),
        ))
    })?;
    push_integrity_finding(
        findings,
        "timer_state_task_missing_or_deleted",
        "error",
        true,
        None,
        "The active timer state references a missing or deleted task.",
        missing_task.collect::<Result<Vec<_>, _>>()?,
    );

    let mut project_statement = connection.prepare(
        "SELECT ts.id, ts.task_id, t.project_id
         FROM timer_state ts
         INNER JOIN tasks t ON t.id = ts.task_id AND t.deleted_at IS NULL
         LEFT JOIN projects p ON p.id = t.project_id AND p.deleted_at IS NULL
         WHERE p.id IS NULL
         ORDER BY ts.id ASC",
    )?;
    let deleted_project = project_statement.query_map([], |row| {
        let timer_id = row.get::<_, String>(0)?;
        let task_id = row.get::<_, String>(1)?;
        let project_id = row.get::<_, String>(2)?;
        Ok(integrity_evidence(
            "timer_state",
            timer_id,
            format!("timer task {task_id} belongs to missing or deleted project {project_id}"),
        ))
    })?;
    push_integrity_finding(
        findings,
        "timer_state_project_missing_or_deleted",
        "error",
        true,
        None,
        "The active timer state belongs to a missing or deleted project.",
        deleted_project.collect::<Result<Vec<_>, _>>()?,
    );

    Ok(())
}

fn apply_pragmas(connection: &Connection) -> Result<(), AppError> {
    connection.pragma_update(None, "foreign_keys", "ON")?;
    connection.pragma_update(None, "busy_timeout", 5000_i64)?;
    connection.pragma_update(None, "cache_size", -8000_i64)?;
    connection.pragma_update(None, "synchronous", "NORMAL")?;
    connection.pragma_update(None, "journal_mode", "WAL")?;
    Ok(())
}

fn open_connection(
    path: &Path,
    encrypted: bool,
    passphrase: Option<&str>,
    read_only: bool,
) -> Result<Connection, AppError> {
    let flags = if read_only {
        OpenFlags::SQLITE_OPEN_READ_ONLY | OpenFlags::SQLITE_OPEN_URI
    } else {
        OpenFlags::SQLITE_OPEN_READ_WRITE
            | OpenFlags::SQLITE_OPEN_CREATE
            | OpenFlags::SQLITE_OPEN_URI
    };

    let connection = Connection::open_with_flags(path, flags)?;

    if encrypted {
        let passphrase = passphrase.ok_or(AppError::MissingPassphrase)?;
        let escaped = passphrase.replace('\'', "''");
        connection.execute_batch(&format!("PRAGMA key = '{escaped}';"))?;
    }

    Ok(connection)
}

fn now_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .expect("system clock should be after unix epoch")
        .as_millis() as i64
}

trait Pipe: Sized {
    fn pipe<T, F: FnOnce(Self) -> T>(self, function: F) -> T {
        function(self)
    }
}

impl<T> Pipe for T {}

#[cfg(test)]
mod tests {
    use std::collections::{BTreeMap, HashMap};
    use std::fs;
    use std::io::Write;

    use chrono::{Datelike, Days, Local};
    use rusqlite::{params, Connection};
    use sha2::{Digest, Sha256};
    use tempfile::TempDir;

    use super::{format_iso_date, hex_encode, WorkspaceDatabase};
    use crate::models::{
        AppLockConfigureRequest, AppSettingUpsertRequest, AttachmentCreateRequest,
        AttachmentRecord, AttachmentUpdateRequest, BudgetAllocationCreateRequest,
        BudgetCategoryCreateRequest, BudgetExpenseEntryCreateRequest, BudgetExpenseEntryRecord,
        ExportManifest, ExportProjectBundleRequest, ExportProjectPdfRequest,
        ExportProjectReportCsvRequest, ImportConflictResolution, ImportConflictResolutionStrategy,
        ImportProjectBundleRequest, LabelCreateRequest, ManifestFileEntry, MilestoneCreateRequest,
        ProjectBundlePayload, ProjectCapacityProfileUpsertRequest, ProjectCreateRequest,
        ProjectUpdateRequest, ProjectWorkCalendarUpsertRequest, RecurringTaskRuleCreateRequest,
        TaskCreateRequest, TaskDependencyCreateRequest, TaskLabelRecord, TaskSearchRequest,
        TaskUpdateRequest, TeamMemberCreateRequest, TimerStartRequest, TimerStopRequest,
        WorkspaceBackupRequest,
    };

    fn pdf_text(bytes: &[u8]) -> String {
        String::from_utf8_lossy(bytes).into_owned()
    }

    fn count_pdf_pages(pdf: &str) -> usize {
        pdf.matches("/Type /Page ").count()
    }

    fn write_test_bundle(
        path: &std::path::Path,
        manifest: &ExportManifest,
        entries: &[(&str, &[u8])],
    ) {
        let file = fs::File::create(path).expect("create test bundle");
        let mut archive = zip::ZipWriter::new(file);
        let options = zip::write::SimpleFileOptions::default()
            .compression_method(zip::CompressionMethod::Deflated);
        archive
            .start_file("manifest.json", options)
            .expect("start manifest");
        archive
            .write_all(&serde_json::to_vec(manifest).expect("serialize manifest"))
            .expect("write manifest");
        for (name, bytes) in entries {
            archive.start_file(*name, options).expect("start entry");
            archive.write_all(bytes).expect("write entry");
        }
        archive.finish().expect("finish test bundle");
    }

    fn test_manifest(files: Vec<ManifestFileEntry>) -> ExportManifest {
        ExportManifest {
            format_version: super::PROJECT_BUNDLE_FORMAT_VERSION,
            schema_version: super::LATEST_SCHEMA_VERSION as u32,
            project_id: "project-1".into(),
            project_name: "Bounded import".into(),
            exported_at: 1,
            files,
        }
    }

    fn mutate_eocd(path: &std::path::Path, mutation: impl FnOnce(&mut [u8])) {
        let mut bytes = fs::read(path).expect("read zip for EOCD mutation");
        let offset = bytes
            .windows(4)
            .rposition(|window| window == b"PK\x05\x06")
            .expect("EOCD signature");
        mutation(&mut bytes[offset..]);
        fs::write(path, bytes).expect("write mutated EOCD");
    }

    fn semantic_bundle_fixture() -> (
        TempDir,
        ExportManifest,
        ProjectBundlePayload,
        BTreeMap<String, Vec<u8>>,
    ) {
        let temp_dir = TempDir::new().expect("temp dir");
        let db = WorkspaceDatabase::create(&temp_dir.path().join("source.sqlite"), false, None)
            .expect("create semantic source");
        let project = db
            .create_project(
                ProjectCreateRequest {
                    name: "Semantic import".into(),
                    description: None,
                    template_id: None,
                    budget_amount: Some(10_000),
                    budget_currency: Some("USD".into()),
                },
                "device-source",
            )
            .expect("create project");
        let member = db
            .create_team_member(
                TeamMemberCreateRequest {
                    name: "Member".into(),
                    email: None,
                    role: Some("member".into()),
                    avatar_color: None,
                },
                "device-source",
            )
            .expect("create member");
        let parent = db
            .create_task(
                TaskCreateRequest {
                    project_id: project.id.clone(),
                    parent_id: None,
                    title: "Parent".into(),
                    description: None,
                    status: Some("todo".into()),
                    priority: Some("medium".into()),
                    assignee_id: Some(member.id.clone()),
                    start_date: None,
                    due_date: None,
                    estimated_minutes: None,
                },
                "device-source",
            )
            .expect("create parent");
        let child = db
            .create_task(
                TaskCreateRequest {
                    project_id: project.id.clone(),
                    parent_id: Some(parent.id.clone()),
                    title: "Child".into(),
                    description: None,
                    status: Some("todo".into()),
                    priority: Some("medium".into()),
                    assignee_id: Some(member.id.clone()),
                    start_date: None,
                    due_date: None,
                    estimated_minutes: None,
                },
                "device-source",
            )
            .expect("create child");
        db.create_task_dependency(
            TaskDependencyCreateRequest {
                predecessor_id: parent.id.clone(),
                successor_id: child.id.clone(),
                dependency_type: Some("finish_to_start".into()),
                lag_minutes: Some(0),
            },
            "device-source",
        )
        .expect("create dependency");
        db.upsert_project_work_calendar(
            ProjectWorkCalendarUpsertRequest {
                project_id: project.id.clone(),
                name: "Calendar".into(),
                working_weekdays: vec![0, 1, 2, 3, 4],
                holiday_dates: Vec::new(),
                default_daily_capacity_minutes: 480,
            },
            "device-source",
        )
        .expect("create calendar");
        db.upsert_project_capacity_profile(
            ProjectCapacityProfileUpsertRequest {
                project_id: project.id.clone(),
                member_id: member.id.clone(),
                daily_capacity_minutes: 420,
                notes: None,
            },
            "device-source",
        )
        .expect("create profile");
        let category = db
            .create_budget_category(
                BudgetCategoryCreateRequest {
                    project_id: project.id.clone(),
                    name: "Operations".into(),
                    amount_minor: 5_000,
                    notes: None,
                },
                "device-source",
            )
            .expect("create category");
        db.create_budget_allocation(
            BudgetAllocationCreateRequest {
                project_id: project.id.clone(),
                category_id: category.id.clone(),
                donor_name: "Donor".into(),
                amount_minor: 4_000,
                notes: None,
            },
            "device-source",
        )
        .expect("create allocation");
        db.create_budget_expense_entry(
            BudgetExpenseEntryCreateRequest {
                project_id: project.id.clone(),
                category_id: category.id.clone(),
                donor_name: Some("Donor".into()),
                description: "Expense".into(),
                amount_minor: 100,
                spent_on: "2026-07-01".into(),
                notes: None,
            },
            "device-source",
        )
        .expect("create expense");
        let label = db
            .create_label(
                LabelCreateRequest {
                    project_id: Some(project.id.clone()),
                    name: "Review".into(),
                    color: "#112233".into(),
                },
                "device-source",
            )
            .expect("create label");
        db.create_milestone(
            MilestoneCreateRequest {
                project_id: project.id.clone(),
                title: "Milestone".into(),
                due_date: None,
                status: Some("pending".into()),
            },
            "device-source",
        )
        .expect("create milestone");
        db.start_timer(
            TimerStartRequest {
                task_id: child.id.clone(),
                member_id: Some(member.id.clone()),
            },
            "device-source",
        )
        .expect("start timer");
        db.stop_timer(TimerStopRequest { description: None }, "device-source")
            .expect("stop timer");
        let attachment_source = temp_dir.path().join("attachment.txt");
        fs::write(&attachment_source, "attachment").expect("write attachment");
        db.create_attachment(
            AttachmentCreateRequest {
                project_id: project.id.clone(),
                task_id: Some(child.id.clone()),
                source_path: attachment_source.display().to_string(),
                file_name: Some("attachment.txt".into()),
            },
            "device-source",
        )
        .expect("create attachment");
        let path = temp_dir.path().join("semantic.900proj");
        db.export_project_bundle(ExportProjectBundleRequest {
            project_id: project.id,
            output_path: path.display().to_string(),
        })
        .expect("export semantic bundle");
        let (manifest, mut payload, files) =
            super::read_bundle_archive(path.to_str().expect("bundle path"))
                .expect("read semantic bundle");
        let now = super::now_ms();
        payload.task_labels.push(TaskLabelRecord {
            task_id: child.id,
            label_id: label.id,
            device_id: "device-source".into(),
            version: 1,
            deleted_at: None,
            created_by: None,
            updated_by: None,
            created_at: now,
            updated_at: now,
        });
        (temp_dir, manifest, payload, files)
    }

    fn semantic_error(
        manifest: &ExportManifest,
        payload: &ProjectBundlePayload,
        files: &BTreeMap<String, Vec<u8>>,
    ) -> String {
        super::validate_bundle_semantics(manifest, payload, files)
            .expect_err("semantic fixture mutation should be rejected")
            .to_string()
    }

    fn write_semantic_payload_bundle(
        path: &std::path::Path,
        manifest: &ExportManifest,
        payload: &ProjectBundlePayload,
        files: &BTreeMap<String, Vec<u8>>,
    ) {
        let mut manifest = manifest.clone();
        let mut files = files.clone();
        let payload_bytes = serde_json::to_vec_pretty(payload).expect("serialize semantic payload");
        files.insert("payload.json".into(), payload_bytes.clone());
        let entry = manifest
            .files
            .iter_mut()
            .find(|entry| entry.path == "payload.json")
            .expect("payload manifest entry");
        entry.bytes = payload_bytes.len();
        entry.sha256 = super::sha256_hex(&payload_bytes);
        super::write_bundle_archive(
            path,
            &serde_json::to_vec_pretty(&manifest).expect("serialize semantic manifest"),
            &files,
        )
        .expect("write semantic payload bundle");
    }

    #[test]
    fn rejects_cross_project_bundle_records_before_writes() {
        let (_temp_dir, manifest, payload, files) = semantic_bundle_fixture();
        super::validate_bundle_semantics(&manifest, &payload, &files)
            .expect("baseline semantic bundle");

        macro_rules! reject_other_project {
            ($field:ident) => {{
                let mut invalid = payload.clone();
                invalid.$field[0].project_id = "other-project".into();
                assert!(semantic_error(&manifest, &invalid, &files).contains("different project"));
            }};
        }
        reject_other_project!(tasks);
        reject_other_project!(project_work_calendars);
        reject_other_project!(project_capacity_profiles);
        reject_other_project!(budget_categories);
        reject_other_project!(budget_allocations);
        reject_other_project!(budget_expense_entries);
        reject_other_project!(milestones);
        reject_other_project!(attachments);

        let mut label_scope = payload.clone();
        label_scope.labels[0].project_id = Some("other-project".into());
        assert!(semantic_error(&manifest, &label_scope, &files).contains("label scope"));
    }

    #[test]
    fn rejects_missing_bundle_relationship_endpoints() {
        let (_temp_dir, manifest, payload, files) = semantic_bundle_fixture();

        let mut parent = payload.clone();
        parent.tasks[1].parent_id = Some("missing-parent".into());
        assert!(semantic_error(&manifest, &parent, &files).contains("task parent"));

        let mut dependency = payload.clone();
        dependency.task_dependencies[0].successor_id = "missing-task".into();
        assert!(semantic_error(&manifest, &dependency, &files).contains("dependency successor"));

        let mut time_entry = payload.clone();
        time_entry.time_entries[0].task_id = "missing-task".into();
        assert!(semantic_error(&manifest, &time_entry, &files).contains("time entry task"));

        let mut task_label = payload.clone();
        task_label.task_labels[0].label_id = "missing-label".into();
        assert!(semantic_error(&manifest, &task_label, &files).contains("task label label"));

        let mut attachment = payload.clone();
        attachment.attachments[0].task_id = Some("missing-task".into());
        assert!(semantic_error(&manifest, &attachment, &files).contains("attachment task"));

        let mut allocation = payload.clone();
        allocation.budget_allocations[0].category_id = "missing-category".into();
        assert!(
            semantic_error(&manifest, &allocation, &files).contains("budget allocation category")
        );

        let mut expense = payload.clone();
        expense.budget_expense_entries[0].category_id = "missing-category".into();
        assert!(semantic_error(&manifest, &expense, &files).contains("budget expense category"));

        let mut member = payload.clone();
        member.tasks[0].assignee_id = Some("missing-member".into());
        assert!(semantic_error(&manifest, &member, &files).contains("task assignee"));
    }

    #[test]
    fn rejects_attachment_inventory_size_checksum_and_extra_blob_mismatches() {
        let (_temp_dir, manifest, payload, files) = semantic_bundle_fixture();

        let mut wrong_size = payload.clone();
        wrong_size.attachments[0].byte_size += 1;
        assert!(semantic_error(&manifest, &wrong_size, &files).contains("size or checksum"));

        let mut wrong_sha = payload.clone();
        wrong_sha.attachments[0].sha256 = "f".repeat(64);
        assert!(semantic_error(&manifest, &wrong_sha, &files).contains("missing attachment"));

        let mut extra_files = files.clone();
        extra_files.insert(format!("attachments/{}", "e".repeat(64)), b"extra".to_vec());
        assert!(semantic_error(&manifest, &payload, &extra_files).contains("unreferenced"));
    }

    #[test]
    fn rejects_extra_history_and_unsafe_time_or_version_values() {
        let (_temp_dir, manifest, payload, files) = semantic_bundle_fixture();

        let mut extra_history = payload.clone();
        let mut change = extra_history.change_log[0].clone();
        change.id = "extra-history".into();
        change.entity_id = "not-in-bundle".into();
        extra_history.change_log.push(change);
        assert!(semantic_error(&manifest, &extra_history, &files).contains("outside the bundle"));

        let mut old_timestamp = payload.clone();
        old_timestamp.project.created_at = 1;
        assert!(semantic_error(&manifest, &old_timestamp, &files).contains("plausible"));

        let mut future_timestamp = payload.clone();
        future_timestamp.project.updated_at = super::now_ms() + super::MAX_IMPORT_CLOCK_SKEW_MS + 1;
        assert!(semantic_error(&manifest, &future_timestamp, &files).contains("plausible"));

        let mut zero_version = payload.clone();
        zero_version.project.version = 0;
        assert!(semantic_error(&manifest, &zero_version, &files).contains("version"));

        let mut max_version = payload.clone();
        max_version.project.version = i64::MAX;
        assert!(semantic_error(&manifest, &max_version, &files).contains("safely incrementable"));

        let mut history_version = payload.clone();
        history_version.change_log[0].version = history_version.project.version + 1;
        assert!(semantic_error(&manifest, &history_version, &files)
            .contains("change-log version exceeds"));

        let mut invalid_time = payload.clone();
        invalid_time.time_entries[0].ended_at = Some(invalid_time.time_entries[0].started_at - 1);
        assert!(semantic_error(&manifest, &invalid_time, &files).contains("ends before"));
    }

    #[test]
    fn rejects_duplicate_or_inconsistent_history_and_malformed_domain_records_before_writes() {
        let (temp_dir, manifest, payload, files) = semantic_bundle_fixture();
        super::validate_bundle_semantics(&manifest, &payload, &files)
            .expect("baseline semantic bundle");

        let mut exact_duplicate = payload.clone();
        exact_duplicate
            .change_log
            .push(exact_duplicate.change_log[0].clone());
        assert!(
            semantic_error(&manifest, &exact_duplicate, &files).contains("duplicate change-log")
        );

        let mut mutated_duplicate = payload.clone();
        let mut mutated = mutated_duplicate.change_log[0].clone();
        mutated.operation = "update".into();
        mutated_duplicate.change_log.push(mutated);
        assert!(
            semantic_error(&manifest, &mutated_duplicate, &files).contains("duplicate change-log")
        );

        let mut duplicate_version = payload.clone();
        let mut same_version = duplicate_version.change_log[0].clone();
        same_version.id = "same-history-version".into();
        duplicate_version.change_log.push(same_version);
        assert!(semantic_error(&manifest, &duplicate_version, &files)
            .contains("duplicate history version"));

        let mut malformed_history = payload.clone();
        malformed_history.change_log[0].field_changes = Some("{".into());
        assert!(semantic_error(&manifest, &malformed_history, &files).contains("malformed JSON"));

        let mut terminal_version = payload.clone();
        terminal_version.project.version += 1;
        assert!(semantic_error(&manifest, &terminal_version, &files)
            .contains("terminal history version"));

        let mut terminal_state = payload.clone();
        let deleted_at = terminal_state.project.updated_at;
        terminal_state.project.deleted_at = Some(deleted_at);
        assert!(semantic_error(&manifest, &terminal_state, &files).contains("deletion state"));

        let mut duplicate_task_label = payload.clone();
        duplicate_task_label
            .task_labels
            .push(duplicate_task_label.task_labels[0].clone());
        assert!(semantic_error(&manifest, &duplicate_task_label, &files)
            .contains("duplicate task-label"));

        let mut calendar = payload.clone();
        calendar.project_work_calendars[0].working_weekdays_json = "[7]".into();
        assert!(semantic_error(&manifest, &calendar, &files).contains("weekdays"));

        let mut holiday = payload.clone();
        holiday.project_work_calendars[0].holiday_dates_json = r#"["not-a-date"]"#.into();
        assert!(semantic_error(&manifest, &holiday, &files).contains("invalid ISO date"));

        let mut capacity = payload.clone();
        capacity.project_capacity_profiles[0].daily_capacity_minutes = -1;
        assert!(semantic_error(&manifest, &capacity, &files).contains("capacity"));

        let mut category = payload.clone();
        category.budget_categories[0].name = " ".into();
        assert!(semantic_error(&manifest, &category, &files).contains("budget category"));

        let mut allocation = payload.clone();
        allocation.budget_allocations[0].amount_minor = -1;
        assert!(semantic_error(&manifest, &allocation, &files).contains("budget allocation"));

        let mut dependency = payload.clone();
        dependency.task_dependencies[0].dependency_type = "unsupported".into();
        assert!(semantic_error(&manifest, &dependency, &files).contains("dependency"));

        let mut deleted_before_update = payload.clone();
        deleted_before_update.tasks[0].deleted_at =
            Some(deleted_before_update.tasks[0].created_at - 1);
        assert!(semantic_error(&manifest, &deleted_before_update, &files).contains("deleted_at"));

        let invalid_bundle = temp_dir.path().join("invalid-domain.900proj");
        write_semantic_payload_bundle(&invalid_bundle, &manifest, &calendar, &files);
        let target = WorkspaceDatabase::create(
            &temp_dir.path().join("invalid-domain-target.sqlite"),
            false,
            None,
        )
        .expect("create invalid-domain target");
        let before = target.counts().expect("counts before invalid import");
        target
            .import_project_bundle(
                ImportProjectBundleRequest {
                    input_path: invalid_bundle.display().to_string(),
                    resolutions: Vec::new(),
                },
                "target-device",
            )
            .expect_err("reject invalid domain bundle");
        assert_eq!(
            target.counts().expect("counts after invalid import"),
            before
        );
    }

    #[test]
    fn rejects_target_cross_project_id_collision_without_db_or_blob_changes() {
        let (temp_dir, mut manifest, mut payload, mut files) = semantic_bundle_fixture();
        let target_path = temp_dir.path().join("collision-target.sqlite");
        let target =
            WorkspaceDatabase::create(&target_path, false, None).expect("create collision target");
        let other = target
            .create_project(
                ProjectCreateRequest {
                    name: "Other project".into(),
                    description: None,
                    template_id: None,
                    budget_amount: None,
                    budget_currency: None,
                },
                "device-target",
            )
            .expect("create other project");
        let colliding_task = target
            .create_task(
                TaskCreateRequest {
                    project_id: other.id.clone(),
                    parent_id: None,
                    title: "Existing target task".into(),
                    description: None,
                    status: Some("todo".into()),
                    priority: Some("medium".into()),
                    assignee_id: None,
                    start_date: None,
                    due_date: None,
                    estimated_minutes: None,
                },
                "device-target",
            )
            .expect("create colliding target task");
        let replaced_task_id = payload.tasks[0].id.clone();
        payload.tasks[0].id = colliding_task.id.clone();
        for task in &mut payload.tasks {
            if task.parent_id.as_deref() == Some(replaced_task_id.as_str()) {
                task.parent_id = Some(colliding_task.id.clone());
            }
        }
        for dependency in &mut payload.task_dependencies {
            if dependency.predecessor_id == replaced_task_id {
                dependency.predecessor_id = colliding_task.id.clone();
            }
            if dependency.successor_id == replaced_task_id {
                dependency.successor_id = colliding_task.id.clone();
            }
        }
        for entry in &mut payload.time_entries {
            if entry.task_id == replaced_task_id {
                entry.task_id = colliding_task.id.clone();
            }
        }
        for task_label in &mut payload.task_labels {
            if task_label.task_id == replaced_task_id {
                task_label.task_id = colliding_task.id.clone();
            }
        }
        for attachment in &mut payload.attachments {
            if attachment.task_id.as_deref() == Some(replaced_task_id.as_str()) {
                attachment.task_id = Some(colliding_task.id.clone());
            }
        }
        for change in &mut payload.change_log {
            if change.entity_type == "tasks" && change.entity_id == replaced_task_id {
                change.entity_id = colliding_task.id.clone();
            }
        }
        let payload_bytes =
            serde_json::to_vec_pretty(&payload).expect("serialize collision payload");
        files.insert("payload.json".into(), payload_bytes.clone());
        let payload_manifest = manifest
            .files
            .iter_mut()
            .find(|entry| entry.path == "payload.json")
            .expect("payload manifest entry");
        payload_manifest.bytes = payload_bytes.len();
        payload_manifest.sha256 = super::sha256_hex(&payload_bytes);
        let collision_bundle = temp_dir.path().join("collision.900proj");
        super::write_bundle_archive(
            &collision_bundle,
            &serde_json::to_vec_pretty(&manifest).expect("serialize collision manifest"),
            &files,
        )
        .expect("write collision bundle");
        let before = target.counts().expect("counts before collision validation");
        let blob_root = super::attachment_storage_root(&target_path);
        let blob_root_existed = blob_root.exists();
        let error = target
            .import_project_bundle(
                ImportProjectBundleRequest {
                    input_path: collision_bundle.display().to_string(),
                    resolutions: Vec::new(),
                },
                "device-target",
            )
            .expect_err("reject cross-project target id collision");
        assert!(error.to_string().contains("owned by another project"));
        assert_eq!(
            target.counts().expect("counts after collision validation"),
            before
        );
        assert_eq!(blob_root.exists(), blob_root_existed);
        assert_eq!(
            target
                .fetch_task(&colliding_task.id)
                .expect("existing task")
                .title,
            "Existing target task"
        );
    }

    #[test]
    fn collision_validation_is_transaction_scoped_and_change_ids_are_immutable() {
        let (temp_dir, _manifest, payload, files) = semantic_bundle_fixture();
        let target = WorkspaceDatabase::create(
            &temp_dir.path().join("transaction-collision.sqlite"),
            false,
            None,
        )
        .expect("create target");
        let other = target
            .create_project(
                ProjectCreateRequest {
                    name: "Other".into(),
                    description: None,
                    template_id: None,
                    budget_amount: None,
                    budget_currency: None,
                },
                "target-device",
            )
            .expect("create other project");
        target
            .writer
            .lock()
            .expect("writer")
            .execute(
                "INSERT INTO tasks (
                    id, project_id, parent_id, title, description, status, priority, position,
                    assignee_id, start_date, due_date, estimated_minutes, recurrence_rule_id,
                    recurrence_key, metadata, device_id, version, deleted_at, created_by,
                    updated_by, created_at, updated_at
                 ) VALUES (?1, ?2, NULL, 'Collision', NULL, 'todo', 'medium', 1000, NULL, NULL,
                           NULL, NULL, NULL, NULL, '{}', 'target-device', 1, NULL, NULL, NULL, ?3, ?3)",
                params![payload.tasks[0].id, other.id, super::now_ms()],
            )
            .expect("insert collision after archive validation");
        let before = target
            .counts()
            .expect("counts before transaction collision");
        let error = target
            .merge_project_bundle(payload.clone(), files.clone(), Vec::new(), "target-device")
            .expect_err("writer transaction must revalidate collisions");
        assert!(error.to_string().contains("owned by another project"));
        assert_eq!(target.counts().expect("counts after collision"), before);

        let local_change = payload.change_log[0].clone();
        target
            .writer
            .lock()
            .expect("writer")
            .execute(
                "INSERT INTO change_log (
                    id, entity_type, entity_id, operation, field_changes, device_id, actor_id,
                    timestamp, version
                 ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
                params![
                    local_change.id,
                    local_change.entity_type,
                    local_change.entity_id,
                    local_change.operation,
                    local_change.field_changes,
                    local_change.device_id,
                    local_change.actor_id,
                    local_change.timestamp,
                    local_change.version
                ],
            )
            .expect("insert exact local history record");
        let connection = target.open_read_connection().expect("open target reader");
        super::validate_target_bundle_collisions(&connection, &payload)
            .expect_err("task collision remains present");

        target
            .writer
            .lock()
            .expect("writer")
            .execute(
                "DELETE FROM tasks WHERE id = ?1",
                [payload.tasks[0].id.as_str()],
            )
            .expect("remove unrelated task collision");
        super::validate_target_bundle_collisions(&connection, &payload)
            .expect("exact immutable change id is idempotent");
        drop(connection);

        for mutate in 0..6 {
            let mut invalid = payload.clone();
            let change = &mut invalid.change_log[0];
            match mutate {
                0 => change.operation = "update".into(),
                1 => change.version += 1,
                2 => change.timestamp += 1,
                3 => change.device_id = "mutated-device".into(),
                4 => change.field_changes = Some(r#"{"mutated":true}"#.into()),
                _ => change.actor_id = Some("mutated-actor".into()),
            }
            let connection = target
                .open_read_connection()
                .expect("open collision reader");
            assert!(
                super::validate_target_bundle_collisions(&connection, &invalid)
                    .expect_err("reject mutated immutable history")
                    .to_string()
                    .contains("immutable")
            );
        }
    }

    #[test]
    fn attachment_publication_rolls_back_replaced_blob_and_database_on_late_failure() {
        let (temp_dir, manifest, payload, files) = semantic_bundle_fixture();
        super::validate_bundle_semantics(&manifest, &payload, &files)
            .expect("baseline semantic bundle");
        let target_path = temp_dir.path().join("blob-rollback.sqlite");
        let target = WorkspaceDatabase::create(&target_path, false, None).expect("create target");
        let attachment = payload.attachments[0].clone();
        let blob_path = super::attachment_blob_path(
            &super::attachment_storage_root(&target_path),
            &attachment.sha256,
        );
        fs::create_dir_all(blob_path.parent().expect("blob parent")).expect("create blob parent");
        fs::write(&blob_path, b"preexisting-corrupt-bytes").expect("write corrupt target blob");
        let before = target.counts().expect("counts before injected failure");
        let error = target
            .merge_project_bundle_internal(payload, files, Vec::new(), "target-device", true)
            .expect_err("inject failure after blob publication");
        assert!(error.to_string().contains("injected import failure"));
        assert_eq!(target.counts().expect("counts after rollback"), before);
        assert_eq!(
            fs::read(&blob_path).expect("restored preexisting blob"),
            b"preexisting-corrupt-bytes"
        );
        let parent_entries = fs::read_dir(blob_path.parent().expect("blob parent"))
            .expect("read blob parent")
            .collect::<Result<Vec<_>, _>>()
            .expect("collect blob parent");
        assert_eq!(
            parent_entries.len(),
            1,
            "staging/backup files must be cleaned"
        );
    }

    #[test]
    fn attachment_staging_cleans_partial_file_when_write_fails() {
        let temp_dir = TempDir::new().expect("temp dir");
        let workspace_path = temp_dir.path().join("partial-stage.sqlite");
        let bytes = b"complete attachment bytes";
        let sha256 = super::sha256_hex(bytes);
        let final_path =
            super::attachment_blob_path(&super::attachment_storage_root(&workspace_path), &sha256);
        let mut publication = super::AttachmentBlobPublication::default();
        let error = publication
            .stage_with_writer(&workspace_path, &sha256, bytes, |path, _bytes| {
                fs::write(path, b"partial")?;
                Err(std::io::Error::new(
                    std::io::ErrorKind::Other,
                    "injected partial stage write failure",
                ))
            })
            .expect_err("inject stage write failure");
        assert!(error
            .to_string()
            .contains("injected partial stage write failure"));
        assert!(publication.entries.is_empty());
        assert!(!final_path.exists());
        let entries = fs::read_dir(final_path.parent().expect("blob parent"))
            .expect("read blob parent")
            .collect::<Result<Vec<_>, _>>()
            .expect("collect blob parent");
        assert!(entries.is_empty(), "partial stage file must be removed");
    }

    #[test]
    fn task_label_merge_never_allows_stale_resurrection_or_deletion() {
        let temp_dir = TempDir::new().expect("temp dir");
        let db = WorkspaceDatabase::create(&temp_dir.path().join("task-label.sqlite"), false, None)
            .expect("create workspace");
        let project = db
            .create_project(
                ProjectCreateRequest {
                    name: "Task label merge".into(),
                    description: None,
                    template_id: None,
                    budget_amount: None,
                    budget_currency: None,
                },
                "device-local",
            )
            .expect("create project");
        let task = db
            .create_task(
                TaskCreateRequest {
                    project_id: project.id.clone(),
                    parent_id: None,
                    title: "Task".into(),
                    description: None,
                    status: None,
                    priority: None,
                    assignee_id: None,
                    start_date: None,
                    due_date: None,
                    estimated_minutes: None,
                },
                "device-local",
            )
            .expect("create task");
        let label = db
            .create_label(
                LabelCreateRequest {
                    project_id: Some(project.id),
                    name: "Label".into(),
                    color: "#123456".into(),
                },
                "device-local",
            )
            .expect("create label");
        let now = super::now_ms();
        let live = TaskLabelRecord {
            task_id: task.id.clone(),
            label_id: label.id.clone(),
            device_id: "device-local".into(),
            version: 3,
            deleted_at: None,
            created_by: None,
            updated_by: None,
            created_at: now,
            updated_at: now,
        };
        let connection = db.writer.lock().expect("writer");
        super::upsert_task_label_record(&connection, &live).expect("insert live task label");
        let mut stale_delete = live.clone();
        stale_delete.version = 2;
        stale_delete.deleted_at = Some(now);
        stale_delete.device_id = "device-incoming".into();
        let (mut applied, mut skipped) = (0, 0);
        super::merge_task_label_record(&connection, &stale_delete, &mut applied, &mut skipped)
            .expect("skip stale deletion");
        assert_eq!(applied, 0);
        assert_eq!(skipped, 1);
        assert!(
            super::fetch_task_label_record(&connection, &task.id, &label.id)
                .expect("fetch live")
                .expect("live record")
                .deleted_at
                .is_none()
        );

        let mut tombstone = live.clone();
        tombstone.version = 4;
        tombstone.deleted_at = Some(now);
        tombstone.updated_at = now + 1;
        super::upsert_task_label_record(&connection, &tombstone).expect("write tombstone");
        let mut stale_live = live.clone();
        stale_live.version = 3;
        let (mut applied, mut skipped) = (0, 0);
        super::merge_task_label_record(&connection, &stale_live, &mut applied, &mut skipped)
            .expect("skip stale resurrection");
        assert_eq!((applied, skipped), (0, 1));
        assert!(
            super::fetch_task_label_record(&connection, &task.id, &label.id)
                .expect("fetch tombstone")
                .expect("tombstone record")
                .deleted_at
                .is_some()
        );

        let mut divergent = tombstone.clone();
        divergent.device_id = "other-device".into();
        assert!(
            super::merge_task_label_record(&connection, &divergent, &mut 0, &mut 0,)
                .expect_err("reject equal-version divergence")
                .to_string()
                .contains("equal-version")
        );
    }

    #[test]
    fn round_trips_recurring_rules_references_and_project_tombstones() {
        let temp_dir = TempDir::new().expect("temp dir");
        let source_path = temp_dir.path().join("portable-source.sqlite");
        let source = WorkspaceDatabase::create(&source_path, false, None).expect("create source");
        let project = source
            .create_project(
                ProjectCreateRequest {
                    name: "Portable state".into(),
                    description: None,
                    template_id: None,
                    budget_amount: None,
                    budget_currency: None,
                },
                "source-device",
            )
            .expect("create project");
        let member = source
            .create_team_member(
                TeamMemberCreateRequest {
                    name: "Deleted assignee".into(),
                    email: None,
                    role: None,
                    avatar_color: None,
                },
                "source-device",
            )
            .expect("create member");
        source
            .upsert_project_work_calendar(
                ProjectWorkCalendarUpsertRequest {
                    project_id: project.id.clone(),
                    name: "Deleted calendar".into(),
                    working_weekdays: vec![0, 1, 2, 3, 4],
                    holiday_dates: vec![],
                    default_daily_capacity_minutes: 480,
                },
                "source-device",
            )
            .expect("create calendar");
        source
            .upsert_project_capacity_profile(
                ProjectCapacityProfileUpsertRequest {
                    project_id: project.id.clone(),
                    member_id: member.id.clone(),
                    daily_capacity_minutes: 420,
                    notes: None,
                },
                "source-device",
            )
            .expect("create profile");
        let category = source
            .create_budget_category(
                BudgetCategoryCreateRequest {
                    project_id: project.id.clone(),
                    name: "Deleted category".into(),
                    amount_minor: 100,
                    notes: None,
                },
                "source-device",
            )
            .expect("create category");
        source
            .create_budget_allocation(
                BudgetAllocationCreateRequest {
                    project_id: project.id.clone(),
                    category_id: category.id.clone(),
                    donor_name: "Deleted allocation".into(),
                    amount_minor: 100,
                    notes: None,
                },
                "source-device",
            )
            .expect("create allocation");
        let rule = source
            .create_recurring_task_rule(
                RecurringTaskRuleCreateRequest {
                    project_id: project.id.clone(),
                    title: "Portable recurrence".into(),
                    description: None,
                    status: Some("todo".into()),
                    priority: Some("medium".into()),
                    assignee_id: Some(member.id.clone()),
                    estimated_minutes: Some(30),
                    frequency: "daily".into(),
                    interval_count: Some(1),
                    next_run_date: format_iso_date(Local::now().date_naive()),
                    start_date_offset_days: Some(0),
                    due_date_offset_days: Some(0),
                },
                "source-device",
            )
            .expect("create and materialize recurrence");
        let generated_task = source
            .list_tasks(&project.id)
            .expect("list generated tasks")
            .into_iter()
            .find(|task| task.title == "Portable recurrence")
            .expect("generated task");
        let global_label = source
            .create_label(
                LabelCreateRequest {
                    project_id: None,
                    name: "Global portable label".into(),
                    color: "#abcdef".into(),
                },
                "source-device",
            )
            .expect("create global label");
        let now = super::now_ms();
        source
            .writer
            .lock()
            .expect("writer")
            .execute(
                "INSERT INTO task_labels (
                    task_id, label_id, device_id, version, deleted_at, created_by, updated_by,
                    created_at, updated_at
                 ) VALUES (?1, ?2, 'source-device', 1, NULL, NULL, NULL, ?3, ?3)",
                params![generated_task.id, global_label.id, now],
            )
            .expect("assign global label");
        source
            .delete_project_capacity_profile(
                crate::models::ProjectCapacityProfileDeleteRequest {
                    project_id: project.id.clone(),
                    member_id: member.id.clone(),
                },
                "source-device",
            )
            .expect("delete capacity profile");
        source
            .delete_budget_category(&category.id, "source-device")
            .expect("delete category and allocation");
        source
            .delete_recurring_task_rule(&rule.id, "source-device")
            .expect("delete recurrence rule");
        source
            .delete_team_member(&member.id, "source-device")
            .expect("delete referenced member");
        {
            let mut connection = source.writer.lock().expect("writer");
            let transaction = connection.transaction().expect("calendar transaction");
            let calendar_id: String = transaction
                .query_row(
                    "SELECT id FROM project_work_calendars WHERE project_id = ?1",
                    [project.id.as_str()],
                    |row| row.get(0),
                )
                .expect("calendar id");
            transaction
                .execute(
                    "UPDATE project_work_calendars
                     SET version = 2, deleted_at = ?1, updated_at = ?1, device_id = 'source-device'
                     WHERE id = ?2",
                    params![now, calendar_id],
                )
                .expect("tombstone calendar");
            super::append_change_log(
                &transaction,
                "project_work_calendars",
                &calendar_id,
                "delete",
                None,
                "source-device",
                2,
            )
            .expect("log calendar tombstone");
            transaction.commit().expect("commit calendar tombstone");
        }

        let bundle = temp_dir.path().join("portable.900proj");
        source
            .export_project_bundle(ExportProjectBundleRequest {
                project_id: project.id.clone(),
                output_path: bundle.display().to_string(),
            })
            .expect("export portable state");
        let (_manifest, exported, _files) =
            super::read_bundle_archive(bundle.to_str().expect("bundle path"))
                .expect("read portable bundle");
        assert!(exported
            .team_members
            .iter()
            .any(|record| { record.id == member.id && record.deleted_at.is_some() }));
        assert!(exported
            .labels
            .iter()
            .any(|record| { record.id == global_label.id && record.project_id.is_none() }));
        assert!(exported
            .recurring_task_rules
            .iter()
            .any(|record| { record.id == rule.id && record.deleted_at.is_some() }));
        assert!(exported.project_work_calendars[0].deleted_at.is_some());
        assert!(exported.project_capacity_profiles[0].deleted_at.is_some());
        assert!(exported.budget_categories[0].deleted_at.is_some());
        assert!(exported.budget_allocations[0].deleted_at.is_some());
        assert!(exported.tasks.iter().any(|record| {
            record.id == generated_task.id
                && record.recurrence_rule_id.as_deref() == Some(rule.id.as_str())
        }));

        let target_path = temp_dir.path().join("portable-target.sqlite");
        let target = WorkspaceDatabase::create(&target_path, false, None).expect("create target");
        target
            .import_project_bundle(
                ImportProjectBundleRequest {
                    input_path: bundle.display().to_string(),
                    resolutions: Vec::new(),
                },
                "target-device",
            )
            .expect("import portable state");
        let connection = target.open_read_connection().expect("target reader");
        for (table, id) in [
            ("team_members", member.id.as_str()),
            ("recurring_task_rules", rule.id.as_str()),
            ("budget_categories", category.id.as_str()),
        ] {
            let sql = format!("SELECT deleted_at FROM {table} WHERE id = ?1");
            let deleted_at: Option<i64> = connection
                .query_row(&sql, [id], |row| row.get(0))
                .expect("imported tombstone");
            assert!(deleted_at.is_some(), "missing tombstone for {table}");
        }
        let imported_rule_id: Option<String> = connection
            .query_row(
                "SELECT recurrence_rule_id FROM tasks WHERE id = ?1",
                [generated_task.id.as_str()],
                |row| row.get(0),
            )
            .expect("generated task recurrence reference");
        assert_eq!(imported_rule_id.as_deref(), Some(rule.id.as_str()));
    }

    #[test]
    fn project_bundle_payload_reads_from_one_sqlite_snapshot() {
        let temp_dir = TempDir::new().expect("temp dir");
        let db = WorkspaceDatabase::create(&temp_dir.path().join("snapshot.sqlite"), false, None)
            .expect("create workspace");
        let project = db
            .create_project(
                ProjectCreateRequest {
                    name: "Snapshot".into(),
                    description: None,
                    template_id: None,
                    budget_amount: None,
                    budget_currency: None,
                },
                "device-a",
            )
            .expect("create project");
        let task = db
            .create_task(
                TaskCreateRequest {
                    project_id: project.id.clone(),
                    parent_id: None,
                    title: "Before snapshot".into(),
                    description: None,
                    status: None,
                    priority: None,
                    assignee_id: None,
                    start_date: None,
                    due_date: None,
                    estimated_minutes: None,
                },
                "device-a",
            )
            .expect("create task");
        let payload = db
            .build_project_bundle_payload_with_hook(&project.id, || {
                db.update_task(
                    TaskUpdateRequest {
                        id: task.id.clone(),
                        project_id: task.project_id.clone(),
                        parent_id: None,
                        title: "After snapshot".into(),
                        description: None,
                        status: "todo".into(),
                        priority: "medium".into(),
                        position: task.position,
                        assignee_id: None,
                        start_date: None,
                        due_date: None,
                        estimated_minutes: None,
                    },
                    "device-b",
                )
                .expect("concurrent task mutation");
            })
            .expect("build snapshot payload");
        let exported_task = payload
            .tasks
            .iter()
            .find(|record| record.id == task.id)
            .expect("exported task");
        assert_eq!(exported_task.title, "Before snapshot");
        assert_eq!(exported_task.version, 1);
        let task_history = payload
            .change_log
            .iter()
            .filter(|change| change.entity_type == "tasks" && change.entity_id == task.id)
            .collect::<Vec<_>>();
        assert_eq!(task_history.len(), 1);
        assert_eq!(task_history[0].version, 1);
        assert_eq!(
            db.fetch_task(&task.id).expect("mutated task").title,
            "After snapshot"
        );
    }

    #[test]
    fn rejects_deep_cyclic_and_missing_parent_maps_without_recursion() {
        let mut deep = HashMap::new();
        for index in 0..=super::MAX_TASK_PARENT_DEPTH {
            deep.insert(
                format!("task-{index}"),
                (index > 0).then(|| format!("task-{}", index - 1)),
            );
        }
        assert!(super::validate_task_parent_map(&deep)
            .expect_err("reject excessive parent depth")
            .to_string()
            .contains("maximum depth"));

        let cycle = HashMap::from([
            ("task-a".into(), Some("task-b".into())),
            ("task-b".into(), Some("task-a".into())),
        ]);
        assert!(super::validate_task_parent_map(&cycle)
            .expect_err("reject parent cycle")
            .to_string()
            .contains("cycle"));

        let missing = HashMap::from([("task-a".into(), Some("missing".into()))]);
        assert!(super::validate_task_parent_map(&missing)
            .expect_err("reject missing parent")
            .to_string()
            .contains("not live"));
    }

    #[test]
    fn sanitizes_spreadsheet_active_csv_cells_and_preserves_negative_numbers() {
        for value in [
            "=SUM(A1:A2)",
            "+cmd",
            "-cmd",
            "@payload",
            " \t=hidden",
            "\r@hidden",
        ] {
            let escaped = super::csv_escape(value);
            assert!(
                escaped.starts_with('\'') || escaped.starts_with("\"'"),
                "value: {value:?}, escaped: {escaped:?}"
            );
        }
        assert_eq!(super::csv_escape("-123"), "-123");
        assert_eq!(super::csv_escape("-123.45"), "-123.45");

        let temp_dir = TempDir::new().expect("temp dir");
        let db = WorkspaceDatabase::create(&temp_dir.path().join("csv.sqlite"), false, None)
            .expect("create csv workspace");
        let project = db
            .create_project(
                ProjectCreateRequest {
                    name: "=HYPERLINK(\"https://example.invalid\")".into(),
                    description: None,
                    template_id: None,
                    budget_amount: Some(100),
                    budget_currency: Some("USD".into()),
                },
                "device-test",
            )
            .expect("create formula project");
        let category = db
            .create_budget_category(
                BudgetCategoryCreateRequest {
                    project_id: project.id.clone(),
                    name: "\t=FORMULA".into(),
                    amount_minor: 200,
                    notes: Some("@formula".into()),
                },
                "device-test",
            )
            .expect("create formula category");
        db.create_budget_expense_entry(
            BudgetExpenseEntryCreateRequest {
                project_id: project.id.clone(),
                category_id: category.id,
                donor_name: None,
                description: "Expense".into(),
                amount_minor: 300,
                spent_on: "2026-07-01".into(),
                notes: None,
            },
            "device-test",
        )
        .expect("create over-budget expense");
        let path = temp_dir.path().join("report.csv");
        db.export_project_report_csv(ExportProjectReportCsvRequest {
            project_id: project.id,
            output_path: path.display().to_string(),
        })
        .expect("export sanitized csv");
        let csv = fs::read_to_string(path).expect("read csv");
        assert!(csv.contains("'=HYPERLINK"));
        assert!(csv.contains("'=FORMULA"));
        assert!(csv.contains("'@formula"));
        assert!(csv.contains("budget_variance_minor,-200"));
        assert!(csv.contains(",-100,"));
    }

    #[test]
    fn caps_report_timeline_days_independently_of_history_age() {
        let temp_dir = TempDir::new().expect("temp dir");
        let db = WorkspaceDatabase::create(&temp_dir.path().join("report.sqlite"), false, None)
            .expect("create report workspace");
        let project = db
            .create_project(
                ProjectCreateRequest {
                    name: "Long history".into(),
                    description: None,
                    template_id: None,
                    budget_amount: None,
                    budget_currency: None,
                },
                "device-test",
            )
            .expect("create project");
        let task = db
            .create_task(
                TaskCreateRequest {
                    project_id: project.id.clone(),
                    parent_id: None,
                    title: "Old task".into(),
                    description: None,
                    status: Some("todo".into()),
                    priority: Some("medium".into()),
                    assignee_id: None,
                    start_date: None,
                    due_date: None,
                    estimated_minutes: None,
                },
                "device-test",
            )
            .expect("create task");
        db.writer
            .lock()
            .expect("writer")
            .execute(
                "UPDATE change_log SET timestamp = ?1 WHERE entity_type = 'tasks' AND entity_id = ?2",
                params![super::MIN_IMPORT_TIMESTAMP_MS, task.id],
            )
            .expect("age task history");

        let report = db
            .project_report_snapshot(&project.id)
            .expect("build bounded report");
        assert_eq!(
            report.burndown.len(),
            super::MAX_REPORT_TIMELINE_DAYS as usize
        );
        assert_eq!(
            report.burnup.len(),
            super::MAX_REPORT_TIMELINE_DAYS as usize
        );
    }

    #[test]
    fn recurrence_catch_up_cap_is_exact() {
        fn create_rule_with_age(days_ago: u64) -> Result<usize, crate::error::AppError> {
            let temp_dir = TempDir::new().expect("temp dir");
            let db =
                WorkspaceDatabase::create(&temp_dir.path().join("recurrence.sqlite"), false, None)
                    .expect("create recurrence workspace");
            let project = db
                .create_project(
                    ProjectCreateRequest {
                        name: "Recurrence cap".into(),
                        description: None,
                        template_id: None,
                        budget_amount: None,
                        budget_currency: None,
                    },
                    "device-test",
                )
                .expect("create project");
            let next_run_date = Local::now()
                .date_naive()
                .checked_sub_days(Days::new(days_ago))
                .expect("past recurrence date");
            db.create_recurring_task_rule(
                RecurringTaskRuleCreateRequest {
                    project_id: project.id.clone(),
                    title: "Daily".into(),
                    description: None,
                    status: Some("todo".into()),
                    priority: Some("medium".into()),
                    assignee_id: None,
                    estimated_minutes: None,
                    frequency: "daily".into(),
                    interval_count: Some(1),
                    next_run_date: super::format_iso_date(next_run_date),
                    start_date_offset_days: Some(0),
                    due_date_offset_days: None,
                },
                "device-test",
            )?;
            Ok(db.list_tasks(&project.id)?.len())
        }

        assert_eq!(
            create_rule_with_age(super::MAX_RECURRENCE_CATCH_UP_TASKS as u64 - 1)
                .expect("exact recurrence cap"),
            super::MAX_RECURRENCE_CATCH_UP_TASKS
        );
        let error = create_rule_with_age(super::MAX_RECURRENCE_CATCH_UP_TASKS as u64)
            .expect_err("reject one recurrence beyond cap");
        assert!(error.to_string().contains("catch-up guard"));
    }

    #[test]
    fn rejects_bundle_manifest_duplicate_and_noncanonical_paths() {
        let payload = b"{}";
        let duplicate = test_manifest(vec![
            ManifestFileEntry {
                path: "payload.json".into(),
                sha256: super::sha256_hex(payload),
                bytes: payload.len(),
            },
            ManifestFileEntry {
                path: "payload.json".into(),
                sha256: super::sha256_hex(payload),
                bytes: payload.len(),
            },
        ]);
        let duplicate_error =
            super::validate_bundle_manifest(&duplicate).expect_err("reject duplicate path");
        assert!(duplicate_error.to_string().contains("duplicate path"));

        let noncanonical = test_manifest(vec![ManifestFileEntry {
            path: "attachments/../payload.json".into(),
            sha256: super::sha256_hex(payload),
            bytes: payload.len(),
        }]);
        let path_error =
            super::validate_bundle_manifest(&noncanonical).expect_err("reject noncanonical path");
        assert!(path_error.to_string().contains("noncanonical path"));
    }

    #[test]
    fn rejects_bundle_manifest_count_and_expanded_size_limits() {
        let too_many = (0..=super::MAX_BUNDLE_FILE_ENTRIES)
            .map(|index| ManifestFileEntry {
                path: format!("attachments/{index:064x}"),
                sha256: format!("{index:064x}"),
                bytes: 0,
            })
            .collect();
        let count_error = super::validate_bundle_manifest(&test_manifest(too_many))
            .expect_err("reject too many manifest entries");
        assert!(count_error.to_string().contains("more than"));

        let oversized = test_manifest(vec![
            ManifestFileEntry {
                path: "payload.json".into(),
                sha256: super::sha256_hex(b"{}"),
                bytes: 2,
            },
            ManifestFileEntry {
                path: format!("attachments/{}", "a".repeat(64)),
                sha256: "a".repeat(64),
                bytes: super::MAX_BUNDLE_ENTRY_BYTES + 1,
            },
        ]);
        let size_error = super::validate_bundle_manifest(&oversized)
            .expect_err("reject oversized declared entry");
        assert!(size_error.to_string().contains("expanded bytes"));

        let mut total = vec![ManifestFileEntry {
            path: "payload.json".into(),
            sha256: super::sha256_hex(b"{}"),
            bytes: 2,
        }];
        for index in 0..9 {
            total.push(ManifestFileEntry {
                path: format!("attachments/{:064x}", index + 1),
                sha256: format!("{:064x}", index + 1),
                bytes: super::MAX_BUNDLE_ENTRY_BYTES,
            });
        }
        let total_error = super::validate_bundle_manifest(&test_manifest(total))
            .expect_err("reject excessive total expanded bytes");
        assert!(total_error.to_string().contains("declared size"));
    }

    #[test]
    fn rejects_bundle_declared_size_mismatch_and_duplicate_archive_paths() {
        let temp_dir = TempDir::new().expect("temp dir");
        let payload = b"{}";
        let manifest = test_manifest(vec![ManifestFileEntry {
            path: "payload.json".into(),
            sha256: super::sha256_hex(payload),
            bytes: payload.len() + 1,
        }]);
        let mismatch_path = temp_dir.path().join("size-mismatch.900proj");
        write_test_bundle(&mismatch_path, &manifest, &[("payload.json", payload)]);
        let mismatch = super::read_bundle_archive(mismatch_path.to_str().expect("path string"))
            .expect_err("reject declared size mismatch");
        assert!(mismatch.to_string().contains("declared size"));

        let valid_manifest = test_manifest(vec![ManifestFileEntry {
            path: "payload.json".into(),
            sha256: super::sha256_hex(payload),
            bytes: payload.len(),
        }]);
        let duplicate_path = temp_dir.path().join("duplicate-entry.900proj");
        write_test_bundle(
            &duplicate_path,
            &valid_manifest,
            &[("payload.json", payload), ("payload.jsox", payload)],
        );
        let mut duplicate_bytes = fs::read(&duplicate_path).expect("read duplicate fixture");
        for offset in 0..=duplicate_bytes.len() - b"payload.jsox".len() {
            if &duplicate_bytes[offset..offset + b"payload.jsox".len()] == b"payload.jsox" {
                duplicate_bytes[offset..offset + b"payload.jsox".len()]
                    .copy_from_slice(b"payload.json");
            }
        }
        fs::write(&duplicate_path, duplicate_bytes).expect("write duplicate fixture");
        let duplicate = super::read_bundle_archive(duplicate_path.to_str().expect("path string"))
            .expect_err("reject duplicate physical path");
        assert!(
            duplicate.to_string().contains("duplicate paths"),
            "unexpected duplicate-path error: {duplicate}"
        );
    }

    #[test]
    fn rejects_bundle_manifest_larger_than_the_streaming_limit() {
        let temp_dir = TempDir::new().expect("temp dir");
        let payload = b"{}";
        let mut manifest = test_manifest(vec![ManifestFileEntry {
            path: "payload.json".into(),
            sha256: super::sha256_hex(payload),
            bytes: payload.len(),
        }]);
        manifest.project_name = "x".repeat(super::MAX_BUNDLE_MANIFEST_BYTES + 1);
        let path = temp_dir.path().join("oversized-manifest.900proj");
        write_test_bundle(&path, &manifest, &[("payload.json", payload)]);

        let error = super::read_bundle_archive(path.to_str().expect("path string"))
            .expect_err("reject oversized manifest");
        assert!(error.to_string().contains("manifest.json"));
        assert!(error.to_string().contains("expanded bytes"));
    }

    #[test]
    fn rejects_over_count_and_oversized_central_directory_before_zip_parse() {
        let temp_dir = TempDir::new().expect("temp dir");
        let payload = b"{}";
        let manifest = test_manifest(vec![ManifestFileEntry {
            path: "payload.json".into(),
            sha256: super::sha256_hex(payload),
            bytes: payload.len(),
        }]);

        let over_count = temp_dir.path().join("over-count.900proj");
        write_test_bundle(&over_count, &manifest, &[("payload.json", payload)]);
        mutate_eocd(&over_count, |eocd| {
            let count = (super::MAX_BUNDLE_FILE_ENTRIES as u16 + 2).to_le_bytes();
            eocd[8..10].copy_from_slice(&count);
            eocd[10..12].copy_from_slice(&count);
        });
        let count_error = super::open_bundle_archive(&over_count)
            .expect_err("reject declared entry count before ZIP parse");
        assert!(count_error.to_string().contains("declares more than"));

        let oversized_directory = temp_dir.path().join("oversized-directory.900proj");
        write_test_bundle(
            &oversized_directory,
            &manifest,
            &[("payload.json", payload)],
        );
        mutate_eocd(&oversized_directory, |eocd| {
            let size = (super::MAX_BUNDLE_CENTRAL_DIRECTORY_BYTES as u32 + 1).to_le_bytes();
            eocd[12..16].copy_from_slice(&size);
        });
        let directory_error = super::open_bundle_archive(&oversized_directory)
            .expect_err("reject oversized central directory before ZIP parse");
        assert!(directory_error
            .to_string()
            .contains("central directory exceeds"));

        let oversized_offset = temp_dir.path().join("oversized-offset.900proj");
        write_test_bundle(&oversized_offset, &manifest, &[("payload.json", payload)]);
        mutate_eocd(&oversized_offset, |eocd| {
            let offset = (super::MAX_BUNDLE_CENTRAL_DIRECTORY_OFFSET as u32 + 1).to_le_bytes();
            eocd[16..20].copy_from_slice(&offset);
        });
        let offset_error = super::open_bundle_archive(&oversized_offset)
            .expect_err("reject oversized central directory offset before ZIP parse");
        assert!(offset_error
            .to_string()
            .contains("central directory offset exceeds"));
    }

    #[test]
    fn rejects_oversized_physical_archive_before_zip_parse() {
        let temp_dir = TempDir::new().expect("temp dir");
        let path = temp_dir.path().join("oversized-physical.900proj");
        let file = fs::File::create(&path).expect("create sparse archive");
        file.set_len(super::MAX_BUNDLE_ARCHIVE_BYTES + 1)
            .expect("extend sparse archive");

        let error = super::open_bundle_archive(&path)
            .expect_err("reject oversized physical container before ZIP parse");
        assert!(error.to_string().contains("physical bytes"));
    }

    #[test]
    fn rejects_highly_compressed_entry_above_the_expanded_cap() {
        let temp_dir = TempDir::new().expect("temp dir");
        let path = temp_dir.path().join("compressed-expansion.900proj");
        let manifest = test_manifest(vec![ManifestFileEntry {
            path: "payload.json".into(),
            sha256: "0".repeat(64),
            bytes: super::MAX_BUNDLE_ENTRY_BYTES,
        }]);
        let file = fs::File::create(&path).expect("create compressed fixture");
        let mut archive = zip::ZipWriter::new(file);
        let options = zip::write::SimpleFileOptions::default()
            .compression_method(zip::CompressionMethod::Deflated);
        archive
            .start_file("manifest.json", options)
            .expect("start manifest");
        archive
            .write_all(&serde_json::to_vec(&manifest).expect("manifest json"))
            .expect("write manifest");
        archive
            .start_file("payload.json", options)
            .expect("start oversized payload");
        let zero_chunk = [0_u8; 64 * 1024];
        for _ in 0..(super::MAX_BUNDLE_ENTRY_BYTES / zero_chunk.len()) {
            archive
                .write_all(&zero_chunk)
                .expect("write compressed zeros");
        }
        archive.write_all(&[0]).expect("cross expanded cap");
        archive.finish().expect("finish compressed fixture");

        let error = super::read_bundle_archive(path.to_str().expect("path string"))
            .expect_err("reject actual expanded entry above cap");
        assert!(error.to_string().contains("payload.json"));
        assert!(error.to_string().contains("expanded bytes"));
    }

    fn seed_attachment_conflict_fixture() -> (
        TempDir,
        WorkspaceDatabase,
        WorkspaceDatabase,
        String,
        String,
        String,
        String,
    ) {
        let temp_dir = TempDir::new().expect("temp dir");
        let source_workspace = temp_dir.path().join("source.sqlite");
        let target_workspace = temp_dir.path().join("target.sqlite");
        let source = WorkspaceDatabase::create(&source_workspace, false, None).expect("source db");
        let target = WorkspaceDatabase::create(&target_workspace, false, None).expect("target db");

        let project = source
            .create_project(
                ProjectCreateRequest {
                    name: "Attachment merge".into(),
                    description: Some("Hybrid resolution fixture".into()),
                    template_id: None,
                    budget_amount: None,
                    budget_currency: None,
                },
                "device-a",
            )
            .expect("create project");
        let local_task = source
            .create_task(
                TaskCreateRequest {
                    project_id: project.id.clone(),
                    parent_id: None,
                    title: "Local task".into(),
                    description: None,
                    status: Some("todo".into()),
                    priority: Some("medium".into()),
                    assignee_id: None,
                    start_date: None,
                    due_date: None,
                    estimated_minutes: None,
                },
                "device-a",
            )
            .expect("create local task");
        let incoming_task = source
            .create_task(
                TaskCreateRequest {
                    project_id: project.id.clone(),
                    parent_id: None,
                    title: "Incoming task".into(),
                    description: None,
                    status: Some("todo".into()),
                    priority: Some("medium".into()),
                    assignee_id: None,
                    start_date: None,
                    due_date: None,
                    estimated_minutes: None,
                },
                "device-a",
            )
            .expect("create incoming task");

        let source_file = temp_dir.path().join("base-attachment.txt");
        fs::write(&source_file, "base attachment").expect("write base attachment");
        let attachment = source
            .create_attachment(
                AttachmentCreateRequest {
                    project_id: project.id.clone(),
                    task_id: Some(local_task.id.clone()),
                    source_path: source_file.display().to_string(),
                    file_name: Some("base-attachment.txt".into()),
                },
                "device-a",
            )
            .expect("create base attachment");

        let initial_bundle = temp_dir.path().join("initial-attachments.900proj");
        source
            .export_project_bundle(ExportProjectBundleRequest {
                project_id: project.id.clone(),
                output_path: initial_bundle.display().to_string(),
            })
            .expect("export initial attachment bundle");
        target
            .import_project_bundle(
                ImportProjectBundleRequest {
                    input_path: initial_bundle.display().to_string(),
                    resolutions: Vec::new(),
                },
                "device-target",
            )
            .expect("seed target workspace");

        (
            temp_dir,
            source,
            target,
            project.id,
            local_task.id,
            incoming_task.id,
            attachment.id,
        )
    }

    fn mutate_attachment_for_conflict(
        db: &WorkspaceDatabase,
        attachment_id: &str,
        file_name: &str,
        task_id: Option<&str>,
        bytes: &[u8],
        device_id: &str,
    ) {
        let mut connection = db.writer.lock().expect("lock writer");
        let transaction = connection.transaction().expect("start attachment mutation");
        let existing = super::fetch_attachment_record(&transaction, attachment_id)
            .expect("fetch attachment for mutation");
        let version = existing.version + 1;
        let now = super::now_ms();
        let sha256 = super::sha256_hex(bytes);
        let updated = AttachmentRecord {
            task_id: task_id.map(str::to_owned),
            file_name: file_name.into(),
            media_type: Some("text/plain".into()),
            byte_size: bytes.len() as i64,
            sha256: sha256.clone(),
            device_id: device_id.into(),
            version,
            updated_by: None,
            updated_at: now,
            ..existing
        };
        super::upsert_attachment_record(&transaction, &updated).expect("upsert mutated attachment");
        super::append_change_log(
            &transaction,
            "attachments",
            attachment_id,
            "update",
            Some(&serde_json::json!({
                "project_id": updated.project_id,
                "task_id": updated.task_id,
                "file_name": updated.file_name,
                "media_type": updated.media_type,
                "byte_size": updated.byte_size,
                "sha256": updated.sha256
            })),
            device_id,
            version,
        )
        .expect("append attachment change log");
        super::write_attachment_blob(&db.path, &sha256, bytes)
            .expect("write mutated attachment blob");
        transaction.commit().expect("commit attachment mutation");
    }

    #[test]
    fn creates_hierarchy_search_and_supporting_entities() {
        let temp_dir = TempDir::new().expect("temp dir");
        let workspace_path = temp_dir.path().join("workspace.sqlite");
        let db = WorkspaceDatabase::create(&workspace_path, false, None).expect("create db");

        let project = db
            .create_project(
                ProjectCreateRequest {
                    name: "Launch".into(),
                    description: Some("Community rollout".into()),
                    template_id: None,
                    budget_amount: None,
                    budget_currency: None,
                },
                "device-test",
            )
            .expect("create project");
        let member = db
            .create_team_member(
                TeamMemberCreateRequest {
                    name: "Amina".into(),
                    email: None,
                    role: Some("manager".into()),
                    avatar_color: Some("#2aa7b5".into()),
                },
                "device-test",
            )
            .expect("create member");
        db.create_label(
            LabelCreateRequest {
                name: "Field".into(),
                color: "#2aa7b5".into(),
                project_id: Some(project.id.clone()),
            },
            "device-test",
        )
        .expect("create label");
        db.create_milestone(
            MilestoneCreateRequest {
                project_id: project.id.clone(),
                title: "Kickoff".into(),
                due_date: None,
                status: None,
            },
            "device-test",
        )
        .expect("create milestone");

        let parent = db
            .create_task(
                TaskCreateRequest {
                    project_id: project.id.clone(),
                    parent_id: None,
                    title: "Parent task".into(),
                    description: Some("Own the launch".into()),
                    status: None,
                    priority: None,
                    assignee_id: Some(member.id.clone()),
                    start_date: None,
                    due_date: None,
                    estimated_minutes: Some(60),
                },
                "device-test",
            )
            .expect("create parent task");
        let child = db
            .create_task(
                TaskCreateRequest {
                    project_id: project.id.clone(),
                    parent_id: Some(parent.id.clone()),
                    title: "Child task".into(),
                    description: None,
                    status: Some("todo".into()),
                    priority: Some("high".into()),
                    assignee_id: Some(member.id.clone()),
                    start_date: None,
                    due_date: None,
                    estimated_minutes: Some(30),
                },
                "device-test",
            )
            .expect("create child task");

        db.update_project(
            ProjectUpdateRequest {
                id: project.id.clone(),
                name: "Launch updated".into(),
                description: Some("Updated".into()),
                status: "active".into(),
                budget_amount: Some(150_000),
                budget_currency: Some("KES".into()),
            },
            "device-test",
        )
        .expect("update project");
        db.update_task(
            TaskUpdateRequest {
                id: child.id.clone(),
                project_id: project.id.clone(),
                parent_id: Some(parent.id.clone()),
                title: "Child task updated".into(),
                description: Some("With more detail".into()),
                status: "in_progress".into(),
                priority: "high".into(),
                position: child.position,
                assignee_id: Some(member.id),
                start_date: None,
                due_date: None,
                estimated_minutes: Some(45),
            },
            "device-test",
        )
        .expect("update task");

        let tree = db.task_tree(&project.id).expect("task tree");
        assert_eq!(tree.len(), 2);
        assert_eq!(tree[0].depth, 0);
        assert_eq!(tree[1].depth, 1);

        let dependency = db
            .create_task_dependency(
                TaskDependencyCreateRequest {
                    predecessor_id: parent.id.clone(),
                    successor_id: child.id.clone(),
                    dependency_type: Some("finish_to_start".into()),
                    lag_minutes: Some(0),
                },
                "device-test",
            )
            .expect("create dependency");
        assert_eq!(dependency.predecessor_id, parent.id);

        let dependencies = db
            .list_task_dependencies(&project.id)
            .expect("list dependencies");
        assert_eq!(dependencies.len(), 1);

        db.delete_task_dependency(&dependency.id, "device-test")
            .expect("delete dependency");
        assert!(db
            .list_task_dependencies(&project.id)
            .expect("list dependencies after delete")
            .is_empty());

        let search = db
            .search_tasks(TaskSearchRequest {
                query: "updated".into(),
                project_id: Some(project.id),
            })
            .expect("search tasks");
        assert_eq!(search.len(), 1);
        assert_eq!(search[0].title, "Child task updated");
    }

    #[test]
    fn rejects_task_parent_cycles() {
        let temp_dir = TempDir::new().expect("temp dir");
        let workspace_path = temp_dir.path().join("workspace.sqlite");
        let db = WorkspaceDatabase::create(&workspace_path, false, None).expect("create db");
        let project = db
            .create_project(
                ProjectCreateRequest {
                    name: "Hierarchy".into(),
                    description: None,
                    template_id: None,
                    budget_amount: None,
                    budget_currency: None,
                },
                "device-test",
            )
            .expect("create project");
        let parent = db
            .create_task(
                TaskCreateRequest {
                    project_id: project.id.clone(),
                    parent_id: None,
                    title: "Parent".into(),
                    description: None,
                    status: None,
                    priority: None,
                    assignee_id: None,
                    start_date: None,
                    due_date: None,
                    estimated_minutes: None,
                },
                "device-test",
            )
            .expect("create parent");
        let child = db
            .create_task(
                TaskCreateRequest {
                    project_id: project.id.clone(),
                    parent_id: Some(parent.id.clone()),
                    title: "Child".into(),
                    description: None,
                    status: None,
                    priority: None,
                    assignee_id: None,
                    start_date: None,
                    due_date: None,
                    estimated_minutes: None,
                },
                "device-test",
            )
            .expect("create child");

        let error = db
            .update_task(
                TaskUpdateRequest {
                    id: parent.id.clone(),
                    project_id: project.id.clone(),
                    parent_id: Some(child.id),
                    title: parent.title,
                    description: parent.description,
                    status: parent.status,
                    priority: parent.priority,
                    position: parent.position,
                    assignee_id: parent.assignee_id,
                    start_date: parent.start_date,
                    due_date: parent.due_date,
                    estimated_minutes: parent.estimated_minutes,
                },
                "device-test",
            )
            .expect_err("cycle should be rejected");

        assert!(error.to_string().contains("hierarchy cycle"));
        let tree = db.task_tree(&project.id).expect("task tree remains valid");
        assert_eq!(tree.len(), 2);
    }

    #[test]
    fn rejects_dependency_cycles() {
        let temp_dir = TempDir::new().expect("temp dir");
        let workspace_path = temp_dir.path().join("workspace.sqlite");
        let db = WorkspaceDatabase::create(&workspace_path, false, None).expect("create db");
        let project = db
            .create_project(
                ProjectCreateRequest {
                    name: "Dependencies".into(),
                    description: None,
                    template_id: None,
                    budget_amount: None,
                    budget_currency: None,
                },
                "device-test",
            )
            .expect("create project");
        let first = db
            .create_task(
                TaskCreateRequest {
                    project_id: project.id.clone(),
                    parent_id: None,
                    title: "First".into(),
                    description: None,
                    status: None,
                    priority: None,
                    assignee_id: None,
                    start_date: None,
                    due_date: None,
                    estimated_minutes: None,
                },
                "device-test",
            )
            .expect("create first");
        let second = db
            .create_task(
                TaskCreateRequest {
                    project_id: project.id.clone(),
                    parent_id: None,
                    title: "Second".into(),
                    description: None,
                    status: None,
                    priority: None,
                    assignee_id: None,
                    start_date: None,
                    due_date: None,
                    estimated_minutes: None,
                },
                "device-test",
            )
            .expect("create second");
        let third = db
            .create_task(
                TaskCreateRequest {
                    project_id: project.id.clone(),
                    parent_id: None,
                    title: "Third".into(),
                    description: None,
                    status: None,
                    priority: None,
                    assignee_id: None,
                    start_date: None,
                    due_date: None,
                    estimated_minutes: None,
                },
                "device-test",
            )
            .expect("create third");

        db.create_task_dependency(
            TaskDependencyCreateRequest {
                predecessor_id: first.id.clone(),
                successor_id: second.id.clone(),
                dependency_type: None,
                lag_minutes: None,
            },
            "device-test",
        )
        .expect("create first dependency");
        db.create_task_dependency(
            TaskDependencyCreateRequest {
                predecessor_id: second.id.clone(),
                successor_id: third.id.clone(),
                dependency_type: None,
                lag_minutes: None,
            },
            "device-test",
        )
        .expect("create second dependency");

        let error = db
            .create_task_dependency(
                TaskDependencyCreateRequest {
                    predecessor_id: third.id,
                    successor_id: first.id,
                    dependency_type: None,
                    lag_minutes: None,
                },
                "device-test",
            )
            .expect_err("cycle should be rejected");

        assert!(error.to_string().contains("cycle"));
    }

    #[test]
    fn validates_imported_dependency_graphs_before_commit() {
        let temp_dir = TempDir::new().expect("temp dir");
        let workspace_path = temp_dir.path().join("workspace.sqlite");
        let db = WorkspaceDatabase::create(&workspace_path, false, None).expect("create db");
        let project = db
            .create_project(
                ProjectCreateRequest {
                    name: "Raw dependency graph".into(),
                    description: None,
                    template_id: None,
                    budget_amount: None,
                    budget_currency: None,
                },
                "device-test",
            )
            .expect("create project");
        let first = db
            .create_task(
                TaskCreateRequest {
                    project_id: project.id.clone(),
                    parent_id: None,
                    title: "First".into(),
                    description: None,
                    status: None,
                    priority: None,
                    assignee_id: None,
                    start_date: None,
                    due_date: None,
                    estimated_minutes: None,
                },
                "device-test",
            )
            .expect("create first");
        let second = db
            .create_task(
                TaskCreateRequest {
                    project_id: project.id.clone(),
                    parent_id: None,
                    title: "Second".into(),
                    description: None,
                    status: None,
                    priority: None,
                    assignee_id: None,
                    start_date: None,
                    due_date: None,
                    estimated_minutes: None,
                },
                "device-test",
            )
            .expect("create second");

        let connection = db.writer.lock().expect("database lock");
        connection
            .execute(
                "INSERT INTO task_dependencies (
                    id, predecessor_id, successor_id, dependency_type, lag_minutes, device_id,
                    version, deleted_at, created_by, updated_by
                 ) VALUES (?1, ?2, ?3, 'finish_to_start', 0, 'device-test', 1, NULL, NULL, NULL)",
                params!["dep-a", first.id.as_str(), second.id.as_str()],
            )
            .expect("insert first raw dependency");
        connection
            .execute(
                "INSERT INTO task_dependencies (
                    id, predecessor_id, successor_id, dependency_type, lag_minutes, device_id,
                    version, deleted_at, created_by, updated_by
                 ) VALUES (?1, ?2, ?3, 'finish_to_start', 0, 'device-test', 1, NULL, NULL, NULL)",
                params!["dep-b", second.id.as_str(), first.id.as_str()],
            )
            .expect("insert second raw dependency");

        let error = super::validate_task_dependency_graph(&connection, &project.id)
            .expect_err("raw cycle should be rejected");
        assert!(error.to_string().contains("cycle"));
    }

    #[test]
    fn deleted_attachment_task_does_not_leave_orphan_blob() {
        let temp_dir = TempDir::new().expect("temp dir");
        let workspace_path = temp_dir.path().join("workspace.sqlite");
        let db = WorkspaceDatabase::create(&workspace_path, false, None).expect("create db");
        let project = db
            .create_project(
                ProjectCreateRequest {
                    name: "Attachments".into(),
                    description: None,
                    template_id: None,
                    budget_amount: None,
                    budget_currency: None,
                },
                "device-test",
            )
            .expect("create project");
        let task = db
            .create_task(
                TaskCreateRequest {
                    project_id: project.id.clone(),
                    parent_id: None,
                    title: "Deleted target".into(),
                    description: None,
                    status: None,
                    priority: None,
                    assignee_id: None,
                    start_date: None,
                    due_date: None,
                    estimated_minutes: None,
                },
                "device-test",
            )
            .expect("create task");
        db.delete_task(&task.id, "device-test")
            .expect("delete task");

        let attachment_bytes = b"attachment-for-deleted-task";
        let source_file = temp_dir.path().join("deleted-task-attachment.txt");
        fs::write(&source_file, attachment_bytes).expect("write attachment source");
        let sha = super::sha256_hex(attachment_bytes);
        let blob_path =
            super::attachment_blob_path(&super::attachment_storage_root(&workspace_path), &sha);

        let error = db
            .create_attachment(
                AttachmentCreateRequest {
                    project_id: project.id,
                    task_id: Some(task.id),
                    source_path: source_file.display().to_string(),
                    file_name: Some("deleted-task-attachment.txt".into()),
                },
                "device-test",
            )
            .expect_err("deleted task attachment should be rejected");

        assert!(error.to_string().contains("task does not exist"));
        assert!(fs::metadata(blob_path).is_err());
    }

    #[test]
    fn previews_local_text_attachment_from_workspace_storage() {
        let temp_dir = TempDir::new().expect("temp dir");
        let workspace_path = temp_dir.path().join("workspace.sqlite");
        let db = WorkspaceDatabase::create(&workspace_path, false, None).expect("create db");
        let project = db
            .create_project(
                ProjectCreateRequest {
                    name: "Attachments".into(),
                    description: None,
                    template_id: None,
                    budget_amount: None,
                    budget_currency: None,
                },
                "device-test",
            )
            .expect("create project");

        let source_file = temp_dir.path().join("briefing.md");
        fs::write(
            &source_file,
            "# Briefing\n- offline first\n- review conflicts\n",
        )
        .expect("write attachment source");
        let attachment = db
            .create_attachment(
                AttachmentCreateRequest {
                    project_id: project.id,
                    task_id: None,
                    source_path: source_file.display().to_string(),
                    file_name: Some("briefing.md".into()),
                },
                "device-test",
            )
            .expect("create attachment");

        let preview = db
            .preview_attachment(&attachment.id)
            .expect("preview text attachment");
        assert_eq!(preview.kind, "text");
        assert_eq!(preview.reason, None);
        assert_eq!(preview.byte_size, attachment.byte_size);
        assert!(preview.data_url.is_none());
        assert_eq!(preview.display_name, "briefing.md");
        assert!(preview
            .text_content
            .as_deref()
            .is_some_and(|value| value.contains("offline first")));
    }

    #[test]
    fn previews_local_text_attachment_from_allowlisted_media_type_without_display_extension() {
        let temp_dir = TempDir::new().expect("temp dir");
        let workspace_path = temp_dir.path().join("workspace.sqlite");
        let db = WorkspaceDatabase::create(&workspace_path, false, None).expect("create db");
        let project = db
            .create_project(
                ProjectCreateRequest {
                    name: "Attachments".into(),
                    description: None,
                    template_id: None,
                    budget_amount: None,
                    budget_currency: None,
                },
                "device-test",
            )
            .expect("create project");

        let source_file = temp_dir.path().join("settings.toml");
        fs::write(&source_file, "mode = \"offline\"\n").expect("write attachment source");
        let attachment = db
            .create_attachment(
                AttachmentCreateRequest {
                    project_id: project.id,
                    task_id: None,
                    source_path: source_file.display().to_string(),
                    file_name: Some("settings".into()),
                },
                "device-test",
            )
            .expect("create attachment");

        let preview = db
            .preview_attachment(&attachment.id)
            .expect("preview text attachment");
        assert_eq!(preview.kind, "text");
        assert_eq!(preview.reason, None);
        assert!(preview
            .text_content
            .as_deref()
            .is_some_and(|value| value.contains("offline")));
    }

    #[test]
    fn classifies_clear_unsupported_preview_reasons() {
        let office = super::build_attachment_preview("handoff.docx", None, 24, b"office");
        assert_eq!(office.kind, "unsupported");
        assert_eq!(office.reason.as_deref(), Some("office_document"));

        let archive = super::build_attachment_preview("backup.zip", None, 24, b"archive");
        assert_eq!(archive.kind, "unsupported");
        assert_eq!(archive.reason.as_deref(), Some("archive_file"));

        let media = super::build_attachment_preview("walkthrough.mp4", None, 24, b"media");
        assert_eq!(media.kind, "unsupported");
        assert_eq!(media.reason.as_deref(), Some("media_file"));

        let source = super::build_attachment_preview("component.tsx", None, 24, b"export {};");
        assert_eq!(source.kind, "text");
        assert_eq!(source.reason, None);
    }

    #[test]
    fn canonicalizes_pdf_preview_media_type_and_rejects_mismatches() {
        let pdf = super::build_attachment_preview("report.pdf", None, 8, b"%PDF-1.7");
        assert_eq!(pdf.kind, "pdf");
        assert_eq!(pdf.media_type.as_deref(), Some("application/pdf"));
        assert!(pdf
            .data_url
            .as_deref()
            .is_some_and(|value| value.starts_with("data:application/pdf;base64,")));

        let mismatch =
            super::build_attachment_preview("report.pdf", Some("text/html"), 8, b"<script>");
        assert_eq!(mismatch.kind, "unsupported");
        assert_eq!(mismatch.reason.as_deref(), Some("media_type_mismatch"));
        assert!(mismatch.data_url.is_none());
    }

    #[test]
    fn rejects_active_image_media_types_from_inline_preview() {
        let svg = super::build_attachment_preview(
            "diagram.svg",
            Some("image/svg+xml"),
            32,
            b"<svg><script>alert(1)</script></svg>",
        );
        assert_eq!(svg.kind, "unsupported");
        assert_eq!(svg.reason.as_deref(), Some("active_content"));
        assert!(svg.data_url.is_none());
    }

    #[test]
    fn classifies_plain_typescript_as_text_without_media_type() {
        let preview = super::build_attachment_preview("component.ts", None, 24, b"export {};");
        assert_eq!(preview.kind, "text");
        assert_eq!(preview.reason, None);
    }

    #[test]
    fn previews_local_typescript_attachment_from_inferred_media_type() {
        let temp_dir = TempDir::new().expect("temp dir");
        let workspace_path = temp_dir.path().join("workspace.sqlite");
        let db = WorkspaceDatabase::create(&workspace_path, false, None).expect("create db");
        let project = db
            .create_project(
                ProjectCreateRequest {
                    name: "Attachments".into(),
                    description: None,
                    template_id: None,
                    budget_amount: None,
                    budget_currency: None,
                },
                "device-test",
            )
            .expect("create project");

        let source_file = temp_dir.path().join("merge-plan.ts");
        fs::write(&source_file, "export const mode = 'offline';\n")
            .expect("write attachment source");
        let attachment = db
            .create_attachment(
                AttachmentCreateRequest {
                    project_id: project.id,
                    task_id: None,
                    source_path: source_file.display().to_string(),
                    file_name: Some("merge-plan.ts".into()),
                },
                "device-test",
            )
            .expect("create attachment");

        assert_eq!(
            attachment.media_type.as_deref(),
            Some("application/typescript")
        );

        let preview = db
            .preview_attachment(&attachment.id)
            .expect("preview text attachment");
        assert_eq!(preview.kind, "text");
        assert_eq!(preview.reason, None);
        assert_eq!(preview.display_name, "merge-plan.ts");
        assert!(preview
            .text_content
            .as_deref()
            .is_some_and(|value| value.contains("offline")));
    }

    #[test]
    fn previews_bundle_text_attachment_from_allowlisted_media_type_without_display_extension() {
        let temp_dir = TempDir::new().expect("temp dir");
        let bundle_path = temp_dir.path().join("preview.900proj");
        let bytes = br#"{"mode":"offline"}"#;
        let sha256 = super::sha256_hex(bytes);
        let archive_path = super::attachment_archive_path(&sha256);
        let manifest = ExportManifest {
            format_version: 1,
            schema_version: super::LATEST_SCHEMA_VERSION as u32,
            project_id: "project-1".into(),
            project_name: "Preview".into(),
            exported_at: 0,
            files: vec![
                ManifestFileEntry {
                    path: "payload.json".into(),
                    sha256: super::sha256_hex(b"{}"),
                    bytes: 2,
                },
                ManifestFileEntry {
                    path: archive_path.clone(),
                    sha256: sha256.clone(),
                    bytes: bytes.len(),
                },
            ],
        };
        let manifest_bytes = serde_json::to_vec_pretty(&manifest).expect("manifest json");
        let mut bundle_files = BTreeMap::new();
        bundle_files.insert("payload.json".into(), b"{}".to_vec());
        bundle_files.insert(archive_path, bytes.to_vec());
        super::write_bundle_archive(&bundle_path, &manifest_bytes, &bundle_files)
            .expect("write preview bundle");

        let preview = super::build_bundle_attachment_preview(
            &bundle_path,
            &crate::models::AttachmentConflictPreview {
                file_name: "settings".into(),
                media_type: Some("application/json".into()),
                byte_size: bytes.len() as i64,
                sha256,
            },
        )
        .expect("build bundle preview");

        assert_eq!(preview.kind, "text");
        assert_eq!(preview.reason, None);
        assert!(preview
            .text_content
            .as_deref()
            .is_some_and(|value| value.contains("offline")));
    }

    #[test]
    fn classifies_bundle_preview_reasons_without_materializing_unsupported_files() {
        let preview = super::build_bundle_attachment_preview(
            std::path::Path::new("/path/that/does/not/exist"),
            &crate::models::AttachmentConflictPreview {
                file_name: "handoff.docx".into(),
                media_type: Some(
                    "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                        .into(),
                ),
                byte_size: 42,
                sha256: "a".repeat(64),
            },
        )
        .expect("classify unsupported preview without bundle reads");

        assert_eq!(preview.kind, "unsupported");
        assert_eq!(preview.reason.as_deref(), Some("office_document"));
    }

    #[test]
    fn reassigns_deleted_task_attachment_to_project_level_and_logs_update() {
        let temp_dir = TempDir::new().expect("temp dir");
        let workspace_path = temp_dir.path().join("workspace.sqlite");
        let db = WorkspaceDatabase::create(&workspace_path, false, None).expect("create db");
        let project = db
            .create_project(
                ProjectCreateRequest {
                    name: "Attachments".into(),
                    description: None,
                    template_id: None,
                    budget_amount: None,
                    budget_currency: None,
                },
                "device-test",
            )
            .expect("create project");
        let task = db
            .create_task(
                TaskCreateRequest {
                    project_id: project.id.clone(),
                    parent_id: None,
                    title: "Field packet".into(),
                    description: None,
                    status: None,
                    priority: None,
                    assignee_id: None,
                    start_date: None,
                    due_date: None,
                    estimated_minutes: None,
                },
                "device-test",
            )
            .expect("create task");

        let source_file = temp_dir.path().join("field-packet.txt");
        fs::write(&source_file, "field-packet").expect("write attachment source");

        let attachment = db
            .create_attachment(
                AttachmentCreateRequest {
                    project_id: project.id.clone(),
                    task_id: Some(task.id.clone()),
                    source_path: source_file.display().to_string(),
                    file_name: Some("field-packet.txt".into()),
                },
                "device-test",
            )
            .expect("create task attachment");

        db.delete_task(&task.id, "device-test")
            .expect("delete linked task");

        let stale_attachment = db
            .fetch_attachment(&attachment.id)
            .expect("fetch stale attachment");
        assert_eq!(stale_attachment.task_id.as_deref(), Some(task.id.as_str()));
        assert_eq!(stale_attachment.task_title, None);

        let updated = db
            .update_attachment(
                AttachmentUpdateRequest {
                    id: attachment.id.clone(),
                    project_id: project.id.clone(),
                    task_id: None,
                },
                "device-reviewer",
            )
            .expect("reassign attachment to project level");
        assert_eq!(updated.task_id, None);
        assert_eq!(updated.task_title, None);

        let connection = db.open_read_connection().expect("open read connection");
        let (operation, version, field_changes): (String, i64, String) = connection
            .query_row(
                "SELECT operation, version, field_changes
                 FROM change_log
                 WHERE entity_type = 'attachments' AND entity_id = ?1
                 ORDER BY version DESC
                 LIMIT 1",
                [attachment.id.as_str()],
                |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
            )
            .expect("fetch attachment change log");
        assert_eq!(operation, "update");
        assert_eq!(version, 2);
        let payload: serde_json::Value =
            serde_json::from_str(&field_changes).expect("parse change payload");
        assert_eq!(
            payload.get("project_id").and_then(|value| value.as_str()),
            Some(project.id.as_str())
        );
        assert_eq!(payload.get("task_id"), Some(&serde_json::Value::Null));
        assert_eq!(
            payload.get("sha256").and_then(|value| value.as_str()),
            Some(attachment.sha256.as_str())
        );
    }

    #[test]
    fn rejects_attachment_reassignment_to_task_in_another_project() {
        let temp_dir = TempDir::new().expect("temp dir");
        let workspace_path = temp_dir.path().join("workspace.sqlite");
        let db = WorkspaceDatabase::create(&workspace_path, false, None).expect("create db");
        let first_project = db
            .create_project(
                ProjectCreateRequest {
                    name: "Alpha".into(),
                    description: None,
                    template_id: None,
                    budget_amount: None,
                    budget_currency: None,
                },
                "device-test",
            )
            .expect("create first project");
        let second_project = db
            .create_project(
                ProjectCreateRequest {
                    name: "Beta".into(),
                    description: None,
                    template_id: None,
                    budget_amount: None,
                    budget_currency: None,
                },
                "device-test",
            )
            .expect("create second project");
        let foreign_task = db
            .create_task(
                TaskCreateRequest {
                    project_id: second_project.id.clone(),
                    parent_id: None,
                    title: "Foreign task".into(),
                    description: None,
                    status: None,
                    priority: None,
                    assignee_id: None,
                    start_date: None,
                    due_date: None,
                    estimated_minutes: None,
                },
                "device-test",
            )
            .expect("create foreign task");

        let source_file = temp_dir.path().join("cross-project.txt");
        fs::write(&source_file, "cross-project").expect("write attachment source");
        let attachment = db
            .create_attachment(
                AttachmentCreateRequest {
                    project_id: first_project.id.clone(),
                    task_id: None,
                    source_path: source_file.display().to_string(),
                    file_name: Some("cross-project.txt".into()),
                },
                "device-test",
            )
            .expect("create attachment");

        let error = db
            .update_attachment(
                AttachmentUpdateRequest {
                    id: attachment.id,
                    project_id: first_project.id,
                    task_id: Some(foreign_task.id),
                },
                "device-reviewer",
            )
            .expect_err("cross-project reassignment should be rejected");

        assert!(error
            .to_string()
            .contains("task must belong to the selected project"));
    }

    #[test]
    fn fetch_attachment_omits_deleted_task_titles() {
        let temp_dir = TempDir::new().expect("temp dir");
        let workspace_path = temp_dir.path().join("workspace.sqlite");
        let db = WorkspaceDatabase::create(&workspace_path, false, None).expect("create db");
        let project = db
            .create_project(
                ProjectCreateRequest {
                    name: "Attachments".into(),
                    description: None,
                    template_id: None,
                    budget_amount: None,
                    budget_currency: None,
                },
                "device-test",
            )
            .expect("create project");
        let task = db
            .create_task(
                TaskCreateRequest {
                    project_id: project.id.clone(),
                    parent_id: None,
                    title: "Archived packet".into(),
                    description: None,
                    status: None,
                    priority: None,
                    assignee_id: None,
                    start_date: None,
                    due_date: None,
                    estimated_minutes: None,
                },
                "device-test",
            )
            .expect("create task");

        let source_file = temp_dir.path().join("archived-packet.txt");
        fs::write(&source_file, "archived-packet").expect("write attachment source");
        let attachment = db
            .create_attachment(
                AttachmentCreateRequest {
                    project_id: project.id,
                    task_id: Some(task.id.clone()),
                    source_path: source_file.display().to_string(),
                    file_name: Some("archived-packet.txt".into()),
                },
                "device-test",
            )
            .expect("create attachment");

        db.delete_task(&task.id, "device-test")
            .expect("delete task");

        let fetched = db
            .fetch_attachment(&attachment.id)
            .expect("fetch deleted-task attachment");
        assert_eq!(fetched.task_id.as_deref(), Some(task.id.as_str()));
        assert_eq!(fetched.task_title, None);
    }

    #[test]
    fn attachment_conflict_preview_carries_incoming_blob_metadata() {
        let connection = Connection::open_in_memory().expect("open connection");
        let sha256 = "a".repeat(64);
        let preview = super::preview_attachment_record(
            &connection,
            &AttachmentRecord {
                id: "attachment-1".into(),
                project_id: "project-1".into(),
                task_id: Some("task-1".into()),
                file_name: "handoff.pdf".into(),
                media_type: Some("application/pdf".into()),
                byte_size: 2048,
                sha256: sha256.clone(),
                device_id: "device-a".into(),
                version: 4,
                deleted_at: None,
                created_by: Some("device-a".into()),
                updated_by: Some("device-b".into()),
                created_at: 1,
                updated_at: 2,
            },
        )
        .expect("build attachment preview");

        let incoming = preview
            .incoming_attachment
            .expect("attachment preview metadata");
        assert_eq!(preview.display_name.as_deref(), Some("handoff.pdf"));
        assert_eq!(preview.project_id.as_deref(), Some("project-1"));
        assert_eq!(preview.related_task_id.as_deref(), Some("task-1"));
        assert_eq!(incoming.file_name, "handoff.pdf");
        assert_eq!(incoming.media_type.as_deref(), Some("application/pdf"));
        assert_eq!(incoming.byte_size, 2048);
        assert_eq!(incoming.sha256, sha256);
    }

    #[test]
    fn deleted_attachment_conflict_preview_omits_incoming_blob_metadata() {
        let connection = Connection::open_in_memory().expect("open connection");
        let preview = super::preview_attachment_record(
            &connection,
            &AttachmentRecord {
                id: "attachment-1".into(),
                project_id: "project-1".into(),
                task_id: Some("task-1".into()),
                file_name: "handoff.pdf".into(),
                media_type: Some("application/pdf".into()),
                byte_size: 2048,
                sha256: "a".repeat(64),
                device_id: "device-a".into(),
                version: 4,
                deleted_at: Some(42),
                created_by: Some("device-a".into()),
                updated_by: Some("device-b".into()),
                created_at: 1,
                updated_at: 2,
            },
        )
        .expect("build attachment preview");

        assert!(preview.incoming_attachment.is_none());
    }

    #[test]
    fn rejects_invalid_incoming_attachment_checksum_before_materializing_preview() {
        let temp_dir = TempDir::new().expect("temp dir");
        let bundle_path = temp_dir.path().join("malicious.900proj");
        let error = super::materialize_bundle_attachment(
            &bundle_path,
            &crate::models::AttachmentConflictPreview {
                file_name: "payload.txt".into(),
                media_type: Some("text/plain".into()),
                byte_size: 4,
                sha256: "../escape".into(),
            },
        )
        .expect_err("invalid checksum should be rejected before bundle reads");

        assert!(error.to_string().contains("invalid attachment checksum"));
    }

    #[test]
    fn blocks_deleting_active_timer_task_or_project() {
        let temp_dir = TempDir::new().expect("temp dir");
        let workspace_path = temp_dir.path().join("workspace.sqlite");
        let db = WorkspaceDatabase::create(&workspace_path, false, None).expect("create db");
        let project = db
            .create_project(
                ProjectCreateRequest {
                    name: "Timer guards".into(),
                    description: None,
                    template_id: None,
                    budget_amount: None,
                    budget_currency: None,
                },
                "device-test",
            )
            .expect("create project");
        let task = db
            .create_task(
                TaskCreateRequest {
                    project_id: project.id.clone(),
                    parent_id: None,
                    title: "Timed work".into(),
                    description: None,
                    status: None,
                    priority: None,
                    assignee_id: None,
                    start_date: None,
                    due_date: None,
                    estimated_minutes: None,
                },
                "device-test",
            )
            .expect("create task");
        db.start_timer(
            TimerStartRequest {
                task_id: task.id.clone(),
                member_id: None,
            },
            "device-test",
        )
        .expect("start timer");

        let task_error = db
            .delete_task(&task.id, "device-test")
            .expect_err("active timer task deletion should be blocked");
        assert!(task_error.to_string().contains("active timer"));

        let project_error = db
            .delete_project(&project.id, "device-test")
            .expect_err("active timer project deletion should be blocked");
        assert!(project_error.to_string().contains("active timer"));

        db.stop_timer(TimerStopRequest { description: None }, "device-test")
            .expect("stop timer");
        db.delete_task(&task.id, "device-test")
            .expect("delete task after timer stops");
    }

    #[test]
    fn refuses_to_backup_over_open_workspace() {
        let temp_dir = TempDir::new().expect("temp dir");
        let workspace_path = temp_dir.path().join("workspace.sqlite");
        let db = WorkspaceDatabase::create(&workspace_path, false, None).expect("create db");

        let error = db
            .workspace_backup(WorkspaceBackupRequest {
                output_path: workspace_path.display().to_string(),
            })
            .expect_err("backup over source should be rejected");

        assert!(error
            .to_string()
            .contains("different from the open workspace"));
    }

    #[test]
    fn rejects_newer_bundle_schema_before_import() {
        let temp_dir = TempDir::new().expect("temp dir");
        let source_workspace = temp_dir.path().join("source.sqlite");
        let target_workspace = temp_dir.path().join("target.sqlite");
        let source = WorkspaceDatabase::create(&source_workspace, false, None).expect("source db");
        let target = WorkspaceDatabase::create(&target_workspace, false, None).expect("target db");
        let project = source
            .create_project(
                ProjectCreateRequest {
                    name: "Future bundle".into(),
                    description: None,
                    template_id: None,
                    budget_amount: None,
                    budget_currency: None,
                },
                "device-a",
            )
            .expect("create project");
        let bundle_path = temp_dir.path().join("future.900proj");
        source
            .export_project_bundle(ExportProjectBundleRequest {
                project_id: project.id,
                output_path: bundle_path.display().to_string(),
            })
            .expect("export bundle");

        let (mut manifest, _payload, bundle_files) =
            super::read_bundle_archive(bundle_path.to_str().expect("bundle path"))
                .expect("read bundle");
        manifest.schema_version = 999;
        let manifest_bytes = serde_json::to_vec_pretty(&manifest).expect("manifest json");
        super::write_bundle_archive(&bundle_path, &manifest_bytes, &bundle_files)
            .expect("rewrite bundle");

        let error = target
            .import_project_bundle(
                ImportProjectBundleRequest {
                    input_path: bundle_path.display().to_string(),
                    resolutions: Vec::new(),
                },
                "device-target",
            )
            .expect_err("newer schema should be rejected");

        assert!(error.to_string().contains("newer than this app supports"));
    }

    #[test]
    fn seeds_templates_and_supports_timer_settings_and_pdf_export() {
        let temp_dir = TempDir::new().expect("temp dir");
        let workspace_path = temp_dir.path().join("workspace.sqlite");
        let db = WorkspaceDatabase::create(&workspace_path, false, None).expect("create db");

        let templates = db.list_project_templates().expect("list templates");
        assert!(templates
            .iter()
            .any(|template| template.id == "software-sprint"));
        assert!(templates
            .iter()
            .any(|template| template.id == "construction"));
        assert!(templates
            .iter()
            .any(|template| template.id == "agriculture"));
        assert!(templates.iter().any(|template| template.id == "government"));

        let project = db
            .create_project(
                ProjectCreateRequest {
                    name: "Sprint 5".into(),
                    description: Some("Template-backed project".into()),
                    template_id: Some("software-sprint".into()),
                    budget_amount: Some(75_000),
                    budget_currency: Some("KES".into()),
                },
                "device-test",
            )
            .expect("create project");

        let seeded_tasks = db.list_tasks(&project.id).expect("list seeded tasks");
        assert!(seeded_tasks.len() >= 3);
        let seeded_milestones = db
            .list_milestones()
            .expect("list milestones")
            .into_iter()
            .filter(|milestone| milestone.project_id == project.id)
            .collect::<Vec<_>>();
        assert!(seeded_milestones.len() >= 2);
        let seeded_labels = db
            .list_labels()
            .expect("list labels")
            .into_iter()
            .filter(|label| label.project_id.as_deref() == Some(project.id.as_str()))
            .collect::<Vec<_>>();
        assert!(!seeded_labels.is_empty());

        let setting = db
            .upsert_app_setting(AppSettingUpsertRequest {
                key: "locale".into(),
                value: "en".into(),
            })
            .expect("upsert setting");
        assert_eq!(setting.value, "en");

        let running = db
            .start_timer(
                TimerStartRequest {
                    task_id: seeded_tasks[0].id.clone(),
                    member_id: None,
                },
                "device-test",
            )
            .expect("start timer");
        assert_eq!(running.state, "running");

        let paused = db.pause_timer().expect("pause timer");
        assert_eq!(paused.state, "paused");

        let resumed = db.resume_timer().expect("resume timer");
        assert_eq!(resumed.state, "running");

        let entry = db
            .stop_timer(TimerStopRequest { description: None }, "device-test")
            .expect("stop timer");
        assert_eq!(entry.task_id, seeded_tasks[0].id);

        let dashboard = db
            .project_dashboard(&project.id)
            .expect("project dashboard");
        assert!(dashboard.total_tasks >= seeded_tasks.len());
        assert!(dashboard.tracked_duration_ms >= entry.duration_ms);

        let export_path = temp_dir.path().join("exports").join("project.pdf");
        let artifact = db
            .export_project_pdf(ExportProjectPdfRequest {
                project_id: project.id.clone(),
                output_path: export_path.display().to_string(),
            })
            .expect("export pdf");
        assert!(artifact.bytes_written > 0);
        assert!(
            fs::metadata(export_path)
                .expect("export file metadata")
                .len()
                > 0
        );
        let pdf_bytes = fs::read(temp_dir.path().join("exports").join("project.pdf"))
            .expect("read project pdf");
        assert!(pdf_bytes.is_ascii());
        let pdf = pdf_text(&pdf_bytes);
        assert!(pdf.contains("Print-ready project PDF pack"));
        assert!(pdf.contains("Report summary"));
        assert!(pdf.contains("Task list"));
        assert!(pdf.contains("Board view"));
        assert!(pdf.contains("Timeline"));
        assert!(count_pdf_pages(&pdf) >= 5);

        let lock_status = db
            .configure_app_lock(AppLockConfigureRequest {
                enabled: true,
                pin: Some("pin-1".into()),
                current_pin: None,
            })
            .expect("enable app lock");
        assert!(lock_status.enabled);
        assert!(db.verify_app_lock_pin("pin-1").expect("verify stored pin"));
        assert!(!db.verify_app_lock_pin("wrong").expect("reject wrong pin"));
        let raw_setting_error = db
            .upsert_app_setting(AppSettingUpsertRequest {
                key: "app_lock.enabled".into(),
                value: "false".into(),
            })
            .expect_err("generic settings cannot bypass app-lock authorization");
        assert!(raw_setting_error.to_string().contains("dedicated app-lock"));
        assert!(db
            .list_app_settings()
            .expect("list public settings")
            .iter()
            .all(|setting| !setting.key.starts_with("app_lock.")));

        let rejected = db
            .configure_app_lock(AppLockConfigureRequest {
                enabled: false,
                pin: None,
                current_pin: Some("wrong".into()),
            })
            .expect_err("reject app-lock change without the current pin");
        assert!(rejected.to_string().contains("current workspace pin"));
        assert!(db.app_lock_status().expect("read lock status").enabled);
        assert!(db.verify_app_lock_pin("pin-1").expect("old pin remains"));

        let changed = db
            .configure_app_lock(AppLockConfigureRequest {
                enabled: true,
                pin: Some("pin-2".into()),
                current_pin: Some("pin-1".into()),
            })
            .expect("change app-lock pin with current pin proof");
        assert!(changed.enabled);
        assert!(!db.verify_app_lock_pin("pin-1").expect("old pin rejected"));
        assert!(db.verify_app_lock_pin("pin-2").expect("new pin accepted"));

        let disabled = db
            .configure_app_lock(AppLockConfigureRequest {
                enabled: false,
                pin: None,
                current_pin: Some("pin-2".into()),
            })
            .expect("disable app lock with current pin proof");
        assert!(!disabled.enabled);
        assert!(db.app_lock_pin_hash().expect("read removed pin").is_none());
    }

    #[test]
    fn app_lock_pin_uses_salted_iterated_constant_time_hash() {
        let temp_dir = TempDir::new().expect("temp dir");
        let workspace_path = temp_dir.path().join("workspace.sqlite");
        let db = WorkspaceDatabase::create(&workspace_path, false, None).expect("create db");

        db.configure_app_lock(AppLockConfigureRequest {
            enabled: true,
            pin: Some("secret-pin".into()),
            current_pin: None,
        })
        .expect("enable app lock");

        assert!(db
            .verify_app_lock_pin("secret-pin")
            .expect("verify correct pin"));
        assert!(!db
            .verify_app_lock_pin("secret-pun")
            .expect("reject wrong pin"));

        let stored = db
            .app_lock_pin_hash()
            .expect("read stored pin hash")
            .expect("pin hash present");
        let mut digest = Sha256::new();
        digest.update(b"secret-pin");
        let unsalted = hex_encode(&digest.finalize());
        assert_ne!(stored, unsalted);

        let parts: Vec<&str> = stored.split('$').collect();
        assert_eq!(parts.len(), 3);
        let iterations: u32 = parts[0].parse().expect("iterations parsed");
        assert!(iterations >= 100_000);
        assert_ne!(parts[1], unsalted);
        assert_ne!(parts[2], unsalted);
        assert!(!parts[1].is_empty());
        assert_eq!(parts[2].len(), 64);
    }

    #[test]
    fn builds_project_reports_and_exports_csv() {
        let temp_dir = TempDir::new().expect("temp dir");
        let workspace_path = temp_dir.path().join("workspace.sqlite");
        let db = WorkspaceDatabase::create(&workspace_path, false, None).expect("create db");

        let project = db
            .create_project(
                ProjectCreateRequest {
                    name: "Reporting".into(),
                    description: Some("Weekly delivery report".into()),
                    template_id: None,
                    budget_amount: Some(50_000),
                    budget_currency: Some("KES".into()),
                },
                "device-test",
            )
            .expect("create project");
        let member = db
            .create_team_member(
                TeamMemberCreateRequest {
                    name: "Nadia".into(),
                    email: None,
                    role: Some("member".into()),
                    avatar_color: None,
                },
                "device-test",
            )
            .expect("create member");

        let today = Local::now().date_naive();
        let tomorrow = today.checked_add_days(Days::new(1)).expect("tomorrow date");
        let milestone_date = today
            .checked_add_days(Days::new(3))
            .expect("milestone date");

        let task = db
            .create_task(
                TaskCreateRequest {
                    project_id: project.id.clone(),
                    parent_id: None,
                    title: "Prepare donor summary".into(),
                    description: Some("Collect the weekly evidence pack.".into()),
                    status: Some("todo".into()),
                    priority: Some("high".into()),
                    assignee_id: Some(member.id.clone()),
                    start_date: Some(format_iso_date(today)),
                    due_date: Some(format_iso_date(tomorrow)),
                    estimated_minutes: Some(90),
                },
                "device-test",
            )
            .expect("create task");
        let completed = db
            .create_task(
                TaskCreateRequest {
                    project_id: project.id.clone(),
                    parent_id: None,
                    title: "Send site checklist".into(),
                    description: None,
                    status: Some("done".into()),
                    priority: Some("medium".into()),
                    assignee_id: Some(member.id.clone()),
                    start_date: Some(format_iso_date(today)),
                    due_date: Some(format_iso_date(today)),
                    estimated_minutes: Some(30),
                },
                "device-test",
            )
            .expect("create completed task");
        db.create_milestone(
            MilestoneCreateRequest {
                project_id: project.id.clone(),
                title: "Review with steering group".into(),
                due_date: Some(format_iso_date(milestone_date)),
                status: Some("pending".into()),
            },
            "device-test",
        )
        .expect("create milestone");

        db.start_timer(
            TimerStartRequest {
                task_id: task.id.clone(),
                member_id: Some(member.id.clone()),
            },
            "device-test",
        )
        .expect("start timer");
        db.stop_timer(
            TimerStopRequest {
                description: Some("Weekly reporting".into()),
            },
            "device-test",
        )
        .expect("stop timer");
        let budget_category = db
            .create_budget_category(
                BudgetCategoryCreateRequest {
                    project_id: project.id.clone(),
                    name: "Reporting".into(),
                    amount_minor: 40_000,
                    notes: Some("Budgeted reporting work".into()),
                },
                "device-test",
            )
            .expect("create report budget category");
        db.create_budget_allocation(
            BudgetAllocationCreateRequest {
                project_id: project.id.clone(),
                category_id: budget_category.id.clone(),
                donor_name: "Acme Foundation".into(),
                amount_minor: 30_000,
                notes: Some("Restricted reporting support".into()),
            },
            "device-test",
        )
        .expect("create report donor allocation");
        db.create_budget_expense_entry(
            BudgetExpenseEntryCreateRequest {
                project_id: project.id.clone(),
                category_id: budget_category.id.clone(),
                donor_name: Some("Acme Foundation".into()),
                description: "Field report printing".into(),
                amount_minor: 12_000,
                spent_on: format_iso_date(today),
                notes: Some("Budget actual sample".into()),
            },
            "device-test",
        )
        .expect("create report expense");

        let snapshot = db
            .project_report_snapshot(&project.id)
            .expect("project report snapshot");
        let report_lines = super::render_project_report_lines(&snapshot).join("\n");
        assert_eq!(snapshot.project_name, "Reporting");
        assert_eq!(snapshot.dashboard.total_tasks, 2);
        assert_eq!(snapshot.actual_minor, 12_000);
        assert_eq!(snapshot.funded_minor, 30_000);
        assert_eq!(snapshot.budget.categories.len(), 1);
        assert_eq!(snapshot.budget.expenses.len(), 1);
        assert!(report_lines.contains("Budget: 50000 KES planned, 30000 funded, 12000 spent"));
        assert!(report_lines.contains("Budget variance: 38000 | Funding variance: 18000"));
        assert!(!snapshot.burnup.is_empty());
        assert_eq!(snapshot.velocity.len(), 8);
        assert!(snapshot
            .calendar_events
            .iter()
            .any(|event| event.source_type == "milestone"));
        assert!(snapshot
            .whatsapp_share_text
            .contains("900Project update: Reporting"));

        let csv_path = temp_dir.path().join("reports").join("project-report.csv");
        let artifact = db
            .export_project_report_csv(ExportProjectReportCsvRequest {
                project_id: project.id.clone(),
                output_path: csv_path.display().to_string(),
            })
            .expect("export project report csv");
        assert!(artifact.bytes_written > 0);

        let csv = fs::read_to_string(csv_path).expect("read project report csv");
        assert!(csv.contains("Budget expenses"));
        assert!(csv.contains("Burndown"));
        assert!(csv.contains("WhatsApp share"));
        assert!(csv.contains(&completed.title));

        let pdf_path = temp_dir.path().join("reports").join("project-report.pdf");
        let pdf_artifact = db
            .export_project_report_pdf(ExportProjectPdfRequest {
                project_id: project.id.clone(),
                output_path: pdf_path.display().to_string(),
            })
            .expect("export project report pdf");
        assert!(pdf_artifact.bytes_written > 0);
        let pdf_bytes = fs::read(pdf_path).expect("read project report pdf");
        assert!(pdf_bytes.is_ascii());
        let pdf = pdf_text(&pdf_bytes);
        assert!(pdf.contains("Project report PDF"));
        assert!(pdf.contains("Report summary"));
        assert!(!pdf.contains("Task list"));
        assert!(!pdf.contains("Board view"));
        assert!(!pdf.contains("Timeline"));
        assert!(count_pdf_pages(&pdf) >= 2);
    }

    #[test]
    fn exports_timeline_for_milestone_only_projects() {
        let temp_dir = TempDir::new().expect("temp dir");
        let workspace_path = temp_dir.path().join("workspace.sqlite");
        let db = WorkspaceDatabase::create(&workspace_path, false, None).expect("create db");

        let project = db
            .create_project(
                ProjectCreateRequest {
                    name: "Post polish - milestone only".into(),
                    description: Some("Milestone-first printable export".into()),
                    template_id: None,
                    budget_amount: None,
                    budget_currency: None,
                },
                "device-test",
            )
            .expect("create project");
        let milestone_date = Local::now()
            .date_naive()
            .checked_add_days(Days::new(5))
            .expect("milestone date");
        db.create_milestone(
            MilestoneCreateRequest {
                project_id: project.id.clone(),
                title: "Kickoff - review".into(),
                due_date: Some(format_iso_date(milestone_date)),
                status: Some("pending".into()),
            },
            "device-test",
        )
        .expect("create milestone");

        let pdf_path = temp_dir.path().join("exports").join("milestone-only.pdf");
        db.export_project_pdf(ExportProjectPdfRequest {
            project_id: project.id.clone(),
            output_path: pdf_path.display().to_string(),
        })
        .expect("export project pdf");

        let pdf_bytes = fs::read(pdf_path).expect("read project pdf");
        assert!(pdf_bytes.is_ascii());
        let pdf = pdf_text(&pdf_bytes);
        assert!(pdf.contains("Timeline"));
        assert!(pdf.contains("Kickoff - review"));
        assert!(pdf.contains("0 scheduled tasks | 0 unscheduled | 1 milestones"));
    }

    #[test]
    fn includes_due_date_only_tasks_in_timeline_exports() {
        let temp_dir = TempDir::new().expect("temp dir");
        let workspace_path = temp_dir.path().join("workspace.sqlite");
        let db = WorkspaceDatabase::create(&workspace_path, false, None).expect("create db");

        let project = db
            .create_project(
                ProjectCreateRequest {
                    name: "Due date timeline".into(),
                    description: Some("Validate due-date-only scheduling in PDFs".into()),
                    template_id: None,
                    budget_amount: None,
                    budget_currency: None,
                },
                "device-test",
            )
            .expect("create project");
        let due_date = Local::now()
            .date_naive()
            .checked_add_days(Days::new(2))
            .expect("due date");
        db.create_task(
            TaskCreateRequest {
                project_id: project.id.clone(),
                parent_id: None,
                title: "Submit permit pack".into(),
                description: None,
                status: Some("todo".into()),
                priority: Some("high".into()),
                assignee_id: None,
                start_date: None,
                due_date: Some(format_iso_date(due_date)),
                estimated_minutes: Some(45),
            },
            "device-test",
        )
        .expect("create due-date-only task");

        let pdf_path = temp_dir.path().join("exports").join("due-date-only.pdf");
        db.export_project_pdf(ExportProjectPdfRequest {
            project_id: project.id.clone(),
            output_path: pdf_path.display().to_string(),
        })
        .expect("export project pdf");

        let pdf = pdf_text(&fs::read(pdf_path).expect("read project pdf"));
        assert!(pdf.contains("Timeline"));
        assert!(pdf.contains("1 scheduled tasks | 0 unscheduled | 0 milestones"));
        assert!(pdf.contains("Submit permit pack"));
        assert!(pdf.contains("Due"));
    }

    #[test]
    fn materializes_recurring_tasks_without_duplicates() {
        let temp_dir = TempDir::new().expect("temp dir");
        let workspace_path = temp_dir.path().join("workspace.sqlite");
        let db = WorkspaceDatabase::create(&workspace_path, false, None).expect("create db");

        let project = db
            .create_project(
                ProjectCreateRequest {
                    name: "Recurring".into(),
                    description: Some("Catch-up generation".into()),
                    template_id: None,
                    budget_amount: None,
                    budget_currency: None,
                },
                "device-test",
            )
            .expect("create project");
        let member = db
            .create_team_member(
                TeamMemberCreateRequest {
                    name: "Nia".into(),
                    email: None,
                    role: Some("member".into()),
                    avatar_color: None,
                },
                "device-test",
            )
            .expect("create member");

        let first_run = Local::now()
            .date_naive()
            .checked_sub_days(Days::new(2))
            .expect("past date");
        db.create_recurring_task_rule(
            RecurringTaskRuleCreateRequest {
                project_id: project.id.clone(),
                title: "Daily field sync".into(),
                description: Some("Collect yesterday's site updates.".into()),
                status: Some("todo".into()),
                priority: Some("high".into()),
                assignee_id: Some(member.id.clone()),
                estimated_minutes: Some(45),
                frequency: "daily".into(),
                interval_count: Some(1),
                next_run_date: first_run.format("%Y-%m-%d").to_string(),
                start_date_offset_days: Some(0),
                due_date_offset_days: Some(1),
            },
            "device-test",
        )
        .expect("create recurring rule");

        let initial_tasks = db.list_tasks(&project.id).expect("list recurring tasks");
        assert_eq!(initial_tasks.len(), 3);
        assert!(initial_tasks
            .iter()
            .all(|task| task.title == "Daily field sync"));

        let created_again = db
            .materialize_recurring_tasks("device-test")
            .expect("materialize recurring tasks");
        assert_eq!(created_again, 0);
        assert_eq!(
            db.list_tasks(&project.id)
                .expect("list recurring tasks after second run")
                .len(),
            3
        );

        let rules = db
            .list_recurring_task_rules(&project.id)
            .expect("list recurring rules");
        assert_eq!(rules.len(), 1);
        assert!(rules[0].last_run_date.is_some());
        assert!(rules[0].next_run_date > first_run.format("%Y-%m-%d").to_string());
    }

    #[test]
    fn round_trips_budget_categories_and_allocations_exactly() {
        let temp_dir = TempDir::new().expect("temp dir");
        let source_workspace = temp_dir.path().join("source.sqlite");
        let target_workspace = temp_dir.path().join("target.sqlite");
        let source = WorkspaceDatabase::create(&source_workspace, false, None).expect("source db");
        let target = WorkspaceDatabase::create(&target_workspace, false, None).expect("target db");

        let project = source
            .create_project(
                ProjectCreateRequest {
                    name: "Budget transfer".into(),
                    description: Some("Round-trip budget history".into()),
                    template_id: Some("ngo".into()),
                    budget_amount: Some(125_000),
                    budget_currency: Some("KES".into()),
                },
                "device-a",
            )
            .expect("create project");
        let field_category = source
            .create_budget_category(
                BudgetCategoryCreateRequest {
                    project_id: project.id.clone(),
                    name: "Field delivery".into(),
                    amount_minor: 60_000,
                    notes: Some("Transport and site operations".into()),
                },
                "device-a",
            )
            .expect("create field category");
        source
            .create_budget_category(
                BudgetCategoryCreateRequest {
                    project_id: project.id.clone(),
                    name: "Reporting".into(),
                    amount_minor: 25_000,
                    notes: Some("Narrative and audit prep".into()),
                },
                "device-a",
            )
            .expect("create reporting category");
        source
            .create_budget_allocation(
                BudgetAllocationCreateRequest {
                    project_id: project.id.clone(),
                    category_id: field_category.id.clone(),
                    donor_name: "Acme Foundation".into(),
                    amount_minor: 30_000,
                    notes: Some("Restricted site-delivery grant".into()),
                },
                "device-a",
            )
            .expect("create donor allocation");
        source
            .create_budget_expense_entry(
                BudgetExpenseEntryCreateRequest {
                    project_id: project.id.clone(),
                    category_id: field_category.id.clone(),
                    donor_name: Some("Acme Foundation".into()),
                    description: "Vehicle fuel".into(),
                    amount_minor: 18_000,
                    spent_on: "2026-07-03".into(),
                    notes: Some("Exact round-trip expense".into()),
                },
                "device-a",
            )
            .expect("create expense entry");

        let source_snapshot = source
            .project_budget_snapshot(&project.id)
            .expect("source budget snapshot");
        assert_eq!(source_snapshot.category_total_minor, 85_000);
        assert_eq!(source_snapshot.allocation_total_minor, 30_000);
        assert_eq!(source_snapshot.actual_total_minor, 18_000);
        assert_eq!(source_snapshot.donor_linked_actual_total_minor, 18_000);
        assert_eq!(source_snapshot.unassigned_minor, Some(40_000));
        assert_eq!(source_snapshot.categories[0].actual_minor, 18_000);
        assert_eq!(source_snapshot.expenses.len(), 1);

        let bundle_path = temp_dir.path().join("budget-transfer.900proj");
        source
            .export_project_bundle(ExportProjectBundleRequest {
                project_id: project.id.clone(),
                output_path: bundle_path.display().to_string(),
            })
            .expect("export bundle");
        target
            .import_project_bundle(
                ImportProjectBundleRequest {
                    input_path: bundle_path.display().to_string(),
                    resolutions: Vec::new(),
                },
                "device-target",
            )
            .expect("import bundle");

        let imported_snapshot = target
            .project_budget_snapshot(&project.id)
            .expect("imported budget snapshot");
        assert_eq!(imported_snapshot.category_total_minor, 85_000);
        assert_eq!(imported_snapshot.allocation_total_minor, 30_000);
        assert_eq!(imported_snapshot.actual_total_minor, 18_000);
        assert_eq!(imported_snapshot.unassigned_minor, Some(40_000));
        assert_eq!(imported_snapshot.categories.len(), 2);
        assert_eq!(imported_snapshot.allocations.len(), 1);
        assert_eq!(imported_snapshot.expenses.len(), 1);
        assert_eq!(
            imported_snapshot.allocations[0].donor_name,
            "Acme Foundation"
        );
        assert_eq!(imported_snapshot.expenses[0].description, "Vehicle fuel");

        let deleted_expense_id = imported_snapshot.expenses[0].id.clone();
        source
            .delete_budget_expense_entry(&deleted_expense_id, "device-a")
            .expect("delete source expense");

        let delete_bundle_path = temp_dir.path().join("budget-transfer-delete.900proj");
        source
            .export_project_bundle(ExportProjectBundleRequest {
                project_id: project.id.clone(),
                output_path: delete_bundle_path.display().to_string(),
            })
            .expect("export delete bundle");
        target
            .import_project_bundle(
                ImportProjectBundleRequest {
                    input_path: delete_bundle_path.display().to_string(),
                    resolutions: Vec::new(),
                },
                "device-target",
            )
            .expect("import delete bundle");

        let deleted_snapshot = target
            .project_budget_snapshot(&project.id)
            .expect("budget snapshot after delete import");
        assert_eq!(deleted_snapshot.actual_total_minor, 0);
        assert!(deleted_snapshot.expenses.is_empty());
    }

    #[test]
    fn treats_unmatched_budget_expense_donors_as_unlinked() {
        let temp_dir = TempDir::new().expect("temp dir");
        let workspace_path = temp_dir.path().join("workspace.sqlite");
        let db = WorkspaceDatabase::create(&workspace_path, false, None).expect("create db");

        let project = db
            .create_project(
                ProjectCreateRequest {
                    name: "Donor classification".into(),
                    description: Some("Only allocation-backed donors count as linked.".into()),
                    template_id: None,
                    budget_amount: None,
                    budget_currency: None,
                },
                "device-test",
            )
            .expect("create project");
        let category = db
            .create_budget_category(
                BudgetCategoryCreateRequest {
                    project_id: project.id.clone(),
                    name: "Field costs".into(),
                    amount_minor: 25_000,
                    notes: None,
                },
                "device-test",
            )
            .expect("create budget category");
        db.create_budget_allocation(
            BudgetAllocationCreateRequest {
                project_id: project.id.clone(),
                category_id: category.id.clone(),
                donor_name: "Acme Foundation".into(),
                amount_minor: 20_000,
                notes: None,
            },
            "device-test",
        )
        .expect("create donor allocation");
        db.create_budget_expense_entry(
            BudgetExpenseEntryCreateRequest {
                project_id: project.id.clone(),
                category_id: category.id.clone(),
                donor_name: Some("Acme Foundation".into()),
                description: "Linked spend".into(),
                amount_minor: 12_000,
                spent_on: "2026-07-03".into(),
                notes: None,
            },
            "device-test",
        )
        .expect("create linked expense");
        db.create_budget_expense_entry(
            BudgetExpenseEntryCreateRequest {
                project_id: project.id.clone(),
                category_id: category.id.clone(),
                donor_name: Some("Acme Foundatoin".into()),
                description: "Typo donor".into(),
                amount_minor: 4_000,
                spent_on: "2026-07-04".into(),
                notes: None,
            },
            "device-test",
        )
        .expect("create unmatched expense");

        let snapshot = db
            .project_budget_snapshot(&project.id)
            .expect("project budget snapshot");
        assert_eq!(snapshot.actual_total_minor, 16_000);
        assert_eq!(snapshot.donor_linked_actual_total_minor, 12_000);
        assert_eq!(snapshot.unlinked_actual_total_minor, 4_000);
    }

    #[test]
    fn renders_report_budget_summary_without_top_level_budget_metadata() {
        let temp_dir = TempDir::new().expect("temp dir");
        let workspace_path = temp_dir.path().join("workspace.sqlite");
        let db = WorkspaceDatabase::create(&workspace_path, false, None).expect("create db");

        let project = db
            .create_project(
                ProjectCreateRequest {
                    name: "Expense-only reporting".into(),
                    description: Some("Budget metadata intentionally unset.".into()),
                    template_id: None,
                    budget_amount: None,
                    budget_currency: None,
                },
                "device-test",
            )
            .expect("create project");
        let category = db
            .create_budget_category(
                BudgetCategoryCreateRequest {
                    project_id: project.id.clone(),
                    name: "Operations".into(),
                    amount_minor: 15_000,
                    notes: None,
                },
                "device-test",
            )
            .expect("create budget category");
        db.create_budget_allocation(
            BudgetAllocationCreateRequest {
                project_id: project.id.clone(),
                category_id: category.id.clone(),
                donor_name: "Acme Foundation".into(),
                amount_minor: 10_000,
                notes: None,
            },
            "device-test",
        )
        .expect("create donor allocation");
        db.create_budget_expense_entry(
            BudgetExpenseEntryCreateRequest {
                project_id: project.id.clone(),
                category_id: category.id.clone(),
                donor_name: Some("Acme Foundation".into()),
                description: "Printer paper".into(),
                amount_minor: 6_000,
                spent_on: "2026-07-03".into(),
                notes: None,
            },
            "device-test",
        )
        .expect("create expense");

        let snapshot = db
            .project_report_snapshot(&project.id)
            .expect("project report snapshot");
        let report_lines = super::render_project_report_lines(&snapshot).join("\n");
        assert!(report_lines.contains("Budget: 10000 funded, 6000 spent"));
        assert!(report_lines.contains("Funding variance: 4000"));

        let csv_path = temp_dir
            .path()
            .join("reports")
            .join("expense-only-project-report.csv");
        db.export_project_report_csv(ExportProjectReportCsvRequest {
            project_id: project.id.clone(),
            output_path: csv_path.display().to_string(),
        })
        .expect("export expense-only project report csv");
        let csv = fs::read_to_string(csv_path).expect("read expense-only project report csv");
        assert!(csv.contains("budget_amount,\n"));
        assert!(csv.contains("budget_variance_minor,\n"));
    }

    #[test]
    fn rejects_invalid_imported_budget_expense_records() {
        let temp_dir = TempDir::new().expect("temp dir");
        let workspace_path = temp_dir.path().join("workspace.sqlite");
        let db = WorkspaceDatabase::create(&workspace_path, false, None).expect("create db");

        let project = db
            .create_project(
                ProjectCreateRequest {
                    name: "Import validation".into(),
                    description: Some("Reject malformed incoming expense records.".into()),
                    template_id: None,
                    budget_amount: None,
                    budget_currency: None,
                },
                "device-test",
            )
            .expect("create project");
        let category = db
            .create_budget_category(
                BudgetCategoryCreateRequest {
                    project_id: project.id.clone(),
                    name: "Operations".into(),
                    amount_minor: 10_000,
                    notes: None,
                },
                "device-test",
            )
            .expect("create budget category");

        let invalid_date = BudgetExpenseEntryRecord {
            id: "expense-invalid-date".into(),
            project_id: project.id.clone(),
            category_id: category.id.clone(),
            donor_name: None,
            description: "Imported bad date".into(),
            amount_minor: 1_000,
            spent_on: "2026-13-40".into(),
            notes: None,
            device_id: "device-import".into(),
            version: 1,
            deleted_at: None,
            created_by: None,
            updated_by: None,
            created_at: 1,
            updated_at: 1,
        };
        let invalid_amount = BudgetExpenseEntryRecord {
            id: "expense-invalid-amount".into(),
            project_id: project.id.clone(),
            category_id: category.id.clone(),
            donor_name: None,
            description: "Imported bad amount".into(),
            amount_minor: -1,
            spent_on: "2026-07-03".into(),
            notes: None,
            device_id: "device-import".into(),
            version: 1,
            deleted_at: None,
            created_by: None,
            updated_by: None,
            created_at: 1,
            updated_at: 1,
        };

        let connection = db.writer.lock().expect("writer lock");
        let date_error = super::upsert_budget_expense_entry_record(&connection, &invalid_date)
            .expect_err("reject invalid imported date");
        assert!(date_error
            .to_string()
            .contains("budget expense date must use YYYY-MM-DD"));

        let amount_error = super::upsert_budget_expense_entry_record(&connection, &invalid_amount)
            .expect_err("reject invalid imported amount");
        assert!(amount_error
            .to_string()
            .contains("budget expense amount must be zero or greater"));
    }

    #[test]
    fn backs_up_and_round_trips_project_bundle() {
        let temp_dir = TempDir::new().expect("temp dir");
        let source_workspace = temp_dir.path().join("source.sqlite");
        let target_workspace = temp_dir.path().join("target.sqlite");
        let source = WorkspaceDatabase::create(&source_workspace, false, None).expect("source db");
        let target = WorkspaceDatabase::create(&target_workspace, false, None).expect("target db");

        let project = source
            .create_project(
                ProjectCreateRequest {
                    name: "Transfer".into(),
                    description: Some("Cross-device import".into()),
                    template_id: Some("ngo".into()),
                    budget_amount: None,
                    budget_currency: None,
                },
                "device-a",
            )
            .expect("create project");
        let task = source
            .create_task(
                TaskCreateRequest {
                    project_id: project.id.clone(),
                    parent_id: None,
                    title: "Bundle me".into(),
                    description: Some("Portable".into()),
                    status: Some("todo".into()),
                    priority: Some("high".into()),
                    assignee_id: None,
                    start_date: None,
                    due_date: None,
                    estimated_minutes: Some(15),
                },
                "device-a",
            )
            .expect("create task");
        source
            .start_timer(
                TimerStartRequest {
                    task_id: task.id.clone(),
                    member_id: None,
                },
                "device-a",
            )
            .expect("start timer");
        source
            .stop_timer(
                TimerStopRequest {
                    description: Some("portable work".into()),
                },
                "device-a",
            )
            .expect("stop timer");

        let backup_path = temp_dir.path().join("backup.sqlite");
        let backup = source
            .workspace_backup(WorkspaceBackupRequest {
                output_path: backup_path.display().to_string(),
            })
            .expect("workspace backup");
        assert!(backup.bytes_written > 0);

        let bundle_path = temp_dir.path().join("transfer.900proj");
        let artifact = source
            .export_project_bundle(ExportProjectBundleRequest {
                project_id: project.id.clone(),
                output_path: bundle_path.display().to_string(),
            })
            .expect("export bundle");
        assert!(artifact.bytes_written > 0);

        let result = target
            .import_project_bundle(
                ImportProjectBundleRequest {
                    input_path: bundle_path.display().to_string(),
                    resolutions: Vec::new(),
                },
                "device-target",
            )
            .expect("import bundle");
        assert!(result.conflicts.is_empty());
        assert!(result.applied_entity_count > 0);

        let imported_projects = target.list_projects().expect("list imported projects");
        assert_eq!(imported_projects.len(), 1);
        let imported_tasks = target.list_tasks(&project.id).expect("list imported tasks");
        assert!(imported_tasks
            .iter()
            .any(|candidate| candidate.id == task.id));
        let imported_entries = target
            .list_time_entries(&project.id)
            .expect("list imported entries");
        assert_eq!(imported_entries.len(), 1);
    }

    #[test]
    fn stores_content_addressed_attachments_and_exports_them_in_bundles() {
        let temp_dir = TempDir::new().expect("temp dir");
        let source_workspace = temp_dir.path().join("source.sqlite");
        let target_workspace = temp_dir.path().join("target.sqlite");
        let source = WorkspaceDatabase::create(&source_workspace, false, None).expect("source db");
        let target = WorkspaceDatabase::create(&target_workspace, false, None).expect("target db");

        let project = source
            .create_project(
                ProjectCreateRequest {
                    name: "Attachments".into(),
                    description: Some("Portable files".into()),
                    template_id: Some("government".into()),
                    budget_amount: None,
                    budget_currency: None,
                },
                "device-a",
            )
            .expect("create project");
        let task = source
            .create_task(
                TaskCreateRequest {
                    project_id: project.id.clone(),
                    parent_id: None,
                    title: "Review permit pack".into(),
                    description: None,
                    status: Some("todo".into()),
                    priority: Some("high".into()),
                    assignee_id: None,
                    start_date: None,
                    due_date: None,
                    estimated_minutes: None,
                },
                "device-a",
            )
            .expect("create task");

        let source_file = temp_dir.path().join("permit-pack.txt");
        fs::write(&source_file, "permit-pack-v1").expect("write source attachment");

        source
            .create_attachment(
                AttachmentCreateRequest {
                    project_id: project.id.clone(),
                    task_id: Some(task.id.clone()),
                    source_path: source_file.display().to_string(),
                    file_name: Some("permit-pack.txt".into()),
                },
                "device-a",
            )
            .expect("create task attachment");
        source
            .create_attachment(
                AttachmentCreateRequest {
                    project_id: project.id.clone(),
                    task_id: None,
                    source_path: source_file.display().to_string(),
                    file_name: Some("permit-pack-copy.txt".into()),
                },
                "device-a",
            )
            .expect("create project attachment");

        let attachments = source
            .list_attachments(&project.id)
            .expect("list attachments");
        assert_eq!(attachments.len(), 2);
        assert_eq!(attachments[0].sha256, attachments[1].sha256);
        assert!(fs::metadata(&attachments[0].storage_path).is_ok());

        let bundle_path = temp_dir.path().join("attachments.900proj");
        source
            .export_project_bundle(ExportProjectBundleRequest {
                project_id: project.id.clone(),
                output_path: bundle_path.display().to_string(),
            })
            .expect("export attachment bundle");

        let (_manifest, payload, bundle_files) =
            super::read_bundle_archive(bundle_path.to_str().expect("bundle path str"))
                .expect("read bundle archive");
        assert_eq!(payload.attachments.len(), 2);
        assert_eq!(
            bundle_files
                .keys()
                .filter(|path| path.starts_with("attachments/"))
                .count(),
            1
        );

        let import_result = target
            .import_project_bundle(
                ImportProjectBundleRequest {
                    input_path: bundle_path.display().to_string(),
                    resolutions: Vec::new(),
                },
                "device-target",
            )
            .expect("import attachment bundle");
        assert!(import_result.conflicts.is_empty());

        let imported_attachments = target
            .list_attachments(&project.id)
            .expect("list imported attachments");
        assert_eq!(imported_attachments.len(), 2);
        assert!(imported_attachments
            .iter()
            .all(|attachment| fs::metadata(&attachment.storage_path).is_ok()));
    }

    #[test]
    fn prunes_attachment_blobs_only_after_the_last_live_reference_is_deleted() {
        let temp_dir = TempDir::new().expect("temp dir");
        let workspace_path = temp_dir.path().join("attachments.sqlite");
        let database =
            WorkspaceDatabase::create(&workspace_path, false, None).expect("workspace database");

        let project = database
            .create_project(
                ProjectCreateRequest {
                    name: "Cleanup".into(),
                    description: None,
                    template_id: None,
                    budget_amount: None,
                    budget_currency: None,
                },
                "device-a",
            )
            .expect("create project");

        let source_file = temp_dir.path().join("cleanup.txt");
        fs::write(&source_file, "cleanup-attachment").expect("write source file");

        let first = database
            .create_attachment(
                AttachmentCreateRequest {
                    project_id: project.id.clone(),
                    task_id: None,
                    source_path: source_file.display().to_string(),
                    file_name: Some("cleanup-a.txt".into()),
                },
                "device-a",
            )
            .expect("create first attachment");
        let second = database
            .create_attachment(
                AttachmentCreateRequest {
                    project_id: project.id.clone(),
                    task_id: None,
                    source_path: source_file.display().to_string(),
                    file_name: Some("cleanup-b.txt".into()),
                },
                "device-a",
            )
            .expect("create second attachment");

        assert_eq!(first.sha256, second.sha256);
        assert!(fs::metadata(&first.storage_path).is_ok());

        database
            .delete_attachment(&first.id, "device-a")
            .expect("delete first attachment");
        assert!(fs::metadata(&first.storage_path).is_ok());

        database
            .delete_attachment(&second.id, "device-a")
            .expect("delete second attachment");
        assert!(fs::metadata(&first.storage_path).is_err());
    }

    #[test]
    fn prunes_orphaned_attachment_blobs_from_the_workspace_store() {
        let temp_dir = TempDir::new().expect("temp dir");
        let workspace_path = temp_dir.path().join("attachments.sqlite");
        let database =
            WorkspaceDatabase::create(&workspace_path, false, None).expect("workspace database");

        let orphan_sha = super::sha256_hex(b"orphan-blob");
        let orphan_path = super::attachment_blob_path(
            &super::attachment_storage_root(&workspace_path),
            &orphan_sha,
        );
        fs::create_dir_all(orphan_path.parent().expect("orphan parent")).expect("create blob dir");
        fs::write(&orphan_path, b"orphan-blob").expect("write orphan blob");
        assert!(fs::metadata(&orphan_path).is_ok());

        database
            .prune_orphan_attachment_blobs()
            .expect("prune orphan attachment blobs");

        assert!(fs::metadata(&orphan_path).is_err());
    }

    #[test]
    fn detects_edit_and_delete_conflicts_during_import() {
        let temp_dir = TempDir::new().expect("temp dir");
        let source_workspace = temp_dir.path().join("source.sqlite");
        let target_workspace = temp_dir.path().join("target.sqlite");
        let source = WorkspaceDatabase::create(&source_workspace, false, None).expect("source db");
        let target = WorkspaceDatabase::create(&target_workspace, false, None).expect("target db");

        let project = source
            .create_project(
                ProjectCreateRequest {
                    name: "Conflicts".into(),
                    description: None,
                    template_id: None,
                    budget_amount: None,
                    budget_currency: None,
                },
                "device-a",
            )
            .expect("create project");
        let task = source
            .create_task(
                TaskCreateRequest {
                    project_id: project.id.clone(),
                    parent_id: None,
                    title: "Conflicting task".into(),
                    description: None,
                    status: Some("todo".into()),
                    priority: Some("medium".into()),
                    assignee_id: None,
                    start_date: None,
                    due_date: None,
                    estimated_minutes: None,
                },
                "device-a",
            )
            .expect("create task");

        let initial_bundle = temp_dir.path().join("initial.900proj");
        source
            .export_project_bundle(ExportProjectBundleRequest {
                project_id: project.id.clone(),
                output_path: initial_bundle.display().to_string(),
            })
            .expect("export initial bundle");
        target
            .import_project_bundle(
                ImportProjectBundleRequest {
                    input_path: initial_bundle.display().to_string(),
                    resolutions: Vec::new(),
                },
                "device-target",
            )
            .expect("import initial bundle");

        source
            .update_task(
                TaskUpdateRequest {
                    id: task.id.clone(),
                    project_id: project.id.clone(),
                    parent_id: None,
                    title: "Source changed".into(),
                    description: Some("source".into()),
                    status: "in_progress".into(),
                    priority: "high".into(),
                    position: task.position,
                    assignee_id: None,
                    start_date: None,
                    due_date: None,
                    estimated_minutes: None,
                },
                "device-a",
            )
            .expect("update source task");
        let updated_bundle = temp_dir.path().join("updated.900proj");
        source
            .export_project_bundle(ExportProjectBundleRequest {
                project_id: project.id.clone(),
                output_path: updated_bundle.display().to_string(),
            })
            .expect("export updated bundle");

        target
            .update_task(
                TaskUpdateRequest {
                    id: task.id.clone(),
                    project_id: project.id.clone(),
                    parent_id: None,
                    title: "Target changed".into(),
                    description: Some("target".into()),
                    status: "review".into(),
                    priority: "high".into(),
                    position: task.position,
                    assignee_id: None,
                    start_date: None,
                    due_date: None,
                    estimated_minutes: None,
                },
                "device-b",
            )
            .expect("update target task");
        let edit_conflict = target
            .import_project_bundle(
                ImportProjectBundleRequest {
                    input_path: updated_bundle.display().to_string(),
                    resolutions: Vec::new(),
                },
                "device-target",
            )
            .expect("import edit conflict bundle");
        assert!(edit_conflict
            .conflicts
            .iter()
            .any(|conflict| conflict.reason == "edit_vs_edit"));
        let edit_conflict_summary = edit_conflict
            .conflicts
            .iter()
            .find(|conflict| conflict.reason == "edit_vs_edit")
            .expect("edit conflict summary");
        assert_eq!(
            edit_conflict_summary.display_name.as_deref(),
            Some("Target changed")
        );
        assert_eq!(
            edit_conflict_summary.project_id.as_deref(),
            Some(project.id.as_str())
        );
        assert_eq!(
            edit_conflict_summary.related_task_id.as_deref(),
            Some(task.id.as_str())
        );
        let title_diff = edit_conflict_summary
            .field_diffs
            .iter()
            .find(|diff| diff.field == "title")
            .expect("title diff");
        assert_eq!(title_diff.label, "Title");
        assert_eq!(title_diff.local_value.as_deref(), Some("Target changed"));
        assert_eq!(title_diff.incoming_value.as_deref(), Some("Source changed"));
        let status_diff = edit_conflict_summary
            .field_diffs
            .iter()
            .find(|diff| diff.field == "status")
            .expect("status diff");
        assert_eq!(status_diff.local_value.as_deref(), Some("review"));
        assert_eq!(status_diff.incoming_value.as_deref(), Some("in_progress"));

        let clean_target_workspace = temp_dir.path().join("delete-target.sqlite");
        let clean_target =
            WorkspaceDatabase::create(&clean_target_workspace, false, None).expect("clean target");
        clean_target
            .import_project_bundle(
                ImportProjectBundleRequest {
                    input_path: initial_bundle.display().to_string(),
                    resolutions: Vec::new(),
                },
                "device-target",
            )
            .expect("seed clean target");
        clean_target
            .update_task(
                TaskUpdateRequest {
                    id: task.id.clone(),
                    project_id: project.id.clone(),
                    parent_id: None,
                    title: "Target live edit".into(),
                    description: Some("target edit".into()),
                    status: "in_progress".into(),
                    priority: "high".into(),
                    position: task.position,
                    assignee_id: None,
                    start_date: None,
                    due_date: None,
                    estimated_minutes: None,
                },
                "device-b",
            )
            .expect("edit clean target task");
        source
            .delete_task(&task.id, "device-a")
            .expect("delete source task");
        let deleted_bundle = temp_dir.path().join("deleted.900proj");
        source
            .export_project_bundle(ExportProjectBundleRequest {
                project_id: project.id.clone(),
                output_path: deleted_bundle.display().to_string(),
            })
            .expect("export deleted bundle");
        let delete_conflict = clean_target
            .import_project_bundle(
                ImportProjectBundleRequest {
                    input_path: deleted_bundle.display().to_string(),
                    resolutions: Vec::new(),
                },
                "device-target",
            )
            .expect("import delete conflict bundle");
        let delete_conflict_summary = delete_conflict
            .conflicts
            .iter()
            .find(|conflict| conflict.reason == "delete_vs_edit")
            .expect("delete conflict summary");
        assert_eq!(
            delete_conflict_summary.local_operation.as_deref(),
            Some("update")
        );
        assert_eq!(
            delete_conflict_summary.incoming_operation.as_deref(),
            Some("delete")
        );
        assert_eq!(
            delete_conflict_summary.display_name.as_deref(),
            Some("Target live edit")
        );
        assert_eq!(
            delete_conflict_summary.project_id.as_deref(),
            Some(project.id.as_str())
        );
        assert_eq!(
            delete_conflict_summary.related_task_id.as_deref(),
            Some(task.id.as_str())
        );
        let deleted_title_diff = delete_conflict_summary
            .field_diffs
            .iter()
            .find(|diff| diff.field == "title")
            .expect("deleted title diff");
        assert_eq!(
            deleted_title_diff.local_value.as_deref(),
            Some("Target live edit")
        );
        assert_eq!(deleted_title_diff.incoming_value, None);
    }

    #[test]
    fn resolves_edit_conflicts_by_using_incoming_record() {
        let temp_dir = TempDir::new().expect("temp dir");
        let source_workspace = temp_dir.path().join("source.sqlite");
        let target_workspace = temp_dir.path().join("target.sqlite");
        let source = WorkspaceDatabase::create(&source_workspace, false, None).expect("source db");
        let target = WorkspaceDatabase::create(&target_workspace, false, None).expect("target db");

        let project = source
            .create_project(
                ProjectCreateRequest {
                    name: "Resolve incoming".into(),
                    description: None,
                    template_id: None,
                    budget_amount: None,
                    budget_currency: None,
                },
                "device-a",
            )
            .expect("create project");
        let task = source
            .create_task(
                TaskCreateRequest {
                    project_id: project.id.clone(),
                    parent_id: None,
                    title: "Shared task".into(),
                    description: None,
                    status: Some("todo".into()),
                    priority: Some("medium".into()),
                    assignee_id: None,
                    start_date: None,
                    due_date: None,
                    estimated_minutes: None,
                },
                "device-a",
            )
            .expect("create task");

        let initial_bundle = temp_dir.path().join("initial.900proj");
        source
            .export_project_bundle(ExportProjectBundleRequest {
                project_id: project.id.clone(),
                output_path: initial_bundle.display().to_string(),
            })
            .expect("export initial bundle");
        target
            .import_project_bundle(
                ImportProjectBundleRequest {
                    input_path: initial_bundle.display().to_string(),
                    resolutions: Vec::new(),
                },
                "device-target",
            )
            .expect("seed target");

        source
            .update_task(
                TaskUpdateRequest {
                    id: task.id.clone(),
                    project_id: project.id.clone(),
                    parent_id: None,
                    title: "Incoming wins".into(),
                    description: Some("source".into()),
                    status: "in_progress".into(),
                    priority: "high".into(),
                    position: task.position,
                    assignee_id: None,
                    start_date: None,
                    due_date: None,
                    estimated_minutes: None,
                },
                "device-a",
            )
            .expect("update source task");
        target
            .update_task(
                TaskUpdateRequest {
                    id: task.id.clone(),
                    project_id: project.id.clone(),
                    parent_id: None,
                    title: "Local edit".into(),
                    description: Some("target".into()),
                    status: "review".into(),
                    priority: "high".into(),
                    position: task.position,
                    assignee_id: None,
                    start_date: None,
                    due_date: None,
                    estimated_minutes: None,
                },
                "device-b",
            )
            .expect("update target task");

        let updated_bundle = temp_dir.path().join("updated.900proj");
        source
            .export_project_bundle(ExportProjectBundleRequest {
                project_id: project.id.clone(),
                output_path: updated_bundle.display().to_string(),
            })
            .expect("export updated bundle");

        let conflict = target
            .import_project_bundle(
                ImportProjectBundleRequest {
                    input_path: updated_bundle.display().to_string(),
                    resolutions: Vec::new(),
                },
                "device-target",
            )
            .expect("detect conflict");
        let resolution = conflict
            .conflicts
            .iter()
            .find(|entry| entry.entity_type == "tasks" && entry.entity_id == task.id)
            .cloned()
            .expect("task conflict");

        let stale_error = target
            .import_project_bundle(
                ImportProjectBundleRequest {
                    input_path: updated_bundle.display().to_string(),
                    resolutions: vec![ImportConflictResolution {
                        entity_type: resolution.entity_type.clone(),
                        entity_id: resolution.entity_id.clone(),
                        reason: resolution.reason.clone(),
                        local_version: resolution.local_version,
                        incoming_version: resolution.incoming_version + 1,
                        local_change_id: resolution.local_change_id.clone(),
                        incoming_change_id: resolution.incoming_change_id.clone(),
                        strategy: ImportConflictResolutionStrategy::UseIncoming,
                    }],
                },
                "device-target",
            )
            .expect_err("stale conflict fingerprint should be rejected");
        assert!(stale_error.to_string().contains("incoming version"));

        let resolved = target
            .import_project_bundle(
                ImportProjectBundleRequest {
                    input_path: updated_bundle.display().to_string(),
                    resolutions: vec![ImportConflictResolution {
                        entity_type: resolution.entity_type.clone(),
                        entity_id: resolution.entity_id.clone(),
                        reason: resolution.reason.clone(),
                        local_version: resolution.local_version,
                        incoming_version: resolution.incoming_version,
                        local_change_id: resolution.local_change_id.clone(),
                        incoming_change_id: resolution.incoming_change_id.clone(),
                        strategy: ImportConflictResolutionStrategy::UseIncoming,
                    }],
                },
                "device-target",
            )
            .expect("resolve conflict");
        assert!(resolved.conflicts.is_empty());
        assert_eq!(resolved.resolved_entity_count, 1);

        let imported_task = target
            .list_tasks(&project.id)
            .expect("list target tasks")
            .into_iter()
            .find(|candidate| candidate.id == task.id)
            .expect("resolved task");
        assert_eq!(imported_task.title, "Incoming wins");
        assert_eq!(imported_task.status, "in_progress");

        let repeat_import = target
            .import_project_bundle(
                ImportProjectBundleRequest {
                    input_path: updated_bundle.display().to_string(),
                    resolutions: Vec::new(),
                },
                "device-target",
            )
            .expect("repeat resolved import");
        assert!(repeat_import.conflicts.is_empty());
    }

    #[test]
    fn resolves_edit_conflicts_by_keeping_local_record() {
        let temp_dir = TempDir::new().expect("temp dir");
        let source_workspace = temp_dir.path().join("source.sqlite");
        let target_workspace = temp_dir.path().join("target.sqlite");
        let source = WorkspaceDatabase::create(&source_workspace, false, None).expect("source db");
        let target = WorkspaceDatabase::create(&target_workspace, false, None).expect("target db");

        let project = source
            .create_project(
                ProjectCreateRequest {
                    name: "Resolve local".into(),
                    description: None,
                    template_id: None,
                    budget_amount: None,
                    budget_currency: None,
                },
                "device-a",
            )
            .expect("create project");
        let task = source
            .create_task(
                TaskCreateRequest {
                    project_id: project.id.clone(),
                    parent_id: None,
                    title: "Shared task".into(),
                    description: None,
                    status: Some("todo".into()),
                    priority: Some("medium".into()),
                    assignee_id: None,
                    start_date: None,
                    due_date: None,
                    estimated_minutes: None,
                },
                "device-a",
            )
            .expect("create task");

        let initial_bundle = temp_dir.path().join("initial.900proj");
        source
            .export_project_bundle(ExportProjectBundleRequest {
                project_id: project.id.clone(),
                output_path: initial_bundle.display().to_string(),
            })
            .expect("export initial bundle");
        target
            .import_project_bundle(
                ImportProjectBundleRequest {
                    input_path: initial_bundle.display().to_string(),
                    resolutions: Vec::new(),
                },
                "device-target",
            )
            .expect("seed target");

        source
            .update_task(
                TaskUpdateRequest {
                    id: task.id.clone(),
                    project_id: project.id.clone(),
                    parent_id: None,
                    title: "Incoming change".into(),
                    description: Some("source".into()),
                    status: "in_progress".into(),
                    priority: "high".into(),
                    position: task.position,
                    assignee_id: None,
                    start_date: None,
                    due_date: None,
                    estimated_minutes: None,
                },
                "device-a",
            )
            .expect("update source task");
        target
            .update_task(
                TaskUpdateRequest {
                    id: task.id.clone(),
                    project_id: project.id.clone(),
                    parent_id: None,
                    title: "Keep me".into(),
                    description: Some("target".into()),
                    status: "review".into(),
                    priority: "high".into(),
                    position: task.position,
                    assignee_id: None,
                    start_date: None,
                    due_date: None,
                    estimated_minutes: None,
                },
                "device-b",
            )
            .expect("update target task");

        let updated_bundle = temp_dir.path().join("updated.900proj");
        source
            .export_project_bundle(ExportProjectBundleRequest {
                project_id: project.id.clone(),
                output_path: updated_bundle.display().to_string(),
            })
            .expect("export updated bundle");

        let conflict = target
            .import_project_bundle(
                ImportProjectBundleRequest {
                    input_path: updated_bundle.display().to_string(),
                    resolutions: Vec::new(),
                },
                "device-target",
            )
            .expect("detect conflict");
        let resolution = conflict
            .conflicts
            .iter()
            .find(|entry| entry.entity_type == "tasks" && entry.entity_id == task.id)
            .cloned()
            .expect("task conflict");

        let resolved = target
            .import_project_bundle(
                ImportProjectBundleRequest {
                    input_path: updated_bundle.display().to_string(),
                    resolutions: vec![ImportConflictResolution {
                        entity_type: resolution.entity_type.clone(),
                        entity_id: resolution.entity_id.clone(),
                        reason: resolution.reason.clone(),
                        local_version: resolution.local_version,
                        incoming_version: resolution.incoming_version,
                        local_change_id: resolution.local_change_id.clone(),
                        incoming_change_id: resolution.incoming_change_id.clone(),
                        strategy: ImportConflictResolutionStrategy::KeepLocal,
                    }],
                },
                "device-target",
            )
            .expect("resolve conflict");
        assert!(resolved.conflicts.is_empty());
        assert_eq!(resolved.resolved_entity_count, 1);

        let imported_task = target
            .list_tasks(&project.id)
            .expect("list target tasks")
            .into_iter()
            .find(|candidate| candidate.id == task.id)
            .expect("resolved task");
        assert_eq!(imported_task.title, "Keep me");
        assert_eq!(imported_task.status, "review");

        let repeat_import = target
            .import_project_bundle(
                ImportProjectBundleRequest {
                    input_path: updated_bundle.display().to_string(),
                    resolutions: Vec::new(),
                },
                "device-target",
            )
            .expect("repeat resolved import");
        assert!(repeat_import.conflicts.is_empty());
    }

    #[test]
    fn resolves_attachment_conflicts_by_keeping_local_file_and_using_incoming_details() {
        let (temp_dir, source, target, project_id, local_task_id, incoming_task_id, attachment_id) =
            seed_attachment_conflict_fixture();

        mutate_attachment_for_conflict(
            &target,
            &attachment_id,
            "local-review.txt",
            Some(local_task_id.as_str()),
            b"local attachment bytes",
            "device-b",
        );
        let local_attachment = target
            .fetch_attachment(&attachment_id)
            .expect("fetch local attachment");

        mutate_attachment_for_conflict(
            &source,
            &attachment_id,
            "incoming-review.txt",
            Some(incoming_task_id.as_str()),
            b"incoming attachment bytes",
            "device-a",
        );

        let updated_bundle = temp_dir.path().join("attachment-hybrid-local-file.900proj");
        source
            .export_project_bundle(ExportProjectBundleRequest {
                project_id: project_id.clone(),
                output_path: updated_bundle.display().to_string(),
            })
            .expect("export updated attachment bundle");

        let conflict = target
            .import_project_bundle(
                ImportProjectBundleRequest {
                    input_path: updated_bundle.display().to_string(),
                    resolutions: Vec::new(),
                },
                "device-target",
            )
            .expect("detect attachment conflict");
        let resolution = conflict
            .conflicts
            .iter()
            .find(|entry| entry.entity_type == "attachments" && entry.entity_id == attachment_id)
            .cloned()
            .expect("attachment conflict");

        let resolved = target
            .import_project_bundle(
                ImportProjectBundleRequest {
                    input_path: updated_bundle.display().to_string(),
                    resolutions: vec![ImportConflictResolution {
                        entity_type: resolution.entity_type.clone(),
                        entity_id: resolution.entity_id.clone(),
                        reason: resolution.reason.clone(),
                        local_version: resolution.local_version,
                        incoming_version: resolution.incoming_version,
                        local_change_id: resolution.local_change_id.clone(),
                        incoming_change_id: resolution.incoming_change_id.clone(),
                        strategy: ImportConflictResolutionStrategy::KeepLocalFile,
                    }],
                },
                "device-target",
            )
            .expect("resolve attachment conflict");
        assert!(resolved.conflicts.is_empty());
        assert_eq!(resolved.resolved_entity_count, 1);

        let imported_attachment = target
            .fetch_attachment(&attachment_id)
            .expect("fetch resolved attachment");
        assert_eq!(imported_attachment.file_name, "incoming-review.txt");
        assert_eq!(
            imported_attachment.task_id.as_deref(),
            Some(incoming_task_id.as_str())
        );
        assert_eq!(imported_attachment.sha256, local_attachment.sha256);
        assert_eq!(imported_attachment.byte_size, local_attachment.byte_size);
        assert_eq!(
            imported_attachment.storage_path,
            local_attachment.storage_path
        );
        assert!(fs::metadata(&imported_attachment.storage_path).is_ok());
    }

    #[test]
    fn resolves_attachment_conflicts_by_using_incoming_file_and_keeping_local_details() {
        let (temp_dir, source, target, project_id, local_task_id, incoming_task_id, attachment_id) =
            seed_attachment_conflict_fixture();

        mutate_attachment_for_conflict(
            &target,
            &attachment_id,
            "local-review.txt",
            Some(local_task_id.as_str()),
            b"local attachment bytes",
            "device-b",
        );

        mutate_attachment_for_conflict(
            &source,
            &attachment_id,
            "incoming-review.txt",
            Some(incoming_task_id.as_str()),
            b"incoming attachment bytes",
            "device-a",
        );
        let incoming_attachment = source
            .fetch_attachment(&attachment_id)
            .expect("fetch incoming attachment");

        let updated_bundle = temp_dir
            .path()
            .join("attachment-hybrid-incoming-file.900proj");
        source
            .export_project_bundle(ExportProjectBundleRequest {
                project_id: project_id.clone(),
                output_path: updated_bundle.display().to_string(),
            })
            .expect("export updated attachment bundle");

        let conflict = target
            .import_project_bundle(
                ImportProjectBundleRequest {
                    input_path: updated_bundle.display().to_string(),
                    resolutions: Vec::new(),
                },
                "device-target",
            )
            .expect("detect attachment conflict");
        let resolution = conflict
            .conflicts
            .iter()
            .find(|entry| entry.entity_type == "attachments" && entry.entity_id == attachment_id)
            .cloned()
            .expect("attachment conflict");

        let resolved = target
            .import_project_bundle(
                ImportProjectBundleRequest {
                    input_path: updated_bundle.display().to_string(),
                    resolutions: vec![ImportConflictResolution {
                        entity_type: resolution.entity_type.clone(),
                        entity_id: resolution.entity_id.clone(),
                        reason: resolution.reason.clone(),
                        local_version: resolution.local_version,
                        incoming_version: resolution.incoming_version,
                        local_change_id: resolution.local_change_id.clone(),
                        incoming_change_id: resolution.incoming_change_id.clone(),
                        strategy: ImportConflictResolutionStrategy::UseIncomingFile,
                    }],
                },
                "device-target",
            )
            .expect("resolve attachment conflict");
        assert!(resolved.conflicts.is_empty());
        assert_eq!(resolved.resolved_entity_count, 1);

        let imported_attachment = target
            .fetch_attachment(&attachment_id)
            .expect("fetch resolved attachment");
        assert_eq!(imported_attachment.file_name, "local-review.txt");
        assert_eq!(
            imported_attachment.task_id.as_deref(),
            Some(local_task_id.as_str())
        );
        assert_eq!(imported_attachment.sha256, incoming_attachment.sha256);
        assert_eq!(imported_attachment.byte_size, incoming_attachment.byte_size);
        assert!(fs::metadata(&imported_attachment.storage_path).is_ok());
    }

    #[test]
    fn rejects_attachment_hybrid_resolution_without_both_content_and_metadata_changes() {
        let (temp_dir, source, target, project_id, local_task_id, incoming_task_id, attachment_id) =
            seed_attachment_conflict_fixture();

        let shared_bytes = b"shared metadata-only attachment bytes";
        mutate_attachment_for_conflict(
            &target,
            &attachment_id,
            "local-name.txt",
            Some(local_task_id.as_str()),
            shared_bytes,
            "device-b",
        );
        mutate_attachment_for_conflict(
            &source,
            &attachment_id,
            "incoming-name.txt",
            Some(incoming_task_id.as_str()),
            shared_bytes,
            "device-a",
        );

        let updated_bundle = temp_dir.path().join("attachment-hybrid-reject.900proj");
        source
            .export_project_bundle(ExportProjectBundleRequest {
                project_id: project_id.clone(),
                output_path: updated_bundle.display().to_string(),
            })
            .expect("export updated attachment bundle");

        let conflict = target
            .import_project_bundle(
                ImportProjectBundleRequest {
                    input_path: updated_bundle.display().to_string(),
                    resolutions: Vec::new(),
                },
                "device-target",
            )
            .expect("detect attachment conflict");
        let resolution = conflict
            .conflicts
            .iter()
            .find(|entry| entry.entity_type == "attachments" && entry.entity_id == attachment_id)
            .cloned()
            .expect("attachment conflict");

        let error = target
            .import_project_bundle(
                ImportProjectBundleRequest {
                    input_path: updated_bundle.display().to_string(),
                    resolutions: vec![ImportConflictResolution {
                        entity_type: resolution.entity_type.clone(),
                        entity_id: resolution.entity_id.clone(),
                        reason: resolution.reason.clone(),
                        local_version: resolution.local_version,
                        incoming_version: resolution.incoming_version,
                        local_change_id: resolution.local_change_id.clone(),
                        incoming_change_id: resolution.incoming_change_id.clone(),
                        strategy: ImportConflictResolutionStrategy::KeepLocalFile,
                    }],
                },
                "device-target",
            )
            .expect_err("metadata-only hybrid resolution should be rejected");
        assert!(error
            .to_string()
            .contains("attachment hybrid resolution requires"));
    }

    #[test]
    fn audits_healthy_workspace_as_clean() {
        let temp_dir = TempDir::new().expect("temp dir");
        let workspace_path = temp_dir.path().join("healthy.sqlite");
        let database = WorkspaceDatabase::create(&workspace_path, false, None).expect("database");

        let project = database
            .create_project(
                ProjectCreateRequest {
                    name: "Healthy workspace".into(),
                    description: None,
                    template_id: None,
                    budget_amount: None,
                    budget_currency: None,
                },
                "device-a",
            )
            .expect("project");
        let task = database
            .create_task(
                TaskCreateRequest {
                    project_id: project.id.clone(),
                    parent_id: None,
                    title: "Healthy task".into(),
                    description: None,
                    status: Some("todo".into()),
                    priority: Some("medium".into()),
                    assignee_id: None,
                    start_date: None,
                    due_date: None,
                    estimated_minutes: None,
                },
                "device-a",
            )
            .expect("task");
        database
            .start_timer(
                TimerStartRequest {
                    task_id: task.id,
                    member_id: None,
                },
                "device-a",
            )
            .expect("start timer");
        database
            .stop_timer(
                TimerStopRequest {
                    description: Some("Healthy timing".into()),
                },
                "device-a",
            )
            .expect("stop timer");

        let report = database
            .workspace_integrity_audit()
            .expect("integrity audit");

        assert!(report.healthy);
        assert_eq!(report.total_findings, 0);
        assert!(report.findings.is_empty());
    }

    #[test]
    fn audits_corrupt_workspace_and_repairs_orphaned_blobs() {
        let temp_dir = TempDir::new().expect("temp dir");
        let workspace_path = temp_dir.path().join("corrupt.sqlite");
        let database = WorkspaceDatabase::create(&workspace_path, false, None).expect("database");

        let project_a = database
            .create_project(
                ProjectCreateRequest {
                    name: "Project A".into(),
                    description: None,
                    template_id: None,
                    budget_amount: None,
                    budget_currency: None,
                },
                "device-a",
            )
            .expect("project a");
        let project_b = database
            .create_project(
                ProjectCreateRequest {
                    name: "Project B".into(),
                    description: None,
                    template_id: None,
                    budget_amount: None,
                    budget_currency: None,
                },
                "device-a",
            )
            .expect("project b");

        let task_a = database
            .create_task(
                TaskCreateRequest {
                    project_id: project_a.id.clone(),
                    parent_id: None,
                    title: "Attachment anchor".into(),
                    description: None,
                    status: Some("todo".into()),
                    priority: Some("medium".into()),
                    assignee_id: None,
                    start_date: None,
                    due_date: None,
                    estimated_minutes: None,
                },
                "device-a",
            )
            .expect("task a");
        let task_b = database
            .create_task(
                TaskCreateRequest {
                    project_id: project_b.id.clone(),
                    parent_id: None,
                    title: "Other project task".into(),
                    description: None,
                    status: Some("todo".into()),
                    priority: Some("medium".into()),
                    assignee_id: None,
                    start_date: None,
                    due_date: None,
                    estimated_minutes: None,
                },
                "device-a",
            )
            .expect("task b");
        let task_c = database
            .create_task(
                TaskCreateRequest {
                    project_id: project_a.id.clone(),
                    parent_id: None,
                    title: "Cycle source".into(),
                    description: None,
                    status: Some("todo".into()),
                    priority: Some("medium".into()),
                    assignee_id: None,
                    start_date: None,
                    due_date: None,
                    estimated_minutes: None,
                },
                "device-a",
            )
            .expect("task c");
        let task_d = database
            .create_task(
                TaskCreateRequest {
                    project_id: project_a.id.clone(),
                    parent_id: None,
                    title: "Cycle target".into(),
                    description: None,
                    status: Some("todo".into()),
                    priority: Some("medium".into()),
                    assignee_id: None,
                    start_date: None,
                    due_date: None,
                    estimated_minutes: None,
                },
                "device-a",
            )
            .expect("task d");

        let attachment_source = temp_dir.path().join("audit-attachment.txt");
        fs::write(&attachment_source, "workspace integrity attachment")
            .expect("write attachment source");
        let attachment = database
            .create_attachment(
                AttachmentCreateRequest {
                    project_id: project_a.id.clone(),
                    task_id: Some(task_a.id.clone()),
                    source_path: attachment_source.display().to_string(),
                    file_name: Some("audit-attachment.txt".into()),
                },
                "device-a",
            )
            .expect("attachment");

        let orphan_sha = "1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef";
        let orphan_blob_path = super::attachment_blob_path(
            &super::attachment_storage_root(&workspace_path),
            orphan_sha,
        );
        fs::create_dir_all(
            orphan_blob_path
                .parent()
                .expect("orphan blob parent directory"),
        )
        .expect("create orphan blob directory");
        fs::write(&orphan_blob_path, b"orphaned attachment blob").expect("write orphan blob");

        fs::remove_file(&attachment.storage_path).expect("remove live attachment blob");

        let now = super::now_ms();
        let connection = database.writer.lock().expect("writer mutex");
        connection
            .execute(
                "UPDATE tasks SET parent_id = ?1 WHERE id = ?2",
                params![task_b.id, task_c.id],
            )
            .expect("cross-project parent");
        connection
            .execute(
                "UPDATE tasks SET parent_id = ?1 WHERE id = ?1",
                [task_d.id.as_str()],
            )
            .expect("self cycle");
        connection
            .execute(
                "INSERT INTO task_dependencies (
                    id, predecessor_id, successor_id, dependency_type, lag_minutes,
                    device_id, version, deleted_at, created_by, updated_by
                ) VALUES (?1, ?2, ?3, 'finish_to_start', 0, 'device-a', 1, NULL, NULL, NULL)",
                params!["dep-cross-project", task_c.id, task_b.id],
            )
            .expect("cross-project dependency");
        connection
            .execute(
                "INSERT INTO task_dependencies (
                    id, predecessor_id, successor_id, dependency_type, lag_minutes,
                    device_id, version, deleted_at, created_by, updated_by
                ) VALUES (?1, ?2, ?3, 'finish_to_start', 0, 'device-a', 1, NULL, NULL, NULL)",
                params!["dep-cycle-1", task_c.id, task_d.id],
            )
            .expect("cycle dependency 1");
        connection
            .execute(
                "INSERT INTO task_dependencies (
                    id, predecessor_id, successor_id, dependency_type, lag_minutes,
                    device_id, version, deleted_at, created_by, updated_by
                ) VALUES (?1, ?2, ?3, 'finish_to_start', 0, 'device-a', 1, NULL, NULL, NULL)",
                params!["dep-cycle-2", task_d.id, task_c.id],
            )
            .expect("cycle dependency 2");
        connection
            .execute(
                "INSERT INTO time_entries (
                    id, task_id, member_id, started_at, ended_at, duration_ms, description,
                    metadata, device_id, version, deleted_at, created_by, updated_by
                ) VALUES (?1, ?2, NULL, ?3, ?4, ?5, ?6, '{}', 'device-a', 1, NULL, NULL, NULL)",
                params![
                    "time-entry-corrupt",
                    task_a.id,
                    now - 3_600_000_i64,
                    now - 3_000_000_i64,
                    600_000_i64,
                    "Corrupt timing",
                ],
            )
            .expect("time entry");
        connection
            .execute(
                "INSERT INTO timer_state (
                    id, task_id, member_id, state, started_at, paused_at, accumulated_ms
                ) VALUES ('workspace-active', ?1, NULL, 'running', ?2, NULL, 0)",
                params![task_a.id, now - 120_000_i64],
            )
            .expect("timer state");
        connection
            .execute(
                "UPDATE tasks SET deleted_at = ?1 WHERE id = ?2",
                params![now, task_a.id],
            )
            .expect("soft delete task a");
        drop(connection);

        let report = database
            .workspace_integrity_audit()
            .expect("integrity audit");
        let codes = report
            .findings
            .iter()
            .map(|finding| finding.code.as_str())
            .collect::<Vec<_>>();

        assert!(!report.healthy);
        assert!(codes.contains(&"task_parent_cross_project"));
        assert!(codes.contains(&"task_hierarchy_cycle"));
        assert!(codes.contains(&"task_dependency_cross_project"));
        assert!(codes.contains(&"task_dependency_cycle"));
        assert!(codes.contains(&"attachment_task_missing_or_deleted"));
        assert!(codes.contains(&"attachment_blob_missing"));
        assert!(codes.contains(&"time_entry_task_missing_or_deleted"));
        assert!(codes.contains(&"timer_state_task_missing_or_deleted"));
        assert!(codes.contains(&"orphaned_attachment_blob"));
        let repairable = report
            .findings
            .iter()
            .find(|finding| finding.code == "orphaned_attachment_blob")
            .expect("repairable orphan finding");
        assert!(repairable.repairable);
        assert_eq!(
            repairable.repair_action.as_deref(),
            Some("prune_orphan_attachment_blobs")
        );

        let repaired = database
            .prune_orphan_attachment_blobs_with_count()
            .expect("prune orphan blobs");
        assert_eq!(repaired, 1);
        assert!(!orphan_blob_path.exists());

        let repaired_report = database
            .workspace_integrity_audit()
            .expect("integrity audit after repair");
        assert!(!repaired_report
            .findings
            .iter()
            .any(|finding| finding.code == "orphaned_attachment_blob"));
        assert!(repaired_report
            .findings
            .iter()
            .any(|finding| finding.code == "attachment_blob_missing"));
    }

    #[test]
    fn project_report_uses_custom_work_calendar_and_capacity_profile_capacity() {
        let temp_dir = TempDir::new().expect("temp dir");
        let workspace_path = temp_dir.path().join("workspace.sqlite");
        let database = WorkspaceDatabase::create(&workspace_path, false, None).expect("create db");
        let project = database
            .create_project(
                ProjectCreateRequest {
                    name: "Scheduling".into(),
                    description: None,
                    template_id: None,
                    budget_amount: None,
                    budget_currency: None,
                },
                "device-test",
            )
            .expect("create project");
        let member = database
            .create_team_member(
                TeamMemberCreateRequest {
                    name: "Amina".into(),
                    email: None,
                    role: None,
                    avatar_color: None,
                },
                "device-test",
            )
            .expect("create team member");
        let task = database
            .create_task(
                TaskCreateRequest {
                    project_id: project.id.clone(),
                    parent_id: None,
                    title: "Field visit".into(),
                    description: None,
                    status: None,
                    priority: None,
                    assignee_id: Some(member.id.clone()),
                    start_date: None,
                    due_date: None,
                    estimated_minutes: Some(180),
                },
                "device-test",
            )
            .expect("create task");

        let window_end = super::today_utc_date();
        let window_start = window_end
            .checked_sub_days(Days::new(27))
            .expect("window start");
        let mut holiday = window_start;
        while holiday <= window_end && holiday.weekday().num_days_from_monday() > 3 {
            holiday = holiday
                .checked_add_days(Days::new(1))
                .expect("next holiday candidate");
        }
        let holiday_iso = format_iso_date(holiday);

        database
            .upsert_project_work_calendar(
                ProjectWorkCalendarUpsertRequest {
                    project_id: project.id.clone(),
                    name: "Field schedule".into(),
                    working_weekdays: vec![0, 1, 2, 3],
                    holiday_dates: vec![holiday_iso.clone()],
                    default_daily_capacity_minutes: 420,
                },
                "device-test",
            )
            .expect("save work calendar");
        database
            .upsert_project_capacity_profile(
                ProjectCapacityProfileUpsertRequest {
                    project_id: project.id.clone(),
                    member_id: member.id.clone(),
                    daily_capacity_minutes: 300,
                    notes: Some("Part-time field lead".into()),
                },
                "device-test",
            )
            .expect("save capacity profile");

        let started_at = super::now_ms() - 120_000_i64;
        let ended_at = started_at + 120 * 60_000_i64;
        let connection = database.writer.lock().expect("writer lock");
        connection
            .execute(
                "INSERT INTO time_entries (
                    id, task_id, member_id, started_at, ended_at, duration_ms, description, metadata,
                    device_id, version, deleted_at, created_by, updated_by
                 ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, 'Capacity sample', '{}', 'device-test', 1, NULL, NULL, NULL)",
                params![
                    "capacity-entry",
                    task.id.as_str(),
                    member.id.as_str(),
                    started_at,
                    ended_at,
                    120 * 60_000_i64
                ],
            )
            .expect("insert time entry");
        drop(connection);

        let snapshot = database
            .project_report_snapshot(&project.id)
            .expect("project report snapshot");
        let holiday_dates = snapshot
            .schedule
            .window_holiday_dates
            .iter()
            .map(|date| super::parse_iso_date(date).expect("window holiday iso"))
            .collect::<std::collections::HashSet<_>>();
        let expected_working_days = super::working_day_count_for_calendar(
            window_start,
            window_end,
            &[0, 1, 2, 3],
            &holiday_dates,
        );
        let expected_calendar_id = format!("project-calendar:{}", project.id);

        assert_eq!(snapshot.schedule.work_calendar.name, "Field schedule");
        assert_eq!(
            snapshot.schedule.work_calendar.id,
            Some(expected_calendar_id)
        );
        assert!(snapshot
            .schedule
            .window_holiday_dates
            .contains(&holiday_iso));
        assert_eq!(snapshot.schedule.working_day_count, expected_working_days);
        assert_eq!(snapshot.schedule.capacity_profiles.len(), 1);
        let utilization = snapshot
            .utilization
            .iter()
            .find(|summary| summary.member_id.as_deref() == Some(member.id.as_str()))
            .expect("member utilization summary");
        assert_eq!(utilization.tracked_minutes, 120);
        assert_eq!(utilization.available_minutes, expected_working_days * 300);
    }

    #[test]
    fn round_trips_project_schedule_through_bundle_import() {
        let temp_dir = TempDir::new().expect("temp dir");
        let source_workspace = temp_dir.path().join("source.sqlite");
        let target_workspace = temp_dir.path().join("target.sqlite");
        let bundle_path = temp_dir.path().join("schedule.900proj");
        let source = WorkspaceDatabase::create(&source_workspace, false, None).expect("source db");
        let target = WorkspaceDatabase::create(&target_workspace, false, None).expect("target db");

        let project = source
            .create_project(
                ProjectCreateRequest {
                    name: "Portable scheduling".into(),
                    description: None,
                    template_id: None,
                    budget_amount: None,
                    budget_currency: None,
                },
                "device-test",
            )
            .expect("create project");
        let member = source
            .create_team_member(
                TeamMemberCreateRequest {
                    name: "Moussa".into(),
                    email: None,
                    role: None,
                    avatar_color: None,
                },
                "device-test",
            )
            .expect("create team member");

        source
            .upsert_project_work_calendar(
                ProjectWorkCalendarUpsertRequest {
                    project_id: project.id.clone(),
                    name: "Dry season".into(),
                    working_weekdays: vec![0, 1, 2, 3, 4, 5],
                    holiday_dates: vec!["2026-08-12".into(), "2026-08-28".into()],
                    default_daily_capacity_minutes: 360,
                },
                "device-test",
            )
            .expect("save work calendar");
        source
            .upsert_project_capacity_profile(
                ProjectCapacityProfileUpsertRequest {
                    project_id: project.id.clone(),
                    member_id: member.id.clone(),
                    daily_capacity_minutes: 240,
                    notes: Some("Two-day field rota".into()),
                },
                "device-test",
            )
            .expect("save capacity profile");

        source
            .export_project_bundle(ExportProjectBundleRequest {
                project_id: project.id.clone(),
                output_path: bundle_path.display().to_string(),
            })
            .expect("export project bundle");
        target
            .import_project_bundle(
                ImportProjectBundleRequest {
                    input_path: bundle_path.display().to_string(),
                    resolutions: Vec::new(),
                },
                "device-target",
            )
            .expect("import project bundle");

        let schedule = target
            .project_schedule_summary(&project.id)
            .expect("project schedule summary");
        assert_eq!(schedule.work_calendar.name, "Dry season");
        assert_eq!(
            schedule.work_calendar.working_weekdays,
            vec![0, 1, 2, 3, 4, 5]
        );
        assert_eq!(
            schedule.work_calendar.holiday_dates,
            vec!["2026-08-12".to_string(), "2026-08-28".to_string()]
        );
        assert_eq!(schedule.work_calendar.default_daily_capacity_minutes, 360);
        assert_eq!(schedule.capacity_profiles.len(), 1);
        assert_eq!(
            schedule.capacity_profiles[0].member_name.as_deref(),
            Some("Moussa")
        );
        assert_eq!(schedule.capacity_profiles[0].daily_capacity_minutes, 240);
        assert_eq!(
            schedule.capacity_profiles[0].notes.as_deref(),
            Some("Two-day field rota")
        );
    }
}

fn to_fts_query(query: &str) -> String {
    let tokens = query
        .split(|character: char| !character.is_alphanumeric())
        .filter(|token| !token.is_empty())
        .map(|token| format!("\"{token}\"*"))
        .collect::<Vec<_>>();

    if tokens.is_empty() {
        "\"\"".into()
    } else {
        tokens.join(" AND ")
    }
}
