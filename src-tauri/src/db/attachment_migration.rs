use std::{collections::BTreeSet, io, path::Path};

use rusqlite::{functions::FunctionFlags, params, Connection, TransactionBehavior};
use uuid::Uuid;
use zeroize::Zeroizing;

use super::{
    attachment_crypto::generate_key,
    attachment_store::{
        legacy_hashes, remove_legacy_attachments, AttachmentStore, EncryptedAttachmentStore,
    },
    LATEST_SCHEMA_VERSION,
};
use crate::error::AppError;

pub(super) const ENCRYPTED_WORKSPACE_SCHEMA_VERSION: i64 = 7;
pub(super) const MIGRATION_0007: &str =
    include_str!("../../migrations/0007_encrypted_attachment_storage.sql");

pub(super) fn register_format_guard(connection: &Connection) -> Result<(), AppError> {
    connection.create_scalar_function(
        "nine_hundred_project_encrypted_attachment_store_v1",
        0,
        FunctionFlags::SQLITE_UTF8 | FunctionFlags::SQLITE_INNOCUOUS,
        |_| Ok(1_i64),
    )?;
    Ok(())
}

pub(super) fn unlock_encrypted_store(
    workspace_path: &Path,
    connection: &mut Connection,
    allow_upgrade: bool,
) -> Result<EncryptedAttachmentStore, AppError> {
    migrate(workspace_path, connection, allow_upgrade, |_| Ok(()))
}

#[derive(Clone, Copy, PartialEq, Eq)]
pub(super) enum InterruptAt {
    Staged,
    Published,
    Activated,
    Cleanup,
}

#[cfg(test)]
pub(super) fn unlock_encrypted_store_with_interruption(
    workspace_path: &Path,
    connection: &mut Connection,
    interrupt_at: InterruptAt,
) -> Result<EncryptedAttachmentStore, AppError> {
    migrate(workspace_path, connection, true, |point| {
        if point == interrupt_at {
            Err(io::Error::other(
                "injected attachment migration interruption",
            ))
        } else {
            Ok(())
        }
    })
}

fn migrate(
    workspace_path: &Path,
    connection: &mut Connection,
    allow_upgrade: bool,
    checkpoint: impl Fn(InterruptAt) -> io::Result<()>,
) -> Result<EncryptedAttachmentStore, AppError> {
    connection.pragma_update(None, "synchronous", "FULL")?;
    let legacy = AttachmentStore::new(workspace_path, None);
    let transaction = connection.transaction_with_behavior(TransactionBehavior::Immediate)?;
    let version =
        transaction.pragma_query_value(None, "user_version", |row| row.get::<_, i64>(0))?;
    match version {
        ENCRYPTED_WORKSPACE_SCHEMA_VERSION => {}
        LATEST_SCHEMA_VERSION if allow_upgrade => initialize(&transaction, workspace_path, legacy)?,
        LATEST_SCHEMA_VERSION => return Err(format_changed()),
        _ => {
            return Err(AppError::State(
                "unsupported encrypted workspace format".into(),
            ))
        }
    }
    let (active, id, key) = transaction.query_row(
        "SELECT active, id, key FROM encrypted_attachment_store WHERE singleton = 1",
        [],
        |row| {
            let key = Zeroizing::new(row.get::<_, [u8; 32]>(2)?);
            Ok((row.get::<_, bool>(0)?, row.get::<_, String>(1)?, key))
        },
    )?;
    if !active && !allow_upgrade {
        return Err(format_changed());
    }
    let id = Uuid::try_parse(&id)
        .map_err(|_| AppError::State("invalid encrypted attachment storage identifier".into()))?;
    let settings = EncryptedAttachmentStore::new(id, key);
    let store = AttachmentStore::new(workspace_path, Some(&settings));
    if !active {
        store.remove_interrupted_stages()?;
    }
    // Both the key and journal exist durably before any conversion writes.
    transaction.commit()?;

    if !active {
        for sha256 in migration_hashes(connection)? {
            let transaction =
                connection.transaction_with_behavior(TransactionBehavior::Immediate)?;
            if active_store(&transaction)? {
                break;
            }
            store.migrate_blob(legacy, &sha256, || checkpoint(InterruptAt::Staged))?;
            checkpoint(InterruptAt::Published)?;
            transaction.execute(
                "UPDATE encrypted_attachment_migration SET published = 1 WHERE sha256 = ?1",
                [&sha256],
            )?;
            transaction.commit()?;
        }
    }

    let transaction = connection.transaction_with_behavior(TransactionBehavior::Immediate)?;
    if !active_store(&transaction)? {
        let pending: bool = transaction.query_row(
            "SELECT EXISTS(SELECT 1 FROM encrypted_attachment_migration WHERE published = 0)",
            [],
            |row| row.get(0),
        )?;
        if pending {
            return Err(AppError::State(
                "encrypted attachment migration is incomplete".into(),
            ));
        }
        for sha256 in migration_hashes(&transaction)? {
            store.verify(&sha256)?;
        }
        for sha256 in live_hashes(&transaction)? {
            store.verify(&sha256)?;
        }
        transaction.execute("UPDATE encrypted_attachment_store SET active = 1", [])?;
        transaction.execute("DELETE FROM encrypted_attachment_migration", [])?;
        transaction.commit()?;
        checkpoint(InterruptAt::Activated)?;
    } else {
        transaction.commit()?;
    }

    let transaction = connection.transaction_with_behavior(TransactionBehavior::Immediate)?;
    remove_legacy_attachments(store, || checkpoint(InterruptAt::Cleanup))?;
    transaction.commit()?;
    Ok(settings)
}

