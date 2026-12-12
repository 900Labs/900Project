use std::{
    collections::BTreeMap,
    fs,
    io::{Read, Write},
    path::{Path, PathBuf},
};

use rusqlite::{params, Connection};
use serde::Serialize;
use serde_json::Value;
use sha2::{Digest, Sha256};
use zip::{write::SimpleFileOptions, CompressionMethod, ZipArchive, ZipWriter};

use crate::{
    db::{WorkspaceDatabase, LATEST_SCHEMA_VERSION, PROJECT_BUNDLE_FORMAT_VERSION},
    error::AppError,
    models::{
        AttachmentCreateRequest, BudgetAllocationCreateRequest, BudgetCategoryCreateRequest,
        BudgetExpenseEntryCreateRequest, ExportManifest, ExportProjectBundleRequest,
        ImportProjectBundleRequest, ProjectCreateRequest, TaskCreateRequest, TimerStartRequest,
        TimerStopRequest,
    },
};

const MIGRATION_0001: &str = include_str!("../migrations/0001_initial.sql");
const MIGRATION_0002: &str = include_str!("../migrations/0002_recurrence_budgets.sql");
const MIGRATION_0003: &str = include_str!("../migrations/0003_attachments.sql");
const MIGRATION_0004: &str = include_str!("../migrations/0004_work_calendars.sql");
const MIGRATION_0005: &str = include_str!("../migrations/0005_budget_actuals.sql");
const MIGRATION_0006: &str = include_str!("../migrations/0006_recurring_rule_sync.sql");
const COMPATIBILITY_MATRIX_VERSION: u32 = 1;
const DEFAULT_COMPATIBILITY_MATRIX_ROOT: &str = "artifacts/compatibility-matrix";
const LEGACY_RECURRING_RULE_ERROR: &str =
    "workspace schema 1 contains placeholder recurring_task_rules rows that cannot be migrated automatically";

