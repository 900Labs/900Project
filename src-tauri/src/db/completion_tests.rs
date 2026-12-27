use std::{fmt::Debug, path::Path};

use chrono::{Days, Local};
use serde_json::{json, Value};
use tempfile::TempDir;

use super::{now_ms, WorkspaceDatabase, MAX_RECURRENCE_CATCH_UP_TASKS};
use crate::{
    error::AppError,
    models::{
        MilestoneCreateRequest, ProjectCreateRequest, ProjectSummary, ProjectUpdateRequest,
        RecurringTaskRuleCreateRequest, TaskCreateRequest, TaskSummary, TaskUpdateRequest,
        TimerStartRequest, TimerStopRequest,
    },
};

const DEVICE: &str = "test-device";
const COMPLETION_DEVICE: &str = "completion-device";
const LOCKED: &str = "reopen this project before making changes";

fn workspace(path: &Path) -> WorkspaceDatabase {
    WorkspaceDatabase::create(path, false, None).expect("create test workspace")
}

fn create_project(db: &WorkspaceDatabase, name: &str) -> ProjectSummary {
    db.create_project(
        ProjectCreateRequest {
            name: name.into(),
            description: Some("Project description".into()),
            template_id: None,
            budget_amount: Some(125),
            budget_currency: Some("SEK".into()),
        },
        DEVICE,
    )
    .expect("create project")
}

fn task_request(project_id: &str, status: &str) -> TaskCreateRequest {
    TaskCreateRequest {
        project_id: project_id.into(),
        parent_id: None,
        title: "Test task".into(),
        description: None,
        status: Some(status.into()),
        priority: None,
        start_date: None,
        due_date: None,
        estimated_minutes: None,
        assignee_id: None,
    }
}

fn task_update(task: &TaskSummary, status: &str) -> TaskUpdateRequest {
    TaskUpdateRequest {
        id: task.id.clone(),
        project_id: task.project_id.clone(),
        parent_id: task.parent_id.clone(),
        title: task.title.clone(),
        description: task.description.clone(),
        status: status.into(),
        priority: task.priority.clone(),
        position: task.position,
        assignee_id: task.assignee_id.clone(),
        start_date: task.start_date.clone(),
        due_date: task.due_date.clone(),
        estimated_minutes: task.estimated_minutes,
    }
}

fn project_update(project: &ProjectSummary, status: &str) -> ProjectUpdateRequest {
    ProjectUpdateRequest {
        id: project.id.clone(),
        name: project.name.clone(),
        description: project.description.clone(),
        status: status.into(),
        budget_amount: project.budget_amount,
        budget_currency: project.budget_currency.clone(),
    }
}

fn milestone_request(project_id: &str, status: &str) -> MilestoneCreateRequest {
    MilestoneCreateRequest {
        project_id: project_id.into(),
        title: "Test milestone".into(),
        due_date: Some("2030-01-02".into()),
        status: Some(status.into()),
    }
}

fn rule_request(project_id: &str, next_run_date: String) -> RecurringTaskRuleCreateRequest {
    RecurringTaskRuleCreateRequest {
        project_id: project_id.into(),
        title: "Weekly task".into(),
        description: None,
        status: None,
        priority: None,
        assignee_id: None,
        estimated_minutes: None,
        frequency: "weekly".into(),
        interval_count: Some(1),
        next_run_date,
        start_date_offset_days: None,
        due_date_offset_days: None,
    }
}

fn assert_invalid<T: Debug>(result: Result<T, AppError>, detail: &str) {
    assert!(
        matches!(result, Err(AppError::InvalidInput(ref message)) if message == detail),
        "{result:?}"
    );
}

fn bundle_state(db: &WorkspaceDatabase, project_id: &str) -> Value {
    serde_json::to_value(
        db.build_project_bundle_payload(project_id)
            .expect("read project with history"),
    )
    .expect("serialize project state")
}

