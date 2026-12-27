use std::io::{self, ErrorKind};

use rusqlite::ErrorCode;
use serde::Serialize;
use thiserror::Error;
use zip::result::ZipError;

#[derive(Debug, Error)]
pub enum AppError {
    #[error("workspace is not open")]
    WorkspaceNotOpen,
    #[error("workspace is locked")]
    WorkspaceLocked,
    #[error("workspace path already exists: {0}")]
    WorkspaceExists(String),
    #[error("encrypted workspaces require a passphrase")]
    MissingPassphrase,
    #[error("invalid input: {0}")]
    InvalidInput(String),
    #[error("database error: {0}")]
    Database(String),
    #[error("database error: {0}")]
    Sqlite(#[from] rusqlite::Error),
    #[cfg(test)]
    #[error("io error: {0}")]
    Io(String),
    #[error("io error: {0}")]
    File(#[from] io::Error),
    #[error("io error: {0}")]
    Archive(ZipError),
    #[error("state error: {0}")]
    State(String),
    #[error("state error: {0}")]
    Updater(#[from] tauri_plugin_updater::Error),
}

impl From<ZipError> for AppError {
    fn from(value: ZipError) -> Self {
        match value {
            ZipError::Io(error) => Self::from(error),
            error => Self::Archive(error),
        }
    }
}

impl From<anyhow::Error> for AppError {
    fn from(value: anyhow::Error) -> Self {
        Self::State(value.to_string())
    }
}

#[derive(Debug, Serialize)]
pub struct ErrorPayload {
    pub message: String,
}

impl From<AppError> for ErrorPayload {
    fn from(value: AppError) -> Self {
        // Keep the command error shape and send an allowlisted locale key.
        // Internal error text can contain paths, SQL and user input.
        let code = match value {
            AppError::WorkspaceNotOpen => "workspace_not_open",
            AppError::WorkspaceLocked => "workspace_locked",
            AppError::WorkspaceExists(_) => "workspace_exists",
            AppError::MissingPassphrase => "passphrase_required",
            AppError::InvalidInput(detail) => invalid_input_code(&detail),
            AppError::Sqlite(error) => sqlite_code(&error),
            AppError::Database(detail)
                if detail == "could not finish the backup while its destination was in use" =>
            {
                "workspace_busy"
            }
            AppError::Database(_) => "database_error",
            AppError::File(error) => file_code(&error),
            #[cfg(test)]
            AppError::Io(_) => "file_error",
            AppError::Archive(ZipError::UnsupportedArchive(_)) => "bundle_unsupported",
            AppError::Archive(_) => "bundle_invalid",
            AppError::Updater(_) => "update_check_failed",
            AppError::State(detail) => state_code(&detail),
        };
        Self {
            message: code.into(),
        }
    }
}

fn sqlite_code(error: &rusqlite::Error) -> &'static str {
    match error.sqlite_error_code() {
        Some(ErrorCode::DatabaseCorrupt | ErrorCode::NotADatabase) => "workspace_unreadable",
        Some(ErrorCode::DatabaseBusy | ErrorCode::DatabaseLocked) => "workspace_busy",
        Some(ErrorCode::DiskFull) => "storage_full",
        Some(ErrorCode::PermissionDenied | ErrorCode::ReadOnly) => "file_permission",
        Some(ErrorCode::CannotOpen | ErrorCode::SystemIoFailure) => "file_error",
        Some(ErrorCode::ConstraintViolation) => "invalid_input",
        _ => "database_error",
    }
}

fn file_code(error: &io::Error) -> &'static str {
    if let Some(detail) = error.get_ref().map(ToString::to_string) {
        if detail == "attachment is missing"
            || (detail.starts_with("attachment blob ")
                && detail.ends_with(" is missing from the source attachment store"))
        {
            return "attachment_missing";
        }
        if detail.ends_with("; choose a new backup path") {
            return "backup_destination";
        }
    }

    match error.kind() {
        ErrorKind::PermissionDenied | ErrorKind::ReadOnlyFilesystem => "file_permission",
        ErrorKind::AlreadyExists => "file_exists",
        ErrorKind::StorageFull | ErrorKind::QuotaExceeded => "storage_full",
        ErrorKind::NotFound => "file_missing",
        _ => "file_error",
    }
}

fn state_code(detail: &str) -> &'static str {
    match detail {
        "close other sessions before upgrading this encrypted workspace"
        | "close other sessions before replacing this backup" => "workspace_busy",
        "encrypted workspace changed while reopening; reopen the workspace"
        | "encrypted workspace changed while opening; reopen the workspace" => "workspace_reopen",
        "unsupported encrypted workspace format" => "workspace_unsupported",
        "invalid encrypted attachment storage identifier"
        | "encrypted attachment migration is incomplete" => "attachment_invalid",
        "date overflow while shifting recurrence"
        | "date underflow while shifting recurrence"
        | "date overflow while advancing monthly recurrence" => "recurrence_date_range",
        _ if detail.starts_with("legacy attachment ") => "attachment_invalid",
        _ if detail.starts_with("cannot open containing folder for attachment path: ")
            || detail.starts_with("failed to open attachment: ")
            || detail.starts_with("failed to show attachment in folder: ") =>
        {
            "attachment_open_failed"
        }
        _ => "unexpected",
    }
}

