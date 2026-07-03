use std::{
    collections::BTreeMap,
    fs,
    io::{Read, Write},
    path::{Path, PathBuf},
    time::{SystemTime, UNIX_EPOCH},
};

use serde::Serialize;
use zip::{write::SimpleFileOptions, CompressionMethod, ZipArchive, ZipWriter};

use crate::{
    compatibility_matrix::{run_compatibility_matrix, CompatibilityMatrixReport},
    db::WorkspaceDatabase,
    error::AppError,
    models::{
        AttachmentCreateRequest, ExportManifest, ExportProjectBundleRequest,
        ImportProjectBundleRequest, ProjectCreateRequest, TaskCreateRequest, TimerStartRequest,
        TimerStopRequest, WorkspaceBackupRequest,
    },
};

const RECOVERY_DRILL_VERSION: u32 = 1;
const DEFAULT_RECOVERY_DRILL_ROOT: &str = "artifacts/recovery-drill";
const DEVICE_ID: &str = "recovery-drill";

#[derive(Debug, Clone, Serialize)]
pub struct RecoveryDrillReport {
    pub version: u32,
    pub generated_at: i64,
    pub root: String,
    pub compatibility_report_path: String,
    pub compatibility_status: String,
    pub compatibility_details: Vec<String>,
    pub scenarios: Vec<RecoveryDrillScenarioReport>,
}

#[derive(Debug, Clone, Serialize)]
pub struct RecoveryDrillScenarioReport {
    pub id: String,
    pub title: String,
    pub classification: String,
    pub scenario_root: String,
    pub details: Vec<String>,
    pub steps: Vec<RecoveryDrillStepReport>,
}

#[derive(Debug, Clone, Serialize)]
pub struct RecoveryDrillStepReport {
    pub id: String,
    pub status: String,
    pub artifact_path: Option<String>,
    pub details: Vec<String>,
}

struct SeededWorkspace {
    project_id: String,
}

pub fn default_recovery_drill_root() -> PathBuf {
    PathBuf::from(DEFAULT_RECOVERY_DRILL_ROOT)
}

pub fn run_recovery_drill(root: &Path, force: bool) -> Result<RecoveryDrillReport, AppError> {
    prepare_root(root, force)?;

    let compatibility_root = root.join("compatibility-matrix");
    let compatibility = run_compatibility_matrix(&compatibility_root, false)?;
    let scenarios = vec![
        run_recoverable_roundtrip(root)?,
        run_repairable_orphan_blob(root)?,
        run_blocked_newer_bundle(root)?,
        run_manual_checksum_mismatch(root)?,
    ];

    let compatibility_report_path = compatibility_root.join("report.json");
    let report = RecoveryDrillReport {
        version: RECOVERY_DRILL_VERSION,
        generated_at: now_ms(),
        root: root.display().to_string(),
        compatibility_report_path: relative_path(root, &compatibility_report_path),
        compatibility_status: "pass".into(),
        compatibility_details: compatibility_details(&compatibility),
        scenarios,
    };
    write_json(&root.join("report.json"), &report)?;
    Ok(report)
}