#[test]
fn completion_checks_live_local_tasks_and_milestones() {
    let temp = TempDir::new().unwrap();
    let db = workspace(&temp.path().join("workspace.sqlite"));
    let local = create_project(&db, "Local");
    let other = create_project(&db, "Other");
    let other_task = db
        .create_task(task_request(&other.id, "todo"), DEVICE)
        .unwrap();
    let other_milestone = db
        .create_milestone(milestone_request(&other.id, "pending"), DEVICE)
        .unwrap();
    let task = db
        .create_task(task_request(&local.id, "todo"), DEVICE)
        .unwrap();
    let milestone = db
        .create_milestone(milestone_request(&local.id, "pending"), DEVICE)
        .unwrap();

    let pending = bundle_state(&db, &local.id);
    assert_invalid(
        db.set_project_completed(&local.id, true, DEVICE),
        "finish all tasks before completing this project",
    );
    assert_invalid(
        db.update_project(project_update(&local, "completed"), DEVICE),
        "use the project completion command to complete this project",
    );
    assert_eq!(bundle_state(&db, &local.id), pending);

    db.update_task(task_update(&task, "done"), DEVICE).unwrap();
    let pending = bundle_state(&db, &local.id);
    assert_invalid(
        db.set_project_completed(&local.id, true, DEVICE),
        "finish all milestones before completing this project",
    );
    assert_invalid(
        db.set_milestone_completed(&local.id, &other_milestone.id, true, DEVICE),
        "milestone must belong to the selected project",
    );
    assert_eq!(bundle_state(&db, &local.id), pending);
    assert_eq!(
        db.fetch_milestone(&other_milestone.id).unwrap().status,
        "pending"
    );

    let completed = db
        .set_milestone_completed(&local.id, &milestone.id, true, DEVICE)
        .unwrap();
    assert_eq!(completed.status, "done");
    assert_eq!(completed.title, milestone.title);
    assert_eq!(completed.due_date, milestone.due_date);
    assert_eq!(completed.created_at, milestone.created_at);

    let removed_task = db
        .create_task(task_request(&local.id, "todo"), DEVICE)
        .unwrap();
    let removed_milestone = db
        .create_milestone(milestone_request(&local.id, "pending"), DEVICE)
        .unwrap();
    db.delete_task(&removed_task.id, DEVICE).unwrap();
    db.delete_milestone(&removed_milestone.id, DEVICE).unwrap();
    assert_invalid(
        db.set_milestone_completed(&local.id, &removed_milestone.id, true, DEVICE),
        &format!("milestone does not exist: {}", removed_milestone.id),
    );

    db.start_timer(
        TimerStartRequest {
            task_id: other_task.id,
            member_id: None,
        },
        DEVICE,
    )
    .unwrap();
    db.update_project(project_update(&local, "on_hold"), DEVICE)
        .unwrap();
    assert_eq!(
        db.set_project_completed(&local.id, true, DEVICE)
            .unwrap()
            .status,
        "completed"
    );
    assert_eq!(db.timer_state().unwrap().unwrap().state, "running");
}

#[test]
fn completion_rejects_running_and_paused_timers_until_stopped() {
    let temp = TempDir::new().unwrap();
    let db = workspace(&temp.path().join("workspace.sqlite"));
    let project = create_project(&db, "Timed project");
    let task = db
        .create_task(task_request(&project.id, "done"), DEVICE)
        .unwrap();
    db.start_timer(
        TimerStartRequest {
            task_id: task.id,
            member_id: None,
        },
        DEVICE,
    )
    .unwrap();
    let before = bundle_state(&db, &project.id);
    assert_invalid(
        db.set_project_completed(&project.id, true, DEVICE),
        "stop the active timer before completing this project",
    );
    db.pause_timer().unwrap();
    assert_invalid(
        db.set_project_completed(&project.id, true, DEVICE),
        "stop the active timer before completing this project",
    );
    assert_eq!(bundle_state(&db, &project.id), before);
    db.stop_timer(TimerStopRequest { description: None }, DEVICE)
        .unwrap();
    assert_eq!(
        db.set_project_completed(&project.id, true, DEVICE)
            .unwrap()
            .status,
        "completed"
    );
    assert_eq!(db.list_time_entries(&project.id).unwrap().len(), 1);
}

