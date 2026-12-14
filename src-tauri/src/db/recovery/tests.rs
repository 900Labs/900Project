use super::*;
use crate::db::{
    attachment_store::{attachment_storage_root, write_attachment_blob},
    hash_pin, sha256_hex, WorkspaceDatabase,
};
use rusqlite::params;
use tempfile::tempdir;

fn fixture_passphrase() -> &'static str {
    static SAMPLE: std::sync::OnceLock<String> = std::sync::OnceLock::new();
    SAMPLE.get_or_init(|| format!("fixture'{}", Uuid::new_v4()))
}

fn fixture_pin() -> &'static str {
    static SAMPLE: std::sync::OnceLock<String> = std::sync::OnceLock::new();
    SAMPLE.get_or_init(|| Uuid::new_v4().simple().to_string()[..6].to_owned())
}
const BYTES: &[u8] = b"synthetic attachment contents";

fn fixture(path: &Path, encrypted: bool, legacy: bool) -> (String, String, PathBuf) {
    fixture_at_version(path, encrypted, legacy, LATEST_SCHEMA_VERSION)
}

fn fixture_at_version(
    path: &Path,
    encrypted: bool,
    legacy: bool,
    version: i64,
) -> (String, String, PathBuf) {
    let passphrase = encrypted.then_some(fixture_passphrase());
    let mut connection = open_connection(path, encrypted, passphrase, false).unwrap();
    apply_pragmas(&connection).unwrap();
    if version == V010_SCHEMA_VERSION {
        for migration in [
            MIGRATION_0001,
            MIGRATION_0002,
            MIGRATION_0003,
            MIGRATION_0004,
            MIGRATION_0005,
        ] {
            connection.execute_batch(migration).unwrap();
        }
        connection
            .pragma_update(None, "user_version", version)
            .unwrap();
    } else {
        run_migrations(&mut connection).unwrap();
    }
    connection.execute(
        "INSERT INTO projects (id, name, device_id, created_at, updated_at) VALUES ('project', 'Fixture', 'test', 1, 1)",
        [],
    ).unwrap();
    connection.execute(
        "INSERT INTO tasks (id, project_id, title, device_id, created_at, updated_at) VALUES ('task', 'project', 'Fixture task', 'test', 1, 1)",
        [],
    ).unwrap();
    let sha256 = sha256_hex(BYTES);
    for id in ["first", "second"] {
        connection.execute(
            "INSERT INTO attachments (id, project_id, file_name, byte_size, sha256, device_id, created_at, updated_at)
             VALUES (?1, 'project', 'sample.txt', ?2, ?3, 'test', 1, 1)",
            params![id, BYTES.len() as i64, &sha256],
        ).unwrap();
    }
    let pin_hash = if legacy {
        sha256_hex(fixture_pin().as_bytes())
    } else {
        hash_pin(fixture_pin())
    };
    connection.execute(
        "INSERT INTO app_settings (key, value) VALUES ('app_lock.enabled', 'true'), ('app_lock.pin_hash', ?1)",
        [&pin_hash],
    ).unwrap();
    write_attachment_blob(path, &sha256, BYTES).unwrap();
    let store = if encrypted && !legacy {
        Some(unlock_encrypted_store(path, &mut connection, true).unwrap())
    } else {
        None
    };
    let blob_path = AttachmentStore::new(path, store.as_ref())
        .path(&sha256)
        .unwrap();
    connection.close().unwrap();
    (sha256, pin_hash, blob_path)
}

fn request(path: &Path, encrypted: bool) -> BackupRecoveryRequest {
    BackupRecoveryRequest {
        backup_path: path.to_str().unwrap().into(),
        encrypted,
        passphrase: encrypted.then(|| fixture_passphrase().into()),
        pin: Some(fixture_pin().into()),
    }
}

fn recover(
    request: BackupRecoveryRequest,
    restore: Option<(&Path, &str)>,
) -> Result<BackupVerification, AppError> {
    recover_backup(request, restore, None)
}

fn assert_code(result: Result<BackupVerification, AppError>, code: &str) {
    assert!(
        matches!(result, Err(AppError::InvalidInput(ref value)) if value == code),
        "expected {code}, got {result:?}"
    );
}