fn format_changed() -> AppError {
    AppError::State("encrypted workspace changed while opening; reopen the workspace".into())
}

fn initialize(
    connection: &Connection,
    workspace_path: &Path,
    legacy: AttachmentStore<'_>,
) -> Result<(), AppError> {
    let mut hashes = live_hashes(connection)?
        .into_iter()
        .collect::<BTreeSet<_>>();
    hashes.extend(legacy_hashes(workspace_path)?);
    for sha256 in &hashes {
        legacy.verify(sha256).map_err(|error| {
            AppError::State(format!(
                "legacy attachment {sha256} could not be verified: {error}"
            ))
        })?;
    }
    let key = generate_key()?;
    connection.execute_batch(MIGRATION_0007)?;
    connection.execute(
        "INSERT INTO encrypted_attachment_store (singleton, id, key, active) VALUES (1, ?1, ?2, 0)",
        params![Uuid::new_v4().to_string(), &key[..]],
    )?;
    for sha256 in hashes {
        connection.execute(
            "INSERT INTO encrypted_attachment_migration (sha256) VALUES (?1)",
            [&sha256],
        )?;
    }
    connection.pragma_update(None, "user_version", ENCRYPTED_WORKSPACE_SCHEMA_VERSION)?;
    Ok(())
}

fn active_store(connection: &Connection) -> Result<bool, AppError> {
    Ok(connection.query_row(
        "SELECT active FROM encrypted_attachment_store WHERE singleton = 1",
        [],
        |row| row.get(0),
    )?)
}

fn migration_hashes(connection: &Connection) -> Result<Vec<String>, AppError> {
    let mut statement =
        connection.prepare("SELECT sha256 FROM encrypted_attachment_migration ORDER BY sha256")?;
    let hashes = statement.query_map([], |row| row.get(0))?;
    Ok(hashes.collect::<Result<_, _>>()?)
}

pub(super) fn live_hashes(connection: &Connection) -> Result<Vec<String>, AppError> {
    let mut statement = connection.prepare(
        "SELECT DISTINCT sha256 FROM attachments WHERE deleted_at IS NULL ORDER BY sha256",
    )?;
    let hashes = statement.query_map([], |row| row.get(0))?;
    Ok(hashes.collect::<Result<_, _>>()?)
}

#[cfg(test)]
mod tests {
    use std::{fs, path::PathBuf, sync::LazyLock};

    use tempfile::TempDir;

    use super::*;
    use crate::db::{
        apply_pragmas, open_connection, run_migrations, seed_project_templates, sha256_hex,
        write_attachment_blob, WorkspaceBackupRequest, WorkspaceDatabase,
    };

    static PASSPHRASE: LazyLock<String> = LazyLock::new(|| Uuid::new_v4().to_string());

    fn legacy_fixture(path: &Path) -> (Connection, Vec<(String, Vec<u8>)>) {
        let mut connection = open_connection(path, true, Some(PASSPHRASE.as_str()), false).unwrap();
        apply_pragmas(&connection).unwrap();
        run_migrations(&mut connection).unwrap();
        connection.execute(
            "INSERT INTO projects (id, name, device_id, created_at, updated_at) VALUES ('project', 'Migration fixture', 'test', 1, 1)",
            [],
        ).unwrap();
        let payloads = [
            vec![],
            vec![0x6a; 512 * 1024],
            b"unreferenced data".to_vec(),
        ];
        let mut blobs = Vec::new();
        for (index, bytes) in payloads.into_iter().enumerate() {
            let sha256 = sha256_hex(&bytes);
            write_attachment_blob(path, &sha256, &bytes).unwrap();
            if index < 2 {
                connection.execute(
                    "INSERT INTO attachments (id, project_id, file_name, byte_size, sha256, device_id, created_at, updated_at)
                     VALUES (?1, 'project', 'sample.txt', ?2, ?3, 'test', 1, 1)",
                    params![format!("attachment-{index}"), bytes.len() as i64, &sha256],
                ).unwrap();
            }
            blobs.push((sha256, bytes));
        }
        (connection, blobs)
    }

