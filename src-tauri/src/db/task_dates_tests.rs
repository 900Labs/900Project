use super::*;
use tempfile::TempDir;

const DEVICE: &str = "synthetic-task-date-fixture";

fn workspace_with_project(path: &Path) -> (WorkspaceDatabase, String) {
    let db = WorkspaceDatabase::create(path, false, None).expect("create workspace");
    let project = db
        .create_project(
            ProjectCreateRequest {
                name: "Schedule".into(),
                description: None,
                template_id: None,
                budget_amount: None,
                budget_currency: None,
            },
            DEVICE,
        )
        .expect("create project");
    (db, project.id)
}

fn task_request(project_id: &str) -> TaskCreateRequest {
    TaskCreateRequest {
        project_id: project_id.into(),
        parent_id: None,
        title: "Work item".into(),
        description: None,
        status: Some("todo".into()),
        priority: Some("high".into()),
        start_date: None,
        due_date: None,
        estimated_minutes: Some(60),
        assignee_id: None,
    }
}

fn task_date_history(db: &WorkspaceDatabase, task_id: &str) -> Vec<(String, i64, String)> {
    let connection = db.open_read_connection().expect("read connection");
    let mut statement = connection
        .prepare(
            "SELECT operation, version, field_changes FROM change_log
             WHERE entity_type = 'tasks' AND entity_id = ?1 ORDER BY version",
        )
        .expect("prepare task history query");
    let rows = statement
        .query_map([task_id], |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)))
        .expect("query task history");
    rows.collect::<Result<Vec<_>, _>>().expect("task history")
}

#[test]
fn task_dates_reject_invalid_creation_without_changing_tasks_or_milestones() {
    let temp_dir = TempDir::new().expect("temp dir");
    let (db, project_id) = workspace_with_project(&temp_dir.path().join("schedule.sqlite"));
    let date = "2028-02-29";
    for (start, due, detail) in [
        (Some("2026-02-29"), None, "invalid ISO date: 2026-02-29"),
        (None, Some("2028-2-29"), "invalid ISO date: 2028-2-29"),
        (Some(""), None, "invalid ISO date: "),
        (None, Some("0000-01-01"), "invalid ISO date: 0000-01-01"),
        (
            Some("2028-03-01"),
            Some(date),
            "due date must not be earlier than the start date",
        ),
    ] {
        let error = db
            .create_task(
                TaskCreateRequest {
                    start_date: start.map(str::to_owned),
                    due_date: due.map(str::to_owned),
                    ..task_request(&project_id)
                },
                DEVICE,
            )
            .expect_err("reject invalid task dates");
        assert!(matches!(error, AppError::InvalidInput(value) if value == detail));
    }
    let error = db
        .create_milestone(
            MilestoneCreateRequest {
                project_id: project_id.clone(),
                title: "Checkpoint".into(),
                due_date: Some("2028-04-31".into()),
                status: None,
            },
            DEVICE,
        )
        .expect_err("reject nonexistent milestone date");
    assert!(
        matches!(error, AppError::InvalidInput(value) if value == "invalid ISO date: 2028-04-31")
    );

    let counts = db
        .open_read_connection()
        .expect("read connection")
        .query_row(
            "SELECT (SELECT COUNT(*) FROM tasks),
                    (SELECT COUNT(*) FROM milestones),
                    (SELECT COUNT(*) FROM change_log WHERE entity_type IN ('tasks', 'milestones'))",
            [],
            |row| {
                Ok((
                    row.get::<_, i64>(0)?,
                    row.get::<_, i64>(1)?,
                    row.get::<_, i64>(2)?,
                ))
            },
        )
        .expect("count tasks, milestones and their history after rejection");
    assert_eq!(counts, (0, 0, 0));

    for (start, due) in [
        (None, None),
        (Some(date), None),
        (None, Some(date)),
        (Some(date), Some(date)),
    ] {
        let task = db
            .create_task(
                TaskCreateRequest {
                    start_date: start.map(str::to_owned),
                    due_date: due.map(str::to_owned),
                    ..task_request(&project_id)
                },
                DEVICE,
            )
            .expect("save optional and same-day task dates");
        assert_eq!(
            (task.start_date.as_deref(), task.due_date.as_deref()),
            (start, due)
        );
    }
    for due in [None, Some(date)] {
        let milestone = db
            .create_milestone(
                MilestoneCreateRequest {
                    project_id: project_id.clone(),
                    title: "Checkpoint".into(),
                    due_date: due.map(str::to_owned),
                    status: None,
                },
                DEVICE,
            )
            .expect("save optional milestone date");
        assert_eq!(milestone.due_date.as_deref(), due);
    }
}