fn invalid_input_code(detail: &str) -> &'static str {
    match detail {
        "workspace path is required" => "workspace_path_required",
        "not a 900Project workspace" => "workspace_foreign",
        "reserved workspace destination" => "file_destination",
        "destination already exists; choose a new file" => "file_exists",
        "workspace schema 1 contains placeholder recurring_task_rules rows that cannot be migrated automatically" => {
            "workspace_migration_blocked"
        }
        _ if detail.starts_with("workspace schema version ")
            && detail.ends_with(" is newer than this app supports") =>
        {
            "workspace_unsupported"
        }
        "incorrect workspace pin" => "pin_incorrect",
        "a pin is required when enabling app lock" => "pin_required",
        "current workspace pin is required to change app lock settings" => "pin_current_required",
        "updater public key is missing"
        | "updater public key is not configured for this build"
        | "updater endpoints are not configured for this build"
        | "updater is disabled for the offline Windows installer build" => "update_disabled",
        "no pending update is available"
        | "pending update version no longer matches the selected release" => "update_refresh",
        "backup output path must be different from the open workspace"
        | "backup output must be a regular file"
        | "backup destination uses a newer workspace format; choose a new backup path"
        | "backup destination uses a different encrypted attachment store; choose a new backup path" => {
            "backup_destination"
        }
        "support bundle output path is required" | "import review handoff output path is required" => {
            "output_required"
        }
        "attachment source path is required" => "attachment_source_required",
        "no import attachment preview is available" => "attachment_preview_unavailable",
        "task cannot parent itself"
        | "a task cannot depend on itself"
        | "task parent update would create a hierarchy cycle"
        | "task hierarchy already contains a cycle"
        | "task hierarchy contains a cycle"
        | "task dependency graph contains a cycle"
        | "task dependency would create a cycle" => "task_cycle",
        "dependency already exists for these tasks" => "dependency_exists",
        "parent task must belong to the same project"
        | "task must belong to the selected project"
        | "task update project_id does not match the existing task"
        | "task dependencies must stay within the same project"
        | "attachment must remain within its original project"
        | "budget allocations must stay within the same project"
        | "budget expense entries must stay within the same project" => "project_scope",
        "stop the current timer before starting a new one"
        | "stop the active timer before deleting this task"
        | "stop the active timer before deleting this project" => "timer_stop_first",
        "no active timer to pause"
        | "timer is not running"
        | "no active timer to resume"
        | "timer is not paused"
        | "no active timer to stop" => "timer_unavailable",
        "project name is required"
        | "task title is required"
        | "team member name is required"
        | "label name is required"
        | "label color is required"
        | "milestone title is required"
        | "attachment file name is required"
        | "work calendar name is required"
        | "budget category name is required"
        | "donor name is required"
        | "recurring task title is required"
        | "setting key is required"
        | "budget expense description is required" => "required_field",
        "budget category amount must be zero or greater"
        | "budget allocation amount must be zero or greater"
        | "budget expense amount must be zero or greater"
        | "default daily capacity minutes must be zero or greater"
        | "daily capacity minutes must be zero or greater" => "nonnegative_required",
        "work calendar must include at least one working weekday"
        | "working weekdays must use Monday-based values from 0 to 6" => "working_days_required",
        "budget expense date must use YYYY-MM-DD" => "invalid_date",
        "due date must not be earlier than the start date" => "date_order",
        "reopen this project before making changes" => "project_completed",
        "finish all tasks before completing this project" => "project_unfinished_tasks",
        "finish all milestones before completing this project" => "project_pending_milestones",
        "stop the active timer before completing this project" => "project_timer_active",
        "only active or on-hold projects can be completed"
        | "only completed projects can be reopened"
        | "use the project completion command to complete this project" => "project_transition",
        "milestone must belong to the selected project" => "milestone_project",
        "bundle would leave unfinished work in a completed project" => "project_import_unfinished",
        "due-date offset must not be earlier than the start-date offset" => "dates_out_of_order",
        "recurrence interval must be greater than zero" => "invalid_recurrence",
        "weekly recurrence interval is too large" | "monthly recurrence interval is too large" => {
            "recurrence_interval_too_large"
        }
        "multi-disk bundles are not supported" | "ZIP64 bundles are not supported" => {
            "bundle_unsupported"
        }
        _ => prefixed_input_code(detail),
    }
}