    fn read_legacy_path(path: &Path, sha256: &str) -> PathBuf {
        AttachmentStore::new(path, None).path(sha256).unwrap()
    }

    #[test]
    fn restarts_at_each_migration_boundary_without_losing_any_blob() {
        for stop in [
            InterruptAt::Staged,
            InterruptAt::Published,
            InterruptAt::Activated,
            InterruptAt::Cleanup,
        ] {
            let directory = TempDir::new().unwrap();
            let path = directory.path().join("legacy.sqlite");
            let (mut connection, blobs) = legacy_fixture(&path);
            let interrupted =
                unlock_encrypted_store_with_interruption(&path, &mut connection, stop);
            assert!(interrupted.is_err());
            let (id, key) = connection
                .query_row(
                    "SELECT id, key FROM encrypted_attachment_store",
                    [],
                    |row| {
                        Ok((
                            row.get::<_, String>(0)?,
                            Zeroizing::new(row.get::<_, [u8; 32]>(1)?),
                        ))
                    },
                )
                .unwrap();
            let settings = EncryptedAttachmentStore::new(Uuid::try_parse(&id).unwrap(), key);
            let store = AttachmentStore::new(&path, Some(&settings));
            for (sha256, expected) in &blobs {
                let legacy = read_legacy_path(&path, sha256);
                assert!(
                    fs::read(legacy).is_ok_and(|bytes| bytes == *expected)
                        || store.verify(sha256).is_ok()
                );
            }
            if stop == InterruptAt::Cleanup {
                assert!(active_store(&connection).unwrap());
                assert!(blobs
                    .iter()
                    .any(|(sha256, _)| !read_legacy_path(&path, sha256).exists()));
            }
            drop(connection);
            let reopened = WorkspaceDatabase::open(&path, true, Some(PASSPHRASE.clone())).unwrap();
            assert_eq!(reopened.list_attachments("project").unwrap().len(), 2);
            for (sha256, bytes) in &blobs {
                assert!(!read_legacy_path(&path, sha256).exists());
                assert_eq!(reopened.attachment_store().read(sha256).unwrap(), *bytes);
                let raw = fs::read(store.path(sha256).unwrap()).unwrap();
                assert!(raw.starts_with(b"900ATT01"));
            }
            let reader = reopened.open_read_connection().unwrap();
            let journal_rows: i64 = reader
                .query_row(
                    "SELECT COUNT(*) FROM encrypted_attachment_migration",
                    [],
                    |row| row.get(0),
                )
                .unwrap();
            assert_eq!(journal_rows, 0);
        }
    }

    #[test]
    fn invalid_legacy_contents_leave_schema_and_original_entries_intact() {
        let directory = TempDir::new().unwrap();
        let path = directory.path().join("legacy.sqlite");
        let (connection, blobs) = legacy_fixture(&path);
        drop(connection);
        let failed_blob = read_legacy_path(&path, &blobs[1].0);
        fs::write(&failed_blob, b"damaged fixture contents").unwrap();
        let error = WorkspaceDatabase::open(&path, true, Some(PASSPHRASE.clone()))
            .err()
            .unwrap();
        assert!(error.to_string().contains("could not be verified"));
        let connection = open_connection(&path, true, Some(PASSPHRASE.as_str()), true).unwrap();
        let version: i64 = connection
            .pragma_query_value(None, "user_version", |row| row.get(0))
            .unwrap();
        assert_eq!(version, LATEST_SCHEMA_VERSION);
        assert_eq!(fs::read(failed_blob).unwrap(), b"damaged fixture contents");
        assert_eq!(
            fs::read(read_legacy_path(&path, &blobs[2].0)).unwrap(),
            blobs[2].1
        );
    }

