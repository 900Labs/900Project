use std::collections::HashMap;

use serde::Deserialize;

use crate::{
    error::AppError,
    models::{
        AttachmentConflictPreview, AttachmentRecord, ChangeLogEntryRecord, ConflictFieldDiff,
        ConflictSummary, ImportConflictResolution, ImportConflictResolutionStrategy,
    },
};

use super::MergeDecision;

#[derive(Debug, Clone)]
pub(crate) struct ConflictRecordField {
    pub(crate) field: &'static str,
    pub(crate) label: &'static str,
    pub(crate) value: Option<String>,
}

#[derive(Debug, Clone)]
pub(crate) struct ConflictRecordPreview {
    pub(crate) display_name: Option<String>,
    pub(crate) project_id: Option<String>,
    pub(crate) related_task_id: Option<String>,
    pub(crate) incoming_attachment: Option<AttachmentConflictPreview>,
    pub(crate) fields: Vec<ConflictRecordField>,
}

pub(crate) fn build_import_resolution_map(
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

pub(crate) fn history_key(entity_type: &str, entity_id: &str) -> String {
    format!("{entity_type}:{entity_id}")
}

pub(crate) fn group_change_log_records(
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

pub(crate) fn decide_merge(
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

pub(crate) fn local_version_from_history(
    local_history: &[ChangeLogEntryRecord],
    fallback_version: Option<i64>,
) -> Option<i64> {
    local_history
        .last()
        .map(|entry| entry.version)
        .or(fallback_version)
}

pub(crate) fn next_resolution_version(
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

pub(crate) fn resolved_incoming_change_id(entry: &ChangeLogEntryRecord) -> Option<String> {
    serde_json::from_str::<serde_json::Value>(entry.field_changes.as_deref()?)
        .ok()
        .and_then(|value| {
            value
                .get("resolved_incoming_change_id")
                .and_then(serde_json::Value::as_str)
                .map(str::to_owned)
        })
}

pub(crate) fn was_previously_resolved_against_same_incoming(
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

pub(crate) fn merge_resolution_field_changes(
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

pub(super) fn may_be_legacy_deletion_resolution(entry: &ChangeLogEntryRecord) -> bool {
    entry.operation == "update"
        && entry.actor_id.is_none()
        && entry
            .field_changes
            .as_deref()
            .is_some_and(|fields| fields.contains("\"resolved_incoming_version\""))
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct LegacyResolution {
    strategy: ImportConflictResolutionStrategy,
    reason: String,
    resolved_local_change_id: String,
    resolved_local_version: i64,
    resolved_incoming_change_id: String,
    resolved_incoming_version: i64,
}

pub(super) fn is_legacy_deletion_resolution(mut history: &[ChangeLogEntryRecord]) -> bool {
    while let [.., previous, entry] = history {
        let Some(fields) = entry
            .field_changes
            .as_deref()
            .filter(|_| may_be_legacy_deletion_resolution(entry))
            .and_then(|value| serde_json::from_str::<LegacyResolution>(value).ok())
        else {
            return false;
        };
        if fields.resolved_local_change_id != previous.id
            || fields.resolved_local_version != previous.version
            || fields.resolved_incoming_change_id.is_empty()
            || fields.resolved_incoming_change_id == entry.id
            || fields.resolved_incoming_change_id == previous.id
            || fields.resolved_incoming_version <= 0
            || previous
                .version
                .max(fields.resolved_incoming_version)
                .checked_add(1)
                != Some(entry.version)
        {
            return false;
        }

        let deletion_conflict = matches!(
            fields.reason.as_str(),
            "delete_vs_edit" | "no_common_ancestor"
        );
        match fields.strategy {
            ImportConflictResolutionStrategy::UseIncoming => return deletion_conflict,
            ImportConflictResolutionStrategy::KeepLocal if previous.operation == "delete" => {
                return deletion_conflict;
            }
            ImportConflictResolutionStrategy::KeepLocal
                if matches!(
                    fields.reason.as_str(),
                    "edit_vs_edit" | "delete_vs_edit" | "no_common_ancestor"
                ) =>
            {
                // A previously mislabelled tombstone could make the next conflict look like two edits.
                history = &history[..history.len() - 1];
            }
            _ => return false,
        }
    }
    false
}

pub(crate) fn validate_import_resolution(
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

pub(crate) fn prepare_attachment_resolution_record(
    mut record: AttachmentRecord,
    version: i64,
    local_device_id: &str,
    now: i64,
) -> AttachmentRecord {
    record.device_id = local_device_id.to_string();
    record.version = version;
    record.updated_by = None;
    record.updated_at = record.deleted_at.unwrap_or(now);
    record
}

pub(crate) fn attachment_has_content_changes(
    local: &AttachmentRecord,
    incoming: &AttachmentRecord,
) -> bool {
    local.sha256 != incoming.sha256
        || local.byte_size != incoming.byte_size
        || local.media_type != incoming.media_type
}

pub(crate) fn attachment_has_metadata_changes(
    local: &AttachmentRecord,
    incoming: &AttachmentRecord,
) -> bool {
    local.file_name != incoming.file_name || local.task_id != incoming.task_id
}

pub(crate) fn attachment_supports_hybrid_resolution(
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

pub(crate) fn resolve_attachment_conflict_record(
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

pub(crate) fn conflict_field(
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

pub(crate) fn build_conflict_field_diffs(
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

pub(crate) fn build_conflict_summary(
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
