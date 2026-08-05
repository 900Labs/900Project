use std::collections::HashSet;

use rusqlite::{params, Connection, OptionalExtension, Row};

use crate::error::AppError;
use crate::models::{
    AttachmentRecord, BudgetAllocationRecord, BudgetCategoryRecord, BudgetExpenseEntryRecord,
    ChangeLogEntryRecord, LabelRecord, MilestoneRecord, ProjectCapacityProfileRecord,
    ProjectRecord, ProjectSummary, ProjectWorkCalendarRecord, RecurringTaskRuleRecord,
    TaskDependencyRecord, TaskLabelRecord, TaskRecord, TaskSummary, TeamMemberRecord,
    TimeEntryRecord, TimeEntrySummary,
};

pub(crate) fn fetch_project_record(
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

pub(crate) fn fetch_project_work_calendar_record(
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

pub(crate) fn fetch_project_work_calendar_record_any(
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

pub(crate) fn fetch_project_capacity_profile_record(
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

pub(crate) fn fetch_project_capacity_profile_record_any(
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

pub(crate) fn fetch_task_record(
    connection: &Connection,
    task_id: &str,
) -> Result<TaskRecord, AppError> {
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

pub(crate) fn fetch_team_member_record(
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

pub(crate) fn fetch_task_dependency_record(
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

pub(crate) fn fetch_milestone_record(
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

pub(crate) fn fetch_label_record(
    connection: &Connection,
    label_id: &str,
) -> Result<LabelRecord, AppError> {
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

pub(crate) fn fetch_time_entry_record(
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

pub(crate) fn fetch_attachment_record(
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

pub(crate) fn list_task_records(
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

pub(crate) fn list_live_team_member_records(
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

pub(crate) fn list_team_member_records_by_ids(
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

pub(crate) fn list_project_work_calendar_records(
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

pub(crate) fn list_project_capacity_profile_records(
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

pub(crate) fn list_task_dependency_records(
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

pub(crate) fn list_milestone_records(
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

pub(crate) fn list_label_records(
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

pub(crate) fn list_task_label_records(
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

pub(crate) fn list_time_entry_records(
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

pub(crate) fn list_attachment_records(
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

pub(crate) fn list_change_log_records(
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

pub(crate) fn upsert_project_record(
    connection: &Connection,
    record: &ProjectRecord,
) -> Result<(), AppError> {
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

pub(crate) fn upsert_team_member_record(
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

pub(crate) fn upsert_recurring_task_rule_record(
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

pub(crate) fn upsert_budget_category_record(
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

pub(crate) fn upsert_budget_allocation_record(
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

pub(crate) fn upsert_budget_expense_entry_record(
    connection: &Connection,
    record: &BudgetExpenseEntryRecord,
) -> Result<(), AppError> {
    let normalized = super::normalize_budget_expense_entry_fields(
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

pub(crate) fn upsert_project_work_calendar_record(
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

pub(crate) fn upsert_project_capacity_profile_record(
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

pub(crate) fn upsert_task_record(
    connection: &Connection,
    record: &TaskRecord,
) -> Result<(), AppError> {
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

pub(crate) fn upsert_task_dependency_record(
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

pub(crate) fn upsert_milestone_record(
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

pub(crate) fn upsert_label_record(
    connection: &Connection,
    record: &LabelRecord,
) -> Result<(), AppError> {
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

pub(crate) fn upsert_time_entry_record(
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

pub(crate) fn upsert_attachment_record(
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

pub(crate) fn upsert_task_label_record(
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

pub(crate) fn fetch_task_label_record(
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

pub(crate) fn task_label_records_match(left: &TaskLabelRecord, right: &TaskLabelRecord) -> bool {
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

pub(crate) fn map_change_log_record(row: &Row<'_>) -> rusqlite::Result<ChangeLogEntryRecord> {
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

pub(crate) fn repeat_vars(count: usize) -> String {
    std::iter::repeat("?")
        .take(count)
        .collect::<Vec<_>>()
        .join(", ")
}

pub(crate) fn map_project_summary(row: &Row<'_>) -> rusqlite::Result<ProjectSummary> {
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

pub(crate) fn map_task_summary(row: &Row<'_>) -> rusqlite::Result<TaskSummary> {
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

pub(crate) fn map_time_entry_summary(row: &Row<'_>) -> rusqlite::Result<TimeEntrySummary> {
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

pub(crate) fn ensure_project_exists(
    connection: &Connection,
    project_id: &str,
) -> Result<(), AppError> {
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

pub(crate) fn ensure_team_member_exists(
    connection: &Connection,
    member_id: &str,
) -> Result<(), AppError> {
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

pub(crate) fn ensure_live_task_belongs_to_project(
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

pub(crate) fn ensure_task_parent_update_is_acyclic(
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

pub(crate) fn ensure_dependency_create_is_acyclic(
    connection: &Connection,
    project_id: &str,
    predecessor_id: &str,
    successor_id: &str,
) -> Result<(), AppError> {
    let adjacency = super::live_dependency_adjacency(connection, project_id)?;
    if super::dependency_path_exists(&adjacency, successor_id, predecessor_id) {
        return Err(AppError::InvalidInput(
            "task dependency would create a cycle".into(),
        ));
    }

    Ok(())
}