#[test]
fn task_dates_reject_invalid_recurrence_input_and_offsets_without_writing() {
    let temp_dir = TempDir::new().expect("temp dir");
    let (db, project_id) = workspace_with_project(&temp_dir.path().join("recurrence.sqlite"));
    for (first_run, start_offset, due_offset, code) in [
        ("2028-2-29", 0, None, "invalid_date"),
        ("2027-02-29", 0, None, "invalid_date"),
        ("2028-02-29", 1, Some(0), "dates_out_of_order"),
        ("0001-01-01", -1, None, "recurrence_date_range"),
        ("9999-12-30", 0, Some(2), "recurrence_date_range"),
        ("9999-12-31", 0, None, "recurrence_date_range"),
    ] {
        let error = db
            .create_recurring_task_rule(
                RecurringTaskRuleCreateRequest {
                    project_id: project_id.clone(),
                    title: "Recurring work item".into(),
                    description: None,
                    status: None,
                    priority: None,
                    assignee_id: None,
                    estimated_minutes: None,
                    frequency: "daily".into(),
                    interval_count: None,
                    next_run_date: first_run.into(),
                    start_date_offset_days: Some(start_offset),
                    due_date_offset_days: due_offset,
                },
                DEVICE,
            )
            .expect_err("reject invalid recurrence dates");
        assert_eq!(crate::error::ErrorPayload::from(error).message, code);
    }

    let counts = db
        .open_read_connection()
        .expect("read connection")
        .query_row(
            "SELECT (SELECT COUNT(*) FROM recurring_task_rules),
                    (SELECT COUNT(*) FROM tasks),
                    (SELECT COUNT(*) FROM change_log WHERE entity_type IN ('recurring_task_rules', 'tasks'))",
            [],
            |row| Ok((row.get::<_, i64>(0)?, row.get::<_, i64>(1)?, row.get::<_, i64>(2)?)),
        )
        .expect("count recurrence rules, tasks and their history after rejection");
    assert_eq!(counts, (0, 0, 0));
}

