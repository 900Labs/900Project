use std::{fs, path::Path};

use tempfile::tempdir;

use super::{recover_backup, WorkspaceDatabase};
use crate::{
    error::AppError,
    models::{
        BackupRecoveryRequest, ExportProjectBundleRequest, ExportProjectReportCsvRequest,
        ImportProjectBundleRequest, ImportProjectBundleResult, MilestoneCreateRequest,
        ProjectCreateRequest, TaskCreateRequest, TaskSummary, TimerStartRequest,
        WorkspaceBackupRequest,
    },
};

const SOURCE_DEVICE: &str = "synthetic-completion-source";
const TARGET_DEVICE: &str = "synthetic-completion-target";

struct ProjectWithDoneItems {
    project_id: String,
    task_id: String,
    milestone_id: String,
}

fn workspace_with_done_items(path: &Path) -> (WorkspaceDatabase, ProjectWithDoneItems) {
    let db = WorkspaceDatabase::create(path, false, None).expect("create source workspace");
    let project = db
        .create_project(
            ProjectCreateRequest {
                name: "Museum catalog".into(),
                description: None,
                template_id: None,
                budget_amount: None,
                budget_currency: None,
            },
            SOURCE_DEVICE,
        )
        .expect("create project");
    let task = create_task(
        &db,
        &project.id,
        "Check catalog records",
        "done",
        SOURCE_DEVICE,
    );
    let milestone = db
        .create_milestone(
            MilestoneCreateRequest {
                project_id: project.id.clone(),
                title: "Catalog ready".into(),
                due_date: Some("2028-07-14".into()),
                status: None,
            },
            SOURCE_DEVICE,
        )
        .expect("create milestone");
    assert_eq!(milestone.status, "pending");
    db.set_milestone_completed(&project.id, &milestone.id, true, SOURCE_DEVICE)
        .expect("finish milestone");
    (
        db,
        ProjectWithDoneItems {
            project_id: project.id,
            task_id: task.id,
            milestone_id: milestone.id,
        },
    )
}

fn completed_workspace(path: &Path) -> (WorkspaceDatabase, ProjectWithDoneItems) {
    let (db, project) = workspace_with_done_items(path);
    db.set_project_completed(&project.project_id, true, SOURCE_DEVICE)
        .expect("complete project");
    (db, project)
}

fn create_task(
    db: &WorkspaceDatabase,
    project_id: &str,
    title: &str,
    status: &str,
    device_id: &str,
) -> TaskSummary {
    db.create_task(
        TaskCreateRequest {
            project_id: project_id.into(),
            title: title.into(),
            status: Some(status.into()),
            parent_id: None,
            description: None,
            priority: None,
            assignee_id: None,
            start_date: None,
            due_date: None,
            estimated_minutes: None,
        },
        device_id,
    )
    .expect("create fixture task")
}

fn export_bundle(db: &WorkspaceDatabase, project_id: &str, path: &Path) {
    db.export_project_bundle(ExportProjectBundleRequest {
        project_id: project_id.into(),
        output_path: path.display().to_string(),
    })
    .expect("export project bundle");
}

fn import_bundle(
    db: &WorkspaceDatabase,
    path: &Path,
    device_id: &str,
) -> Result<ImportProjectBundleResult, AppError> {
    db.import_project_bundle(
        ImportProjectBundleRequest {
            input_path: path.display().to_string(),
            resolutions: Vec::new(),
        },
        device_id,
    )
}

fn shared_active_project(
    directory: &Path,
) -> (WorkspaceDatabase, WorkspaceDatabase, ProjectWithDoneItems) {
    let (source, project) = workspace_with_done_items(&directory.join("source.sqlite"));
    let target = WorkspaceDatabase::create(&directory.join("target.sqlite"), false, None)
        .expect("create target workspace");
    let original_bundle = directory.join("original.900proj");
    export_bundle(&source, &project.project_id, &original_bundle);
    let imported = import_bundle(&target, &original_bundle, TARGET_DEVICE)
        .expect("share the active project before changing either copy");
    assert!(imported.conflicts.is_empty());
    assert_project_status(&target, &project, "active");
    (source, target, project)
}