#[derive(Debug, Clone, Serialize)]
pub struct CompatibilityMatrixReport {
    pub version: u32,
    pub root: String,
    pub latest_workspace_schema_version: u32,
    pub project_bundle_format_version: u32,
    pub supported_workspace_schema_versions: Vec<u32>,
    pub supported_bundle_schema_versions: Vec<u32>,
    pub supported_workspace_cases: Vec<CompatibilityWorkspaceCaseReport>,
    pub supported_bundle_cases: Vec<CompatibilityBundleCaseReport>,
    pub unsupported_cases: Vec<CompatibilityUnsupportedCaseReport>,
    pub unsupported_downgrade_notes: Vec<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct CompatibilityWorkspaceCaseReport {
    pub id: String,
    pub source_schema_version: u32,
    pub upgraded_schema_version: u32,
    pub workspace_path: String,
    pub status: String,
    pub details: Vec<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct CompatibilityBundleCaseReport {
    pub id: String,
    pub bundle_schema_version: u32,
    pub bundle_path: String,
    pub imported_project_id: String,
    pub status: String,
    pub details: Vec<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct CompatibilityUnsupportedCaseReport {
    pub id: String,
    pub scope: String,
    pub source_schema_version: u32,
    pub status: String,
    pub workspace_path: String,
    pub details: Vec<String>,
}

struct WorkspaceSnapshot {
    project_count: i64,
    task_count: i64,
    time_entry_count: i64,
    recurring_rule_count: i64,
    budget_category_count: i64,
    budget_allocation_count: i64,
    budget_expense_entry_count: i64,
    attachment_count: i64,
}

pub fn default_compatibility_matrix_root() -> PathBuf {
    PathBuf::from(DEFAULT_COMPATIBILITY_MATRIX_ROOT)
}

pub fn run_compatibility_matrix(
    root: &Path,
    force: bool,
) -> Result<CompatibilityMatrixReport, AppError> {
    prepare_root(root, force)?;

    let supported_schema_versions = (1..=LATEST_SCHEMA_VERSION as u32).collect::<Vec<_>>();
    let supported_workspace_cases = supported_schema_versions
        .iter()
        .copied()
        .map(|schema_version| run_supported_workspace_case(root, schema_version))
        .collect::<Result<Vec<_>, _>>()?;
    let supported_bundle_cases = supported_schema_versions
        .iter()
        .copied()
        .map(|schema_version| run_supported_bundle_case(root, schema_version))
        .collect::<Result<Vec<_>, _>>()?;
    let unsupported_cases = vec![run_unsupported_legacy_recurring_rule_case(root)?];

    let report = CompatibilityMatrixReport {
        version: COMPATIBILITY_MATRIX_VERSION,
        root: root.display().to_string(),
        latest_workspace_schema_version: LATEST_SCHEMA_VERSION as u32,
        project_bundle_format_version: PROJECT_BUNDLE_FORMAT_VERSION,
        supported_workspace_schema_versions: supported_schema_versions.clone(),
        supported_bundle_schema_versions: supported_schema_versions,
        supported_workspace_cases,
        supported_bundle_cases,
        unsupported_cases,
        unsupported_downgrade_notes: vec![
            format!(
                "Workspace compatibility is forward-load only. Sprint 46 validates that the current app can open schema 1 through {} workspaces; it does not promise that a newer workspace can be opened by an older app build.",
                LATEST_SCHEMA_VERSION
            ),
            format!(
                "Bundle compatibility is forward-import only for manifest format 1. The current app accepts bundle schema 1 through {} when the bundle targets this manifest format, but it does not emit older bundle payload shapes for downgrade support.",
                LATEST_SCHEMA_VERSION
            ),
        ],
    };

    write_json(&root.join("report.json"), &report)?;
    Ok(report)
}

fn run_supported_workspace_case(
    root: &Path,
    schema_version: u32,
) -> Result<CompatibilityWorkspaceCaseReport, AppError> {
    let case_dir = root.join(format!("workspace-schema-v{schema_version}"));
    fs::create_dir_all(&case_dir)?;
    let workspace_path = case_dir.join("workspace.sqlite");
    materialize_supported_workspace_fixture(&workspace_path, schema_version)?;
    let pre_upgrade_schema = read_user_version(&workspace_path)?;

    let db = WorkspaceDatabase::open(&workspace_path, false, None)?;
    let post_upgrade_schema = read_user_version(&workspace_path)?;
    let snapshot = snapshot_workspace(&workspace_path)?;
    let (_, task_count) = db.counts()?;

    if snapshot.project_count != 1 || task_count as i64 != 1 || snapshot.time_entry_count != 1 {
        return Err(AppError::State(format!(
            "workspace compatibility case v{schema_version} produced unexpected counts"
        )));
    }
    if post_upgrade_schema != LATEST_SCHEMA_VERSION as u32 {
        return Err(AppError::State(format!(
            "workspace compatibility case v{schema_version} upgraded to schema {post_upgrade_schema} instead of {}",
            LATEST_SCHEMA_VERSION
        )));
    }
    if schema_version >= 2
        && (snapshot.recurring_rule_count != 1
            || snapshot.budget_category_count != 1
            || snapshot.budget_allocation_count != 1)
    {
        return Err(AppError::State(format!(
            "workspace compatibility case v{schema_version} lost recurrence or budget rows"
        )));
    }
    if schema_version >= 5 && snapshot.budget_expense_entry_count != 1 {
        return Err(AppError::State(format!(
            "workspace compatibility case v{schema_version} lost budget expense rows"
        )));
    }

    Ok(CompatibilityWorkspaceCaseReport {
        id: format!("workspace-schema-v{schema_version}"),
        source_schema_version: pre_upgrade_schema,
        upgraded_schema_version: post_upgrade_schema,
        workspace_path: relative_path(root, &workspace_path)?,
        status: "pass".into(),
        details: vec![
            format!("project_count={}", snapshot.project_count),
            format!("task_count={}", snapshot.task_count),
            format!("time_entry_count={}", snapshot.time_entry_count),
            format!("recurring_rule_count={}", snapshot.recurring_rule_count),
            format!("budget_category_count={}", snapshot.budget_category_count),
            format!(
                "budget_allocation_count={}",
                snapshot.budget_allocation_count
            ),
            format!(
                "budget_expense_entry_count={}",
                snapshot.budget_expense_entry_count
            ),
        ],
    })
}

fn run_supported_bundle_case(
    root: &Path,
    schema_version: u32,
) -> Result<CompatibilityBundleCaseReport, AppError> {
    let case_dir = root.join(format!("bundle-schema-v{schema_version}"));
    fs::create_dir_all(&case_dir)?;
    let workspace_path = case_dir.join("source.workspace.sqlite");
    let bundle_path = case_dir.join("project-transfer.900proj");
    let source = WorkspaceDatabase::create(&workspace_path, false, None)?;
    let project = source.create_project(
        ProjectCreateRequest {
            name: format!("Bundle schema v{schema_version}"),
            description: Some("Compatibility matrix source project".into()),
            template_id: None,
            budget_amount: None,
            budget_currency: None,
        },
        "compatibility-source",
    )?;
    let task = source.create_task(
        TaskCreateRequest {
            project_id: project.id.clone(),
            parent_id: None,
            title: "Import this bundle".into(),
            description: Some("Compatibility matrix validation task".into()),
            status: Some("todo".into()),
            priority: Some("high".into()),
            assignee_id: None,
            start_date: None,
            due_date: None,
            estimated_minutes: Some(45),
        },
        "compatibility-source",
    )?;
    source.start_timer(
        TimerStartRequest {
            task_id: task.id.clone(),
            member_id: None,
        },
        "compatibility-source",
    )?;
    source.stop_timer(
        TimerStopRequest {
            description: Some("compatibility timing sample".into()),
        },
        "compatibility-source",
    )?;

    if schema_version >= 2 {
        let category = source.create_budget_category(
            BudgetCategoryCreateRequest {
                project_id: project.id.clone(),
                name: "Compatibility".into(),
                amount_minor: 150_000,
                notes: Some("Compatibility matrix sample category".into()),
            },
            "compatibility-source",
        )?;
        let category_id = category.id.clone();
        source.create_budget_allocation(
            BudgetAllocationCreateRequest {
                project_id: project.id.clone(),
                category_id: category_id.clone(),
                donor_name: "Matrix Donor".into(),
                amount_minor: 100_000,
                notes: Some("Compatibility matrix sample allocation".into()),
            },
            "compatibility-source",
        )?;
        if schema_version >= 5 {
            source.create_budget_expense_entry(
                BudgetExpenseEntryCreateRequest {
                    project_id: project.id.clone(),
                    category_id,
                    donor_name: Some("Matrix Donor".into()),
                    description: "Compatibility matrix budget actual".into(),
                    amount_minor: 45_000,
                    spent_on: "2026-07-03".into(),
                    notes: Some("Portable actual sample".into()),
                },
                "compatibility-source",
            )?;
        }
    }

    if schema_version >= 3 {
        let attachment_source_path = case_dir.join("bundle-note.txt");
        fs::write(
            &attachment_source_path,
            "Compatibility matrix attachment.\nSafe for public fixture generation.\n",
        )?;
        source.create_attachment(
            AttachmentCreateRequest {
                project_id: project.id.clone(),
                task_id: Some(task.id),
                source_path: attachment_source_path.display().to_string(),
                file_name: Some("bundle-note.txt".into()),
            },
            "compatibility-source",
        )?;
    }

    source.export_project_bundle(ExportProjectBundleRequest {
        project_id: project.id,
        output_path: bundle_path.display().to_string(),
    })?;
    rewrite_bundle_for_schema(&bundle_path, schema_version)?;

    let target_workspace = case_dir.join("target.workspace.sqlite");
    let target = WorkspaceDatabase::create(&target_workspace, false, None)?;
    let result = target.import_project_bundle(
        ImportProjectBundleRequest {
            input_path: bundle_path.display().to_string(),
            resolutions: Vec::new(),
        },
        "compatibility-target",
    )?;
    let snapshot = snapshot_workspace(&target_workspace)?;

    if snapshot.project_count != 1 || snapshot.task_count != 1 || snapshot.time_entry_count != 1 {
        return Err(AppError::State(format!(
            "bundle compatibility case v{schema_version} produced unexpected counts"
        )));
    }
    if schema_version >= 2
        && (snapshot.budget_category_count != 1 || snapshot.budget_allocation_count != 1)
    {
        return Err(AppError::State(format!(
            "bundle compatibility case v{schema_version} lost budget rows"
        )));
    }
    if schema_version >= 5 && snapshot.budget_expense_entry_count != 1 {
        return Err(AppError::State(format!(
            "bundle compatibility case v{schema_version} lost budget expense rows"
        )));
    }
    if schema_version < 3 && snapshot.attachment_count != 0 {
        return Err(AppError::State(format!(
            "bundle compatibility case v{schema_version} should not import attachments"
        )));
    }
    if schema_version >= 3 && snapshot.attachment_count != 1 {
        return Err(AppError::State(
            "bundle compatibility case v3 should import one attachment".into(),
        ));
    }

    Ok(CompatibilityBundleCaseReport {
        id: format!("bundle-schema-v{schema_version}"),
        bundle_schema_version: schema_version,
        bundle_path: relative_path(root, &bundle_path)?,
        imported_project_id: result.project_id,
        status: "pass".into(),
        details: vec![
            format!("applied_entity_count={}", result.applied_entity_count),
            format!(
                "imported_change_log_count={}",
                result.imported_change_log_count
            ),
            format!("budget_category_count={}", snapshot.budget_category_count),
            format!(
                "budget_allocation_count={}",
                snapshot.budget_allocation_count
            ),
            format!(
                "budget_expense_entry_count={}",
                snapshot.budget_expense_entry_count
            ),
            format!("attachment_count={}", snapshot.attachment_count),
        ],
    })
}

fn run_unsupported_legacy_recurring_rule_case(
    root: &Path,
) -> Result<CompatibilityUnsupportedCaseReport, AppError> {
    let case_dir = root.join("workspace-schema-v1-legacy-recurring-rules");
    fs::create_dir_all(&case_dir)?;
    let workspace_path = case_dir.join("workspace.sqlite");
    let connection = Connection::open(&workspace_path)?;
    connection.execute_batch(MIGRATION_0001)?;

    let now = 1_710_000_100_000_i64;
    connection.execute(
        "INSERT INTO projects (
            id, name, description, status, template_id, budget_amount, budget_currency, metadata,
            device_id, version, deleted_at, created_by, updated_by, created_at, updated_at
         ) VALUES (?1, ?2, NULL, 'active', NULL, NULL, NULL, '{}', ?3, 1, NULL, NULL, NULL, ?4, ?4)",
        params!["legacy-project", "Legacy recurring workspace", "legacy-device", now],
    )?;
    connection.execute(
        "INSERT INTO recurring_task_rules (
            id, project_id, task_template_json, frequency, next_run, last_run, active
         ) VALUES (?1, ?2, ?3, ?4, ?5, NULL, 1)",
        params![
            "legacy-rule",
            "legacy-project",
            r#"{"title":"Old recurring rule"}"#,
            "weekly",
            now
        ],
    )?;
    connection.pragma_update(None, "user_version", 1_i64)?;

    let error = match WorkspaceDatabase::open(&workspace_path, false, None) {
        Ok(_) => {
            return Err(AppError::State(
                "legacy placeholder recurring rules should fail explicitly".into(),
            ))
        }
        Err(error) => error,
    };
    let message = error.to_string();
    if !message.contains(LEGACY_RECURRING_RULE_ERROR) {
        return Err(AppError::State(format!(
            "unexpected legacy recurring rule error: {message}"
        )));
    }

    Ok(CompatibilityUnsupportedCaseReport {
        id: "workspace-schema-v1-legacy-recurring-rules".into(),
        scope: "workspace".into(),
        source_schema_version: 1,
        status: "expected_failure".into(),
        workspace_path: relative_path(root, &workspace_path)?,
        details: vec![
            "Schema 1 placeholder recurring_task_rules rows are outside the supported upgrade contract.".into(),
            message,
        ],
    })
}

fn materialize_supported_workspace_fixture(
    workspace_path: &Path,
    schema_version: u32,
) -> Result<(), AppError> {
    let connection = Connection::open(workspace_path)?;
    match schema_version {
        1 => connection.execute_batch(MIGRATION_0001)?,
        2 => {
            connection.execute_batch(MIGRATION_0001)?;
            connection.execute_batch(MIGRATION_0002)?;
        }
        3 => {
            connection.execute_batch(MIGRATION_0001)?;
            connection.execute_batch(MIGRATION_0002)?;
            connection.execute_batch(MIGRATION_0003)?;
        }
        4 => {
            connection.execute_batch(MIGRATION_0001)?;
            connection.execute_batch(MIGRATION_0002)?;
            connection.execute_batch(MIGRATION_0003)?;
            connection.execute_batch(MIGRATION_0004)?;
        }
        5 => {
            connection.execute_batch(MIGRATION_0001)?;
            connection.execute_batch(MIGRATION_0002)?;
            connection.execute_batch(MIGRATION_0003)?;
            connection.execute_batch(MIGRATION_0004)?;
            connection.execute_batch(MIGRATION_0005)?;
        }
        6 => {
            connection.execute_batch(MIGRATION_0001)?;
            connection.execute_batch(MIGRATION_0002)?;
            connection.execute_batch(MIGRATION_0003)?;
            connection.execute_batch(MIGRATION_0004)?;
            connection.execute_batch(MIGRATION_0005)?;
            connection.execute_batch(MIGRATION_0006)?;
        }
        _ => {
            return Err(AppError::InvalidInput(format!(
                "unsupported compatibility schema version: {schema_version}"
            )))
        }
    }

    let now = 1_710_000_000_000_i64 + i64::from(schema_version) * 10_000;
    let project_id = format!("workspace-project-v{schema_version}");
    let task_id = format!("workspace-task-v{schema_version}");
    connection.execute(
        "INSERT INTO projects (
            id, name, description, status, template_id, budget_amount, budget_currency, metadata,
            device_id, version, deleted_at, created_by, updated_by, created_at, updated_at
         ) VALUES (?1, ?2, ?3, 'active', NULL, NULL, NULL, '{}', ?4, 1, NULL, NULL, NULL, ?5, ?5)",
        params![
            project_id,
            format!("Workspace schema v{schema_version}"),
            format!("Compatibility matrix source workspace for schema v{schema_version}"),
            format!("workspace-device-v{schema_version}"),
            now
        ],
    )?;

