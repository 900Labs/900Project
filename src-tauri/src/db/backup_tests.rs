use super::{ProjectCreateRequest, WorkspaceBackupRequest, WorkspaceDatabase};
use std::fs;
use tempfile::tempdir;
use uuid::Uuid;

#[test]
fn backup_does_not_replace_an_in_use_destination() {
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
    assert!(source.workspace_backup(request()).is_err());
    drop(reader);
    assert!(previous.list_projects().unwrap().is_empty());
    drop(previous);
    source.workspace_backup(request()).unwrap();
    let restored = WorkspaceDatabase::open(&destination, false, None).unwrap();
    assert_eq!(restored.list_projects().unwrap()[0].id, project.id);
}

#[test]
fn backup_size_matches_closed_database_on_create_and_replace() {
    for encrypted in [false, true] {
        let directory = tempdir().unwrap();
        let passphrase = encrypted.then(|| Uuid::new_v4().to_string());
        let source = WorkspaceDatabase::create(
            &directory.path().join("source.sqlite"),
            encrypted,
            passphrase.clone(),
        )
        .unwrap();
        let destination = directory.path().join("backup.sqlite");

        for count in 1..=2 {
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
            let backup = source
                .workspace_backup(WorkspaceBackupRequest {
                    output_path: destination.display().to_string(),
                })
                .unwrap();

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