fn assert_bundle_rejected(db: &WorkspaceDatabase, path: &Path, device_id: &str) {
    let error = import_bundle(db, path, device_id).expect_err("reject inconsistent merged project");
    assert!(
        matches!(&error, AppError::InvalidInput(detail)
            if detail == "bundle would leave unfinished work in a completed project"),
        "unexpected import error: {error}"
    );
}

fn assert_project_status(db: &WorkspaceDatabase, project: &ProjectWithDoneItems, status: &str) {
    let projects = db.list_projects().expect("list projects");
    assert_eq!(projects.len(), 1);
    assert_eq!(projects[0].id, project.project_id);
    assert_eq!(projects[0].status, status);

    let tasks = db.list_tasks(&project.project_id).expect("list tasks");
    assert_eq!(tasks.len(), 1);
    assert_eq!(tasks[0].id, project.task_id);
    assert_eq!(tasks[0].status, "done");

    let milestones = db.list_milestones().expect("list milestones");
    assert_eq!(milestones.len(), 1);
    assert_eq!(milestones[0].id, project.milestone_id);
    assert_eq!(milestones[0].status, "done");

    let snapshot = db
        .project_report_snapshot(&project.project_id)
        .expect("build report snapshot");
    assert_eq!(snapshot.project_id, project.project_id);
    assert_eq!(snapshot.project_status, status);
    assert_eq!(snapshot.dashboard.completed_tasks, 1);
    let milestone_event = snapshot
        .calendar_events
        .iter()
        .find(|event| event.source_id == project.milestone_id)
        .expect("show milestone in the report calendar");
    assert_eq!(milestone_event.source_type, "milestone");
    assert_eq!(milestone_event.status, "done");
}

#[test]
fn completion_survives_workspace_backup_and_restore() {
    let directory = tempdir().expect("create fixture directory");
    let source_path = directory.path().join("source.sqlite");
    let (source, project) = completed_workspace(&source_path);
    assert_project_status(&source, &project, "completed");

    let backup_path = directory.path().join("backup.sqlite");
    source
        .workspace_backup(WorkspaceBackupRequest {
            output_path: backup_path.display().to_string(),
        })
        .expect("create workspace backup");
    drop(source);
    fs::remove_file(source_path).expect("take the source database offline");

    let recovery_request = || BackupRecoveryRequest {
        backup_path: backup_path.display().to_string(),
        encrypted: false,
        passphrase: None,
        pin: None,
    };
    let verified = recover_backup(recovery_request(), None, None).expect("verify workspace backup");
    let restored_path = directory.path().join("restored.sqlite");
    recover_backup(
        recovery_request(),
        Some((&restored_path, &verified.fingerprint)),
        None,
    )
    .expect("restore verified workspace backup");
    let restored =
        WorkspaceDatabase::open(&restored_path, false, None).expect("open restored workspace");
    assert_project_status(&restored, &project, "completed");

    restored
        .set_project_completed(&project.project_id, false, TARGET_DEVICE)
        .expect("reopen restored project");
    drop(restored);
    let restored =
        WorkspaceDatabase::open(&restored_path, false, None).expect("reopen restored workspace");
    assert_project_status(&restored, &project, "active");
}

#[test]
fn completion_survives_project_bundle_exchange_and_report_export() {
    let directory = tempdir().expect("create fixture directory");
    let (source, project) = completed_workspace(&directory.path().join("source.sqlite"));
    let bundle_path = directory.path().join("catalog.900proj");
    export_bundle(&source, &project.project_id, &bundle_path);

    let target = WorkspaceDatabase::create(&directory.path().join("target.sqlite"), false, None)
        .expect("create target workspace");
    let result = import_bundle(&target, &bundle_path, TARGET_DEVICE)
        .expect("import completed project bundle");
    assert!(result.conflicts.is_empty());
    assert_eq!(result.project_id, project.project_id);
    assert_project_status(&target, &project, "completed");

    let report_path = directory.path().join("project-report.csv");
    target
        .export_project_report_csv(ExportProjectReportCsvRequest {
            project_id: project.project_id.clone(),
            output_path: report_path.display().to_string(),
        })
        .expect("export completed project report");
    let report = fs::read_to_string(report_path).expect("read project report");
    let summary = report.split("\n\n").next().expect("CSV summary section");
    assert!(summary
        .lines()
        .any(|line| line == "project_status,completed"));
    assert!(report.lines().any(|line| line == "Status: Completed"));

    target
        .set_project_completed(&project.project_id, false, TARGET_DEVICE)
        .expect("reopen imported project");
    assert_project_status(&target, &project, "active");
}