    match schema_version {
        1 => {
            connection.execute(
                "INSERT INTO tasks (
                    id, project_id, parent_id, title, description, status, priority, position, assignee_id,
                    start_date, due_date, estimated_minutes, metadata, device_id, version, deleted_at,
                    created_by, updated_by, created_at, updated_at
                 ) VALUES (?1, ?2, NULL, ?3, ?4, 'todo', 'high', 10, NULL, NULL, NULL, 30, '{}', ?5, 1, NULL, NULL, NULL, ?6, ?6)",
                params![
                    task_id,
                    project_id,
                    format!("Workspace task v{schema_version}"),
                    "Historical workspace compatibility task",
                    format!("workspace-device-v{schema_version}"),
                    now + 1
                ],
            )?;
        }
        2..=6 => {
            connection.execute(
                "INSERT INTO tasks (
                    id, project_id, parent_id, title, description, status, priority, position, assignee_id,
                    start_date, due_date, estimated_minutes, recurrence_rule_id, recurrence_key, metadata,
                    device_id, version, deleted_at, created_by, updated_by, created_at, updated_at
                 ) VALUES (?1, ?2, NULL, ?3, ?4, 'todo', 'high', 10, NULL, NULL, NULL, 30, NULL, NULL, '{}', ?5, 1, NULL, NULL, NULL, ?6, ?6)",
                params![
                    task_id,
                    project_id,
                    format!("Workspace task v{schema_version}"),
                    "Historical workspace compatibility task",
                    format!("workspace-device-v{schema_version}"),
                    now + 1
                ],
            )?;
        }
        _ => unreachable!(),
    }

    connection.execute(
        "INSERT INTO time_entries (
            id, task_id, member_id, started_at, ended_at, duration_ms, description, metadata,
            device_id, version, deleted_at, created_by, updated_by
         ) VALUES (?1, ?2, NULL, ?3, ?4, ?5, ?6, '{}', ?7, 1, NULL, NULL, NULL)",
        params![
            format!("workspace-time-v{schema_version}"),
            task_id,
            now + 2,
            now + 3,
            60_000_i64,
            "Historical workspace time entry",
            format!("workspace-device-v{schema_version}")
        ],
    )?;

    if schema_version >= 2 {
        connection.execute(
            "INSERT INTO recurring_task_rules (
                id, project_id, title, description, status, priority, assignee_id, estimated_minutes,
                frequency, interval_count, next_run_date, last_run_date, start_date_offset_days,
                due_date_offset_days, active, created_at, updated_at
             ) VALUES (?1, ?2, ?3, ?4, 'todo', 'medium', NULL, 30, 'weekly', 1, '2026-07-10', NULL, 0, 1, 1, ?5, ?5)",
            params![
                format!("workspace-rule-v{schema_version}"),
                project_id,
                format!("Workspace rule v{schema_version}"),
                "Historical workspace recurrence rule",
                now + 4
            ],
        )?;
        connection.execute(
            "INSERT INTO budget_categories (
                id, project_id, name, amount_minor, notes, sort_order, device_id, version,
                deleted_at, created_by, updated_by, created_at, updated_at
             ) VALUES (?1, ?2, ?3, 500000, ?4, 1, ?5, 1, NULL, NULL, NULL, ?6, ?6)",
            params![
                format!("workspace-budget-category-v{schema_version}"),
                project_id,
                format!("Budget category v{schema_version}"),
                "Historical workspace budget category",
                format!("workspace-device-v{schema_version}"),
                now + 5
            ],
        )?;
        connection.execute(
            "INSERT INTO budget_allocations (
                id, project_id, category_id, donor_name, amount_minor, notes, device_id, version,
                deleted_at, created_by, updated_by, created_at, updated_at
             ) VALUES (?1, ?2, ?3, 'Compatibility donor', 300000, ?4, ?5, 1, NULL, NULL, NULL, ?6, ?6)",
            params![
                format!("workspace-budget-allocation-v{schema_version}"),
                project_id,
                format!("workspace-budget-category-v{schema_version}"),
                "Historical workspace budget allocation",
                format!("workspace-device-v{schema_version}"),
                now + 6
            ],
        )?;
    }

    if schema_version >= 4 {
        connection.execute(
            "INSERT INTO project_work_calendars (
                id, project_id, name, working_weekdays_json, holiday_dates_json,
                default_daily_capacity_minutes, device_id, version, deleted_at, created_by,
                updated_by, created_at, updated_at
             ) VALUES (?1, ?2, 'Compatibility calendar', '[0,1,2,3,4]', '[\"2026-07-11\"]', 420, ?3, 1, NULL, NULL, NULL, ?4, ?4)",
            params![
                format!("workspace-calendar-v{schema_version}"),
                project_id,
                format!("workspace-device-v{schema_version}"),
                now + 7
            ],
        )?;
    }

    if schema_version >= 5 {
        connection.execute(
            "INSERT INTO budget_expense_entries (
                id, project_id, category_id, donor_name, description, amount_minor, spent_on,
                notes, device_id, version, deleted_at, created_by, updated_by, created_at,
                updated_at
             ) VALUES (?1, ?2, ?3, 'Compatibility donor', ?4, 125000, '2026-07-03', NULL, ?5, 1, NULL, NULL, NULL, ?6, ?6)",
            params![
                format!("workspace-budget-expense-v{schema_version}"),
                project_id,
                format!("workspace-budget-category-v{schema_version}"),
                "Historical workspace budget expense",
                format!("workspace-device-v{schema_version}"),
                now + 8
            ],
        )?;
    }

    connection.pragma_update(None, "user_version", i64::from(schema_version))?;
    Ok(())
}

