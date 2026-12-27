use super::*;
use tempfile::TempDir;

const DEVICE: &str = "synthetic-task-search";

fn create_project(db: &WorkspaceDatabase, name: &str) -> String {
    db.create_project(
        ProjectCreateRequest {
            name: name.into(),
            description: None,
            template_id: None,
            budget_amount: None,
            budget_currency: None,
        },
        DEVICE,
    )
    .expect("create project")
    .id
}

fn create_task(db: &WorkspaceDatabase, project_id: &str, title: &str) -> TaskSummary {
    db.create_task(
        TaskCreateRequest {
            project_id: project_id.into(),
            parent_id: None,
            title: title.into(),
            description: None,
            status: None,
            priority: None,
            assignee_id: None,
            start_date: None,
            due_date: None,
            estimated_minutes: None,
        },
        DEVICE,
    )
    .expect("create task")
}

#[test]
fn task_search_ids_returns_every_live_match_in_the_requested_project() {
    let temp_dir = TempDir::new().expect("temp dir");
    let db = WorkspaceDatabase::create(&temp_dir.path().join("search.sqlite"), false, None)
        .expect("create workspace");
    let project_id = create_project(&db, "Garden");
    let other_project_id = create_project(&db, "Orchard");
    let mut expected = (0..55)
        .map(|number| create_task(&db, &project_id, &format!("Planting {number}")).id)
        .collect::<Vec<_>>();
    let other_task = create_task(&db, &other_project_id, "Planting other");
    create_task(&db, &project_id, "Irrigation");
    let removed = create_task(&db, &project_id, "Planting removed");
    db.delete_task(&removed.id, DEVICE).expect("delete task");

    let mut results = db
        .search_task_ids(&project_id, "plant")
        .expect("search task IDs");
    results.sort();
    expected.sort();
    assert_eq!(results, expected);
    assert_eq!(
        db.search_task_ids(&other_project_id, "plant")
            .expect("search second project"),
        vec![other_task.id]
    );
    assert_eq!(
        db.search_tasks(TaskSearchRequest {
            query: "plant".into(),
            project_id: Some(project_id),
        })
        .expect("search ranked task summaries")
        .len(),
        50
    );

    db.delete_project(&other_project_id, DEVICE)
        .expect("delete project");
    assert!(matches!(
        db.search_task_ids(&other_project_id, "plant"),
        Err(AppError::InvalidInput(_))
    ));
}

#[test]
fn task_search_ids_uses_fts_prefixes_and_reflects_task_edits() {
    let temp_dir = TempDir::new().expect("temp dir");
    let db = WorkspaceDatabase::create(&temp_dir.path().join("search.sqlite"), false, None)
        .expect("create workspace");
    let project_id = create_project(&db, "Workshop");
    let task = create_task(&db, &project_id, "Finish: pre-production");
    create_task(&db, &project_id, "Production");

    assert_eq!(
        db.search_task_ids(&project_id, "  \"pre-prod\"!  ")
            .expect("search with punctuation"),
        vec![task.id.clone()]
    );
    for query in ["  ", "\"!:-*"] {
        assert!(db
            .search_task_ids(&project_id, query)
            .expect("search without indexed terms")
            .is_empty());
    }

    db.update_task(
        TaskUpdateRequest {
            id: task.id.clone(),
            project_id: project_id.clone(),
            parent_id: None,
            title: "Complete workshop".into(),
            description: Some("Quality checklist".into()),
            status: task.status,
            priority: task.priority,
            position: task.position,
            assignee_id: None,
            start_date: None,
            due_date: None,
            estimated_minutes: None,
        },
        DEVICE,
    )
    .expect("edit task");

    assert!(db
        .search_task_ids(&project_id, "pre-production")
        .expect("search for previous title")
        .is_empty());
    assert_eq!(
        db.search_task_ids(&project_id, "quality check")
            .expect("search edited description"),
        vec![task.id]
    );
}
