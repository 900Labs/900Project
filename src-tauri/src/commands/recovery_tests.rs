use super::*;
use crate::updater::UpdaterRuntimeConfig;
use tempfile::tempdir;

fn input(path: &Path) -> BackupRecoveryRequest {
    BackupRecoveryRequest {
        backup_path: path.display().to_string(),
        encrypted: false,
        passphrase: None,
        pin: None,
    }
}

fn save(db: &WorkspaceDatabase, path: &Path) -> Result<BackupReceipt, AppError> {
    backup_and_record(
        db,
        WorkspaceBackupRequest {
            output_path: path.display().to_string(),
        },
    )
}

fn last_backup(db: &WorkspaceDatabase) -> Option<String> {
    db.list_app_settings()
        .unwrap()
        .into_iter()
        .find(|entry| entry.key == LAST_BACKUP)
        .map(|entry| entry.value)
}

#[test]
fn successful_backups_alone_advance_the_reminder_for_the_source_workspace() {
    let dir = tempdir().unwrap();
    let live = dir.path().join("live.sqlite");
    let output = dir.path().join("copy.sqlite");
    let db = WorkspaceDatabase::create(&live, false, None).unwrap();
    assert!(save(&db, &live).is_err());
    assert_eq!(last_backup(&db), None);
    let receipt = save(&db, &output).unwrap();
    let recorded = receipt.recorded_at.unwrap();
    let wire = serde_json::to_value(receipt).unwrap();
    assert_eq!(wire["bytes_written"], fs::metadata(&output).unwrap().len());
    assert_eq!(wire["recorded_at"], recorded);
    assert_eq!(wire["path"], output.display().to_string());
    assert!(save(&db, &live).is_err());
    drop(db);
    let db = WorkspaceDatabase::open(&live, false, None).unwrap();
    assert_eq!(last_backup(&db), Some(recorded.to_string()));
    let snapshot = WorkspaceDatabase::open(&output, false, None).unwrap();
    assert_eq!(last_backup(&snapshot), None);
}

#[test]
fn recovery_before_open_does_not_activate_a_workspace_or_replace_the_source() {
    let dir = tempdir().unwrap();
    let source = dir.path().join("original.sqlite");
    let backup = dir.path().join("backup.sqlite");
    let target = dir.path().join("restored.sqlite");
    let db = WorkspaceDatabase::create(&source, false, None).unwrap();
    save(&db, &backup).unwrap();
    drop(db);
    let before = fs::read(&backup).unwrap();
    let state = AppState::new("test".into(), UpdaterRuntimeConfig::from_build_env());
    let summary = recover_in_session(&state, input(&backup), None).unwrap();
    let wire = serde_json::json!({
        "backup_path": backup, "encrypted": false, "passphrase": null, "pin": null,
        "output_path": target, "fingerprint": summary.fingerprint,
    });
    let r: BackupRestoreRequest = serde_json::from_value(wire).unwrap();
    let restored = recover_in_session(
        &state,
        r.backup,
        Some((Path::new(&r.output_path), &r.fingerprint)),
    )
    .unwrap();
    assert_eq!(summary, restored);
    assert!(state.workspace_path().unwrap().is_none());
    assert_eq!(before, fs::read(&backup).unwrap());
    assert!(
        WorkspaceDatabase::open(&target, false, None)
            .unwrap()
            .workspace_integrity_audit()
            .unwrap()
            .healthy
    );
}

#[test]
fn active_workspace_and_locked_sessions_refuse_recovery() {
    let dir = tempdir().unwrap();
    let live = dir.path().join("live.sqlite");
    let backup = dir.path().join("backup.sqlite");
    let db = WorkspaceDatabase::create(&live, false, None).unwrap();
    save(&db, &backup).unwrap();
    let state = AppState::new("test".into(), UpdaterRuntimeConfig::from_build_env());
    state
        .replace_workspace(WorkspaceContext { database: db })
        .unwrap();
    assert!(matches!(recover_in_session(&state, input(&live), None),
        Err(AppError::InvalidInput(code)) if code == "recovery_in_use"));
    let summary = recover_in_session(&state, input(&backup), None).unwrap();
    assert_eq!(state.workspace_path().unwrap().as_ref(), Some(&live));
    let managed = dir.path().join("live.sqlite.attachments");
    fs::create_dir_all(&managed).unwrap();
    let nested = managed.join("restored.sqlite");
    assert!(matches!(
        recover_in_session(&state, input(&backup), Some((&nested, &summary.fingerprint))),
        Err(AppError::InvalidInput(code)) if code == "recovery_destination"
    ));
    assert_eq!(fs::read_dir(managed).unwrap().count(), 0);
    state
        .configure_app_lock(AppLockConfigureRequest {
            enabled: true,
            pin: Some(uuid::Uuid::new_v4().simple().to_string()[..6].to_owned()),
            current_pin: None,
        })
        .unwrap();
    let target = dir.path().join("new.sqlite");
    assert!(matches!(
        recover_in_session(&state, input(&backup), None),
        Err(AppError::WorkspaceLocked)
    ));
    assert!(matches!(
        recover_in_session(
            &state,
            input(&backup),
            Some((&target, &summary.fingerprint))
        ),
        Err(AppError::WorkspaceLocked)
    ));
    assert!(state.app_lock_status().unwrap().locked);
    assert!(!target.exists());
}

#[test]
fn opening_a_plain_workspace_preserves_unlinked_files_until_explicit_repair() {
    let dir = tempdir().unwrap();
    let path = dir.path().join("clinic.sqlite");
    drop(WorkspaceDatabase::create(&path, false, None).unwrap());
    let bytes = b"recoverable note";
    let hash = format!("{:x}", Sha256::digest(bytes));
    let blob = dir
        .path()
        .join("clinic.sqlite.attachments/blobs")
        .join(&hash[..2])
        .join(&hash);
    fs::create_dir_all(blob.parent().unwrap()).unwrap();
    fs::write(&blob, bytes).unwrap();

    let state = AppState::new("test".into(), UpdaterRuntimeConfig::from_build_env());
    let db = WorkspaceDatabase::open(&path, false, None).unwrap();
    activate_workspace(&state, db).unwrap();
    assert_eq!(fs::read(&blob).unwrap(), bytes);
    let count = state
        .with_workspace(|db| db.prune_orphan_attachment_blobs_with_count())
        .unwrap();
    assert_eq!(count, 1);
    assert!(!blob.exists());
}