fn rewrite_bundle_for_schema(bundle_path: &Path, schema_version: u32) -> Result<(), AppError> {
    let (mut manifest, mut payload, mut bundle_files) = read_bundle_archive(bundle_path)?;
    manifest.schema_version = schema_version;

    downgrade_payload_for_schema(&mut payload, schema_version)?;
    if schema_version < 3 {
        bundle_files.retain(|path, _| !path.starts_with("attachments/"));
    }
    bundle_files.insert(
        "payload.json".into(),
        serde_json::to_vec_pretty(&payload).map_err(|error| AppError::State(error.to_string()))?,
    );
    manifest.files = bundle_files
        .iter()
        .map(|(path, bytes)| crate::models::ManifestFileEntry {
            path: path.clone(),
            sha256: sha256_hex(bytes),
            bytes: bytes.len(),
        })
        .collect();
    let manifest_bytes =
        serde_json::to_vec_pretty(&manifest).map_err(|error| AppError::State(error.to_string()))?;
    write_bundle_archive(bundle_path, &manifest_bytes, &bundle_files)
}

fn downgrade_payload_for_schema(payload: &mut Value, schema_version: u32) -> Result<(), AppError> {
    let object = payload
        .as_object_mut()
        .ok_or_else(|| AppError::State("bundle payload must be a JSON object".into()))?;

    if schema_version < 3 {
        object.remove("attachments");
    }
    if schema_version < 4 {
        object.remove("project_work_calendars");
        object.remove("project_capacity_profiles");
    }
    if schema_version < 5 {
        object.remove("budget_expense_entries");
    }
    if schema_version < 2 {
        object.remove("budget_categories");
        object.remove("budget_allocations");
        if let Some(tasks) = object.get_mut("tasks").and_then(Value::as_array_mut) {
            for task in tasks {
                if let Some(task_object) = task.as_object_mut() {
                    task_object.remove("recurrence_rule_id");
                    task_object.remove("recurrence_key");
                }
            }
        }
    }
    Ok(())
}