fn prefixed_input_code(detail: &str) -> &'static str {
    // These prefixes are supplied by native validation. Their arguments may
    // contain private file names or IDs and are never included in the payload.
    const PREFIXES: &[(&str, &str)] = &[
        ("workspace does not exist: ", "workspace_missing"),
        (
            "attachment source file does not exist: ",
            "attachment_missing",
        ),
        ("attachment does not exist: ", "attachment_missing"),
        ("invalid attachment checksum: ", "attachment_invalid"),
        ("attachment checksum mismatch ", "attachment_invalid"),
        ("attachment blob checksum mismatch ", "attachment_invalid"),
        (
            "attachment inventory size or checksum mismatch: ",
            "attachment_invalid",
        ),
        (
            "attachment is not available in the current import preview context: ",
            "attachment_preview_unavailable",
        ),
        ("invalid updater endpoint URL: ", "update_disabled"),
        ("unsupported bundle format version: ", "bundle_unsupported"),
        ("bundle schema version ", "bundle_unsupported"),
        ("bundle archive exceeds ", "bundle_too_large"),
        ("bundle central directory exceeds ", "bundle_too_large"),
        ("bundle archive declares more than ", "bundle_too_large"),
        ("bundle archive contains more than ", "bundle_too_large"),
        ("bundle expanded size exceeds ", "bundle_too_large"),
        ("bundle declared size exceeds ", "bundle_too_large"),
        ("bundle entry exceeds ", "bundle_too_large"),
        ("bundle ", "bundle_invalid"),
        ("import resolution", "import_changed"),
        ("duplicate import resolution ", "import_changed"),
        ("equal-version task-label state diverges ", "import_changed"),
        ("local record no longer exists ", "import_changed"),
        ("local attachment no longer exists ", "import_changed"),
        ("incoming ", "bundle_invalid"),
        ("invalid ISO date: ", "invalid_date"),
        ("unsupported recurrence frequency: ", "recurrence_frequency"),
        ("task hierarchy exceeds ", "task_depth"),
        (
            "task parent is not live in the same project: ",
            "project_scope",
        ),
        ("project does not exist: ", "record_missing"),
        ("project work calendar does not exist: ", "record_missing"),
        ("project capacity profile does not exist", "record_missing"),
        ("task does not exist: ", "record_missing"),
        ("task dependency does not exist: ", "record_missing"),
        ("budget category does not exist: ", "record_missing"),
        ("budget allocation does not exist: ", "record_missing"),
        ("budget expense entry does not exist: ", "record_missing"),
        ("recurring task rule does not exist: ", "record_missing"),
        ("team member does not exist: ", "record_missing"),
        ("label does not exist: ", "record_missing"),
        ("milestone does not exist: ", "record_missing"),
        ("time entry does not exist: ", "record_missing"),
        ("template does not exist: ", "record_missing"),
    ];
    PREFIXES
        .iter()
        .find_map(|(prefix, code)| detail.starts_with(prefix).then_some(*code))
        .unwrap_or("invalid_input")
}

#[cfg(test)]
mod tests {
    use super::*;