#[test]
fn completed_project_rejects_an_incoming_pending_milestone_until_reopened() {
    let directory = tempdir().expect("create fixture directory");
    let (source, target, project) = shared_active_project(directory.path());
    source
        .set_project_completed(&project.project_id, true, SOURCE_DEVICE)
        .expect("complete the source project");
    let remote_task = create_task(
        &target,
        &project.project_id,
        "Archive supporting records",
        "done",
        TARGET_DEVICE,
    );
    let remote_milestone = target
        .create_milestone(
            MilestoneCreateRequest {
                project_id: project.project_id.clone(),
                title: "Send catalog for review".into(),
                due_date: None,
                status: None,
            },
            TARGET_DEVICE,
        )
        .expect("create pending milestone on the other device");
    let incoming = directory.path().join("updated.900proj");
    export_bundle(&target, &project.project_id, &incoming);

    assert_bundle_rejected(&source, &incoming, SOURCE_DEVICE);
    assert_project_status(&source, &project, "completed");

    source
        .set_project_completed(&project.project_id, false, SOURCE_DEVICE)
        .expect("reopen the source project");
    let result = import_bundle(&source, &incoming, SOURCE_DEVICE)
        .expect("import the same bundle after reopening");
    assert!(result.conflicts.is_empty());
    assert_eq!(result.applied_entity_count, 2);
    assert_eq!(
        source.list_projects().expect("list projects")[0].status,
        "active"
    );
    let tasks = source.list_tasks(&project.project_id).expect("list tasks");
    assert!(tasks
        .iter()
        .any(|task| task.id == remote_task.id && task.status == "done"));
    let milestones = source.list_milestones().expect("list milestones");
    assert!(milestones
        .iter()
        .any(|milestone| { milestone.id == remote_milestone.id && milestone.status == "pending" }));
}

#[test]
fn incoming_completion_cannot_lock_local_unfinished_work() {
    let directory = tempdir().expect("create fixture directory");
    let (source, target, project) = shared_active_project(directory.path());
    let local_task = create_task(
        &target,
        &project.project_id,
        "Review tags",
        "todo",
        TARGET_DEVICE,
    );
    source
        .set_project_completed(&project.project_id, true, SOURCE_DEVICE)
        .expect("complete the source project");
    let incoming = directory.path().join("completed.900proj");
    export_bundle(&source, &project.project_id, &incoming);

    assert_bundle_rejected(&target, &incoming, TARGET_DEVICE);
    assert_eq!(
        target.list_projects().expect("list projects")[0].status,
        "active"
    );
    let tasks = target.list_tasks(&project.project_id).expect("list tasks");
    assert_eq!(tasks.len(), 2);
    assert!(tasks
        .iter()
        .any(|task| task.id == local_task.id && task.status == "todo"));
}

#[test]
fn incoming_completion_cannot_lock_a_running_local_timer() {
    let directory = tempdir().expect("create fixture directory");
    let (source, target, project) = shared_active_project(directory.path());
    let timer = target
        .start_timer(
            TimerStartRequest {
                task_id: project.task_id.clone(),
                member_id: None,
            },
            TARGET_DEVICE,
        )
        .expect("start local timer on the done task");
    source
        .set_project_completed(&project.project_id, true, SOURCE_DEVICE)
        .expect("complete the source project");
    let incoming = directory.path().join("completed.900proj");
    export_bundle(&source, &project.project_id, &incoming);

    assert_bundle_rejected(&target, &incoming, TARGET_DEVICE);
    assert_project_status(&target, &project, "active");
    let retained_timer = target
        .timer_state()
        .expect("read timer")
        .expect("retain active timer");
    assert_eq!(retained_timer.task_id, timer.task_id);
    assert_eq!(retained_timer.started_at, timer.started_at);
    assert_eq!(retained_timer.state, "running");
}