#[test]
fn completed_projects_lock_work_writes_until_explicitly_reopened() {
    let temp = TempDir::new().unwrap();
    let db = workspace(&temp.path().join("workspace.sqlite"));
    let project = create_project(&db, "Locked project");
    let task = db
        .create_task(task_request(&project.id, "done"), DEVICE)
        .unwrap();
    let milestone = db
        .create_milestone(milestone_request(&project.id, "done"), DEVICE)
        .unwrap();
    let next_run = || Local::now().date_naive().succ_opt().unwrap().to_string();
    let rule = db
        .create_recurring_task_rule(rule_request(&project.id, next_run()), DEVICE)
        .unwrap();
    db.set_project_completed(&project.id, true, DEVICE).unwrap();
    let before = bundle_state(&db, &project.id);

    assert_invalid(
        db.update_project(project_update(&project, "active"), DEVICE),
        LOCKED,
    );
    assert_invalid(db.archive_project(&project.id, DEVICE), LOCKED);
    assert_invalid(
        db.create_task(task_request(&project.id, "done"), DEVICE),
        LOCKED,
    );
    assert_invalid(db.update_task(task_update(&task, "todo"), DEVICE), LOCKED);
    assert_invalid(db.delete_task(&task.id, DEVICE), LOCKED);
    assert_invalid(
        db.create_milestone(milestone_request(&project.id, "done"), DEVICE),
        LOCKED,
    );
    assert_invalid(
        db.set_milestone_completed(&project.id, &milestone.id, false, DEVICE),
        LOCKED,
    );
    assert_invalid(db.delete_milestone(&milestone.id, DEVICE), LOCKED);
    assert_invalid(
        db.create_recurring_task_rule(rule_request(&project.id, next_run()), DEVICE),
        LOCKED,
    );
    assert_invalid(
        db.start_timer(
            TimerStartRequest {
                task_id: task.id.clone(),
                member_id: None,
            },
            DEVICE,
        ),
        LOCKED,
    );
    assert!(db.timer_state().unwrap().is_none());
    assert_eq!(bundle_state(&db, &project.id), before);

    db.set_project_completed(&project.id, false, DEVICE)
        .unwrap();
    assert_eq!(
        db.set_milestone_completed(&project.id, &milestone.id, false, DEVICE)
            .unwrap()
            .status,
        "pending"
    );
    db.delete_recurring_task_rule(&rule.id, DEVICE).unwrap();
    db.update_task(task_update(&task, "todo"), DEVICE).unwrap();
    assert_invalid(
        db.set_project_completed(&project.id, true, DEVICE),
        "finish all tasks before completing this project",
    );
    db.update_task(task_update(&task, "done"), DEVICE).unwrap();
    db.set_milestone_completed(&project.id, &milestone.id, true, DEVICE)
        .unwrap();
    db.set_project_completed(&project.id, true, DEVICE).unwrap();
    db.delete_project(&project.id, DEVICE).unwrap();
    assert!(db.list_projects().unwrap().is_empty());
}

#[test]
fn reopening_catches_up_only_its_project_within_the_existing_cap() {
    let temp = TempDir::new().unwrap();
    let db = workspace(&temp.path().join("workspace.sqlite"));
    let completed = create_project(&db, "Completed");
    let active = create_project(&db, "Active");
    let today = Local::now().date_naive();
    let tomorrow = today.succ_opt().unwrap().to_string();
    let mut daily_rule = rule_request(&completed.id, today.to_string());
    daily_rule.frequency = "daily".into();
    let completed_rule = db.create_recurring_task_rule(daily_rule, DEVICE).unwrap();
    let generated = db.list_tasks(&completed.id).unwrap();
    assert_eq!(generated.len(), 1);
    db.delete_task(&generated[0].id, DEVICE).unwrap();
    let active_rule = db
        .create_recurring_task_rule(rule_request(&active.id, tomorrow), DEVICE)
        .unwrap();
    db.set_project_completed(&completed.id, true, DEVICE)
        .unwrap();
    // The source is far behind and overlaps the existing tombstone for today.
    let stale = today
        .checked_sub_days(Days::new(MAX_RECURRENCE_CATCH_UP_TASKS as u64 + 2))
        .unwrap();
    db.writer
        .lock()
        .unwrap()
        .execute(
            "UPDATE recurring_task_rules
             SET next_run_date = CASE WHEN id = ?1 THEN ?2 ELSE ?3 END
             WHERE id IN (?1, ?4)",
            rusqlite::params![
                completed_rule.id,
                stale.to_string(),
                today.to_string(),
                active_rule.id
            ],
        )
        .unwrap();
    let before = bundle_state(&db, &completed.id);
    assert_eq!(db.materialize_recurring_tasks(DEVICE).unwrap(), 1);
    assert_eq!(db.list_tasks(&active.id).unwrap().len(), 1);
    assert!(db.list_tasks(&completed.id).unwrap().is_empty());
    assert_eq!(bundle_state(&db, &completed.id), before);

    // Add work due in the other project again before explicitly reopening.
    let yesterday = today.pred_opt().unwrap().to_string();
    db.writer
        .lock()
        .unwrap()
        .execute(
            "UPDATE recurring_task_rules SET next_run_date = ?1 WHERE id = ?2",
            rusqlite::params![yesterday, active_rule.id],
        )
        .unwrap();
    let other_before = bundle_state(&db, &active.id);
    db.set_project_completed(&completed.id, false, DEVICE)
        .unwrap();
    let tasks = db.list_tasks(&completed.id).unwrap();
    assert_eq!(tasks.len(), MAX_RECURRENCE_CATCH_UP_TASKS - 1);
    assert!(!tasks.iter().any(|task| task.id == generated[0].id));
    let resumed = db.list_recurring_task_rules(&completed.id).unwrap();
    assert_eq!(
        resumed[0].next_run_date,
        today.succ_opt().unwrap().to_string()
    );
    assert_eq!(bundle_state(&db, &active.id), other_before);

    let after_reopen = bundle_state(&db, &completed.id);
    db.set_project_completed(&completed.id, false, DEVICE)
        .unwrap();
    db.set_project_completed(&active.id, false, DEVICE).unwrap();
    assert_eq!(bundle_state(&db, &active.id), other_before);
    assert_eq!(db.materialize_recurring_tasks(DEVICE).unwrap(), 1);
    assert_eq!(bundle_state(&db, &completed.id), after_reopen);
    assert_eq!(db.materialize_recurring_tasks(DEVICE).unwrap(), 0);
}