fn run_recoverable_roundtrip(root: &Path) -> Result<RecoveryDrillScenarioReport, AppError> {
    let scenario_root = root.join("recoverable-roundtrip");
    fs::create_dir_all(&scenario_root)?;

    let source_workspace = scenario_root.join("source.workspace.sqlite");
    let backup_workspace = scenario_root.join("backup.workspace.sqlite");
    let target_workspace = scenario_root.join("target.workspace.sqlite");
    let bundle_path = scenario_root.join("roundtrip.900proj");

    let source = WorkspaceDatabase::create(&source_workspace, false, None)?;
    let seeded = seed_workspace(&source, &scenario_root, "recoverable-roundtrip", false)?;

    let backup = source.workspace_backup(WorkspaceBackupRequest {
        output_path: backup_workspace.display().to_string(),
    })?;
    let backup_db = WorkspaceDatabase::open(&backup_workspace, false, None)?;
    let source_counts = source.counts()?;
    let backup_counts = backup_db.counts()?;
    if source_counts != backup_counts {
        return Err(AppError::State(
            "backup did not preserve the expected project/task counts".into(),
        ));
    }
    let backup_integrity = backup_db.workspace_integrity_audit()?;
    if !backup_integrity.healthy {
        return Err(AppError::State(
            "backup workspace failed the integrity audit in the recoverable scenario".into(),
        ));
    }
    write_json(
        &scenario_root.join("backup.integrity.json"),
        &backup_integrity,
    )?;

    let exported = source.export_project_bundle(ExportProjectBundleRequest {
        project_id: seeded.project_id.clone(),
        output_path: bundle_path.display().to_string(),
    })?;
    let target = WorkspaceDatabase::create(&target_workspace, false, None)?;
    let imported = target.import_project_bundle(
        ImportProjectBundleRequest {
            input_path: bundle_path.display().to_string(),
            resolutions: Vec::new(),
        },
        DEVICE_ID,
    )?;
    if !imported.conflicts.is_empty() {
        return Err(AppError::State(
            "recoverable roundtrip produced unexpected import conflicts".into(),
        ));
    }
    let target_integrity = target.workspace_integrity_audit()?;
    if !target_integrity.healthy {
        return Err(AppError::State(
            "recoverable roundtrip target workspace failed the integrity audit".into(),
        ));
    }
    write_json(
        &scenario_root.join("target.integrity.json"),
        &target_integrity,
    )?;

    Ok(RecoveryDrillScenarioReport {
        id: "recoverable-roundtrip".into(),
        title: "Recoverable roundtrip through backup and bundle import".into(),
        classification: "recoverable".into(),
        scenario_root: relative_path(root, &scenario_root),
        details: vec![
            format!(
                "source_counts=projects:{} tasks:{}",
                source_counts.0, source_counts.1
            ),
            format!("backup_bytes_written={}", backup.bytes_written),
            format!("bundle_bytes_written={}", exported.bytes_written),
            format!(
                "imported_change_log_count={}",
                imported.imported_change_log_count
            ),
        ],
        steps: vec![
            RecoveryDrillStepReport {
                id: "workspace_backup".into(),
                status: "pass".into(),
                artifact_path: Some(relative_path(root, &backup_workspace)),
                details: vec![
                    format!("bytes_written={}", backup.bytes_written),
                    "backup reopened successfully".into(),
                ],
            },
            RecoveryDrillStepReport {
                id: "backup_integrity_audit".into(),
                status: "pass".into(),
                artifact_path: Some(relative_path(
                    root,
                    &scenario_root.join("backup.integrity.json"),
                )),
                details: vec!["backup integrity report is healthy".into()],
            },
            RecoveryDrillStepReport {
                id: "bundle_export_import".into(),
                status: "pass".into(),
                artifact_path: Some(relative_path(root, &bundle_path)),
                details: vec![
                    format!("applied_entity_count={}", imported.applied_entity_count),
                    "bundle import completed without conflicts".into(),
                ],
            },
            RecoveryDrillStepReport {
                id: "target_integrity_audit".into(),
                status: "pass".into(),
                artifact_path: Some(relative_path(
                    root,
                    &scenario_root.join("target.integrity.json"),
                )),
                details: vec!["target integrity report is healthy".into()],
            },
        ],
    })
}