fn read_bundle_archive(
    bundle_path: &Path,
) -> Result<(ExportManifest, Value, BTreeMap<String, Vec<u8>>), AppError> {
    let file = fs::File::open(bundle_path)?;
    let mut archive =
        ZipArchive::new(file).map_err(|error| AppError::InvalidInput(error.to_string()))?;
    let mut manifest_bytes = Vec::new();
    archive
        .by_name("manifest.json")
        .map_err(|error| AppError::InvalidInput(error.to_string()))?
        .read_to_end(&mut manifest_bytes)?;
    let manifest: ExportManifest = serde_json::from_slice(&manifest_bytes)
        .map_err(|error| AppError::InvalidInput(error.to_string()))?;

    let mut bundle_files = BTreeMap::new();
    let mut payload = None;
    for index in 0..archive.len() {
        let mut entry = archive
            .by_index(index)
            .map_err(|error| AppError::InvalidInput(error.to_string()))?;
        let name = entry
            .name()
            .map_err(|error| AppError::InvalidInput(error.to_string()))?
            .into_owned();
        if name == "manifest.json" {
            continue;
        }
        let mut bytes = Vec::new();
        entry.read_to_end(&mut bytes)?;
        if name == "payload.json" {
            payload = Some(
                serde_json::from_slice(&bytes)
                    .map_err(|error| AppError::InvalidInput(error.to_string()))?,
            );
        }
        bundle_files.insert(name, bytes);
    }

    let payload = payload
        .ok_or_else(|| AppError::InvalidInput("bundle archive is missing payload.json".into()))?;
    Ok((manifest, payload, bundle_files))
}

