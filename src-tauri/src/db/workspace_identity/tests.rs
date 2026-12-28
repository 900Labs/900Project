use super::*;
use crate::db::{WorkspaceDatabase, LATEST_SCHEMA_VERSION, MIGRATION_0001};

fn rejection(path: &Path, encrypted: bool, passphrase: Option<String>) -> AppError {
    match WorkspaceDatabase::open(path, encrypted, passphrase) {
        Err(error) => error,
        Ok(_) => panic!("the file unexpectedly opened as a workspace"),
    }
}

fn file_bytes(path: &Path) -> Vec<Option<Vec<u8>>> {
    [
        path.to_path_buf(),
        companion(path, WAL),
        companion(path, SHM),
        companion(path, JOURNAL),
    ]
    .iter()
    .map(|file| match fs::read(file) {
        Ok(bytes) => Some(bytes),
        Err(error) if error.kind() == ErrorKind::NotFound => None,
        Err(error) => panic!("read fixture: {error}"),
    })
    .collect()
}

fn start_wal(connection: &Connection) {
    connection
        .pragma_update(None, "journal_mode", "WAL")
        .unwrap();
    connection
        .pragma_update(None, "wal_autocheckpoint", 0)
        .unwrap();
}

#[test]
fn rejects_unrelated_sqlite_at_both_zero_and_supported_versions() {
    let directory = tempfile::tempdir().unwrap();
    for version in [0, 5, 6, 7] {
        let path = directory.path().join(format!("inventory-{version}.sqlite"));
        let connection = Connection::open(&path).unwrap();
        connection
            .execute_batch(
                "CREATE TABLE inventory (id INTEGER PRIMARY KEY, stock INTEGER);
             INSERT INTO inventory VALUES (7, 42);
             CREATE TABLE projects (id INTEGER) STRICT;
             CREATE TABLE tasks (id INTEGER) STRICT;",
            )
            .unwrap();
        connection
            .pragma_update(None, "user_version", version)
            .unwrap();
        connection.close().unwrap();
        let before = file_bytes(&path);

        assert!(
            matches!(rejection(&path, false, None), AppError::InvalidInput(message) if message == "not a 900Project workspace")
        );
        assert_eq!(file_bytes(&path), before);
    }
}

#[test]
fn rejects_foreign_wal_with_or_without_a_live_index_without_touching_either() {
    let directory = tempfile::tempdir().unwrap();
    let path = directory.path().join("inventory.sqlite");
    let foreign = Connection::open(&path).unwrap();
    start_wal(&foreign);
    foreign
        .execute_batch(
            "CREATE TABLE inventory (id INTEGER PRIMARY KEY, stock INTEGER);
         INSERT INTO inventory VALUES (7, 42);",
        )
        .unwrap();
    let detached = directory.path().join("detached.sqlite");
    fs::copy(&path, &detached).unwrap();
    fs::copy(companion(&path, WAL), companion(&detached, WAL)).unwrap();

    for candidate in [&path, &detached] {
        let before = file_bytes(candidate);
        assert!(before[1].as_ref().is_some_and(|wal| !wal.is_empty()));
        assert!(
            matches!(rejection(candidate, false, None), AppError::InvalidInput(message) if message == "not a 900Project workspace")
        );
        assert_eq!(file_bytes(candidate), before);
    }
    assert!(!companion(&detached, SHM).exists());
    assert_eq!(
        foreign
            .query_row("SELECT stock FROM inventory WHERE id = 7", [], |row| row
                .get::<_, i64>(0))
            .unwrap(),
        42
    );
}

#[test]
fn migrates_a_known_legacy_schema_whose_initial_commit_is_in_a_live_wal() {
    let directory = tempfile::tempdir().unwrap();
    let path = directory.path().join("legacy.sqlite");
    let legacy = Connection::open(&path).unwrap();
    start_wal(&legacy);
    legacy.execute_batch(MIGRATION_0001).unwrap();
    legacy
        .execute_batch(
            "INSERT INTO projects (id, name, device_id, created_at, updated_at)
         VALUES ('legacy-p', 'Legacy work', 'legacy-device', 100, 100);
         PRAGMA user_version = 1;",
        )
        .unwrap();
    let main_file = Connection::open_with_flags(
        immutable_uri(&path),
        OpenFlags::SQLITE_OPEN_READ_ONLY | OpenFlags::SQLITE_OPEN_URI,
    )
    .unwrap();
    assert_eq!(
        main_file
            .pragma_query_value(None, "user_version", |r| r.get::<_, i64>(0))
            .unwrap(),
        0
    );

    let reopened = WorkspaceDatabase::open(&path, false, None).unwrap();
    assert_eq!(reopened.list_projects().unwrap()[0].name, "Legacy work");
    assert_eq!(
        legacy
            .pragma_query_value(None, "user_version", |r| r.get::<_, i64>(0))
            .unwrap(),
        LATEST_SCHEMA_VERSION
    );
}