#[test]
fn task_dates_allow_board_moves_that_preserve_legacy_dates() {
    let temp_dir = TempDir::new().expect("temp dir");
    let (db, project_id) = workspace_with_project(&temp_dir.path().join("board.sqlite"));
    let due = "2028-03-01";
    for (legacy_start, date_error) in [
        ("legacy date", "invalid ISO date: legacy date"),
        (
            "2028-03-02",
            "due date must not be earlier than the start date",
        ),
    ] {
        let task = db
            .create_task(task_request(&project_id), DEVICE)
            .expect("create task to simulate a legacy task");
        let legacy_title = format!(" {} ", task.title);
        db.writer
            .lock()
            .expect("writer")
            .execute(
                "UPDATE tasks SET start_date = ?1, due_date = ?2, title = ?3 WHERE id = ?4",
                params![legacy_start, due, legacy_title, task.id],
            )
            .expect("insert legacy dates");
        let mut board_patch = TaskUpdateRequest {
            id: task.id.clone(),
            project_id: project_id.clone(),
            parent_id: task.parent_id,
            title: legacy_title.clone(),
            description: task.description,
            status: task.status,
            priority: task.priority,
            position: task.position + 1000,
            assignee_id: task.assignee_id,
            start_date: Some(legacy_start.into()),
            due_date: Some(due.into()),
            estimated_minutes: task.estimated_minutes,
        };
        let reordered = db
            .update_task(board_patch.clone(), DEVICE)
            .expect("allow reordering with unchanged legacy dates");
        assert_eq!(reordered.position, board_patch.position);
        assert_eq!(reordered.status, board_patch.status);
        assert_eq!(reordered.title, legacy_title);
        assert_eq!(reordered.start_date.as_deref(), Some(legacy_start));
        assert_eq!(reordered.due_date.as_deref(), Some(due));

        board_patch.status = "in_progress".into();
        let moved = db
            .update_task(board_patch.clone(), DEVICE)
            .expect("allow lane changes with unchanged legacy dates");
        assert_eq!(moved.status, "in_progress");
        assert_eq!(moved.position, reordered.position);
        assert_eq!(moved.start_date, reordered.start_date);
        assert_eq!(moved.due_date, reordered.due_date);
        let original_history = task_date_history(&db, &task.id);
        assert_eq!(original_history.len(), 3);

        let pending_content_edit = TaskUpdateRequest {
            position: board_patch.position + 1000,
            description: Some("New content".into()),
            ..board_patch.clone()
        };
        let error = db
            .update_task(pending_content_edit.clone(), DEVICE)
            .expect_err("require valid dates when a board move changes content");
        assert!(matches!(error, AppError::InvalidInput(value) if value == date_error));

        let error = db
            .update_task(
                TaskUpdateRequest {
                    position: board_patch.position + 1000,
                    start_date: Some("2028-03-03".into()),
                    ..board_patch
                },
                DEVICE,
            )
            .expect_err("require valid dates when a board move also changes dates");
        assert!(matches!(
            error,
            AppError::InvalidInput(value) if value == "due date must not be earlier than the start date"
        ));
        let after_rejection = db.fetch_task(&task.id).expect("read unchanged task");
        assert_eq!(
            serde_json::to_value(after_rejection).unwrap(),
            serde_json::to_value(moved).unwrap()
        );
        assert_eq!(task_date_history(&db, &task.id), original_history);

        let corrected = db
            .update_task(
                TaskUpdateRequest {
                    start_date: Some(due.into()),
                    ..pending_content_edit
                },
                DEVICE,
            )
            .expect("allow content edits once the dates are corrected");
        assert_eq!(corrected.description.as_deref(), Some("New content"));
        assert_eq!(corrected.start_date.as_deref(), Some(due));
        assert_eq!(corrected.due_date.as_deref(), Some(due));
    }
}

#[test]
fn task_edits_can_keep_a_deleted_assignee_but_cannot_assign_one() {
    let temp_dir = TempDir::new().expect("temp dir");
    let (db, project_id) = workspace_with_project(&temp_dir.path().join("assignees.sqlite"));
    let member = db
        .create_team_member(
            TeamMemberCreateRequest {
                name: "Former task owner".into(),
                email: None,
                role: None,
                avatar_color: None,
            },
            DEVICE,
        )
        .expect("create task owner");
    let assigned = db
        .create_task(
            TaskCreateRequest {
                assignee_id: Some(member.id.clone()),
                ..task_request(&project_id)
            },
            DEVICE,
        )
        .expect("create assigned task");
    let unassigned = db
        .create_task(task_request(&project_id), DEVICE)
        .expect("create unassigned task");
    db.delete_team_member(&member.id, DEVICE)
        .expect("delete task owner");

    let update = TaskUpdateRequest {
        id: assigned.id,
        project_id,
        parent_id: assigned.parent_id,
        title: "Updated work item".into(),
        description: assigned.description,
        status: assigned.status,
        priority: assigned.priority,
        position: assigned.position,
        assignee_id: assigned.assignee_id,
        start_date: assigned.start_date,
        due_date: assigned.due_date,
        estimated_minutes: assigned.estimated_minutes,
    };
    let saved = db
        .update_task(update.clone(), DEVICE)
        .expect("edit task with its existing assignee");
    assert_eq!(saved.title, update.title);
    assert_eq!(saved.assignee_id.as_deref(), Some(member.id.as_str()));

    for rejected_assignee in [member.id.as_str(), "missing-member"] {
        let error = db
            .update_task(
                TaskUpdateRequest {
                    id: unassigned.id.clone(),
                    position: unassigned.position,
                    assignee_id: Some(rejected_assignee.into()),
                    ..update.clone()
                },
                DEVICE,
            )
            .expect_err("reject assigning a deleted or missing member");
        assert!(matches!(
            error,
            AppError::InvalidInput(value) if value == format!("team member does not exist: {rejected_assignee}")
        ));
    }
    let unchanged = db.fetch_task(&unassigned.id).expect("read unchanged task");
    assert_eq!(unchanged.assignee_id, None);
    assert_eq!(unchanged.title, unassigned.title);
    assert_eq!(task_date_history(&db, &unassigned.id).len(), 1);
}

