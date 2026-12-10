use std::{
    fs,
    path::{Path, PathBuf},
    time::{SystemTime, UNIX_EPOCH},
};

use serde::{de::DeserializeOwned, Deserialize, Serialize};

use crate::{
    db::{build_bundle_attachment_preview, WorkspaceDatabase},
    error::AppError,
    models::{
        AttachmentCreateRequest, AttachmentUpdateRequest, ExportProjectBundleRequest,
        ImportProjectBundleRequest, ProjectCreateRequest, TaskCreateRequest, TimerStartRequest,
        TimerStopRequest,
    },
};

const FIXTURE_LIBRARY_VERSION: u32 = 1;
const DEFAULT_TRANSFER_FIXTURE_ROOT: &str = "artifacts/transfer-fixtures";

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TransferFixtureCatalog {
    pub version: u32,
    pub root: String,
    pub fixtures: Vec<TransferFixtureCatalogEntry>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TransferFixtureCatalogEntry {
    pub id: String,
    pub description: String,
    pub scenario_path: String,
    pub generated_paths: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
enum TransferFixtureScenario {
    Roundtrip(RoundtripFixtureScenario),
    AttachmentConflict(AttachmentConflictFixtureScenario),
    StaleAttachmentRepair(StaleAttachmentRepairFixtureScenario),
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct RoundtripFixtureScenario {
    pub workspace_path: String,
    pub bundle_path: String,
    pub project_id: String,
    pub attachment_id: String,
    pub expected_task_count: usize,
    pub expected_attachment_count: usize,
    pub expected_time_entry_count: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct AttachmentConflictFixtureScenario {
    pub workspace_path: String,
    pub bundle_path: String,
    pub project_id: String,
    pub attachment_id: String,
    pub conflict_report_path: String,
    pub expected_conflict_count: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct StaleAttachmentRepairFixtureScenario {
    pub workspace_path: String,
    pub project_id: String,
    pub attachment_id: String,
    pub fallback_task_id: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct TransferFixtureSmokeReport {
    pub version: u32,
    pub root: String,
    pub fixtures: Vec<TransferFixtureSmokeEntry>,
}

#[derive(Debug, Clone, Serialize)]
pub struct TransferFixtureSmokeEntry {
    pub id: String,
    pub status: String,
    pub details: Vec<String>,
}

pub fn default_transfer_fixture_root() -> PathBuf {
    PathBuf::from(DEFAULT_TRANSFER_FIXTURE_ROOT)
}

pub fn write_transfer_fixture_library(
    root: &Path,
    force: bool,
) -> Result<TransferFixtureCatalog, AppError> {
    prepare_fixture_root(root, force)?;

    let fixtures = vec![
        write_roundtrip_fixture(root)?,
        write_attachment_conflict_fixture(root)?,
        write_stale_attachment_repair_fixture(root)?,
    ];
    let catalog = TransferFixtureCatalog {
        version: FIXTURE_LIBRARY_VERSION,
        root: root.display().to_string(),
        fixtures,
    };

    write_json(&root.join("catalog.json"), &catalog)?;
    Ok(catalog)
}

pub fn smoke_transfer_fixture_library(root: &Path) -> Result<TransferFixtureSmokeReport, AppError> {
    let catalog: TransferFixtureCatalog = read_json(&root.join("catalog.json"))?;
    let mut fixtures = Vec::with_capacity(catalog.fixtures.len());

    for entry in &catalog.fixtures {
        let scenario_path = root.join(&entry.scenario_path);
        let scenario: TransferFixtureScenario = read_json(&scenario_path)?;
        let report = match scenario {
            TransferFixtureScenario::Roundtrip(roundtrip) => {
                smoke_roundtrip_fixture(root, &entry.id, &roundtrip)?
            }
            TransferFixtureScenario::AttachmentConflict(conflict) => {
                smoke_attachment_conflict_fixture(root, &entry.id, &conflict)?
            }
            TransferFixtureScenario::StaleAttachmentRepair(repair) => {
                smoke_stale_attachment_repair_fixture(root, &entry.id, &repair)?
            }
        };
        fixtures.push(report);
    }

    Ok(TransferFixtureSmokeReport {
        version: FIXTURE_LIBRARY_VERSION,
        root: root.display().to_string(),
        fixtures,
    })
}

fn prepare_fixture_root(root: &Path, force: bool) -> Result<(), AppError> {
    if root.exists() {
        if !force {
            return Err(AppError::InvalidInput(format!(
                "fixture root already exists: {} (rerun with --force to replace it)",
                root.display()
            )));
        }
        remove_path(root)?;
    }
    fs::create_dir_all(root)?;
    Ok(())
}

fn write_roundtrip_fixture(root: &Path) -> Result<TransferFixtureCatalogEntry, AppError> {
    let fixture_dir = root.join("roundtrip-basic");
    fs::create_dir_all(&fixture_dir)?;

    let workspace_path = fixture_dir.join("source.workspace.sqlite");
    let bundle_path = fixture_dir.join("project-transfer.900proj");
    let note_path = fixture_dir.join("roundtrip-note.txt");
    let scenario_path = fixture_dir.join("scenario.json");

    fs::write(
        &note_path,
        "Round-trip fixture note.\nThis attachment is safe for open-source reproduction.\n",
    )?;

    let db = WorkspaceDatabase::create(&workspace_path, false, None)?;
    let project = db.create_project(
        ProjectCreateRequest {
            name: "Fixture Roundtrip".into(),
            description: Some("Portable round-trip sample workspace".into()),
            template_id: None,
            budget_amount: None,
            budget_currency: None,
        },
        "fixture-roundtrip",
    )?;
    let task = db.create_task(
        TaskCreateRequest {
            project_id: project.id.clone(),
            parent_id: None,
            title: "Verify import round-trip".into(),
            description: Some("Confirms portable bundle replay for maintainers.".into()),
            status: Some("todo".into()),
            priority: Some("high".into()),
            assignee_id: None,
            start_date: None,
            due_date: None,
            estimated_minutes: Some(30),
        },
        "fixture-roundtrip",
    )?;
    db.start_timer(
        TimerStartRequest {
            task_id: task.id.clone(),
            member_id: None,
        },
        "fixture-roundtrip",
    )?;
    db.stop_timer(
        TimerStopRequest {
            description: Some("fixture portable work".into()),
        },
        "fixture-roundtrip",
    )?;
    let attachment = db.create_attachment(
        AttachmentCreateRequest {
            project_id: project.id.clone(),
            task_id: Some(task.id.clone()),
            source_path: note_path.display().to_string(),
            file_name: Some("roundtrip-note.txt".into()),
        },
        "fixture-roundtrip",
    )?;
    db.export_project_bundle(ExportProjectBundleRequest {
        project_id: project.id.clone(),
        output_path: bundle_path.display().to_string(),
    })?;

    let scenario = TransferFixtureScenario::Roundtrip(RoundtripFixtureScenario {
        workspace_path: relative_path(root, &workspace_path)?,
        bundle_path: relative_path(root, &bundle_path)?,
        project_id: project.id,
        attachment_id: attachment.id,
        expected_task_count: 1,
        expected_attachment_count: 1,
        expected_time_entry_count: 1,
    });
    write_json(&scenario_path, &scenario)?;

    Ok(TransferFixtureCatalogEntry {
        id: "roundtrip-basic".into(),
        description: "A clean project bundle round-trip with one task, one time entry, and one local attachment."
            .into(),
        scenario_path: relative_path(root, &scenario_path)?,
        generated_paths: vec![
            relative_path(root, &workspace_path)?,
            relative_path(root, &attachment_sidecar_path(&workspace_path))?,
            relative_path(root, &bundle_path)?,
            relative_path(root, &note_path)?,
            relative_path(root, &scenario_path)?,
        ],
    })
}

fn write_attachment_conflict_fixture(root: &Path) -> Result<TransferFixtureCatalogEntry, AppError> {
    let fixture_dir = root.join("attachment-conflict-review");
    fs::create_dir_all(&fixture_dir)?;

    let source_workspace = fixture_dir.join("source.workspace.sqlite");
    let target_workspace = fixture_dir.join("target.workspace.sqlite");
    let seed_path = fixture_dir.join("attachment-conflict-note.txt");
    let bundle_path = fixture_dir.join("incoming.project-bundle.900proj");
    let report_path = fixture_dir.join("conflict-report.json");
    let scenario_path = fixture_dir.join("scenario.json");

    fs::write(
        &seed_path,
        "Attachment conflict fixture.\nThe bytes stay stable while task placement diverges.\n",
    )?;

    let source = WorkspaceDatabase::create(&source_workspace, false, None)?;
    let target = WorkspaceDatabase::create(&target_workspace, false, None)?;

    let project = source.create_project(
        ProjectCreateRequest {
            name: "Attachment Conflict".into(),
            description: Some("Public import-review conflict fixture".into()),
            template_id: None,
            budget_amount: None,
            budget_currency: None,
        },
        "fixture-source",
    )?;
    let local_task = source.create_task(
        TaskCreateRequest {
            project_id: project.id.clone(),
            parent_id: None,
            title: "Local bucket".into(),
            description: None,
            status: Some("todo".into()),
            priority: Some("medium".into()),
            assignee_id: None,
            start_date: None,
            due_date: None,
            estimated_minutes: None,
        },
        "fixture-source",
    )?;
    let incoming_task = source.create_task(
        TaskCreateRequest {
            project_id: project.id.clone(),
            parent_id: None,
            title: "Incoming bucket".into(),
            description: None,
            status: Some("todo".into()),
            priority: Some("medium".into()),
            assignee_id: None,
            start_date: None,
            due_date: None,
            estimated_minutes: None,
        },
        "fixture-source",
    )?;
    let attachment = source.create_attachment(
        AttachmentCreateRequest {
            project_id: project.id.clone(),
            task_id: Some(local_task.id.clone()),
            source_path: seed_path.display().to_string(),
            file_name: Some("attachment-conflict-note.txt".into()),
        },
        "fixture-source",
    )?;

    let seed_bundle = fixture_dir.join("seed.project-bundle.900proj");
    source.export_project_bundle(ExportProjectBundleRequest {
        project_id: project.id.clone(),
        output_path: seed_bundle.display().to_string(),
    })?;
    target.import_project_bundle(
        ImportProjectBundleRequest {
            input_path: seed_bundle.display().to_string(),
            resolutions: Vec::new(),
        },
        "fixture-target",
    )?;
    remove_path(&seed_bundle)?;

    target.update_attachment(
        AttachmentUpdateRequest {
            id: attachment.id.clone(),
            project_id: project.id.clone(),
            task_id: None,
        },
        "fixture-target",
    )?;
    source.update_attachment(
        AttachmentUpdateRequest {
            id: attachment.id.clone(),
            project_id: project.id.clone(),
            task_id: Some(incoming_task.id.clone()),
        },
        "fixture-source",
    )?;

    source.export_project_bundle(ExportProjectBundleRequest {
        project_id: project.id.clone(),
        output_path: bundle_path.display().to_string(),
    })?;
    let conflict_report = target.import_project_bundle(
        ImportProjectBundleRequest {
            input_path: bundle_path.display().to_string(),
            resolutions: Vec::new(),
        },
        "fixture-target",
    )?;
    write_json(&report_path, &conflict_report)?;

    let scenario = TransferFixtureScenario::AttachmentConflict(AttachmentConflictFixtureScenario {
        workspace_path: relative_path(root, &target_workspace)?,
        bundle_path: relative_path(root, &bundle_path)?,
        project_id: project.id,
        attachment_id: attachment.id,
        conflict_report_path: relative_path(root, &report_path)?,
        expected_conflict_count: conflict_report.conflicts.len(),
    });
    write_json(&scenario_path, &scenario)?;

    Ok(TransferFixtureCatalogEntry {
        id: "attachment-conflict-review".into(),
        description:
            "A reviewed attachment edit conflict where local and incoming task placement diverge."
                .into(),
        scenario_path: relative_path(root, &scenario_path)?,
        generated_paths: vec![
            relative_path(root, &source_workspace)?,
            relative_path(root, &attachment_sidecar_path(&source_workspace))?,
            relative_path(root, &target_workspace)?,
            relative_path(root, &attachment_sidecar_path(&target_workspace))?,
            relative_path(root, &bundle_path)?,
            relative_path(root, &report_path)?,
            relative_path(root, &seed_path)?,
            relative_path(root, &scenario_path)?,
        ],
    })
}

fn write_stale_attachment_repair_fixture(
    root: &Path,
) -> Result<TransferFixtureCatalogEntry, AppError> {
    let fixture_dir = root.join("stale-attachment-repair");
    fs::create_dir_all(&fixture_dir)?;

    let workspace_path = fixture_dir.join("repair.workspace.sqlite");
    let seed_path = fixture_dir.join("stale-attachment-note.txt");
    let scenario_path = fixture_dir.join("scenario.json");

    fs::write(
        &seed_path,
        "Stale attachment repair fixture.\nThe original task is deleted after the attachment is created.\n",
    )?;

    let db = WorkspaceDatabase::create(&workspace_path, false, None)?;
    let project = db.create_project(
        ProjectCreateRequest {
            name: "Stale Attachment Repair".into(),
            description: Some("Attachment task reassignment fixture".into()),
            template_id: None,
            budget_amount: None,
            budget_currency: None,
        },
        "fixture-repair",
    )?;
    let deleted_task = db.create_task(
        TaskCreateRequest {
            project_id: project.id.clone(),
            parent_id: None,
            title: "Original task".into(),
            description: None,
            status: Some("todo".into()),
            priority: Some("medium".into()),
            assignee_id: None,
            start_date: None,
            due_date: None,
            estimated_minutes: None,
        },
        "fixture-repair",
    )?;
    let fallback_task = db.create_task(
        TaskCreateRequest {
            project_id: project.id.clone(),
            parent_id: None,
            title: "Fallback task".into(),
            description: None,
            status: Some("todo".into()),
            priority: Some("medium".into()),
            assignee_id: None,
            start_date: None,
            due_date: None,
            estimated_minutes: None,
        },
        "fixture-repair",
    )?;
    let attachment = db.create_attachment(
        AttachmentCreateRequest {
            project_id: project.id.clone(),
            task_id: Some(deleted_task.id.clone()),
            source_path: seed_path.display().to_string(),
            file_name: Some("stale-attachment-note.txt".into()),
        },
        "fixture-repair",
    )?;
    drop(db);
    let deleted_at = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .expect("system clock should be after unix epoch")
        .as_millis() as i64;
    let legacy_connection = rusqlite::Connection::open(&workspace_path)?;
    legacy_connection.execute(
        "UPDATE tasks SET deleted_at = ?1 WHERE id = ?2",
        rusqlite::params![deleted_at, deleted_task.id],
    )?;

    let scenario =
        TransferFixtureScenario::StaleAttachmentRepair(StaleAttachmentRepairFixtureScenario {
            workspace_path: relative_path(root, &workspace_path)?,
            project_id: project.id,
            attachment_id: attachment.id,
            fallback_task_id: fallback_task.id,
        });
    write_json(&scenario_path, &scenario)?;

    Ok(TransferFixtureCatalogEntry {
        id: "stale-attachment-repair".into(),
        description:
            "A workspace fixture where a live attachment still points at a deleted task until it is reassigned."
                .into(),
        scenario_path: relative_path(root, &scenario_path)?,
        generated_paths: vec![
            relative_path(root, &workspace_path)?,
            relative_path(root, &attachment_sidecar_path(&workspace_path))?,
            relative_path(root, &seed_path)?,
            relative_path(root, &scenario_path)?,
        ],
    })
}

fn smoke_roundtrip_fixture(
    root: &Path,
    fixture_id: &str,
    scenario: &RoundtripFixtureScenario,
) -> Result<TransferFixtureSmokeEntry, AppError> {
    let workspace_path = root.join(&scenario.workspace_path);
    let bundle_path = root.join(&scenario.bundle_path);
    let source = WorkspaceDatabase::open(&workspace_path, false, None)?;
    let preview = source.preview_attachment(&scenario.attachment_id)?;
    if preview.kind != "text" {
        return Err(AppError::State(format!(
            "{fixture_id} expected a text preview, received {}",
            preview.kind
        )));
    }

    let temp_root = make_smoke_temp_root(fixture_id)?;
    let target_path = temp_root.join("imported.workspace.sqlite");
    let target = WorkspaceDatabase::create(&target_path, false, None)?;
    let import = target.import_project_bundle(
        ImportProjectBundleRequest {
            input_path: bundle_path.display().to_string(),
            resolutions: Vec::new(),
        },
        "fixture-smoke",
    )?;
    if !import.conflicts.is_empty() {
        return Err(AppError::State(format!(
            "{fixture_id} expected no conflicts but found {}",
            import.conflicts.len()
        )));
    }

    let task_count = target.list_tasks(&scenario.project_id)?.len();
    let attachment_count = target.list_attachments(&scenario.project_id)?.len();
    let time_entry_count = target.list_time_entries(&scenario.project_id)?.len();

    if task_count != scenario.expected_task_count {
        return Err(AppError::State(format!(
            "{fixture_id} expected {} tasks, found {task_count}",
            scenario.expected_task_count
        )));
    }
    if attachment_count != scenario.expected_attachment_count {
        return Err(AppError::State(format!(
            "{fixture_id} expected {} attachments, found {attachment_count}",
            scenario.expected_attachment_count
        )));
    }
    if time_entry_count != scenario.expected_time_entry_count {
        return Err(AppError::State(format!(
            "{fixture_id} expected {} time entries, found {time_entry_count}",
            scenario.expected_time_entry_count
        )));
    }

    let details = vec![
        format!(
            "Imported project {} with no conflicts.",
            scenario.project_id
        ),
        format!("Local attachment preview kind: {}", preview.kind),
        format!(
            "Counts matched: {} task(s), {} attachment(s), {} time entr(y/ies).",
            task_count, attachment_count, time_entry_count
        ),
    ];
    remove_path(&temp_root)?;

    Ok(TransferFixtureSmokeEntry {
        id: fixture_id.into(),
        status: "ok".into(),
        details,
    })
}

fn smoke_attachment_conflict_fixture(
    root: &Path,
    fixture_id: &str,
    scenario: &AttachmentConflictFixtureScenario,
) -> Result<TransferFixtureSmokeEntry, AppError> {
    let workspace_path = root.join(&scenario.workspace_path);
    let bundle_path = root.join(&scenario.bundle_path);
    let target = WorkspaceDatabase::open(&workspace_path, false, None)?;
    let import = target.import_project_bundle(
        ImportProjectBundleRequest {
            input_path: bundle_path.display().to_string(),
            resolutions: Vec::new(),
        },
        "fixture-smoke",
    )?;
    if import.conflicts.len() != scenario.expected_conflict_count {
        return Err(AppError::State(format!(
            "{fixture_id} expected {} conflict(s), found {}",
            scenario.expected_conflict_count,
            import.conflicts.len()
        )));
    }

    let conflict = import
        .conflicts
        .iter()
        .find(|entry| {
            entry.entity_type == "attachments" && entry.entity_id == scenario.attachment_id
        })
        .ok_or_else(|| {
            AppError::State(format!(
                "{fixture_id} did not return the expected attachment conflict"
            ))
        })?;
    let incoming_attachment = conflict.incoming_attachment.as_ref().ok_or_else(|| {
        AppError::State(format!(
            "{fixture_id} did not return incoming attachment metadata"
        ))
    })?;
    let local_preview = target.preview_attachment(&scenario.attachment_id)?;
    let incoming_preview =
        build_bundle_attachment_preview(bundle_path.as_path(), incoming_attachment)?;
    if local_preview.kind != "text" || incoming_preview.kind != "text" {
        return Err(AppError::State(format!(
            "{fixture_id} expected text previews for both local and incoming attachment"
        )));
    }

    Ok(TransferFixtureSmokeEntry {
        id: fixture_id.into(),
        status: "ok".into(),
        details: vec![
            format!(
                "Detected {} reviewed attachment conflict.",
                import.conflicts.len()
            ),
            format!("Local preview kind: {}.", local_preview.kind),
            format!("Incoming preview kind: {}.", incoming_preview.kind),
        ],
    })
}

fn smoke_stale_attachment_repair_fixture(
    root: &Path,
    fixture_id: &str,
    scenario: &StaleAttachmentRepairFixtureScenario,
) -> Result<TransferFixtureSmokeEntry, AppError> {
    let temp_root = make_smoke_temp_root(fixture_id)?;
    let source_workspace = root.join(&scenario.workspace_path);
    let staged_workspace = temp_root.join("repair.workspace.sqlite");
    copy_workspace_fixture(&source_workspace, &staged_workspace)?;

    let db = WorkspaceDatabase::open(&staged_workspace, false, None)?;
    let before = db
        .list_attachments(&scenario.project_id)?
        .into_iter()
        .find(|entry| entry.id == scenario.attachment_id)
        .ok_or_else(|| {
            AppError::State(format!(
                "{fixture_id} is missing the stale attachment before repair"
            ))
        })?;
    if before.task_id.is_none() || before.task_title.is_some() {
        return Err(AppError::State(format!(
            "{fixture_id} expected a stale task attachment before repair"
        )));
    }

    let updated = db.update_attachment(
        AttachmentUpdateRequest {
            id: scenario.attachment_id.clone(),
            project_id: scenario.project_id.clone(),
            task_id: Some(scenario.fallback_task_id.clone()),
        },
        "fixture-smoke",
    )?;
    if updated.task_id.as_deref() != Some(scenario.fallback_task_id.as_str()) {
        return Err(AppError::State(format!(
            "{fixture_id} did not persist the fallback task assignment"
        )));
    }
    if updated.task_title.is_none() {
        return Err(AppError::State(format!(
            "{fixture_id} did not resolve the repaired task title"
        )));
    }

    let details = vec![
        format!(
            "Detected stale attachment with missing task title for {}.",
            before.id
        ),
        format!(
            "Repaired attachment now points at {} ({:?}).",
            scenario.fallback_task_id, updated.task_title
        ),
    ];
    remove_path(&temp_root)?;

    Ok(TransferFixtureSmokeEntry {
        id: fixture_id.into(),
        status: "ok".into(),
        details,
    })
}

fn write_json<T: Serialize>(path: &Path, value: &T) -> Result<(), AppError> {
    let bytes =
        serde_json::to_vec_pretty(value).map_err(|error| AppError::State(error.to_string()))?;
    fs::write(path, bytes)?;
    Ok(())
}

fn read_json<T: DeserializeOwned>(path: &Path) -> Result<T, AppError> {
    let bytes = fs::read(path)?;
    serde_json::from_slice(&bytes).map_err(|error| AppError::State(error.to_string()))
}

fn relative_path(root: &Path, path: &Path) -> Result<String, AppError> {
    Ok(path
        .strip_prefix(root)
        .map_err(|error| AppError::State(error.to_string()))?
        .display()
        .to_string())
}

fn attachment_sidecar_path(workspace_path: &Path) -> PathBuf {
    PathBuf::from(format!("{}.attachments", workspace_path.display()))
}

fn make_smoke_temp_root(fixture_id: &str) -> Result<PathBuf, AppError> {
    let path = std::env::temp_dir().join(format!(
        "900project-{fixture_id}-{}",
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map_err(|error| AppError::State(error.to_string()))?
            .as_millis()
    ));
    fs::create_dir_all(&path)?;
    Ok(path)
}

fn copy_workspace_fixture(
    source_workspace: &Path,
    target_workspace: &Path,
) -> Result<(), AppError> {
    if let Some(parent) = target_workspace.parent() {
        fs::create_dir_all(parent)?;
    }
    fs::copy(source_workspace, target_workspace)?;

    let source_sidecar = attachment_sidecar_path(source_workspace);
    if source_sidecar.exists() {
        copy_directory_recursive(&source_sidecar, &attachment_sidecar_path(target_workspace))?;
    }
    Ok(())
}

fn copy_directory_recursive(source: &Path, target: &Path) -> Result<(), AppError> {
    fs::create_dir_all(target)?;
    for entry in fs::read_dir(source)? {
        let entry = entry?;
        let source_path = entry.path();
        let target_path = target.join(entry.file_name());
        if entry.file_type()?.is_dir() {
            copy_directory_recursive(&source_path, &target_path)?;
        } else {
            if let Some(parent) = target_path.parent() {
                fs::create_dir_all(parent)?;
            }
            fs::copy(source_path, target_path)?;
        }
    }
    Ok(())
}

fn remove_path(path: &Path) -> Result<(), AppError> {
    if path.is_dir() {
        fs::remove_dir_all(path)?;
    } else if path.exists() {
        fs::remove_file(path)?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use tempfile::TempDir;

    use super::{smoke_transfer_fixture_library, write_transfer_fixture_library};

    #[test]
    fn generates_and_smokes_transfer_fixture_library() {
        let temp_dir = TempDir::new().expect("temp dir");
        let root = temp_dir.path().join("transfer-fixtures");

        let catalog =
            write_transfer_fixture_library(&root, false).expect("write transfer fixture library");
        assert_eq!(catalog.fixtures.len(), 3);

        let smoke = smoke_transfer_fixture_library(&root).expect("smoke transfer fixture library");
        assert_eq!(smoke.fixtures.len(), 3);
        assert!(smoke.fixtures.iter().all(|entry| entry.status == "ok"));
    }
}