fn run_repairable_orphan_blob(root: &Path) -> Result<RecoveryDrillScenarioReport, AppError> {
    let scenario_root = root.join("repairable-orphan-blob");
    fs::create_dir_all(&scenario_root)?;

    let workspace_path = scenario_root.join("repairable.workspace.sqlite");
    let db = WorkspaceDatabase::create(&workspace_path, false, None)?;
    seed_workspace(&db, &scenario_root, "repairable-orphan-blob", false)?;

    let orphan_sha = "ab".repeat(32);
    let orphan_path = attachment_blob_path(&workspace_path, &orphan_sha);
    if let Some(parent) = orphan_path.parent() {
        fs::create_dir_all(parent)?;
    }
    fs::write(
        &orphan_path,
        b"orphaned attachment blob for recovery drill\n",
    )?;

    let before = db.workspace_integrity_audit()?;
    write_json(&scenario_root.join("integrity.before.json"), &before)?;
    let orphan_finding = before
        .findings
        .iter()
        .find(|finding| finding.code == "orphaned_attachment_blob")
        .ok_or_else(|| {
            AppError::State("repairable scenario did not surface orphaned_attachment_blob".into())
        })?;
    if orphan_finding.repair_action.as_deref() != Some("prune_orphan_attachment_blobs") {
        return Err(AppError::State(
            "repairable scenario drifted from the maintained prune repair action".into(),
        ));
    }

    let repaired_count = db.prune_orphan_attachment_blobs_with_count()?;
    if repaired_count == 0 {
        return Err(AppError::State(
            "repairable scenario prune step removed no orphan blobs".into(),
        ));
    }

    let after = db.workspace_integrity_audit()?;
    write_json(&scenario_root.join("integrity.after.json"), &after)?;
    if after
        .findings
        .iter()
        .any(|finding| finding.code == "orphaned_attachment_blob")
    {
        return Err(AppError::State(
            "repairable scenario still reported orphaned_attachment_blob after prune".into(),
        ));
    }

    Ok(RecoveryDrillScenarioReport {
        id: "repairable-orphan-blob".into(),
        title: "Repairable orphan blob through the explicit prune boundary".into(),
        classification: "recoverable".into(),
        scenario_root: relative_path(root, &scenario_root),
        details: vec![
            "repair action stayed inside prune_orphan_attachment_blobs".into(),
            format!("repaired_count={repaired_count}"),
        ],
        steps: vec![
            RecoveryDrillStepReport {
                id: "integrity_audit_before_repair".into(),
                status: "pass".into(),
                artifact_path: Some(relative_path(
                    root,
                    &scenario_root.join("integrity.before.json"),
                )),
                details: vec![
                    format!(
                        "repairable_finding_count={}",
                        before.repairable_finding_count
                    ),
                    "orphaned_attachment_blob present before repair".into(),
                ],
            },
            RecoveryDrillStepReport {
                id: "prune_orphan_attachment_blobs".into(),
                status: "pass".into(),
                artifact_path: Some(relative_path(root, &orphan_path)),
                details: vec![format!("repaired_count={repaired_count}")],
            },
            RecoveryDrillStepReport {
                id: "integrity_audit_after_repair".into(),
                status: "pass".into(),
                artifact_path: Some(relative_path(
                    root,
                    &scenario_root.join("integrity.after.json"),
                )),
                details: vec!["orphaned_attachment_blob no longer reported".into()],
            },
        ],
    })
}