fn write_bundle_archive(
    bundle_path: &Path,
    manifest_bytes: &[u8],
    bundle_files: &BTreeMap<String, Vec<u8>>,
) -> Result<(), AppError> {
    let file = fs::File::create(bundle_path)?;
    let mut archive = ZipWriter::new(file);
    let options = SimpleFileOptions::default().compression_method(CompressionMethod::Deflated);
    archive.start_file("manifest.json", options)?;
    archive.write_all(manifest_bytes)?;
    for (path, bytes) in bundle_files {
        archive.start_file(path, options)?;
        archive.write_all(bytes)?;
    }
    archive
        .finish()
        .map_err(|error| AppError::InvalidInput(error.to_string()))?;
    Ok(())
}

fn snapshot_workspace(workspace_path: &Path) -> Result<WorkspaceSnapshot, AppError> {
    let connection = Connection::open(workspace_path)?;
    Ok(WorkspaceSnapshot {
        project_count: count_live_rows(&connection, "projects")?,
        task_count: count_live_rows(&connection, "tasks")?,
        time_entry_count: count_live_rows(&connection, "time_entries")?,
        recurring_rule_count: count_active_recurring_rules(&connection)?,
        budget_category_count: count_optional_live_rows(&connection, "budget_categories")?,
        budget_allocation_count: count_optional_live_rows(&connection, "budget_allocations")?,
        budget_expense_entry_count: count_optional_live_rows(
            &connection,
            "budget_expense_entries",
        )?,
        attachment_count: count_optional_live_rows(&connection, "attachments")?,
    })
}