#[test]
fn verifies_and_restores_plain_current_encrypted_and_legacy_encrypted_backups() {
    for (encrypted, legacy) in [(false, false), (true, false), (true, true)] {
        let dir = tempdir().unwrap();
        let source = dir.path().join("backup.sqlite3");
        let (sha256, pin_hash, source_blob) = fixture(&source, encrypted, legacy);
        let database_bytes = fs::read(&source).unwrap();
        let attachment_bytes = fs::read(&source_blob).unwrap();

        let mut bad_credentials = request(&source, !encrypted);
        assert_code(recover(bad_credentials, None), CREDENTIALS);
        if encrypted {
            bad_credentials = request(&source, true);
            bad_credentials.passphrase = Some("incorrect".into());
            assert_code(recover(bad_credentials, None), CREDENTIALS);
        }
        let mut bad_pin = request(&source, encrypted);
        bad_pin.pin = Some("incorrect".into());
        assert_code(recover(bad_pin, None), PIN);
        let mut missing_pin = request(&source, encrypted);
        missing_pin.pin = None;
        assert_code(recover(missing_pin, None), PIN);

        let verified = recover(request(&source, encrypted), None).unwrap();
        assert_eq!(
            (
                verified.project_count,
                verified.task_count,
                verified.attachment_count
            ),
            (1, 1, 2)
        );
        assert_eq!(verified.attachment_bytes, 2 * BYTES.len() as u64);
        assert_eq!(verified.encrypted, encrypted);
        assert_eq!(
            recover(request(&source, encrypted), None).unwrap(),
            verified
        );
        let restored = dir.path().join("restored.sqlite3");
        assert_eq!(
            recover(
                request(&source, encrypted),
                Some((&restored, &verified.fingerprint))
            )
            .unwrap(),
            verified
        );
        assert_eq!(fs::read(&source).unwrap(), database_bytes);
        assert_eq!(fs::read(&source_blob).unwrap(), attachment_bytes);
        if !legacy {
            assert_eq!(fs::read(&restored).unwrap(), database_bytes);
        }
        for suffix in ["-wal", "-shm", "-journal"] {
            assert!(!dir.path().join(format!("backup.sqlite3{suffix}")).exists());
            assert!(!dir
                .path()
                .join(format!("restored.sqlite3{suffix}"))
                .exists());
        }
        fs::rename(&source, dir.path().join("offline.sqlite3")).unwrap();
        fs::rename(
            attachment_storage_root(&source),
            dir.path().join("offline.sqlite3.attachments"),
        )
        .unwrap();
        let workspace = WorkspaceDatabase::open(
            &restored,
            encrypted,
            encrypted.then(|| fixture_passphrase().into()),
        )
        .unwrap();
        assert_eq!(workspace.counts().unwrap(), (1, 1));
        assert_eq!(
            workspace.app_lock_pin_hash().unwrap().as_deref(),
            Some(pin_hash.as_str())
        );
        assert!(workspace.verify_app_lock_pin(fixture_pin()).unwrap());
        assert_eq!(workspace.attachment_store().read(&sha256).unwrap(), BYTES);
        if encrypted {
            let raw = fs::read(workspace.attachment_store().path(&sha256).unwrap()).unwrap();
            assert!(raw.starts_with(b"900ATT01"));
            assert!(Connection::open(&restored)
                .unwrap()
                .query_row("SELECT count(*) FROM projects", [], |row| row
                    .get::<_, i64>(0))
                .is_err());
        }
    }
}

#[test]
fn rejects_missing_corrupt_or_wrong_size_attachments_and_changed_fingerprints() {
    let dir = tempdir().unwrap();
    let source = dir.path().join("backup.sqlite3");
    let (_, _, blob) = fixture(&source, false, false);
    let original_db = fs::read(&source).unwrap();
    let original = recover(request(&source, false), None).unwrap();
    fs::remove_file(&blob).unwrap();
    assert_code(recover(request(&source, false), None), ATTACHMENTS);
    fs::write(&blob, vec![b'x'; BYTES.len()]).unwrap();
    assert_code(recover(request(&source, false), None), ATTACHMENTS);
    fs::write(&blob, BYTES).unwrap();
    Connection::open(&source)
        .unwrap()
        .execute("UPDATE attachments SET byte_size = byte_size + 1", [])
        .unwrap();
    assert_code(recover(request(&source, false), None), ATTACHMENTS);
    fs::write(&source, original_db).unwrap();
    Connection::open(&source)
        .unwrap()
        .execute("UPDATE projects SET name = 'changed fixture'", [])
        .unwrap();
    let destination = dir.path().join("unused.sqlite3");
    assert_code(
        recover(
            request(&source, false),
            Some((&destination, &original.fingerprint)),
        ),
        CHANGED,
    );
    assert!(!destination.exists());
    assert!(!attachment_storage_root(&destination).exists());
}

