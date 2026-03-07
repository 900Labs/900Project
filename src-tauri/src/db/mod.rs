use std::{
    fs,
    path::{Path, PathBuf},
    sync::Mutex,
    time::{SystemTime, UNIX_EPOCH},
};

use rusqlite::{params, Connection, OpenFlags, OptionalExtension, Row, Transaction};
use uuid::Uuid;

use crate::{
    error::AppError,
    models::{
        AppOverview, AppSettingEntry, AppSettingUpsertRequest, ExportArtifact,
        ExportProjectPdfRequest, LabelCreateRequest, LabelSummary, MilestoneCreateRequest,
        MilestoneSummary, ProjectCreateRequest, ProjectDashboard, ProjectSummary,
        ProjectTemplateSummary, ProjectUpdateRequest, TaskCreateRequest, TaskSearchRequest,
        TaskSummary, TaskTreeNode, TaskUpdateRequest, TeamMemberCreateRequest, TeamMemberSummary,
        TimeEntrySummary, TimerStartRequest, TimerStateSummary, TimerStopRequest,
    },
};

const MIGRATION_0001: &str = include_str!("../../migrations/0001_initial.sql");

pub struct WorkspaceDatabase {
    path: PathBuf,
    encrypted: bool,
    passphrase: Option<String>,
    writer: Mutex<Connection>,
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
            let version = current_version(&transaction, "projects", &request.id)? + 1;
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
        let version = current_version(&transaction, "projects", project_id)? + 1;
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
                    assignee_id, start_date, due_date, estimated_minutes, metadata, device_id,
                    version, deleted_at, created_by, updated_by, created_at, updated_at
                ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, '{}', ?13, 1, NULL, NULL, NULL, ?14, ?14)",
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
            }
            if let Some(assignee_id) = request.assignee_id.as_deref() {
                ensure_team_member_exists(&transaction, assignee_id)?;
            }

            let version = current_version(&transaction, "tasks", &request.id)? + 1;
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
        let version = current_version(&transaction, "tasks", task_id)? + 1;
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
        let version = current_version(&transaction, "team_members", member_id)? + 1;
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
        let version = current_version(&transaction, "labels", label_id)? + 1;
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
        let version = current_version(&transaction, "milestones", milestone_id)? + 1;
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
        let mut statement =
            connection.prepare("SELECT key, value FROM app_settings ORDER BY key ASC")?;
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
        if request.key.trim().is_empty() {
            return Err(AppError::InvalidInput("setting key is required".into()));
        }

        let connection = self
            .writer
            .lock()
            .map_err(|_| AppError::State("database mutex poisoned".into()))?;
        connection.execute(
            "INSERT INTO app_settings (key, value)
             VALUES (?1, ?2)
             ON CONFLICT(key) DO UPDATE SET value = excluded.value",
            params![request.key.trim(), request.value.as_str()],
        )?;

        Ok(AppSettingEntry {
            key: request.key.trim().into(),
            value: request.value,
        })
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
            transaction.execute("DELETE FROM timer_state WHERE id = 'workspace-active'", [])?;
            transaction.commit()?;
        }
        self.fetch_time_entry(&entry_id)
    }

    pub fn export_project_pdf(
        &self,
        request: ExportProjectPdfRequest,
    ) -> Result<ExportArtifact, AppError> {
        let project = self.fetch_project(&request.project_id)?;
        let dashboard = self.project_dashboard(&request.project_id)?;
        let tasks = self.list_tasks(&request.project_id)?;
        let milestones = self
            .list_milestones()?
            .into_iter()
            .filter(|milestone| milestone.project_id == request.project_id)
            .collect::<Vec<_>>();
        let mut lines = vec![
            format!("900Project Report: {}", project.name),
            format!("Status: {}", project.status),
            format!(
                "Budget: {}",
                match (project.budget_amount, project.budget_currency.clone()) {
                    (Some(amount), Some(currency)) => format!("{amount} {currency}"),
                    _ => "Not set".into(),
                }
            ),
            format!(
                "Tasks: total {}, completed {}, in progress {}, overdue {}",
                dashboard.total_tasks,
                dashboard.completed_tasks,
                dashboard.in_progress_tasks,
                dashboard.overdue_tasks
            ),
            format!("Tracked time (ms): {}", dashboard.tracked_duration_ms),
            "Milestones:".into(),
        ];
        for milestone in milestones.iter().take(6) {
            lines.push(format!(
                "- {} ({})",
                milestone.title,
                milestone
                    .due_date
                    .clone()
                    .unwrap_or_else(|| "No due date".into())
            ));
        }
        lines.push("Tasks:".into());
        for task in tasks.iter().take(12) {
            lines.push(format!(
                "- {} [{}] {}",
                task.title,
                task.status,
                task.due_date
                    .clone()
                    .unwrap_or_else(|| "No due date".into())
            ));
        }

        let output_path = PathBuf::from(&request.output_path);
        if let Some(parent) = output_path.parent() {
            fs::create_dir_all(parent)?;
        }
        let bytes = render_simple_pdf(&lines);
        fs::write(&output_path, &bytes)?;

        Ok(ExportArtifact {
            path: output_path.display().to_string(),
            bytes_written: bytes.len(),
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

fn current_version(connection: &Connection, table: &str, entity_id: &str) -> Result<i64, AppError> {
    let sql = format!("SELECT version FROM {table} WHERE id = ?1 AND deleted_at IS NULL");
    connection
        .query_row(sql.as_str(), [entity_id], |row| row.get(0))
        .map_err(|_| AppError::InvalidInput(format!("{table} entity does not exist: {entity_id}")))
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
    seed_project_templates(connection)?;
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
    ); 3] = [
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
                    assignee_id, start_date, due_date, estimated_minutes, metadata, device_id,
                    version, deleted_at, created_by, updated_by, created_at, updated_at
                ) VALUES (?1, ?2, NULL, ?3, NULL, ?4, ?5, ?6, NULL, NULL, NULL, NULL, '{}', ?7, 1, NULL, NULL, NULL, ?8, ?8)",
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

fn render_simple_pdf(lines: &[String]) -> Vec<u8> {
    let mut content = String::from("BT\n/F1 12 Tf\n50 790 Td\n16 TL\n");
    for (index, line) in lines.iter().enumerate() {
        if index > 0 {
            content.push_str("T*\n");
        }
        content.push_str(&format!("({}) Tj\n", escape_pdf_text(line)));
    }
    content.push_str("ET");

    let objects = vec![
        "1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj".to_string(),
        "2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj".to_string(),
        "3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >> endobj".to_string(),
        "4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj".to_string(),
        format!(
            "5 0 obj << /Length {} >> stream\n{}\nendstream endobj",
            content.len(),
            content
        ),
    ];

    let mut pdf = String::from("%PDF-1.4\n");
    let mut offsets = vec![0usize];
    for object in &objects {
        offsets.push(pdf.len());
        pdf.push_str(object);
        pdf.push('\n');
    }
    let xref_offset = pdf.len();
    pdf.push_str(&format!("xref\n0 {}\n", objects.len() + 1));
    pdf.push_str("0000000000 65535 f \n");
    for offset in offsets.iter().skip(1) {
        pdf.push_str(&format!("{offset:010} 00000 n \n"));
    }
    pdf.push_str(&format!(
        "trailer << /Size {} /Root 1 0 R >>\nstartxref\n{}\n%%EOF\n",
        objects.len() + 1,
        xref_offset
    ));
    pdf.into_bytes()
}

fn escape_pdf_text(value: &str) -> String {
    value
        .replace('\\', "\\\\")
        .replace('(', "\\(")
        .replace(')', "\\)")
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
    use std::fs;

    use tempfile::TempDir;

    use super::WorkspaceDatabase;
    use crate::models::{
        AppSettingUpsertRequest, ExportProjectPdfRequest, LabelCreateRequest,
        MilestoneCreateRequest, ProjectCreateRequest, ProjectUpdateRequest, TaskCreateRequest,
        TaskSearchRequest, TaskUpdateRequest, TeamMemberCreateRequest, TimerStartRequest,
        TimerStopRequest,
    };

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
    fn seeds_templates_and_supports_timer_settings_and_pdf_export() {
        let temp_dir = TempDir::new().expect("temp dir");
        let workspace_path = temp_dir.path().join("workspace.sqlite");
        let db = WorkspaceDatabase::create(&workspace_path, false, None).expect("create db");

        let templates = db.list_project_templates().expect("list templates");
        assert!(templates
            .iter()
            .any(|template| template.id == "software-sprint"));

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