#[test]
fn malformed_due_rule_rolls_back_reopening_and_earlier_rule_updates() {
    let temp = TempDir::new().unwrap();
    let db = workspace(&temp.path().join("workspace.sqlite"));
    let project = create_project(&db, "Project with legacy rule");
    let today = Local::now().date_naive();
    let future = today.succ_opt().unwrap().to_string();
    let good = db
        .create_recurring_task_rule(rule_request(&project.id, future.clone()), DEVICE)
        .unwrap();
    let invalid = db
        .create_recurring_task_rule(rule_request(&project.id, future), DEVICE)
        .unwrap();
    db.set_project_completed(&project.id, true, DEVICE).unwrap();
    db.writer
        .lock()
        .unwrap()
        .execute(
            "UPDATE recurring_task_rules
             SET next_run_date = CASE WHEN id = ?1 THEN ?2 ELSE ?3 END,
                 start_date_offset_days = CASE WHEN id = ?1 THEN 0 ELSE ?4 END
             WHERE id IN (?1, ?5)",
            rusqlite::params![
                good.id,
                today.pred_opt().unwrap().to_string(),
                today.to_string(),
                i64::MAX,
                invalid.id
            ],
        )
        .unwrap();
    let before = bundle_state(&db, &project.id);
    assert!(matches!(
        db.set_project_completed(&project.id, false, DEVICE),
        Err(AppError::State(detail)) if detail == "date overflow while shifting recurrence"
    ));
    assert_eq!(bundle_state(&db, &project.id), before);

    db.delete_recurring_task_rule(&invalid.id, DEVICE)
        .expect("retire the invalid rule without changing finished work");
    assert_eq!(db.fetch_project(&project.id).unwrap().status, "completed");
    assert!(db.list_tasks(&project.id).unwrap().is_empty());
    db.set_project_completed(&project.id, false, DEVICE)
        .expect("reopen and catch up the remaining rule");
    assert_eq!(db.list_tasks(&project.id).unwrap().len(), 1);
}