#[test]
fn rejects_non_project_future_and_in_use_databases_without_writes() {
    let dir = tempdir().unwrap();
    let source = dir.path().join("backup.sqlite3");
    let db = Connection::open(&source).unwrap();
    db.execute_batch("CREATE TABLE unrelated (v TEXT); PRAGMA user_version=6;")
        .unwrap();
    drop(db);
    let bytes = fs::read(&source).unwrap();
    assert_code(recover(request(&source, false), None), DATABASE);
    assert_eq!(fs::read(&source).unwrap(), bytes);
    fs::remove_file(&source).unwrap();
    fs::write(&source, []).unwrap();
    assert_code(recover(request(&source, false), None), DATABASE);
    fs::remove_file(&source).unwrap();
    fixture(&source, false, false);
    let db = open_connection(&source, false, None, false).unwrap();
    apply_pragmas(&db).unwrap();
    db.execute_batch("PRAGMA user_version = 9999;").unwrap();
    assert_code(recover(request(&source, false), None), IN_USE);
    drop(db);
    assert_code(recover(request(&source, false), None), DATABASE);
    let journal = dir.path().join("backup.sqlite3-journal");
    fs::write(&journal, b"unowned sidecar").unwrap();
    assert_code(recover(request(&source, false), None), IN_USE);
    assert_eq!(fs::read(journal).unwrap(), b"unowned sidecar");
}

#[test]
fn rejects_collisions_and_attachment_directory_overlap() {
    let dir = tempdir().unwrap();
    let source = dir.path().join("backup.sqlite3");
    fixture(&source, false, false);
    let original = recover(request(&source, false), None).unwrap();
    let destination = dir.path().join("restored.sqlite3");
    fs::write(&destination, b"unowned database").unwrap();
    let restore =
        |path: &Path| recover(request(&source, false), Some((path, &original.fingerprint)));
    assert_code(restore(&destination), DESTINATION);
    assert_eq!(fs::read(&destination).unwrap(), b"unowned database");
    fs::remove_file(&destination).unwrap();
    let store = attachment_storage_root(&destination);
    fs::create_dir(&store).unwrap();
    fs::write(store.join("keep"), b"unowned attachment").unwrap();
    assert_code(restore(&destination), DESTINATION);
    assert_eq!(fs::read(store.join("keep")).unwrap(), b"unowned attachment");
    assert_code(restore(&source), DESTINATION);
    assert_code(
        restore(&attachment_storage_root(&source).join("nested.sqlite3")),
        DESTINATION,
    );
}

#[cfg(unix)]
#[test]
fn rejects_symlinked_parents_and_hard_linked_sources_and_blobs() {
    use std::os::unix::fs::symlink;
    let dir = tempdir().unwrap();
    let real_parent = dir.path().join("real");
    fs::create_dir(&real_parent).unwrap();
    let alias = dir.path().join("alias");
    symlink(&real_parent, &alias).unwrap();
    let source = real_parent.join("backup.sqlite3");
    let (_, _, blob) = fixture(&source, false, false);
    let original = recover(request(&source, false), None).unwrap();
    assert_code(
        recover(request(&alias.join("backup.sqlite3"), false), None),
        SOURCE,
    );
    assert_code(
        recover(
            request(&source, false),
            Some((&alias.join("restore.sqlite3"), &original.fingerprint)),
        ),
        DESTINATION,
    );
    assert_code(
        recover(
            request(&source, false),
            Some((
                &real_parent.join("../restore.sqlite3"),
                &original.fingerprint,
            )),
        ),
        DESTINATION,
    );
    let linked_db = real_parent.join("hardlinked.sqlite3");
    fs::hard_link(&source, &linked_db).unwrap();
    assert_code(recover(request(&source, false), None), SOURCE);
    fs::remove_file(linked_db).unwrap();
    let linked_blob = real_parent.join("hardlinked.blob");
    fs::hard_link(&blob, &linked_blob).unwrap();
    assert_code(recover(request(&source, false), None), ATTACHMENTS);
}