fn run_blocked_newer_bundle(root: &Path) -> Result<RecoveryDrillScenarioReport, AppError> {
    let scenario_root = root.join("blocked-newer-bundle");
    fs::create_dir_all(&scenario_root)?;

    let source_workspace = scenario_root.join("source.workspace.sqlite");
    let target_workspace = scenario_root.join("target.workspace.sqlite");
    let bundle_path = scenario_root.join("future-bundle.900proj");

    let source = WorkspaceDatabase::create(&source_workspace, false, None)?;
    let seeded = seed_workspace(&source, &scenario_root, "blocked-newer-bundle", false)?;
    source.export_project_bundle(ExportProjectBundleRequest {
        project_id: seeded.project_id,
        output_path: bundle_path.display().to_string(),
    })?;
    rewrite_bundle_schema_version(&bundle_path, 999)?;

    let target = WorkspaceDatabase::create(&target_workspace, false, None)?;
    let error = target
        .import_project_bundle(
            ImportProjectBundleRequest {
                input_path: bundle_path.display().to_string(),
                resolutions: Vec::new(),
            },
            DEVICE_ID,
        )
        .expect_err("newer bundle schema should block import");
    let error_text = error.to_string();
    if !error_text.contains("newer than this app supports") {
        return Err(AppError::State(format!(
            "blocked scenario returned the wrong import error: {error_text}"
        )));
    }
    let target_counts = target.counts()?;
    if target_counts != (0, 0) {
        return Err(AppError::State(
            "blocked scenario wrote unexpected data before the import was rejected".into(),
        ));
    }

    Ok(RecoveryDrillScenarioReport {
        id: "blocked-newer-bundle".into(),
        title: "Blocked import for unsupported newer bundle schema".into(),
        classification: "blocked".into(),
        scenario_root: relative_path(root, &scenario_root),
        details: vec![
            "import blocked before trusted recovery".into(),
            format!(
                "target_counts=projects:{} tasks:{}",
                target_counts.0, target_counts.1
            ),
        ],
        steps: vec![
            RecoveryDrillStepReport {
                id: "bundle_export".into(),
                status: "pass".into(),
                artifact_path: Some(relative_path(root, &bundle_path)),
                details: vec!["source bundle exported".into()],
            },
            RecoveryDrillStepReport {
                id: "bundle_schema_rewrite".into(),
                status: "pass".into(),
                artifact_path: Some(relative_path(root, &bundle_path)),
                details: vec!["manifest schema_version rewritten to 999".into()],
            },
            RecoveryDrillStepReport {
                id: "bundle_import".into(),
                status: "blocked".into(),
                artifact_path: Some(relative_path(root, &bundle_path)),
                details: vec![error_text],
            },
        ],
    })
}

fn run_manual_checksum_mismatch(root: &Path) -> Result<RecoveryDrillScenarioReport, AppError> {
    let scenario_root = root.join("manual-checksum-mismatch");
    fs::create_dir_all(&scenario_root)?;

    let source_workspace = scenario_root.join("source.workspace.sqlite");
    let target_workspace = scenario_root.join("target.workspace.sqlite");
    let bundle_path = scenario_root.join("manual-case.900proj");

    let source = WorkspaceDatabase::create(&source_workspace, false, None)?;
    let seeded = seed_workspace(&source, &scenario_root, "manual-checksum-mismatch", true)?;
    source.export_project_bundle(ExportProjectBundleRequest {
        project_id: seeded.project_id.clone(),
        output_path: bundle_path.display().to_string(),
    })?;

    let target = WorkspaceDatabase::create(&target_workspace, false, None)?;
    let imported = target.import_project_bundle(
        ImportProjectBundleRequest {
            input_path: bundle_path.display().to_string(),
            resolutions: Vec::new(),
        },
        DEVICE_ID,
    )?;
    if !imported.conflicts.is_empty() {
        return Err(AppError::State(
            "manual checksum mismatch scenario produced unexpected import conflicts".into(),
        ));
    }

    let attachments = target.list_attachments(&seeded.project_id)?;
    let attachment = attachments
        .first()
        .ok_or_else(|| AppError::State("manual scenario imported no attachment".into()))?;
    fs::write(
        &attachment.storage_path,
        b"corrupted attachment bytes for manual recovery drill\n",
    )?;

    let audit = target.workspace_integrity_audit()?;
    write_json(&scenario_root.join("integrity.manual.json"), &audit)?;
    let mismatch = audit
        .findings
        .iter()
        .find(|finding| finding.code == "attachment_blob_checksum_mismatch")
        .ok_or_else(|| {
            AppError::State(
                "manual scenario did not surface attachment_blob_checksum_mismatch".into(),
            )
        })?;
    if !mismatch.blocking || mismatch.repairable {
        return Err(AppError::State(
            "manual scenario checksum mismatch drifted from the maintained report-only boundary"
                .into(),
        ));
    }

    Ok(RecoveryDrillScenarioReport {
        id: "manual-checksum-mismatch".into(),
        title: "Manual intervention for checksum-mismatched live attachment blob".into(),
        classification: "manual_intervention_required".into(),
        scenario_root: relative_path(root, &scenario_root),
        details: vec![
            "integrity audit found report-only corruption after deliberate damage".into(),
            format!("blocking_finding_count={}", audit.blocking_finding_count),
        ],
        steps: vec![
            RecoveryDrillStepReport {
                id: "bundle_export_import".into(),
                status: "pass".into(),
                artifact_path: Some(relative_path(root, &bundle_path)),
                details: vec![
                    format!("applied_entity_count={}", imported.applied_entity_count),
                    "attachment imported before deliberate damage".into(),
                ],
            },
            RecoveryDrillStepReport {
                id: "deliberate_blob_damage".into(),
                status: "pass".into(),
                artifact_path: Some(relative_path(root, Path::new(&attachment.storage_path))),
                details: vec!["live attachment blob bytes were overwritten".into()],
            },
            RecoveryDrillStepReport {
                id: "integrity_audit".into(),
                status: "manual_intervention_required".into(),
                artifact_path: Some(relative_path(
                    root,
                    &scenario_root.join("integrity.manual.json"),
                )),
                details: vec![
                    "attachment_blob_checksum_mismatch is blocking and report-only".into(),
                ],
            },
        ],
    })
}