fn count_live_rows(connection: &Connection, table: &str) -> Result<i64, AppError> {
    connection
        .query_row(
            &format!("SELECT COUNT(*) FROM {table} WHERE deleted_at IS NULL"),
            [],
            |row| row.get(0),
        )
        .map_err(Into::into)
}

fn count_active_recurring_rules(connection: &Connection) -> Result<i64, AppError> {
    let exists: i64 = connection.query_row(
        "SELECT COUNT(*) FROM sqlite_master WHERE type = 'table' AND name = 'recurring_task_rules'",
        [],
        |row| row.get(0),
    )?;
    if exists == 0 {
        return Ok(0);
    }
    connection
        .query_row(
            "SELECT COUNT(*) FROM recurring_task_rules WHERE active = 1",
            [],
            |row| row.get(0),
        )
        .map_err(Into::into)
}

fn count_optional_live_rows(connection: &Connection, table: &str) -> Result<i64, AppError> {
    let exists: i64 = connection.query_row(
        "SELECT COUNT(*) FROM sqlite_master WHERE type = 'table' AND name = ?1",
        [table],
        |row| row.get(0),
    )?;
    if exists == 0 {
        return Ok(0);
    }
    count_live_rows(connection, table)
}

fn read_user_version(workspace_path: &Path) -> Result<u32, AppError> {
    let connection = Connection::open(workspace_path)?;
    let version: i64 = connection.query_row("PRAGMA user_version", [], |row| row.get(0))?;
    Ok(version as u32)
}

