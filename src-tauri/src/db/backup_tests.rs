use super::{
    attachment_storage_root, ProjectCreateRequest, WorkspaceBackupRequest, WorkspaceDatabase,
};
use crate::error::{AppError, ErrorPayload};
use std::fs;
use tempfile::tempdir;
use uuid::Uuid;

#[test]
fn backup_does_not_replace_an_open_or_closed_workspace() {
    let directory = tempdir().unwrap();
    let source =
        WorkspaceDatabase::create(&directory.path().join("source.sqlite"), false, None).unwrap();
    let destination = directory.path().join("backup.sqlite");
    let previous = WorkspaceDatabase::create(&destination, false, None).unwrap();
    let reader = previous.open_read_connection().unwrap();
    reader
        .execute_batch("BEGIN; SELECT count(*) FROM projects;")
        .unwrap();
    let request = || WorkspaceBackupRequest {
        output_path: destination.display().to_string(),
    };
    let project = source
        .create_project(
            ProjectCreateRequest {
                name: "Latest".into(),
                description: None,
                template_id: None,
                budget_amount: None,
                budget_currency: None,
            },
            "test",
        )
        .unwrap();
    assert_collision(source.workspace_backup(request()).unwrap_err());
    drop(reader);
    assert!(previous.list_projects().unwrap().is_empty());
    drop(previous);
    let before = fs::read(&destination).unwrap();
    assert_collision(source.workspace_backup(request()).unwrap_err());
    assert_eq!(fs::read(&destination).unwrap(), before);
    assert!(!attachment_storage_root(&destination).exists());

    let new_backup = directory.path().join("fresh.sqlite");
    source
        .workspace_backup(WorkspaceBackupRequest {
            output_path: new_backup.display().to_string(),
        })
        .unwrap();
    let restored = WorkspaceDatabase::open(&new_backup, false, None).unwrap();
    assert_eq!(restored.list_projects().unwrap()[0].id, project.id);
}

fn assert_collision(error: AppError) {
    assert_eq!(ErrorPayload::from(error).message, "file_exists");
}

#[test]
fn backup_refuses_any_existing_companion_artifact() {
    let directory = tempdir().unwrap();
    let source =
        WorkspaceDatabase::create(&directory.path().join("source.sqlite"), false, None).unwrap();
    let output = directory.path().join("backup.sqlite");
    for suffix in ["-wal", "-shm", "-journal", ".attachments"] {
        let companion = directory.path().join(format!("backup.sqlite{suffix}"));
        let previous = if suffix == ".attachments" {
            fs::create_dir(&companion).unwrap();
            companion.join("keep.txt")
        } else {
            companion.clone()
        };
        fs::write(&previous, b"preserve this data").unwrap();
        let error = source
            .workspace_backup(WorkspaceBackupRequest {
                output_path: output.display().to_string(),
            })
            .unwrap_err();
        assert_collision(error);
        assert_eq!(fs::read(&previous).unwrap(), b"preserve this data");
        assert!(!output.exists());
        fs::remove_file(previous).unwrap();
        if suffix == ".attachments" {
            fs::remove_dir(companion).unwrap();
        }
    }
}

#[test]
fn backup_rolls_back_staging_if_a_destination_appears_during_copy() {
    let directory = tempdir().unwrap();
    let output = directory.path().join("backup.sqlite");
    let error = super::recovery::write_backup(&output, |staged| {
        fs::write(staged, b"staged database")?;
        fs::create_dir(attachment_storage_root(staged))?;
        fs::write(&output, b"previous writer")?;
        Ok(())
    })
    .unwrap_err();
    assert_collision(error);
    assert_eq!(fs::read(output).unwrap(), b"previous writer");
    assert_eq!(fs::read_dir(directory.path()).unwrap().count(), 1);
}

#[test]
fn backup_size_matches_closed_database_and_prior_backup_is_preserved() {
    for encrypted in [false, true] {
        let directory = tempdir().unwrap();
        let passphrase = encrypted.then(|| Uuid::new_v4().to_string());
        let source = WorkspaceDatabase::create(
            &directory.path().join("source.sqlite"),
            encrypted,
            passphrase.clone(),
        )
        .unwrap();
        for count in 1..=2 {
            let destination = directory
                .path()
                .join(format!("backup-{count}/backup.sqlite"));
            let project = source
                .create_project(
                    ProjectCreateRequest {
                        name: format!("Project {count}"),
                        description: Some("example".repeat(900)),
                        template_id: None,
                        budget_amount: None,
                        budget_currency: None,
                    },
                    "test",
                )
                .unwrap();
            let request = || WorkspaceBackupRequest {
                output_path: destination.display().to_string(),
            };
            let backup = source.workspace_backup(request()).unwrap();
            let original_bytes = fs::read(&destination).unwrap();
            assert_collision(source.workspace_backup(request()).unwrap_err());
            assert_eq!(fs::read(&destination).unwrap(), original_bytes);

            // Copy just the database. A successful backup cannot depend on the
            // writer's WAL to recover the latest rows or its final byte count.
            let isolated = directory.path().join(format!("restored-{count}.sqlite"));
            let bytes = fs::copy(&destination, &isolated).unwrap();
            assert_eq!(backup.bytes_written as u64, bytes);
            let restored =
                WorkspaceDatabase::open(&isolated, encrypted, passphrase.clone()).unwrap();
            let projects = restored.list_projects().unwrap();
            assert_eq!(projects.len(), count);
            assert!(projects.iter().any(|entry| entry.id == project.id));
        }
    }
}