#[test]
fn completion_is_idempotent_and_preserves_auditable_status_through_restart() {
    let temp = TempDir::new().unwrap();
    let path = temp.path().join("workspace.sqlite");
    let db = workspace(&path);
    let project = create_project(&db, "Versioned project");
    let milestone = db
        .create_milestone(milestone_request(&project.id, "pending"), DEVICE)
        .unwrap();
    db.set_milestone_completed(&project.id, &milestone.id, true, COMPLETION_DEVICE)
        .unwrap();
    db.set_project_completed(&project.id, true, COMPLETION_DEVICE)
        .unwrap();
    drop(db);

    let db = WorkspaceDatabase::open(&path, false, None).unwrap();
    let payload = db.build_project_bundle_payload(&project.id).unwrap();
    assert_eq!(payload.project.status, "completed");
    assert_eq!(payload.project.name, project.name);
    assert_eq!(payload.project.description, project.description);
    assert_eq!(payload.project.budget_amount, project.budget_amount);
    assert_eq!(payload.project.budget_currency, project.budget_currency);
    assert_eq!(payload.project.created_at, project.created_at);
    assert!((project.updated_at..=now_ms()).contains(&payload.project.updated_at));
    assert_eq!(payload.project.version, 2);
    assert_eq!(payload.project.device_id, COMPLETION_DEVICE);
    assert_eq!(payload.milestones[0].status, "done");
    assert_eq!(payload.milestones[0].version, 2);
    assert_eq!(payload.milestones[0].device_id, COMPLETION_DEVICE);
    for (entity_id, status) in [(&project.id, "completed"), (&milestone.id, "done")] {
        let entry = payload
            .change_log
            .iter()
            .find(|entry| &entry.entity_id == entity_id && entry.version == 2)
            .unwrap();
        assert_eq!(entry.operation, "update");
        assert_eq!(entry.device_id, COMPLETION_DEVICE);
        assert_eq!(
            serde_json::from_str::<Value>(entry.field_changes.as_deref().unwrap()).unwrap(),
            json!({"status": status})
        );
    }
    let before = bundle_state(&db, &project.id);
    db.set_project_completed(&project.id, true, DEVICE).unwrap();
    assert_eq!(bundle_state(&db, &project.id), before);

    db.set_project_completed(&project.id, false, DEVICE)
        .unwrap();
    db.set_milestone_completed(&project.id, &milestone.id, true, DEVICE)
        .unwrap();
    db.set_milestone_completed(&project.id, &milestone.id, false, DEVICE)
        .unwrap();
    let before = bundle_state(&db, &project.id);
    db.set_project_completed(&project.id, false, DEVICE)
        .unwrap();
    db.set_milestone_completed(&project.id, &milestone.id, false, DEVICE)
        .unwrap();
    assert_eq!(bundle_state(&db, &project.id), before);
    drop(db);

    let db = WorkspaceDatabase::open(&path, false, None).unwrap();
    assert_eq!(db.fetch_project(&project.id).unwrap().status, "active");
    assert_eq!(db.fetch_milestone(&milestone.id).unwrap().status, "pending");
    let payload = db.build_project_bundle_payload(&project.id).unwrap();
    assert_eq!(payload.project.version, 3);
    assert_eq!(payload.milestones[0].version, 3);
    for (entity_id, status) in [(&project.id, "active"), (&milestone.id, "pending")] {
        let entry = payload
            .change_log
            .iter()
            .find(|entry| &entry.entity_id == entity_id && entry.version == 3)
            .unwrap();
        assert_eq!(entry.operation, "update");
        assert_eq!(entry.device_id, DEVICE);
        assert_eq!(
            serde_json::from_str::<Value>(entry.field_changes.as_deref().unwrap()).unwrap(),
            json!({"status": status})
        );
    }
    db.archive_project(&project.id, DEVICE).unwrap();
    assert_invalid(
        db.set_project_completed(&project.id, true, DEVICE),
        "only active or on-hold projects can be completed",
    );
    assert_invalid(
        db.set_project_completed(&project.id, false, DEVICE),
        "only completed projects can be reopened",
    );
    assert_eq!(db.fetch_project(&project.id).unwrap().status, "archived");
}

#[test]
fn lifecycle_rolls_back_status_and_version_if_change_log_write_fails() {
    let temp = TempDir::new().unwrap();
    let db = workspace(&temp.path().join("workspace.sqlite"));
    let project = create_project(&db, "Empty project");
    let other = create_project(&db, "Milestone project");
    let milestone = db
        .create_milestone(milestone_request(&other.id, "pending"), DEVICE)
        .unwrap();
    let project_before = bundle_state(&db, &project.id);
    let milestone_before = bundle_state(&db, &other.id);
    db.writer
        .lock()
        .unwrap()
        .execute_batch(
            "CREATE TEMP TRIGGER fail_completion_log
         BEFORE INSERT ON change_log
         WHEN NEW.operation = 'update'
         BEGIN SELECT RAISE(FAIL, 'injected change log failure'); END;",
        )
        .unwrap();
    assert!(matches!(
        db.set_project_completed(&project.id, true, DEVICE),
        Err(AppError::Sqlite(_))
    ));
    assert!(matches!(
        db.set_milestone_completed(&other.id, &milestone.id, true, DEVICE),
        Err(AppError::Sqlite(_))
    ));
    assert_eq!(bundle_state(&db, &project.id), project_before);
    assert_eq!(bundle_state(&db, &other.id), milestone_before);
    db.writer
        .lock()
        .unwrap()
        .execute_batch("DROP TRIGGER fail_completion_log")
        .unwrap();
    assert_eq!(
        db.set_project_completed(&project.id, true, DEVICE)
            .unwrap()
            .status,
        "completed"
    );
}