#[test]
fn recovers_a_legacy_hot_journal_after_identifying_its_disposable_copy() {
    let directory = tempfile::tempdir().unwrap();
    let source = directory.path().join("source.sqlite");
    let legacy = Connection::open(&source).unwrap();
    legacy.execute_batch(MIGRATION_0001).unwrap();
    legacy
        .execute_batch(
            "INSERT INTO projects (id, name, device_id, created_at, updated_at)
         VALUES ('legacy-p', 'Committed work', 'legacy-device', 100, 100);
         PRAGMA user_version = 1;
         PRAGMA cache_size = 2;
         BEGIN;
         UPDATE projects SET name = 'Uncommitted change';
         CREATE TABLE spill (value BLOB);
         WITH RECURSIVE n(i) AS (VALUES(1) UNION ALL SELECT i+1 FROM n WHERE i < 30)
         INSERT INTO spill SELECT randomblob(4096) FROM n;",
        )
        .unwrap();
    let detached = directory.path().join("crash.sqlite");
    fs::copy(&source, &detached).unwrap();
    fs::copy(companion(&source, JOURNAL), companion(&detached, JOURNAL)).unwrap();
    let before = file_bytes(&detached);
    let readonly =
        Connection::open_with_flags(&detached, OpenFlags::SQLITE_OPEN_READ_ONLY).unwrap();
    let error = readonly
        .pragma_query_value(None, "user_version", |r| r.get::<_, i64>(0))
        .unwrap_err();
    assert!(
        matches!(error, rusqlite::Error::SqliteFailure(code, _) if code.extended_code == rusqlite::ffi::SQLITE_READONLY_ROLLBACK)
    );
    drop(readonly);

    verify_file(&detached, false, None).unwrap();
    assert_eq!(file_bytes(&detached), before);
    let reopened = WorkspaceDatabase::open(&detached, false, None).unwrap();
    assert_eq!(reopened.list_projects().unwrap()[0].name, "Committed work");
}

#[test]
fn rejects_a_newer_workspace_version_recorded_only_in_wal() {
    let directory = tempfile::tempdir().unwrap();
    let path = directory.path().join("future.sqlite");
    drop(WorkspaceDatabase::create(&path, false, None).unwrap());
    let connection = Connection::open(&path).unwrap();
    start_wal(&connection);
    let future_version = ENCRYPTED_WORKSPACE_SCHEMA_VERSION + 1;
    connection
        .pragma_update(None, "user_version", future_version)
        .unwrap();
    let before = file_bytes(&path);

    assert!(
        matches!(rejection(&path, false, None), AppError::InvalidInput(message) if message.contains("newer than this app supports"))
    );
    assert_eq!(file_bytes(&path), before);
}

#[test]
fn rejects_wrong_key_and_foreign_encrypted_schema_before_writes() {
    let directory = tempfile::tempdir().unwrap();
    let workspace = directory.path().join("workspace.sqlite");
    let other = directory.path().join("other.sqlite");
    let passphrase = "test workspace passphrase";
    let db = WorkspaceDatabase::create(&workspace, true, Some(passphrase.into())).unwrap();
    let foreign = open_connection_with_flags(
        &other,
        true,
        Some(passphrase),
        OpenFlags::SQLITE_OPEN_READ_WRITE | OpenFlags::SQLITE_OPEN_CREATE,
    )
    .unwrap();
    start_wal(&foreign);
    foreign
        .execute_batch("CREATE TABLE inventory (stock INTEGER); INSERT INTO inventory VALUES (42);")
        .unwrap();

    let workspace_before = file_bytes(&workspace);
    let other_before = file_bytes(&other);
    assert!(matches!(
        rejection(&workspace, true, Some("wrong".into())),
        AppError::Sqlite(_)
    ));
    assert!(
        matches!(rejection(&other, true, Some(passphrase.into())), AppError::InvalidInput(message) if message == "not a 900Project workspace")
    );
    assert_eq!(file_bytes(&workspace), workspace_before);
    assert_eq!(file_bytes(&other), other_before);

    let reopened = WorkspaceDatabase::open(&workspace, true, Some(passphrase.into())).unwrap();
    assert_eq!(reopened.counts().unwrap(), (0, 0));
    drop(db);
}

#[test]
fn create_refuses_orphaned_sidecars_and_attachment_storage() {
    let directory = tempfile::tempdir().unwrap();
    for (index, suffix) in [WAL, SHM, JOURNAL, ".attachments"].into_iter().enumerate() {
        let path = directory.path().join(format!("workspace-{index}.sqlite"));
        let artifact = companion(&path, suffix);
        let payload = if suffix == ".attachments" {
            fs::create_dir(&artifact).unwrap();
            artifact.join("keep")
        } else {
            artifact
        };
        fs::write(&payload, b"prior data").unwrap();

        assert!(WorkspaceDatabase::create(&path, false, None).is_err());
        assert!(!path.exists());
        assert_eq!(fs::read(payload).unwrap(), b"prior data");
    }
}

#[cfg(unix)]
#[test]
fn create_refuses_a_dangling_symlink_and_open_refuses_a_database_symlink() {
    let directory = tempfile::tempdir().unwrap();
    let alias = directory.path().join("alias.sqlite");
    let missing = directory.path().join("missing.sqlite");
    std::os::unix::fs::symlink(&missing, &alias).unwrap();
    assert!(WorkspaceDatabase::create(&alias, false, None).is_err());
    assert_eq!(fs::read_link(&alias).unwrap(), missing);
    assert!(!missing.exists());

    drop(WorkspaceDatabase::create(&missing, false, None).unwrap());
    let before = file_bytes(&missing);
    assert!(matches!(
        rejection(&alias, false, None),
        AppError::InvalidInput(_)
    ));
    assert_eq!(file_bytes(&missing), before);
}

#[test]
fn opens_a_workspace_with_multilingual_and_uri_like_filename_characters() {
    let directory = tempfile::tempdir().unwrap();
    let literal = directory.path().join("Résumé %20 # العمل.sqlite");
    drop(WorkspaceDatabase::create(&literal, false, None).unwrap());
    let workspace = WorkspaceDatabase::open(&literal, false, None).unwrap();
    assert_eq!(workspace.counts().unwrap(), (0, 0));
}