fn seed_workspace(
    db: &WorkspaceDatabase,
    scenario_root: &Path,
    label: &str,
    include_attachment: bool,
) -> Result<SeededWorkspace, AppError> {
    let project = db.create_project(
        ProjectCreateRequest {
            name: format!("Recovery drill {label}"),
            description: Some("Sprint 51 recovery drill fixture".into()),
            template_id: None,
            budget_amount: None,
            budget_currency: None,
        },
        DEVICE_ID,
    )?;
    let task = db.create_task(
        TaskCreateRequest {
            project_id: project.id.clone(),
            parent_id: None,
            title: "Recovery drill task".into(),
            description: Some("Portable task for recovery drill coverage".into()),
            status: Some("todo".into()),
            priority: Some("high".into()),
            assignee_id: None,
            start_date: Some("2026-07-03".into()),
            due_date: Some("2026-07-10".into()),
            estimated_minutes: Some(30),
        },
        DEVICE_ID,
    )?;
    db.start_timer(
        TimerStartRequest {
            task_id: task.id.clone(),
            member_id: None,
        },
        DEVICE_ID,
    )?;
    db.stop_timer(
        TimerStopRequest {
            description: Some("recovery drill timing sample".into()),
        },
        DEVICE_ID,
    )?;

    if include_attachment {
        let attachment_source_path = scenario_root.join(format!("{label}.txt"));
        fs::write(
            &attachment_source_path,
            format!("Recovery drill attachment for {label}.\n"),
        )?;
        db.create_attachment(
            AttachmentCreateRequest {
                project_id: project.id.clone(),
                task_id: Some(task.id.clone()),
                source_path: attachment_source_path.display().to_string(),
                file_name: None,
            },
            DEVICE_ID,
        )?;
    }

    Ok(SeededWorkspace {
        project_id: project.id,
    })
}

fn compatibility_details(report: &CompatibilityMatrixReport) -> Vec<String> {
    vec![
        format!(
            "supported_workspace_cases={}",
            report.supported_workspace_cases.len()
        ),
        format!(
            "supported_bundle_cases={}",
            report.supported_bundle_cases.len()
        ),
        format!("unsupported_cases={}", report.unsupported_cases.len()),
    ]
}

fn prepare_root(root: &Path, force: bool) -> Result<(), AppError> {
    if root.exists() {
        if !force {
            return Err(AppError::State(format!(
                "recovery drill root already exists: {} (rerun with --force to replace it)",
                root.display()
            )));
        }

        if root.is_dir() {
            fs::remove_dir_all(root)?;
        } else {
            fs::remove_file(root)?;
        }
    }

    fs::create_dir_all(root)?;
    Ok(())
}