#[test]
fn verifies_v010_with_a_matching_folder_and_upgrades_only_the_copy() {
    for encrypted in [false, true] {
        let dir = tempdir().unwrap();
        let source = dir.path().join("v010-backup.sqlite3");
        let (sha256, pin_hash, attachment) =
            fixture_at_version(&source, encrypted, true, V010_SCHEMA_VERSION);
        let original_db = fs::read(&source).unwrap();
        let detached = dir.path().join("attachment-folder-detached");
        let store = attachment_storage_root(&source);
        fs::rename(&store, &detached).unwrap();
        assert_code(recover(request(&source, encrypted), None), ATTACHMENTS);
        fs::rename(&detached, &store).unwrap();
        let verified = recover(request(&source, encrypted), None).unwrap();
        let copy = dir.path().join("v010-restored.sqlite3");
        let restored = recover(
            request(&source, encrypted),
            Some((&copy, &verified.fingerprint)),
        )
        .unwrap();
        assert_eq!(restored, verified);
        assert_eq!(fs::read(&source).unwrap(), original_db);
        assert_eq!(fs::read(attachment).unwrap(), BYTES);
        let connection =
            read_snapshot(&copy, encrypted, encrypted.then_some(fixture_passphrase())).unwrap();
        let version = verify_database(&connection, encrypted).unwrap();
        assert_eq!(
            version,
            if encrypted {
                ENCRYPTED_WORKSPACE_SCHEMA_VERSION
            } else {
                LATEST_SCHEMA_VERSION
            }
        );
        assert_eq!(
            read_app_setting(&connection, "app_lock.pin_hash")
                .unwrap()
                .as_deref(),
            Some(pin_hash.as_str())
        );
        let key = read_encrypted_store(&connection, version).unwrap();
        assert_eq!(
            AttachmentStore::new(&copy, key.as_ref())
                .read(&sha256)
                .unwrap(),
            BYTES
        );
    }
}

#[test]
fn verifies_app_created_backups_and_skips_regular_file_manager_metadata() {
    for encrypted in [false, true] {
        let dir = tempdir().unwrap();
        let source = dir.path().join("workspace.sqlite3");
        fixture(&source, encrypted, false);
        let passphrase = encrypted.then(|| fixture_passphrase().into());
        let workspace = WorkspaceDatabase::open(&source, encrypted, passphrase).unwrap();
        assert_code(
            recover_backup(request(&source, encrypted), None, Some(&source)),
            IN_USE,
        );
        let backup = dir.path().join("app-backup.sqlite3");
        workspace
            .workspace_backup(crate::models::WorkspaceBackupRequest {
                output_path: backup.to_str().unwrap().into(),
            })
            .unwrap();
        let source_metadata = attachment_storage_root(&backup).join(".DS_Store");
        fs::write(&source_metadata, b"ignored fixture metadata").unwrap();
        let verified = recover(request(&backup, encrypted), None).unwrap();
        let copy = dir.path().join("restored.sqlite3");
        assert_eq!(
            recover(
                request(&backup, encrypted),
                Some((&copy, &verified.fingerprint))
            )
            .unwrap(),
            verified
        );
        assert!(!attachment_storage_root(&copy).join(".DS_Store").exists());
        assert_eq!(
            fs::read(source_metadata).unwrap(),
            b"ignored fixture metadata"
        );
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            assert_eq!(
                fs::metadata(copy).unwrap().permissions().mode() & 0o777,
                0o600
            );
        }
    }
}

#[test]
fn attachment_publication_rolls_back_on_late_database_collision() {
    let private = tempdir().unwrap();
    let outgoing = private.path().join(STAGED_DB);
    fixture(&outgoing, false, false);
    let stage = Dir::open_ambient_dir(private.path(), ambient_authority()).unwrap();
    let target = tempdir().unwrap();
    let target_db = target.path().join("restore.sqlite3");
    let location = WorkspaceLocation::open(&target_db, DESTINATION).unwrap();
    let output = prepare_output(&location, &stage, &outgoing, None).unwrap();
    fs::write(&target_db, b"concurrent destination").unwrap();
    let error = publish_output(output.directory(), &location).unwrap_err();
    assert!(
        matches!(error, AppError::InvalidInput(ref code) if code == DESTINATION),
        "{error}"
    );
    assert_eq!(fs::read(&target_db).unwrap(), b"concurrent destination");
    assert!(!attachment_storage_root(&target_db).exists());
    drop(output);
    assert_eq!(fs::read_dir(target.path()).unwrap().count(), 1);
}