    #[test]
    fn encrypted_backup_restores_offline_and_preserves_orphans_and_prior_destinations() {
        let directory = TempDir::new().unwrap();
        let path = directory.path().join("source.sqlite");
        let (old, blobs) = legacy_fixture(&path);
        drop(old);
        let source = WorkspaceDatabase::open(&path, true, Some(PASSPHRASE.clone())).unwrap();
        source.delete_attachment("attachment-0", "test").unwrap();
        assert!(source.attachment_store().read(&blobs[0].0).is_err());
        assert_eq!(
            source.attachment_store().read(&blobs[2].0).unwrap(),
            blobs[2].1
        );

        let old_path = directory.path().join("old-backup.sqlite");
        drop(legacy_fixture(&old_path));
        let old_database = fs::read(&old_path).unwrap();
        let request = |path: &Path| WorkspaceBackupRequest {
            output_path: path.to_str().unwrap().into(),
        };
        let error = source.workspace_backup(request(&old_path)).unwrap_err();
        assert_eq!(
            crate::error::ErrorPayload::from(error).message,
            "file_exists"
        );
        assert_eq!(fs::read(&old_path).unwrap(), old_database);
        for (sha256, bytes) in &blobs {
            assert_eq!(
                fs::read(read_legacy_path(&old_path, sha256)).unwrap(),
                *bytes
            );
        }

        let other_path = directory.path().join("other-backup.sqlite");
        let other = WorkspaceDatabase::create(&other_path, true, Some(PASSPHRASE.clone())).unwrap();
        drop(other);
        let error = source.workspace_backup(request(&other_path)).unwrap_err();
        assert_eq!(
            crate::error::ErrorPayload::from(error).message,
            "file_exists"
        );

        let backup_path = directory.path().join("backup.sqlite");
        let backup = source.workspace_backup(request(&backup_path)).unwrap();
        let bytes = fs::read(&backup_path).unwrap();
        assert_eq!(backup.bytes_written, bytes.len());
        let error = source.workspace_backup(request(&backup_path)).unwrap_err();
        assert_eq!(
            crate::error::ErrorPayload::from(error).message,
            "file_exists"
        );
        assert_eq!(fs::read(&backup_path).unwrap(), bytes);
        drop(source);
        let offline = directory.path().join("offline");
        fs::create_dir(&offline).unwrap();
        for source_path in [&path, &crate::db::attachment_storage_root(&path)] {
            fs::rename(source_path, offline.join(source_path.file_name().unwrap())).unwrap();
        }
        assert!(WorkspaceDatabase::open(&backup_path, true, Some("incorrect".into())).is_err());
        let restored =
            WorkspaceDatabase::open(&backup_path, true, Some(PASSPHRASE.clone())).unwrap();
        let attachments = restored.list_attachments("project").unwrap();
        assert_eq!(attachments.len(), 1);
        assert_eq!(attachments[0].sha256, blobs[1].0);
        for (sha256, bytes) in &blobs[1..] {
            assert!(!read_legacy_path(&backup_path, sha256).exists());
            assert_eq!(restored.attachment_store().read(sha256).unwrap(), *bytes);
            let raw = fs::read(restored.attachment_store().path(sha256).unwrap()).unwrap();
            assert!(raw.starts_with(b"900ATT01"));
        }
    }

    #[test]
    fn upgrade_requires_the_previous_session_to_close_and_blocks_older_startup() {
        let directory = TempDir::new().unwrap();
        let path = directory.path().join("legacy.sqlite");
        let (previous, blobs) = legacy_fixture(&path);
        let error = WorkspaceDatabase::open(&path, true, Some(PASSPHRASE.clone()))
            .err()
            .unwrap();
        assert!(
            error.to_string().contains("close other sessions"),
            "{error}"
        );
        let version: i64 = previous
            .pragma_query_value(None, "user_version", |row| row.get(0))
            .unwrap();
        assert_eq!(version, LATEST_SCHEMA_VERSION);
        assert!(blobs
            .iter()
            .all(|(sha256, _)| read_legacy_path(&path, sha256).exists()));
        drop(previous);

        let upgraded = WorkspaceDatabase::open(&path, true, Some(PASSPHRASE.clone())).unwrap();
        assert_eq!(upgraded.list_attachments("project").unwrap().len(), 2);
        // Mirror the previous app's open and mandatory template seed without the new function.
        let old = Connection::open(&path).unwrap();
        old.pragma_update(None, "key", PASSPHRASE.as_str()).unwrap();
        apply_pragmas(&old).unwrap();
        let error = seed_project_templates(&old).unwrap_err();
        assert!(
            error
                .to_string()
                .contains("nine_hundred_project_encrypted_attachment_store_v1"),
            "{error}"
        );
    }
}