fn prepare_root(root: &Path, force: bool) -> Result<(), AppError> {
    if root.exists() {
        if !force {
            return Err(AppError::InvalidInput(format!(
                "compatibility matrix root already exists: {} (rerun with --force to replace it)",
                root.display()
            )));
        }
        remove_path(root)?;
    }
    fs::create_dir_all(root)?;
    Ok(())
}

fn remove_path(path: &Path) -> Result<(), AppError> {
    match fs::metadata(path) {
        Ok(metadata) if metadata.is_dir() => fs::remove_dir_all(path)?,
        Ok(_) => fs::remove_file(path)?,
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => {}
        Err(error) => return Err(error.into()),
    }
    Ok(())
}

fn relative_path(root: &Path, path: &Path) -> Result<String, AppError> {
    let relative = path.strip_prefix(root).map_err(|_| {
        AppError::State("path should live under the compatibility matrix root".into())
    })?;
    Ok(relative.display().to_string())
}

fn sha256_hex(bytes: &[u8]) -> String {
    let digest = Sha256::digest(bytes);
    digest.iter().map(|byte| format!("{byte:02x}")).collect()
}

fn write_json<T: Serialize>(path: &Path, value: &T) -> Result<(), AppError> {
    let bytes =
        serde_json::to_vec_pretty(value).map_err(|error| AppError::State(error.to_string()))?;
    fs::write(path, bytes)?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use tempfile::TempDir;

    use super::{run_compatibility_matrix, LATEST_SCHEMA_VERSION};

    #[test]
    fn builds_compatibility_matrix_report() {
        let temp_dir = TempDir::new().expect("temp dir");
        let root = temp_dir.path().join("compatibility-matrix");

        let report = run_compatibility_matrix(&root, true).expect("run compatibility matrix");

        assert_eq!(
            report.supported_workspace_cases.len(),
            LATEST_SCHEMA_VERSION as usize
        );
        assert_eq!(
            report.supported_bundle_cases.len(),
            LATEST_SCHEMA_VERSION as usize
        );
        assert_eq!(report.unsupported_cases.len(), 1);
        assert!(root.join("report.json").exists());
        assert!(report
            .unsupported_cases
            .iter()
            .any(|case| case.status == "expected_failure"));
    }
}
