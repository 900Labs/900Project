use std::collections::{HashMap, HashSet};

use rusqlite::{Connection, OptionalExtension};

use crate::error::AppError;
use crate::models::{ChangeLogEntryRecord, ProjectBundlePayload};

pub(crate) fn collect_unique_bundle_ids<'a>(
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

pub(crate) fn ensure_bundle_project(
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

pub(crate) fn ensure_bundle_endpoint(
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

pub(crate) fn validate_positive_import_version(
    entity: &str,
    id: &str,
    version: i64,
) -> Result<(), AppError> {
    if version <= 0 || version == i64::MAX {
        return Err(AppError::InvalidInput(format!(
            "{entity} version must be positive and safely incrementable: {id}"
        )));
    }
    Ok(())
}

pub(crate) fn validate_import_record(
    versions: &mut HashMap<String, i64>,
    entity: &str,
    id: &str,
    version: i64,
) -> Result<(), AppError> {
    validate_positive_import_version(entity, id, version)?;
    versions.insert(super::history_key(entity, id), version);
    Ok(())
}

pub(crate) fn validate_import_timestamps(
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
        if !(super::MIN_IMPORT_TIMESTAMP_MS..=max_timestamp).contains(&value) {
            return Err(AppError::InvalidInput(format!(
                "{entity}.{field} is outside plausible import bounds for {id}"
            )));
        }
    }
    Ok(())
}

pub(crate) fn validate_created_updated_deleted(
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

pub(crate) fn validate_created_deleted(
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

pub(crate) fn validate_json_object_field(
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

pub(crate) fn validate_target_bundle_collisions(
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
                super::map_change_log_record,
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

pub(crate) fn change_log_records_match(
    left: &ChangeLogEntryRecord,
    right: &ChangeLogEntryRecord,
) -> bool {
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