#[test]
fn task_dates_repair_legacy_records_in_place_and_preserve_links_on_reopen() {
    let temp_dir = TempDir::new().expect("temp dir");
    let path = temp_dir.path().join("legacy.sqlite");
    let (db, project_id) = workspace_with_project(&path);
    let parent = db
        .create_task(task_request(&project_id), DEVICE)
        .expect("create parent");
    let member = db
        .create_team_member(
            TeamMemberCreateRequest {
                name: "Task owner".into(),
                email: None,
                role: None,
                avatar_color: None,
            },
            DEVICE,
        )
        .expect("create task owner");
    let task = db
        .create_task(
            TaskCreateRequest {
                parent_id: Some(parent.id.clone()),
                assignee_id: Some(member.id.clone()),
                start_date: Some("2028-02-28".into()),
                due_date: Some("2028-02-29".into()),
                ..task_request(&project_id)
            },
            DEVICE,
        )
        .expect("create child task");
    let dependency = db
        .create_task_dependency(
            TaskDependencyCreateRequest {
                predecessor_id: parent.id.clone(),
                successor_id: task.id.clone(),
                dependency_type: None,
                lag_minutes: None,
            },
            DEVICE,
        )
        .expect("link dependency");
    let source_path = temp_dir.path().join("fixture.txt");
    fs::write(&source_path, "Synthetic attachment").expect("write fixture");
    let attachment = db
        .create_attachment(
            AttachmentCreateRequest {
                project_id: project_id.clone(),
                task_id: Some(task.id.clone()),
                source_path: source_path.to_string_lossy().into_owned(),
                file_name: None,
            },
            DEVICE,
        )
        .expect("link attachment");
    db.start_timer(
        TimerStartRequest {
            task_id: task.id.clone(),
            member_id: Some(member.id.clone()),
        },
        DEVICE,
    )
    .expect("start timer");
    let time_entry = db
        .stop_timer(
            TimerStopRequest {
                description: Some("Initial work".into()),
            },
            DEVICE,
        )
        .expect("record time entry");
    db.writer
        .lock()
        .expect("writer")
        .execute(
            "UPDATE tasks SET start_date = 'legacy date' WHERE id = ?1",
            [&task.id],
        )
        .expect("simulate an existing invalid task date");
    let original_history = task_date_history(&db, &task.id);
    assert_eq!(original_history.len(), 1);
    drop(db);

    let db = WorkspaceDatabase::open(&path, false, None).expect("reopen legacy workspace");
    let legacy_task = db
        .list_tasks(&project_id)
        .expect("list legacy tasks")
        .into_iter()
        .find(|listed| listed.id == task.id)
        .expect("read legacy task");
    assert_eq!(legacy_task.start_date.as_deref(), Some("legacy date"));
    let valid_update = TaskUpdateRequest {
        id: task.id.clone(),
        project_id: project_id.clone(),
        parent_id: Some(parent.id.clone()),
        title: "Corrected work item".into(),
        description: Some("Updated notes".into()),
        status: task.status.clone(),
        priority: "low".into(),
        position: task.position,
        assignee_id: Some(member.id.clone()),
        start_date: Some("2028-02-29".into()),
        due_date: Some("2028-02-29".into()),
        estimated_minutes: Some(90),
    };
    for (start, due, detail) in [
        (
            "2028-03-01",
            "2028-02-29",
            "due date must not be earlier than the start date",
        ),
        ("2028-02-29", "2028-03-00", "invalid ISO date: 2028-03-00"),
    ] {
        let error = db
            .update_task(
                TaskUpdateRequest {
                    start_date: Some(start.into()),
                    due_date: Some(due.into()),
                    ..valid_update.clone()
                },
                DEVICE,
            )
            .expect_err("reject invalid task edit");
        assert!(matches!(error, AppError::InvalidInput(value) if value == detail));
        let after_rejection = db.fetch_task(&task.id).expect("read after rejected edit");
        assert_eq!(
            serde_json::to_value(after_rejection).unwrap(),
            serde_json::to_value(&legacy_task).unwrap()
        );
        assert_eq!(task_date_history(&db, &task.id), original_history);
    }

    let saved = db
        .update_task(valid_update, DEVICE)
        .expect("correct task dates");
    assert_eq!(saved.id, task.id);
    assert_eq!(saved.created_at, task.created_at);
    assert_eq!(saved.position, task.position);
    assert_eq!(saved.parent_id.as_deref(), Some(parent.id.as_str()));
    assert_eq!(saved.assignee_id.as_deref(), Some(member.id.as_str()));
    assert_eq!(saved.title, "Corrected work item");
    assert_eq!(saved.description.as_deref(), Some("Updated notes"));
    assert_eq!(saved.priority, "low");
    assert_eq!(saved.estimated_minutes, Some(90));
    assert_eq!(saved.start_date.as_deref(), Some("2028-02-29"));
    assert_eq!(saved.due_date.as_deref(), Some("2028-02-29"));
    drop(db);

    let db = WorkspaceDatabase::open(&path, false, None).expect("reopen updated workspace");
    let reopened = db.fetch_task(&task.id).expect("read saved task");
    assert_eq!(
        serde_json::to_value(reopened).unwrap(),
        serde_json::to_value(saved).unwrap()
    );
    let attachments = db.list_attachments(&project_id).expect("list attachments");
    assert_eq!(attachments.len(), 1);
    assert_eq!(attachments[0].id, attachment.id);
    assert_eq!(attachments[0].task_id.as_deref(), Some(task.id.as_str()));
    let preview = db
        .preview_attachment(&attachment.id)
        .expect("preview same attachment");
    assert_eq!(
        preview.text_content.as_deref(),
        Some("Synthetic attachment")
    );
    let dependencies = db
        .list_task_dependencies(&project_id)
        .expect("list dependencies");
    assert_eq!(dependencies.len(), 1);
    assert_eq!(dependencies[0].id, dependency.id);
    assert_eq!(dependencies[0].predecessor_id, parent.id);
    assert_eq!(dependencies[0].successor_id, task.id);
    let time_entries = db
        .list_time_entries(&project_id)
        .expect("list recorded time");
    assert_eq!(time_entries.len(), 1);
    assert_eq!(time_entries[0].id, time_entry.id);
    assert_eq!(time_entries[0].task_id, task.id);
    assert_eq!(time_entries[0].duration_ms, time_entry.duration_ms);
    let history = task_date_history(&db, &task.id);
    assert_eq!(history.len(), 2);
    assert_eq!(history[0], original_history[0]);
    assert_eq!((history[1].0.as_str(), history[1].1), ("update", 2));
    let payload: serde_json::Value =
        serde_json::from_str(&history[1].2).expect("read edit history");
    assert_eq!(payload["start_date"], "2028-02-29");
    assert_eq!(payload["due_date"], "2028-02-29");
}
