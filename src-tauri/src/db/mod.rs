use std::{
    fs,
    path::{Path, PathBuf},
    sync::Mutex,
    time::{SystemTime, UNIX_EPOCH},
};

use rusqlite::{params, Connection, OpenFlags, OptionalExtension};
use uuid::Uuid;

use crate::{
    error::AppError,
    models::{AppOverview, ProjectCreateRequest, ProjectSummary, TaskCreateRequest, TaskSummary},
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
            "SELECT COUNT(*) FROM tasks WHERE deleted_at IS NULL",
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
            "SELECT COUNT(*) FROM tasks WHERE deleted_at IS NULL",
            [],
            |row| row.get(0),
        )?;
        let overdue_tasks: i64 = connection.query_row(
            "SELECT COUNT(*) FROM tasks WHERE deleted_at IS NULL AND due_date IS NOT NULL AND due_date < date('now')",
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
            "SELECT id, name, description, status, budget_amount, budget_currency, created_at, updated_at
             FROM projects
             WHERE deleted_at IS NULL
             ORDER BY updated_at DESC",
        )?;

        let rows = statement.query_map([], |row| {
            Ok(ProjectSummary {
                id: row.get(0)?,
                name: row.get(1)?,
                description: row.get(2)?,
                status: row.get(3)?,
                budget_amount: row.get(4)?,
                budget_currency: row.get(5)?,
                created_at: row.get(6)?,
                updated_at: row.get(7)?,
            })
        })?;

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

        let project = {
            let mut connection = self
                .writer
                .lock()
                .map_err(|_| AppError::State("database mutex poisoned".into()))?;
            let transaction = connection.transaction()?;
            let now = now_ms();
            let id = Uuid::new_v4().to_string();

            transaction.execute(
                "INSERT INTO projects (
                    id, name, description, status, template_id, budget_amount, budget_currency, metadata,
                    device_id, version, deleted_at, created_by, updated_by, created_at, updated_at
                ) VALUES (?1, ?2, ?3, 'active', NULL, ?4, ?5, '{}', ?6, 1, NULL, NULL, NULL, ?7, ?7)",
                params![
                    id,
                    request.name.trim(),
                    request.description.as_deref(),
                    request.budget_amount,
                    request.budget_currency.as_deref(),
                    device_id,
                    now
                ],
            )?;
            append_change_log(
                &transaction,
                "projects",
                &id,
                "insert",
                Some(&serde_json::json!({
                    "name": request.name.trim(),
                    "description": request.description,
                    "budget_amount": request.budget_amount,
                    "budget_currency": request.budget_currency
                })),
                device_id,
                1,
            )?;
            transaction.commit()?;

            ProjectSummary {
                id,
                name: request.name.trim().to_string(),
                description: request.description,
                status: "active".into(),
                budget_amount: request.budget_amount,
                budget_currency: request.budget_currency,
                created_at: now,
                updated_at: now,
            }
        };

        Ok(project)
    }

    pub fn list_tasks(&self, project_id: &str) -> Result<Vec<TaskSummary>, AppError> {
        let connection = self.open_read_connection()?;
        let mut statement = connection.prepare(
            "SELECT id, project_id, parent_id, title, description, status, priority, position, assignee_id,
                    start_date, due_date, estimated_minutes, created_at, updated_at
             FROM tasks
             WHERE project_id = ?1 AND deleted_at IS NULL
             ORDER BY position ASC, created_at ASC",
        )?;

        let rows = statement.query_map([project_id], |row| {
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
        })?;

        rows.collect::<Result<Vec<_>, _>>().map_err(Into::into)
    }

    pub fn create_task(
        &self,
        request: TaskCreateRequest,
        device_id: &str,
    ) -> Result<TaskSummary, AppError> {
        if request.title.trim().is_empty() {
            return Err(AppError::InvalidInput("task title is required".into()));
        }

        let task = {
            let mut connection = self
                .writer
                .lock()
                .map_err(|_| AppError::State("database mutex poisoned".into()))?;
            let transaction = connection.transaction()?;
            ensure_project_exists(&transaction, &request.project_id)?;

            let next_position: i64 = transaction
                .query_row(
                    "SELECT COALESCE(MAX(position), 0) + 1000 FROM tasks WHERE project_id = ?1",
                    [&request.project_id],
                    |row| row.get(0),
                )
                .optional()?
                .unwrap_or(1000);
            let now = now_ms();
            let id = Uuid::new_v4().to_string();
            let status = request.status.unwrap_or_else(|| "backlog".into());
            let priority = request.priority.unwrap_or_else(|| "medium".into());

            transaction.execute(
                "INSERT INTO tasks (
                    id, project_id, parent_id, title, description, status, priority, position,
                    assignee_id, start_date, due_date, estimated_minutes, metadata, device_id,
                    version, deleted_at, created_by, updated_by, created_at, updated_at
                ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, NULL, ?9, ?10, ?11, '{}', ?12, 1, NULL, NULL, NULL, ?13, ?13)",
                params![
                    id,
                    request.project_id,
                    request.parent_id,
                    request.title.trim(),
                    request.description.as_deref(),
                    status,
                    priority,
                    next_position,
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
                    "start_date": request.start_date,
                    "due_date": request.due_date,
                    "estimated_minutes": request.estimated_minutes
                })),
                device_id,
                1,
            )?;
            transaction.commit()?;

            TaskSummary {
                id,
                project_id: request.project_id,
                parent_id: request.parent_id,
                title: request.title.trim().to_string(),
                description: request.description,
                status,
                priority,
                position: next_position,
                assignee_id: None,
                start_date: request.start_date,
                due_date: request.due_date,
                estimated_minutes: request.estimated_minutes,
                created_at: now,
                updated_at: now,
            }
        };

        Ok(task)
    }

    fn open_read_connection(&self) -> Result<Connection, AppError> {
        let connection =
            open_connection(&self.path, self.encrypted, self.passphrase.as_deref(), true)?;
        apply_pragmas(&connection)?;
        Ok(connection)
    }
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

#[cfg(test)]
mod tests {
    use tempfile::TempDir;

    use super::WorkspaceDatabase;
    use crate::models::{ProjectCreateRequest, TaskCreateRequest};

    #[test]
    fn creates_workspace_and_records_changes() {
        let temp_dir = TempDir::new().expect("temp dir");
        let workspace_path = temp_dir.path().join("workspace.sqlite");
        let db = WorkspaceDatabase::create(&workspace_path, false, None).expect("create db");

        let project = db
            .create_project(
                ProjectCreateRequest {
                    name: "Launch".into(),
                    description: None,
                    budget_amount: None,
                    budget_currency: None,
                },
                "device-test",
            )
            .expect("create project");
        db.create_task(
            TaskCreateRequest {
                project_id: project.id.clone(),
                parent_id: None,
                title: "Draft backlog".into(),
                description: None,
                status: None,
                priority: None,
                start_date: None,
                due_date: None,
                estimated_minutes: None,
            },
            "device-test",
        )
        .expect("create task");

        let (projects, tasks) = db.counts().expect("counts");
        assert_eq!(projects, 1);
        assert_eq!(tasks, 1);
    }
}
