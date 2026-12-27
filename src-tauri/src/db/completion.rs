use rusqlite::{params, Connection, OptionalExtension};

use super::{
    append_change_log, checked_increment_version, current_version, ensure_update_applied,
    map_project_summary, now_ms, WorkspaceDatabase,
};
use crate::{
    error::AppError,
    models::{MilestoneSummary, ProjectSummary},
};

const PROJECT_LOCKED: &str = "reopen this project before making changes";

impl WorkspaceDatabase {
    pub fn set_project_completed(
        &self,
        project_id: &str,
        completed: bool,
        device_id: &str,
    ) -> Result<ProjectSummary, AppError> {
        let mut connection = self
            .writer
            .lock()
            .map_err(|_| AppError::State("database mutex poisoned".into()))?;
        let transaction = connection.transaction()?;
        let project = fetch_project_summary(&transaction, project_id)?;
        let status = match (completed, project.status.as_str()) {
            (true, "completed") | (false, "active") => return Ok(project),
            (true, "active" | "on_hold") => {
                ensure_project_can_complete(&transaction, project_id)?;
                "completed"
            }
            (false, "completed") => "active",
            (true, _) => {
                return Err(AppError::InvalidInput(
                    "only active or on-hold projects can be completed".into(),
                ));
            }
            (false, _) => {
                return Err(AppError::InvalidInput(
                    "only completed projects can be reopened".into(),
                ));
            }
        };
        let version = checked_increment_version(
            current_version(&transaction, "projects", project_id)?,
            "project",
        )?;
        ensure_update_applied(
            transaction.execute(
                "UPDATE projects
                 SET status = ?1, device_id = ?2, version = ?3, updated_at = ?4
                 WHERE id = ?5 AND deleted_at IS NULL",
                params![status, device_id, version, now_ms(), project_id],
            )?,
            "project",
            project_id,
        )?;
        append_change_log(
            &transaction,
            "projects",
            project_id,
            "update",
            Some(&serde_json::json!({ "status": status })),
            device_id,
            version,
        )?;
        if !completed {
            Self::materialize_due_recurring_tasks(&transaction, device_id, Some(project_id))?;
        }
        let project = fetch_project_summary(&transaction, project_id)?;
        transaction.commit()?;
        Ok(project)
    }

    pub fn set_milestone_completed(
        &self,
        project_id: &str,
        milestone_id: &str,
        completed: bool,
        device_id: &str,
    ) -> Result<MilestoneSummary, AppError> {
        let mut connection = self
            .writer
            .lock()
            .map_err(|_| AppError::State("database mutex poisoned".into()))?;
        let transaction = connection.transaction()?;
        let milestone = fetch_milestone_summary(&transaction, milestone_id)?;
        if milestone.project_id != project_id {
            return Err(AppError::InvalidInput(
                "milestone must belong to the selected project".into(),
            ));
        }
        ensure_project_editable(&transaction, project_id)?;
        if (milestone.status == "done") == completed {
            return Ok(milestone);
        }
        let status = if completed { "done" } else { "pending" };
        let version = checked_increment_version(
            current_version(&transaction, "milestones", milestone_id)?,
            "milestone",
        )?;
        ensure_update_applied(
            transaction.execute(
                "UPDATE milestones
                 SET status = ?1, device_id = ?2, version = ?3
                 WHERE id = ?4 AND deleted_at IS NULL",
                params![status, device_id, version, milestone_id],
            )?,
            "milestone",
            milestone_id,
        )?;
        append_change_log(
            &transaction,
            "milestones",
            milestone_id,
            "update",
            Some(&serde_json::json!({ "status": status })),
            device_id,
            version,
        )?;
        let milestone = fetch_milestone_summary(&transaction, milestone_id)?;
        transaction.commit()?;
        Ok(milestone)
    }
}

pub(super) fn fetch_project_summary(
    connection: &Connection,
    project_id: &str,
) -> Result<ProjectSummary, AppError> {
    connection
        .query_row(
            "SELECT id, name, description, status, template_id, budget_amount, budget_currency,
                    created_at, updated_at
             FROM projects
             WHERE id = ?1 AND deleted_at IS NULL",
            [project_id],
            map_project_summary,
        )
        .optional()?
        .ok_or_else(|| AppError::InvalidInput(format!("project does not exist: {project_id}")))
}

pub(super) fn fetch_milestone_summary(
    connection: &Connection,
    milestone_id: &str,
) -> Result<MilestoneSummary, AppError> {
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
        .optional()?
        .ok_or_else(|| AppError::InvalidInput(format!("milestone does not exist: {milestone_id}")))
}

pub(super) fn ensure_project_editable(
    connection: &Connection,
    project_id: &str,
) -> Result<(), AppError> {
    let status: String = connection
        .query_row(
            "SELECT status FROM projects WHERE id = ?1 AND deleted_at IS NULL",
            [project_id],
            |row| row.get(0),
        )
        .optional()?
        .ok_or_else(|| AppError::InvalidInput(format!("project does not exist: {project_id}")))?;
    if status == "completed" {
        return Err(AppError::InvalidInput(PROJECT_LOCKED.into()));
    }
    Ok(())
}

pub(super) fn ensure_project_child_editable(
    connection: &Connection,
    table: &'static str,
    entity_id: &str,
) -> Result<(), AppError> {
    // At deletion entry points the existing row checks still own not-found errors and
    // permit cleanup of legacy children belonging to a deleted project.
    let sql = format!(
        "SELECT EXISTS (
             SELECT 1 FROM {table} AS child
             JOIN projects AS project ON project.id = child.project_id
             WHERE child.id = ?1 AND child.deleted_at IS NULL
               AND project.status = 'completed' AND project.deleted_at IS NULL
         )"
    );
    if connection.query_row(&sql, [entity_id], |row| row.get::<_, bool>(0))? {
        return Err(AppError::InvalidInput(PROJECT_LOCKED.into()));
    }
    Ok(())
}

pub(super) fn ensure_project_can_complete(
    connection: &Connection,
    project_id: &str,
) -> Result<(), AppError> {
    let (open_tasks, open_milestones, active_timer): (bool, bool, bool) = connection.query_row(
        "SELECT
             EXISTS (SELECT 1 FROM tasks
                     WHERE project_id = ?1 AND deleted_at IS NULL AND status <> 'done'),
             EXISTS (SELECT 1 FROM milestones
                     WHERE project_id = ?1 AND deleted_at IS NULL AND status <> 'done'),
             EXISTS (SELECT 1 FROM timer_state AS timer
                     JOIN tasks AS task ON task.id = timer.task_id
                     WHERE timer.id = 'workspace-active'
                       AND timer.state IN ('running', 'paused') AND task.project_id = ?1)",
        [project_id],
        |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
    )?;
    let reason = match (open_tasks, open_milestones, active_timer) {
        (true, _, _) => "finish all tasks before completing this project",
        (_, true, _) => "finish all milestones before completing this project",
        (_, _, true) => "stop the active timer before completing this project",
        _ => return Ok(()),
    };
    Err(AppError::InvalidInput(reason.into()))
}