    fn payload(error: impl Into<AppError>) -> serde_json::Value {
        serde_json::to_value(ErrorPayload::from(error.into())).expect("serialize error payload")
    }

    #[test]
    fn workspace_errors_keep_distinct_actions() {
        assert_eq!(
            payload(AppError::WorkspaceExists(
                "/synthetic-private/db.sqlite".into()
            )),
            serde_json::json!({ "message": "workspace_exists" })
        );
        assert_eq!(
            payload(AppError::WorkspaceLocked)["message"],
            "workspace_locked"
        );
        assert_eq!(
            payload(AppError::InvalidInput("incorrect workspace pin".into()))["message"],
            "pin_incorrect"
        );
        assert_eq!(
            payload(AppError::MissingPassphrase)["message"],
            "passphrase_required"
        );
    }

    #[test]
    fn a_blocked_legacy_migration_is_distinct_from_a_newer_workspace() {
        let legacy = AppError::InvalidInput(
            "workspace schema 1 contains placeholder recurring_task_rules rows that cannot be migrated automatically".into(),
        );
        let newer = AppError::InvalidInput(
            "workspace schema version 42 is newer than this app supports".into(),
        );
        let unknown =
            AppError::InvalidInput("workspace schema version 42 could not be verified".into());

        assert_eq!(
            payload(legacy),
            serde_json::json!({ "message": "workspace_migration_blocked" })
        );
        assert_eq!(
            payload(newer),
            serde_json::json!({ "message": "workspace_unsupported" })
        );
        assert_eq!(
            payload(unknown),
            serde_json::json!({ "message": "invalid_input" })
        );
    }

    #[test]
    fn recurrence_date_ranges_and_invalid_settings_keep_distinct_actions() {
        for detail in [
            "date overflow while shifting recurrence",
            "date underflow while shifting recurrence",
            "date overflow while advancing monthly recurrence",
        ] {
            assert_eq!(
                payload(AppError::State(detail.into())),
                serde_json::json!({ "message": "recurrence_date_range" })
            );
        }

        for (detail, code) in [
            (
                "weekly recurrence interval is too large",
                "recurrence_interval_too_large",
            ),
            (
                "monthly recurrence interval is too large",
                "recurrence_interval_too_large",
            ),
            (
                "recurrence interval must be greater than zero",
                "invalid_recurrence",
            ),
            (
                "unsupported recurrence frequency: synthetic",
                "recurrence_frequency",
            ),
            (
                "due-date offset must not be earlier than the start-date offset",
                "dates_out_of_order",
            ),
        ] {
            assert_eq!(
                payload(AppError::InvalidInput(detail.into())),
                serde_json::json!({ "message": code })
            );
        }
    }

    #[test]
    fn underlying_error_kinds_are_exposed_without_diagnostics() {
        let sqlite = rusqlite::Error::SqliteFailure(
            rusqlite::ffi::Error::new(rusqlite::ffi::SQLITE_NOTADB),
            Some("synthetic private sqlite detail".into()),
        );
        assert_eq!(
            payload(sqlite),
            serde_json::json!({ "message": "workspace_unreadable" })
        );

        let permission =
            io::Error::new(ErrorKind::PermissionDenied, "/synthetic-private/db.sqlite");
        assert_eq!(
            payload(permission),
            serde_json::json!({ "message": "file_permission" })
        );

        let bad_archive = ZipError::InvalidArchive("synthetic private member name".into());
        assert_eq!(
            payload(bad_archive),
            serde_json::json!({ "message": "bundle_invalid" })
        );
    }

    #[test]
    fn input_and_state_codes_do_not_include_record_ids_or_paths() {
        let attachment = AppError::InvalidInput(
            "attachment source file does not exist: /synthetic-private/attachment".into(),
        );
        assert_eq!(
            payload(attachment),
            serde_json::json!({ "message": "attachment_missing" })
        );
        let preview = AppError::InvalidInput(
            "attachment is not available in the current import preview context: synthetic-id"
                .into(),
        );
        assert_eq!(
            payload(preview),
            serde_json::json!({ "message": "attachment_preview_unavailable" })
        );
        let unknown = AppError::State("synthetic diagnostic".into());
        assert_eq!(
            payload(unknown),
            serde_json::json!({ "message": "unexpected" })
        );
    }
}