fn write_json<T: Serialize>(path: &Path, payload: &T) -> Result<(), AppError> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)?;
    }
    let bytes = serde_json::to_vec_pretty(payload)
        .map_err(|error| AppError::State(format!("serialize json: {error}")))?;
    fs::write(path, bytes)?;
    Ok(())
}

fn relative_path(root: &Path, path: &Path) -> String {
    path.strip_prefix(root)
        .unwrap_or(path)
        .display()
        .to_string()
}

fn now_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_millis() as i64)
        .unwrap_or_default()
}

fn attachment_storage_root(workspace_path: &Path) -> PathBuf {
    PathBuf::from(format!("{}.attachments", workspace_path.display()))
}

fn attachment_blob_path(workspace_path: &Path, sha256: &str) -> PathBuf {
    let prefix = sha256.get(0..2).unwrap_or("xx");
    attachment_storage_root(workspace_path)
        .join("blobs")
        .join(prefix)
        .join(sha256)
}

fn rewrite_bundle_schema_version(bundle_path: &Path, schema_version: u32) -> Result<(), AppError> {
    let file = fs::File::open(bundle_path)?;
    let mut archive = ZipArchive::new(file)?;
    let manifest_bytes = read_zip_entry(&mut archive, "manifest.json")?;
    let mut manifest: ExportManifest = serde_json::from_slice(&manifest_bytes)
        .map_err(|error| AppError::State(format!("parse bundle manifest: {error}")))?;
    manifest.schema_version = schema_version;

    let mut bundle_files = BTreeMap::new();
    for entry in &manifest.files {
        bundle_files.insert(
            entry.path.clone(),
            read_zip_entry(&mut archive, &entry.path)?,
        );
    }

    let manifest_bytes = serde_json::to_vec_pretty(&manifest)
        .map_err(|error| AppError::State(format!("serialize bundle manifest: {error}")))?;
    write_bundle_archive(bundle_path, &manifest_bytes, &bundle_files)?;
    Ok(())
}

fn read_zip_entry<R: Read + std::io::Seek>(
    archive: &mut ZipArchive<R>,
    name: &str,
) -> Result<Vec<u8>, AppError> {
    let mut entry = archive
        .by_name(name)
        .map_err(|error| AppError::State(format!("read {name} from bundle: {error}")))?;
    let mut bytes = Vec::new();
    entry.read_to_end(&mut bytes)?;
    Ok(bytes)
}

fn write_bundle_archive(
    output_path: &Path,
    manifest_bytes: &[u8],
    bundle_files: &BTreeMap<String, Vec<u8>>,
) -> Result<(), AppError> {
    let file = fs::File::create(output_path)?;
    let mut archive = ZipWriter::new(file);
    let options = SimpleFileOptions::default().compression_method(CompressionMethod::Deflated);
    archive.start_file("manifest.json", options)?;
    archive.write_all(manifest_bytes)?;
    for (path, bytes) in bundle_files {
        archive.start_file(path, options)?;
        archive.write_all(bytes)?;
    }
    archive.finish()?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use tempfile::TempDir;

    use super::run_recovery_drill;

    #[test]
    fn builds_recovery_drill_report() {
        let temp_dir = TempDir::new().expect("temp dir");
        let root = temp_dir.path().join("recovery-drill");

        let report = run_recovery_drill(&root, true).expect("run recovery drill");

        assert_eq!(report.version, 1);
        assert_eq!(report.compatibility_status, "pass");
        assert!(root.join("report.json").exists());
        assert_eq!(report.scenarios.len(), 4);
        assert_eq!(report.scenarios[0].id, "recoverable-roundtrip");
        assert_eq!(report.scenarios[0].classification, "recoverable");
        assert_eq!(report.scenarios[1].id, "repairable-orphan-blob");
        assert_eq!(report.scenarios[1].classification, "recoverable");
        assert_eq!(report.scenarios[2].id, "blocked-newer-bundle");
        assert_eq!(report.scenarios[2].classification, "blocked");
        assert_eq!(
            report.scenarios[3].classification,
            "manual_intervention_required"
        );
    }
}
