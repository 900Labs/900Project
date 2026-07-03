use std::{
    fs,
    path::{Path, PathBuf},
    time::{Instant, SystemTime, UNIX_EPOCH},
};

use serde::{de::DeserializeOwned, Deserialize, Serialize};

use crate::{
    db::{build_bundle_attachment_preview, WorkspaceDatabase},
    error::AppError,
    models::{
        AttachmentCreateRequest, AttachmentUpdateRequest, ExportProjectBundleRequest,
        ExportProjectPdfRequest, ExportProjectReportCsvRequest, ImportProjectBundleRequest,
        ProjectCreateRequest, TaskCreateRequest,
    },
};

const PERFORMANCE_LIBRARY_VERSION: u32 = 1;
const DEFAULT_PERFORMANCE_ROOT: &str = "artifacts/performance-gates";
const DEFAULT_DEVICE_ID: &str = "performance-gates";

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PerformanceFixtureCatalog {
    pub version: u32,
    pub root: String,
    pub fixtures: Vec<PerformanceFixtureCatalogEntry>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PerformanceFixtureCatalogEntry {
    pub id: String,
    pub description: String,
    pub scenario_path: String,
    pub generated_paths: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
enum PerformanceFixtureScenario {
    WorkspaceScale(WorkspaceScaleFixtureScenario),
    AttachmentPreviewScale(AttachmentPreviewScaleFixtureScenario),
    ImportConflictScale(ImportConflictScaleFixtureScenario),
    ExportScale(ExportScaleFixtureScenario),
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct WorkspaceScaleFixtureScenario {
    pub workspace_path: String,
    pub project_id: String,
    pub expected_task_count: usize,
    pub expected_attachment_count: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct AttachmentPreviewScaleFixtureScenario {
    pub workspace_path: String,
    pub attachment_ids: Vec<String>,
    pub expected_kind: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct ImportConflictScaleFixtureScenario {
    pub target_workspace_path: String,
    pub bundle_path: String,
    pub project_id: String,
    pub expected_attachment_count: usize,
    pub expected_conflict_count: usize,
    pub expected_preview_kind: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct ExportScaleFixtureScenario {
    pub workspace_path: String,
    pub project_id: String,
    pub expected_task_count: usize,
    pub expected_attachment_count: usize,
    pub output_dir: String,
    pub expected_pdf_bytes: usize,
    pub expected_csv_bytes: usize,
    pub expected_bundle_bytes: usize,
}

#[derive(Debug, Clone, Serialize)]
pub struct PerformanceGateReport {
    pub version: u32,
    pub root: String,
    pub generated_at_ms: u64,
    pub report_path: String,
    pub status: String,
    pub categories: Vec<PerformanceGateCategoryReport>,
}

#[derive(Debug, Clone, Serialize)]
pub struct PerformanceGateCategoryReport {
    pub id: String,
    pub description: String,
    pub status: String,
    pub fixture_id: String,
    pub metrics: Vec<PerformanceGateMetric>,
    pub notes: Vec<String>,
    pub output_paths: Vec<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct PerformanceGateMetric {
    pub id: String,
    pub description: String,
    pub unit: String,
    pub actual: u64,
    pub threshold_kind: String,
    pub threshold_value: u64,
    pub passed: bool,
}

#[derive(Debug, Clone)]
struct PerformanceHarnessSpec {
    workspace_parent_count: usize,
    workspace_children_per_parent: usize,
    workspace_attachment_count: usize,
    workspace_attachment_bytes: usize,
    preview_attachment_sample_count: usize,
    import_conflict_count: usize,
    import_attachment_bytes: usize,
    thresholds: PerformanceThresholds,
}

#[derive(Debug, Clone)]
struct PerformanceThresholds {
    workspace_open_ms_max: u64,
    workspace_overview_ms_max: u64,
    workspace_project_list_ms_max: u64,
    workspace_task_list_ms_max: u64,
    workspace_task_tree_ms_max: u64,
    workspace_dashboard_ms_max: u64,
    attachment_preview_total_ms_max: u64,
    attachment_preview_single_ms_max: u64,
    import_conflict_review_ms_max: u64,
    import_conflict_attachment_preview_ms_max: u64,
    export_pdf_ms_max: u64,
    export_csv_ms_max: u64,
    export_bundle_ms_max: u64,
}

#[derive(Debug, Clone)]
struct WorkspaceScaleGenerated {
    workspace_path: PathBuf,
    project_id: String,
    expected_task_count: usize,
    expected_attachment_count: usize,
    preview_attachment_ids: Vec<String>,
    generated_paths: Vec<PathBuf>,
}

pub fn default_performance_fixture_root() -> PathBuf {
    PathBuf::from(DEFAULT_PERFORMANCE_ROOT)
}

pub fn write_performance_fixture_library(
    root: &Path,
    force: bool,
) -> Result<PerformanceFixtureCatalog, AppError> {
    write_performance_fixture_library_with_spec(root, force, &PerformanceHarnessSpec::default())
}

pub fn run_performance_gates(root: &Path) -> Result<PerformanceGateReport, AppError> {
    run_performance_gates_with_spec(root, &PerformanceHarnessSpec::default())
}

fn write_performance_fixture_library_with_spec(
    root: &Path,
    force: bool,
    spec: &PerformanceHarnessSpec,
) -> Result<PerformanceFixtureCatalog, AppError> {
    prepare_fixture_root(root, force)?;

    let workspace = write_workspace_scale_fixture(root, spec)?;
    let attachment_preview = write_attachment_preview_scale_fixture(root, &workspace)?;
    let import_conflicts = write_import_conflict_scale_fixture(root, spec)?;
    let export = write_export_scale_fixture(root, &workspace)?;

    let fixtures = vec![
        workspace_entry(root, &workspace)?,
        attachment_preview,
        import_conflicts,
        export,
    ];
    let catalog = PerformanceFixtureCatalog {
        version: PERFORMANCE_LIBRARY_VERSION,
        root: root.display().to_string(),
        fixtures,
    };
    write_json(&root.join("catalog.json"), &catalog)?;
    Ok(catalog)
}

fn run_performance_gates_with_spec(
    root: &Path,
    spec: &PerformanceHarnessSpec,
) -> Result<PerformanceGateReport, AppError> {
    let catalog: PerformanceFixtureCatalog = read_json(&root.join("catalog.json"))?;
    let mut workspace_scenario = None;
    let mut attachment_preview_scenario = None;
    let mut import_scenario = None;
    let mut export_scenario = None;

    for fixture in &catalog.fixtures {
        let scenario: PerformanceFixtureScenario = read_json(&root.join(&fixture.scenario_path))?;
        match scenario {
            PerformanceFixtureScenario::WorkspaceScale(value) => workspace_scenario = Some(value),
            PerformanceFixtureScenario::AttachmentPreviewScale(value) => {
                attachment_preview_scenario = Some(value)
            }
            PerformanceFixtureScenario::ImportConflictScale(value) => import_scenario = Some(value),
            PerformanceFixtureScenario::ExportScale(value) => export_scenario = Some(value),
        }
    }

    let workspace_report = run_workspace_scale_gate(
        root,
        workspace_scenario
            .as_ref()
            .ok_or_else(|| AppError::State("workspace-scale scenario missing".into()))?,
        &spec.thresholds,
    )?;
    let attachment_preview_report = run_attachment_preview_scale_gate(
        root,
        attachment_preview_scenario
            .as_ref()
            .ok_or_else(|| AppError::State("attachment-preview-scale scenario missing".into()))?,
        &spec.thresholds,
    )?;
    let import_report = run_import_conflict_scale_gate(
        root,
        import_scenario
            .as_ref()
            .ok_or_else(|| AppError::State("import-conflict-scale scenario missing".into()))?,
        &spec.thresholds,
    )?;
    let export_report = run_export_scale_gate(
        root,
        export_scenario
            .as_ref()
            .ok_or_else(|| AppError::State("export-scale scenario missing".into()))?,
        &spec.thresholds,
    )?;

    let categories = vec![
        workspace_report,
        attachment_preview_report,
        import_report,
        export_report,
    ];
    let status = if categories.iter().all(|category| category.status == "ok") {
        "ok"
    } else {
        "failed"
    };
    let report_path = root.join("report.json");
    let report = PerformanceGateReport {
        version: PERFORMANCE_LIBRARY_VERSION,
        root: root.display().to_string(),
        generated_at_ms: now_ms()?,
        report_path: report_path.display().to_string(),
        status: status.into(),
        categories,
    };
    write_json(&report_path, &report)?;
    Ok(report)
}

fn workspace_entry(
    root: &Path,
    generated: &WorkspaceScaleGenerated,
) -> Result<PerformanceFixtureCatalogEntry, AppError> {
    let scenario_path = generated
        .workspace_path
        .parent()
        .ok_or_else(|| AppError::State("workspace-scale fixture missing parent directory".into()))?
        .join("scenario.json");
    Ok(PerformanceFixtureCatalogEntry {
        id: "workspace-scale".into(),
        description:
            "A deterministic large workspace with nested tasks and reusable attachment payloads."
                .into(),
        scenario_path: relative_path(root, &scenario_path)?,
        generated_paths: generated
            .generated_paths
            .iter()
            .map(|path| relative_path(root, path))
            .collect::<Result<Vec<_>, _>>()?,
    })
}

fn write_workspace_scale_fixture(
    root: &Path,
    spec: &PerformanceHarnessSpec,
) -> Result<WorkspaceScaleGenerated, AppError> {
    let fixture_dir = root.join("workspace-scale");
    let seed_dir = fixture_dir.join("seed");
    fs::create_dir_all(&seed_dir)?;

    let workspace_path = fixture_dir.join("workspace.sqlite");
    let db = WorkspaceDatabase::create(&workspace_path, false, None)?;
    let project = db.create_project(
        ProjectCreateRequest {
            name: "Performance Workspace Scale".into(),
            description: Some("Deterministic Sprint 42 workspace-scale fixture".into()),
            template_id: None,
            budget_amount: None,
            budget_currency: None,
        },
        DEFAULT_DEVICE_ID,
    )?;

    let mut parent_ids = Vec::with_capacity(spec.workspace_parent_count);
    for parent_index in 0..spec.workspace_parent_count {
        let parent = db.create_task(
            TaskCreateRequest {
                project_id: project.id.clone(),
                parent_id: None,
                title: format!("Scale Parent {:04}", parent_index + 1),
                description: Some(format!(
                    "Top-level scale fixture bucket {}",
                    parent_index + 1
                )),
                status: Some(status_for_index(parent_index).into()),
                priority: Some(priority_for_index(parent_index).into()),
                assignee_id: None,
                start_date: Some(fixed_date_for_index(parent_index, 1)),
                due_date: Some(fixed_date_for_index(parent_index, 8)),
                estimated_minutes: Some(60 + (parent_index % 5) as i64 * 15),
            },
            DEFAULT_DEVICE_ID,
        )?;
        parent_ids.push(parent.id.clone());

        for child_index in 0..spec.workspace_children_per_parent {
            let task_index = parent_index * spec.workspace_children_per_parent + child_index;
            db.create_task(
                TaskCreateRequest {
                    project_id: project.id.clone(),
                    parent_id: Some(parent.id.clone()),
                    title: format!("Scale Task {:05}", task_index + 1),
                    description: Some(format!(
                        "Deterministic scale workload item {}",
                        task_index + 1
                    )),
                    status: Some(status_for_index(task_index + parent_index).into()),
                    priority: Some(priority_for_index(task_index).into()),
                    assignee_id: None,
                    start_date: Some(fixed_date_for_index(task_index, 2)),
                    due_date: Some(fixed_date_for_index(task_index, 10)),
                    estimated_minutes: Some(15 + (task_index % 8) as i64 * 15),
                },
                DEFAULT_DEVICE_ID,
            )?;
        }
    }

    let mut generated_paths = vec![
        workspace_path.clone(),
        attachment_sidecar_path(&workspace_path),
    ];
    let mut preview_attachment_ids = Vec::with_capacity(
        spec.preview_attachment_sample_count
            .min(spec.workspace_attachment_count),
    );
    for attachment_index in 0..spec.workspace_attachment_count {
        let seed_path = seed_dir.join(format!("attachment-{:02}.txt", attachment_index + 1));
        fs::write(
            &seed_path,
            deterministic_attachment_bytes(attachment_index, spec.workspace_attachment_bytes),
        )?;
        let attachment = db.create_attachment(
            AttachmentCreateRequest {
                project_id: project.id.clone(),
                task_id: Some(parent_ids[attachment_index % parent_ids.len()].clone()),
                source_path: seed_path.display().to_string(),
                file_name: Some(format!("scale-attachment-{:02}.txt", attachment_index + 1)),
            },
            DEFAULT_DEVICE_ID,
        )?;
        if preview_attachment_ids.len() < spec.preview_attachment_sample_count {
            preview_attachment_ids.push(attachment.id);
        }
        generated_paths.push(seed_path);
    }

    let expected_task_count =
        spec.workspace_parent_count * (spec.workspace_children_per_parent + 1);
    let scenario = PerformanceFixtureScenario::WorkspaceScale(WorkspaceScaleFixtureScenario {
        workspace_path: relative_path(root, &workspace_path)?,
        project_id: project.id.clone(),
        expected_task_count,
        expected_attachment_count: spec.workspace_attachment_count,
    });
    let scenario_path = fixture_dir.join("scenario.json");
    write_json(&scenario_path, &scenario)?;
    generated_paths.push(scenario_path);

    Ok(WorkspaceScaleGenerated {
        workspace_path,
        project_id: project.id,
        expected_task_count,
        expected_attachment_count: spec.workspace_attachment_count,
        preview_attachment_ids,
        generated_paths,
    })
}

fn write_attachment_preview_scale_fixture(
    root: &Path,
    workspace: &WorkspaceScaleGenerated,
) -> Result<PerformanceFixtureCatalogEntry, AppError> {
    let fixture_dir = root.join("attachment-preview-scale");
    fs::create_dir_all(&fixture_dir)?;

    let scenario =
        PerformanceFixtureScenario::AttachmentPreviewScale(AttachmentPreviewScaleFixtureScenario {
            workspace_path: relative_path(root, &workspace.workspace_path)?,
            attachment_ids: workspace.preview_attachment_ids.clone(),
            expected_kind: "text".into(),
        });
    let scenario_path = fixture_dir.join("scenario.json");
    write_json(&scenario_path, &scenario)?;

    Ok(PerformanceFixtureCatalogEntry {
        id: "attachment-preview-scale".into(),
        description:
            "A deterministic attachment-preview fixture that exercises the local preview path across distinct blobs."
                .into(),
        scenario_path: relative_path(root, &scenario_path)?,
        generated_paths: vec![
            relative_path(root, &workspace.workspace_path)?,
            relative_path(root, &attachment_sidecar_path(&workspace.workspace_path))?,
            relative_path(root, &scenario_path)?,
        ],
    })
}

fn write_import_conflict_scale_fixture(
    root: &Path,
    spec: &PerformanceHarnessSpec,
) -> Result<PerformanceFixtureCatalogEntry, AppError> {
    let fixture_dir = root.join("import-conflict-scale");
    fs::create_dir_all(&fixture_dir)?;

    let source_workspace = fixture_dir.join("source.workspace.sqlite");
    let target_workspace = fixture_dir.join("target.workspace.sqlite");
    let bundle_path = fixture_dir.join("incoming-scale.900proj");
    let conflict_report_path = fixture_dir.join("conflict-report.json");
    let scenario_path = fixture_dir.join("scenario.json");
    let seed_bundle_path = fixture_dir.join("seed.900proj");
    let seed_dir = fixture_dir.join("seed");
    fs::create_dir_all(&seed_dir)?;

    let source = WorkspaceDatabase::create(&source_workspace, false, None)?;
    let target = WorkspaceDatabase::create(&target_workspace, false, None)?;
    let project = source.create_project(
        ProjectCreateRequest {
            name: "Performance Import Conflict Scale".into(),
            description: Some("Deterministic Sprint 42 import-conflict fixture".into()),
            template_id: None,
            budget_amount: None,
            budget_currency: None,
        },
        "performance-import-source",
    )?;
    let local_task = source.create_task(
        TaskCreateRequest {
            project_id: project.id.clone(),
            parent_id: None,
            title: "Local attachment bucket".into(),
            description: Some("Target-side attachment placement".into()),
            status: Some("todo".into()),
            priority: Some("medium".into()),
            assignee_id: None,
            start_date: None,
            due_date: None,
            estimated_minutes: None,
        },
        "performance-import-source",
    )?;
    let incoming_task = source.create_task(
        TaskCreateRequest {
            project_id: project.id.clone(),
            parent_id: None,
            title: "Incoming attachment bucket".into(),
            description: Some("Source-side attachment placement".into()),
            status: Some("todo".into()),
            priority: Some("medium".into()),
            assignee_id: None,
            start_date: None,
            due_date: None,
            estimated_minutes: None,
        },
        "performance-import-source",
    )?;

    let mut attachment_ids = Vec::with_capacity(spec.import_conflict_count);
    for attachment_index in 0..spec.import_conflict_count {
        let seed_path = seed_dir.join(format!("attachment-{:03}.txt", attachment_index + 1));
        fs::write(
            &seed_path,
            deterministic_attachment_bytes(attachment_index, spec.import_attachment_bytes),
        )?;
        let attachment = source.create_attachment(
            AttachmentCreateRequest {
                project_id: project.id.clone(),
                task_id: Some(local_task.id.clone()),
                source_path: seed_path.display().to_string(),
                file_name: Some(format!(
                    "conflict-attachment-{:03}.txt",
                    attachment_index + 1
                )),
            },
            "performance-import-source",
        )?;
        attachment_ids.push(attachment.id);
    }

    source.export_project_bundle(ExportProjectBundleRequest {
        project_id: project.id.clone(),
        output_path: seed_bundle_path.display().to_string(),
    })?;
    target.import_project_bundle(
        ImportProjectBundleRequest {
            input_path: seed_bundle_path.display().to_string(),
            resolutions: Vec::new(),
        },
        "performance-import-target",
    )?;
    remove_path(&seed_bundle_path)?;

    for attachment_id in &attachment_ids {
        target.update_attachment(
            AttachmentUpdateRequest {
                id: attachment_id.clone(),
                project_id: project.id.clone(),
                task_id: None,
            },
            "performance-import-target",
        )?;
        source.update_attachment(
            AttachmentUpdateRequest {
                id: attachment_id.clone(),
                project_id: project.id.clone(),
                task_id: Some(incoming_task.id.clone()),
            },
            "performance-import-source",
        )?;
    }

    source.export_project_bundle(ExportProjectBundleRequest {
        project_id: project.id.clone(),
        output_path: bundle_path.display().to_string(),
    })?;

    let conflict_result = target.import_project_bundle(
        ImportProjectBundleRequest {
            input_path: bundle_path.display().to_string(),
            resolutions: Vec::new(),
        },
        "performance-import-verify",
    )?;
    if conflict_result.conflicts.len() != spec.import_conflict_count {
        return Err(AppError::State(format!(
            "expected {} conflicts in the import scale fixture, found {}",
            spec.import_conflict_count,
            conflict_result.conflicts.len()
        )));
    }
    write_json(&conflict_report_path, &conflict_result)?;

    let scenario =
        PerformanceFixtureScenario::ImportConflictScale(ImportConflictScaleFixtureScenario {
            target_workspace_path: relative_path(root, &target_workspace)?,
            bundle_path: relative_path(root, &bundle_path)?,
            project_id: project.id.clone(),
            expected_attachment_count: spec.import_conflict_count,
            expected_conflict_count: spec.import_conflict_count,
            expected_preview_kind: "text".into(),
        });
    write_json(&scenario_path, &scenario)?;

    Ok(PerformanceFixtureCatalogEntry {
        id: "import-conflict-scale".into(),
        description:
            "A deterministic attachment-conflict fixture that exercises import-review and incoming preview paths."
                .into(),
        scenario_path: relative_path(root, &scenario_path)?,
        generated_paths: vec![
            relative_path(root, &source_workspace)?,
            relative_path(root, &attachment_sidecar_path(&source_workspace))?,
            relative_path(root, &target_workspace)?,
            relative_path(root, &attachment_sidecar_path(&target_workspace))?,
            relative_path(root, &bundle_path)?,
            relative_path(root, &conflict_report_path)?,
            relative_path(root, &scenario_path)?,
        ],
    })
}

fn write_export_scale_fixture(
    root: &Path,
    workspace: &WorkspaceScaleGenerated,
) -> Result<PerformanceFixtureCatalogEntry, AppError> {
    let fixture_dir = root.join("export-scale");
    let output_dir = fixture_dir.join("outputs");
    fs::create_dir_all(&output_dir)?;

    let db = WorkspaceDatabase::open(&workspace.workspace_path, false, None)?;
    let pdf_path = output_dir.join("project-report.pdf");
    let csv_path = output_dir.join("project-report.csv");
    let bundle_path = output_dir.join("project-transfer.900proj");
    let pdf_artifact = db.export_project_pdf(ExportProjectPdfRequest {
        project_id: workspace.project_id.clone(),
        output_path: pdf_path.display().to_string(),
    })?;
    let csv_artifact = db.export_project_report_csv(ExportProjectReportCsvRequest {
        project_id: workspace.project_id.clone(),
        output_path: csv_path.display().to_string(),
    })?;
    let bundle_artifact = db.export_project_bundle(ExportProjectBundleRequest {
        project_id: workspace.project_id.clone(),
        output_path: bundle_path.display().to_string(),
    })?;

    let scenario = PerformanceFixtureScenario::ExportScale(ExportScaleFixtureScenario {
        workspace_path: relative_path(root, &workspace.workspace_path)?,
        project_id: workspace.project_id.clone(),
        expected_task_count: workspace.expected_task_count,
        expected_attachment_count: workspace.expected_attachment_count,
        output_dir: relative_path(root, &output_dir)?,
        expected_pdf_bytes: pdf_artifact.bytes_written,
        expected_csv_bytes: csv_artifact.bytes_written,
        expected_bundle_bytes: bundle_artifact.bytes_written,
    });
    let scenario_path = fixture_dir.join("scenario.json");
    write_json(&scenario_path, &scenario)?;

    Ok(PerformanceFixtureCatalogEntry {
        id: "export-scale".into(),
        description:
            "A reusable large-project export fixture for PDF, CSV, and bundle gate measurements."
                .into(),
        scenario_path: relative_path(root, &scenario_path)?,
        generated_paths: vec![
            relative_path(root, &workspace.workspace_path)?,
            relative_path(root, &attachment_sidecar_path(&workspace.workspace_path))?,
            relative_path(root, &output_dir)?,
            relative_path(root, &scenario_path)?,
        ],
    })
}

fn run_workspace_scale_gate(
    root: &Path,
    scenario: &WorkspaceScaleFixtureScenario,
    thresholds: &PerformanceThresholds,
) -> Result<PerformanceGateCategoryReport, AppError> {
    let workspace_path = root.join(&scenario.workspace_path);
    let workspace_bytes = fs::metadata(&workspace_path)?.len();
    let attachment_bytes = directory_size(&attachment_sidecar_path(&workspace_path))?;

    let (db, open_ms) = measure(|| {
        let db = WorkspaceDatabase::open(&workspace_path, false, None)?;
        db.materialize_recurring_tasks(DEFAULT_DEVICE_ID)?;
        db.prune_orphan_attachment_blobs()?;
        Ok(db)
    })?;
    let (overview, overview_ms) = measure(|| db.overview())?;
    let (projects, project_list_ms) = measure(|| db.list_projects())?;
    let (tasks, task_list_ms) = measure(|| db.list_tasks(&scenario.project_id))?;
    let (tree, task_tree_ms) = measure(|| db.task_tree(&scenario.project_id))?;
    let (dashboard, dashboard_ms) = measure(|| db.project_dashboard(&scenario.project_id))?;
    let attachments = db.list_attachments(&scenario.project_id)?;

    let metrics = vec![
        exact_metric(
            "project_count",
            "Workspace project count",
            projects.len() as u64,
            1,
            "count",
        ),
        exact_metric(
            "task_count",
            "Large workspace task count",
            tasks.len() as u64,
            scenario.expected_task_count as u64,
            "count",
        ),
        exact_metric(
            "attachment_count",
            "Large workspace attachment count",
            attachments.len() as u64,
            scenario.expected_attachment_count as u64,
            "count",
        ),
        max_metric(
            "workspace_open_ms",
            "Workspace open and startup maintenance time",
            open_ms,
            thresholds.workspace_open_ms_max,
            "ms",
        ),
        max_metric(
            "workspace_overview_ms",
            "Workspace overview query time",
            overview_ms,
            thresholds.workspace_overview_ms_max,
            "ms",
        ),
        max_metric(
            "workspace_project_list_ms",
            "Workspace project list query time",
            project_list_ms,
            thresholds.workspace_project_list_ms_max,
            "ms",
        ),
        max_metric(
            "workspace_task_list_ms",
            "Task list query time",
            task_list_ms,
            thresholds.workspace_task_list_ms_max,
            "ms",
        ),
        max_metric(
            "workspace_task_tree_ms",
            "Task tree query time",
            task_tree_ms,
            thresholds.workspace_task_tree_ms_max,
            "ms",
        ),
        max_metric(
            "workspace_dashboard_ms",
            "Project dashboard query time",
            dashboard_ms,
            thresholds.workspace_dashboard_ms_max,
            "ms",
        ),
    ];

    Ok(category_report(
        "workspace-scale",
        "Large workspace startup and query gate",
        "workspace-scale",
        metrics,
        vec![
            format!("Workspace bytes: {workspace_bytes}"),
            format!("Attachment bytes: {attachment_bytes}"),
            format!(
                "Overview totals: {} project(s), {} task(s), {} overdue.",
                overview.total_projects, overview.total_tasks, overview.overdue_tasks
            ),
            format!(
                "Task tree rows: {}. Dashboard in-progress tasks: {}.",
                tree.len(),
                dashboard.in_progress_tasks
            ),
        ],
        Vec::new(),
    ))
}

fn run_attachment_preview_scale_gate(
    root: &Path,
    scenario: &AttachmentPreviewScaleFixtureScenario,
    thresholds: &PerformanceThresholds,
) -> Result<PerformanceGateCategoryReport, AppError> {
    let workspace_path = root.join(&scenario.workspace_path);
    let db = WorkspaceDatabase::open(&workspace_path, false, None)?;

    let total_started_at = Instant::now();
    let mut max_single_ms = 0_u64;
    let mut expected_kind_count = 0_u64;
    let mut observed_kinds = Vec::with_capacity(scenario.attachment_ids.len());
    for attachment_id in &scenario.attachment_ids {
        let (preview, preview_ms) = measure(|| db.preview_attachment(attachment_id))?;
        max_single_ms = max_single_ms.max(preview_ms);
        if preview.kind == scenario.expected_kind {
            expected_kind_count += 1;
        }
        observed_kinds.push(preview.kind);
    }
    let total_ms = total_started_at.elapsed().as_millis() as u64;

    Ok(category_report(
        "attachment-preview-scale",
        "Attachment preview responsiveness gate",
        "attachment-preview-scale",
        vec![
            exact_metric(
                "preview_attachment_count",
                "Distinct attachments previewed",
                scenario.attachment_ids.len() as u64,
                scenario.attachment_ids.len() as u64,
                "count",
            ),
            exact_metric(
                "preview_expected_kind_count",
                "Attachment previews matching the expected kind",
                expected_kind_count,
                scenario.attachment_ids.len() as u64,
                "count",
            ),
            max_metric(
                "attachment_preview_total_ms",
                "Total attachment preview runtime",
                total_ms,
                thresholds.attachment_preview_total_ms_max,
                "ms",
            ),
            max_metric(
                "attachment_preview_single_ms",
                "Slowest single attachment preview runtime",
                max_single_ms,
                thresholds.attachment_preview_single_ms_max,
                "ms",
            ),
        ],
        vec![format!(
            "Observed preview kinds: {}",
            observed_kinds.join(", ")
        )],
        Vec::new(),
    ))
}

fn run_import_conflict_scale_gate(
    root: &Path,
    scenario: &ImportConflictScaleFixtureScenario,
    thresholds: &PerformanceThresholds,
) -> Result<PerformanceGateCategoryReport, AppError> {
    let temp_root = make_temp_root("performance-import-conflict-run")?;
    let staged_workspace = temp_root.join("target.workspace.sqlite");
    let fixture_workspace = root.join(&scenario.target_workspace_path);
    copy_workspace_fixture(&fixture_workspace, &staged_workspace)?;

    let db = WorkspaceDatabase::open(&staged_workspace, false, None)?;
    let attachment_count = db.list_attachments(&scenario.project_id)?.len();
    let bundle_path = root.join(&scenario.bundle_path);
    let bundle_bytes = fs::metadata(&bundle_path)?.len();
    let (result, import_ms) = measure(|| {
        db.import_project_bundle(
            ImportProjectBundleRequest {
                input_path: bundle_path.display().to_string(),
                resolutions: Vec::new(),
            },
            "performance-import-run",
        )
    })?;

    let preview_source = result
        .conflicts
        .iter()
        .find_map(|conflict| conflict.incoming_attachment.as_ref())
        .ok_or_else(|| {
            AppError::State(
                "import-conflict-scale fixture is missing incoming attachment metadata".into(),
            )
        })?;
    let (preview, preview_ms) =
        measure(|| build_bundle_attachment_preview(bundle_path.as_path(), preview_source))?;

    let report = category_report(
        "import-conflict-scale",
        "Large attachment-conflict review gate",
        "import-conflict-scale",
        vec![
            exact_metric(
                "attachment_count",
                "Transfer target attachment count",
                attachment_count as u64,
                scenario.expected_attachment_count as u64,
                "count",
            ),
            exact_metric(
                "conflict_count",
                "Import review conflict count",
                result.conflicts.len() as u64,
                scenario.expected_conflict_count as u64,
                "count",
            ),
            exact_metric(
                "incoming_preview_expected_kind",
                "Incoming conflict attachment preview matched the expected kind",
                u64::from(preview.kind == scenario.expected_preview_kind),
                1,
                "count",
            ),
            max_metric(
                "import_conflict_review_ms",
                "Import conflict review runtime",
                import_ms,
                thresholds.import_conflict_review_ms_max,
                "ms",
            ),
            max_metric(
                "import_conflict_attachment_preview_ms",
                "Incoming conflict attachment preview runtime",
                preview_ms,
                thresholds.import_conflict_attachment_preview_ms_max,
                "ms",
            ),
        ],
        vec![
            format!("Incoming bundle bytes: {bundle_bytes}"),
            format!("Incoming preview kind: {}", preview.kind),
            format!(
                "Import summary: {} applied, {} skipped, {} resolved.",
                result.applied_entity_count,
                result.skipped_entity_count,
                result.resolved_entity_count
            ),
        ],
        Vec::new(),
    );
    drop(db);
    remove_path(&temp_root)?;
    Ok(report)
}

fn run_export_scale_gate(
    root: &Path,
    scenario: &ExportScaleFixtureScenario,
    thresholds: &PerformanceThresholds,
) -> Result<PerformanceGateCategoryReport, AppError> {
    let workspace_path = root.join(&scenario.workspace_path);
    let output_dir = root.join(&scenario.output_dir);
    prepare_output_dir(&output_dir)?;

    let db = WorkspaceDatabase::open(&workspace_path, false, None)?;
    let task_count = db.list_tasks(&scenario.project_id)?.len();
    let attachment_count = db.list_attachments(&scenario.project_id)?.len();
    let pdf_path = output_dir.join("project-report.pdf");
    let csv_path = output_dir.join("project-report.csv");
    let bundle_path = output_dir.join("project-transfer.900proj");

    let (pdf_artifact, pdf_ms) = measure(|| {
        db.export_project_pdf(ExportProjectPdfRequest {
            project_id: scenario.project_id.clone(),
            output_path: pdf_path.display().to_string(),
        })
    })?;
    let (csv_artifact, csv_ms) = measure(|| {
        db.export_project_report_csv(ExportProjectReportCsvRequest {
            project_id: scenario.project_id.clone(),
            output_path: csv_path.display().to_string(),
        })
    })?;
    let (bundle_artifact, bundle_ms) = measure(|| {
        db.export_project_bundle(ExportProjectBundleRequest {
            project_id: scenario.project_id.clone(),
            output_path: bundle_path.display().to_string(),
        })
    })?;

    Ok(category_report(
        "export-scale",
        "Long-running export and PDF gate",
        "export-scale",
        vec![
            exact_metric(
                "task_count",
                "Export project task count",
                task_count as u64,
                scenario.expected_task_count as u64,
                "count",
            ),
            exact_metric(
                "attachment_count",
                "Export project attachment count",
                attachment_count as u64,
                scenario.expected_attachment_count as u64,
                "count",
            ),
            max_metric(
                "export_pdf_ms",
                "Project PDF export runtime",
                pdf_ms,
                thresholds.export_pdf_ms_max,
                "ms",
            ),
            max_metric(
                "export_csv_ms",
                "Project CSV export runtime",
                csv_ms,
                thresholds.export_csv_ms_max,
                "ms",
            ),
            max_metric(
                "export_bundle_ms",
                "Project bundle export runtime",
                bundle_ms,
                thresholds.export_bundle_ms_max,
                "ms",
            ),
            exact_metric(
                "export_pdf_bytes",
                "Project PDF bytes",
                pdf_artifact.bytes_written as u64,
                scenario.expected_pdf_bytes as u64,
                "bytes",
            ),
            exact_metric(
                "export_csv_bytes",
                "Project CSV bytes",
                csv_artifact.bytes_written as u64,
                scenario.expected_csv_bytes as u64,
                "bytes",
            ),
            min_metric(
                "export_bundle_bytes_min",
                "Project bundle bytes lower bound",
                bundle_artifact.bytes_written as u64,
                scenario.expected_bundle_bytes.saturating_sub(256) as u64,
                "bytes",
            ),
            max_metric(
                "export_bundle_bytes_max",
                "Project bundle bytes upper bound",
                bundle_artifact.bytes_written as u64,
                (scenario.expected_bundle_bytes + 256) as u64,
                "bytes",
            ),
        ],
        vec![format!(
            "Artifacts written: PDF {}, CSV {}, bundle {}",
            pdf_artifact.path, csv_artifact.path, bundle_artifact.path
        )],
        vec![pdf_artifact.path, csv_artifact.path, bundle_artifact.path],
    ))
}

fn category_report(
    id: &str,
    description: &str,
    fixture_id: &str,
    metrics: Vec<PerformanceGateMetric>,
    notes: Vec<String>,
    output_paths: Vec<String>,
) -> PerformanceGateCategoryReport {
    let status = if metrics.iter().all(|metric| metric.passed) {
        "ok"
    } else {
        "failed"
    };
    PerformanceGateCategoryReport {
        id: id.into(),
        description: description.into(),
        status: status.into(),
        fixture_id: fixture_id.into(),
        metrics,
        notes,
        output_paths,
    }
}

fn exact_metric(
    id: &str,
    description: &str,
    actual: u64,
    threshold_value: u64,
    unit: &str,
) -> PerformanceGateMetric {
    build_metric(
        id,
        description,
        actual,
        "exact",
        threshold_value,
        unit,
        actual == threshold_value,
    )
}

fn max_metric(
    id: &str,
    description: &str,
    actual: u64,
    threshold_value: u64,
    unit: &str,
) -> PerformanceGateMetric {
    build_metric(
        id,
        description,
        actual,
        "max",
        threshold_value,
        unit,
        actual <= threshold_value,
    )
}

fn min_metric(
    id: &str,
    description: &str,
    actual: u64,
    threshold_value: u64,
    unit: &str,
) -> PerformanceGateMetric {
    build_metric(
        id,
        description,
        actual,
        "min",
        threshold_value,
        unit,
        actual >= threshold_value,
    )
}

fn build_metric(
    id: &str,
    description: &str,
    actual: u64,
    threshold_kind: &str,
    threshold_value: u64,
    unit: &str,
    passed: bool,
) -> PerformanceGateMetric {
    PerformanceGateMetric {
        id: id.into(),
        description: description.into(),
        unit: unit.into(),
        actual,
        threshold_kind: threshold_kind.into(),
        threshold_value,
        passed,
    }
}

fn prepare_fixture_root(root: &Path, force: bool) -> Result<(), AppError> {
    if root.exists() {
        if !force {
            return Err(AppError::InvalidInput(format!(
                "fixture root already exists: {} (rerun with --force to replace it)",
                root.display()
            )));
        }
        remove_path(root)?;
    }
    fs::create_dir_all(root)?;
    Ok(())
}

fn prepare_output_dir(path: &Path) -> Result<(), AppError> {
    if path.exists() {
        remove_path(path)?;
    }
    fs::create_dir_all(path)?;
    Ok(())
}

fn deterministic_attachment_bytes(index: usize, target_bytes: usize) -> Vec<u8> {
    let mut bytes = format!(
        "Sprint 42 performance attachment {:03}\nDeterministic local-only scale payload.\n",
        index + 1
    )
    .into_bytes();
    let line = format!(
        "payload-line-{:03}-0123456789abcdefghijklmnopqrstuvwxyz\n",
        index + 1
    );
    while bytes.len() < target_bytes {
        let remaining = target_bytes - bytes.len();
        if remaining >= line.len() {
            bytes.extend_from_slice(line.as_bytes());
        } else {
            bytes.extend_from_slice(&line.as_bytes()[..remaining]);
        }
    }
    bytes
}

fn status_for_index(index: usize) -> &'static str {
    match index % 5 {
        0 => "backlog",
        1 => "todo",
        2 => "in_progress",
        3 => "review",
        _ => "done",
    }
}

fn priority_for_index(index: usize) -> &'static str {
    match index % 3 {
        0 => "low",
        1 => "medium",
        _ => "high",
    }
}

fn fixed_date_for_index(index: usize, offset_days: usize) -> String {
    let month = (index % 12) + 1;
    let day = ((index + offset_days) % 28) + 1;
    format!("2026-{month:02}-{day:02}")
}

fn measure<T, F>(operation: F) -> Result<(T, u64), AppError>
where
    F: FnOnce() -> Result<T, AppError>,
{
    let started = Instant::now();
    let value = operation()?;
    Ok((value, started.elapsed().as_millis() as u64))
}

fn write_json<T: Serialize>(path: &Path, value: &T) -> Result<(), AppError> {
    let bytes =
        serde_json::to_vec_pretty(value).map_err(|error| AppError::State(error.to_string()))?;
    fs::write(path, bytes)?;
    Ok(())
}

fn read_json<T: DeserializeOwned>(path: &Path) -> Result<T, AppError> {
    let bytes = fs::read(path)?;
    serde_json::from_slice(&bytes).map_err(|error| AppError::State(error.to_string()))
}

fn relative_path(root: &Path, path: &Path) -> Result<String, AppError> {
    Ok(path
        .strip_prefix(root)
        .map_err(|error| AppError::State(error.to_string()))?
        .display()
        .to_string())
}

fn attachment_sidecar_path(workspace_path: &Path) -> PathBuf {
    PathBuf::from(format!("{}.attachments", workspace_path.display()))
}

fn make_temp_root(label: &str) -> Result<PathBuf, AppError> {
    let path = std::env::temp_dir().join(format!("{label}-{}", now_ms()?));
    fs::create_dir_all(&path)?;
    Ok(path)
}

fn copy_workspace_fixture(
    source_workspace: &Path,
    target_workspace: &Path,
) -> Result<(), AppError> {
    if let Some(parent) = target_workspace.parent() {
        fs::create_dir_all(parent)?;
    }
    fs::copy(source_workspace, target_workspace)?;

    let source_sidecar = attachment_sidecar_path(source_workspace);
    if source_sidecar.exists() {
        copy_directory_recursive(&source_sidecar, &attachment_sidecar_path(target_workspace))?;
    }
    Ok(())
}

fn copy_directory_recursive(source: &Path, target: &Path) -> Result<(), AppError> {
    fs::create_dir_all(target)?;
    for entry in fs::read_dir(source)? {
        let entry = entry?;
        let source_path = entry.path();
        let target_path = target.join(entry.file_name());
        if entry.file_type()?.is_dir() {
            copy_directory_recursive(&source_path, &target_path)?;
        } else {
            if let Some(parent) = target_path.parent() {
                fs::create_dir_all(parent)?;
            }
            fs::copy(source_path, target_path)?;
        }
    }
    Ok(())
}

fn directory_size(path: &Path) -> Result<u64, AppError> {
    if !path.exists() {
        return Ok(0);
    }

    let mut total = 0_u64;
    for entry in fs::read_dir(path)? {
        let entry = entry?;
        let entry_path = entry.path();
        if entry.file_type()?.is_dir() {
            total += directory_size(&entry_path)?;
        } else {
            total += fs::metadata(&entry_path)?.len();
        }
    }
    Ok(total)
}

fn remove_path(path: &Path) -> Result<(), AppError> {
    if path.is_dir() {
        fs::remove_dir_all(path)?;
    } else if path.exists() {
        fs::remove_file(path)?;
    }
    Ok(())
}

fn now_ms() -> Result<u64, AppError> {
    Ok(SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_err(|error| AppError::State(error.to_string()))?
        .as_millis() as u64)
}

impl Default for PerformanceHarnessSpec {
    fn default() -> Self {
        Self {
            workspace_parent_count: 48,
            workspace_children_per_parent: 20,
            workspace_attachment_count: 12,
            workspace_attachment_bytes: 32_768,
            preview_attachment_sample_count: 6,
            import_conflict_count: 48,
            import_attachment_bytes: 4_096,
            thresholds: PerformanceThresholds {
                workspace_open_ms_max: 800,
                workspace_overview_ms_max: 250,
                workspace_project_list_ms_max: 200,
                workspace_task_list_ms_max: 750,
                workspace_task_tree_ms_max: 1_200,
                workspace_dashboard_ms_max: 400,
                attachment_preview_total_ms_max: 200,
                attachment_preview_single_ms_max: 60,
                import_conflict_review_ms_max: 1_200,
                import_conflict_attachment_preview_ms_max: 120,
                export_pdf_ms_max: 700,
                export_csv_ms_max: 500,
                export_bundle_ms_max: 1_000,
            },
        }
    }
}

#[cfg(test)]
mod tests {
    use tempfile::TempDir;

    use super::{
        exact_metric, max_metric, run_performance_gates_with_spec,
        write_performance_fixture_library_with_spec, PerformanceHarnessSpec, PerformanceThresholds,
    };

    #[test]
    fn writes_and_runs_performance_fixture_library() {
        let temp_dir = TempDir::new().expect("temp dir");
        let root = temp_dir.path().join("performance-gates");
        let spec = PerformanceHarnessSpec {
            workspace_parent_count: 6,
            workspace_children_per_parent: 3,
            workspace_attachment_count: 4,
            workspace_attachment_bytes: 2_048,
            preview_attachment_sample_count: 3,
            import_conflict_count: 5,
            import_attachment_bytes: 1_024,
            thresholds: PerformanceThresholds {
                workspace_open_ms_max: 5_000,
                workspace_overview_ms_max: 5_000,
                workspace_project_list_ms_max: 5_000,
                workspace_task_list_ms_max: 5_000,
                workspace_task_tree_ms_max: 5_000,
                workspace_dashboard_ms_max: 5_000,
                attachment_preview_total_ms_max: 5_000,
                attachment_preview_single_ms_max: 5_000,
                import_conflict_review_ms_max: 5_000,
                import_conflict_attachment_preview_ms_max: 5_000,
                export_pdf_ms_max: 5_000,
                export_csv_ms_max: 5_000,
                export_bundle_ms_max: 5_000,
            },
        };

        let catalog = write_performance_fixture_library_with_spec(&root, false, &spec)
            .expect("write performance fixture library");
        assert_eq!(catalog.fixtures.len(), 4);

        let report =
            run_performance_gates_with_spec(&root, &spec).expect("run performance gates report");
        assert_eq!(report.categories.len(), 4);
        assert!(report
            .categories
            .iter()
            .all(|category| category.status == "ok"));
        assert_eq!(report.status, "ok");
    }

    #[test]
    fn metric_threshold_helpers_capture_pass_fail() {
        let exact = exact_metric("task_count", "Task count", 12, 12, "count");
        let max_ok = max_metric("export_ms", "Export runtime", 40, 50, "ms");
        let max_fail = max_metric("export_ms", "Export runtime", 60, 50, "ms");

        assert!(exact.passed);
        assert!(max_ok.passed);
        assert!(!max_fail.passed);
    }
}
