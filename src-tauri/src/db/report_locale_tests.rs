use super::*;

const DEVICE: &str = "synthetic-report-fixture";
const PROJECT_TITLE: &str =
    "Site Readiness — Échéance à Noël · خُطَّة الإطلاق 123 · हिन्दी परीक्षण · Revisión · Mradi";
const MEMBER_NAME: &str = "Field review coordination فريق المراجعة समीक्षा दल";
const MILESTONE_TITLE: &str = "Pilot checkpoint · نقطة المراجعة · समीक्षा पड़ाव";
const TASK_COUNT: usize = 35;
const PLANNED_MINOR: i64 = 12_345_678;
const FUNDED_MINOR: i64 = 9_000_000;
const LINKED_MINOR: i64 = 345_678;
const UNLINKED_MINOR: i64 = 123_400;

struct LocaleCase {
    code: &'static str,
    pack_title: &'static str,
    report_title: &'static str,
    task_header: &'static str,
    planned: &'static str,
    update: &'static str,
    progress: &'static str,
    budget: &'static str,
    upcoming: &'static str,
    empty: &'static str,
}

const LOCALES: &[LocaleCase] = &[
    LocaleCase {
        code: "en",
        pack_title: "Print-ready project PDF pack",
        report_title: "Project report PDF",
        task_header: "Task",
        planned: "123,456.78 USD",
        update: "900Project update:",
        progress: "Progress: 7/35 tasks done, 7 in progress, 1 overdue",
        budget: "Budget:",
        upcoming: "Upcoming:",
        empty: "no unfinished tasks or milestones have dates in the next 14 days.",
    },
    LocaleCase {
        code: "fr",
        pack_title: "Dossier de projet PDF prêt à imprimer",
        report_title: "Rapport de projet en PDF",
        task_header: "Tâche",
        planned: "123\u{202f}456,78 USD",
        update: "Point sur le projet",
        progress: "Tâches terminées : 7/35 · En cours : 7 · En retard : 1",
        budget: "Budget :",
        upcoming: "À venir :",
        empty: "aucune tâche ni aucun jalon en attente dans les 14 prochains jours.",
    },
    LocaleCase {
        code: "es",
        pack_title: "Paquete del proyecto en PDF listo para imprimir",
        report_title: "Informe del proyecto en PDF",
        task_header: "Tarea",
        planned: "123.456,78 USD",
        update: "Actualización de 900Project:",
        progress: "Tareas completadas: 7/35 · En progreso: 7 · Vencidas: 1",
        budget: "Presupuesto:",
        upcoming: "Próximamente:",
        empty: "no hay tareas ni hitos pendientes con fecha en los próximos 14 días.",
    },
    LocaleCase {
        code: "ar",
        pack_title: "حزمة المشروع بصيغة PDF جاهزة للطباعة",
        report_title: "تقرير المشروع بصيغة PDF",
        task_header: "المهمة",
        planned: "١٢٣٬٤٥٦٫٧٨ USD",
        update: "تحديث المشروع في 900Project:",
        progress: "تقدّم المهام: المكتمل ٧ من ٣٥، قيد التنفيذ ٧، والمتأخر ١",
        budget: "الميزانية:",
        upcoming: "القادم:",
        empty: "لا توجد مهام أو معالم غير مكتملة لها مواعيد خلال الأيام الـ١٤ القادمة.",
    },
    LocaleCase {
        code: "sw",
        pack_title: "Kifurushi cha PDF cha mradi, tayari kuchapishwa",
        report_title: "Ripoti ya mradi katika PDF",
        task_header: "Kazi",
        planned: "123,456.78 USD",
        update: "Taarifa ya mradi katika 900Project:",
        progress:
            "Maendeleo ya kazi: zilizokamilika 7 kati ya 35, zinazoendelea 7, zilizochelewa 1",
        budget: "Bajeti:",
        upcoming: "Matukio yajayo:",
        empty:
            "hakuna kazi au hatua muhimu ambazo hazijakamilika zenye tarehe katika siku 14 zijazo.",
    },
    LocaleCase {
        code: "hi",
        pack_title: "प्रिंट के लिए तैयार प्रोजेक्ट PDF पैक",
        report_title: "प्रोजेक्ट रिपोर्ट PDF",
        task_header: "कार्य",
        planned: "1,23,456.78 USD",
        update: "900Project में प्रोजेक्ट की जानकारी:",
        progress: "प्रगति: 35 में से 7 कार्य पूरे, 7 प्रगति में, 1 की समय सीमा पार",
        budget: "बजट:",
        upcoming: "आगामी:",
        empty: "अगले 14 दिनों में किसी भी अधूरे कार्य या लंबित मुख्य पड़ाव की तारीख नहीं है।",
    },
];

fn save_locale(db: &WorkspaceDatabase, code: &str) {
    db.upsert_app_setting(AppSettingUpsertRequest {
        key: "locale".into(),
        value: code.into(),
    })
    .expect("save workspace report language");
}

fn create_project(db: &WorkspaceDatabase, name: &str, with_budget: bool) -> ProjectSummary {
    db.create_project(
        ProjectCreateRequest {
            name: name.into(),
            description: None,
            template_id: None,
            budget_amount: with_budget.then_some(PLANNED_MINOR),
            budget_currency: with_budget.then(|| "USD".into()),
        },
        DEVICE,
    )
    .expect("create synthetic project")
}

fn populate_project(db: &WorkspaceDatabase, project_id: &str, today: NaiveDate) {
    let member = db
        .create_team_member(
            TeamMemberCreateRequest {
                name: MEMBER_NAME.into(),
                email: None,
                role: None,
                avatar_color: None,
            },
            DEVICE,
        )
        .expect("create synthetic assignee");
    db.upsert_project_capacity_profile(
        ProjectCapacityProfileUpsertRequest {
            project_id: project_id.into(),
            member_id: member.id.clone(),
            daily_capacity_minutes: 390,
            notes: None,
        },
        DEVICE,
    )
    .expect("set synthetic capacity");

    let titles = [
        "Prepare the materials and review the delivery record",
        "Échéance à Noël et revue des dossiers administratifs",
        "Revisión del año y preparación del registro de entrega",
        "خُطَّة الإطلاق والمراجعة الميدانية وتسجيل المستندات",
        "Mpango wa mradi na uhakiki wa taarifa za kazi",
        "हिन्दी परीक्षण और क्षेत्रीय सामग्रियों की विस्तृत जाँच",
    ];
    let date_after = |days| format_iso_date(today.checked_add_days(Days::new(days)).unwrap());
    let past = format_iso_date(today.checked_sub_days(Days::new(2)).unwrap());
    let mut tasks = Vec::new();
    for index in 0..TASK_COUNT {
        let (start_date, due_date) = match index {
            0 => (Some(date_after(2)), Some(date_after(4))),
            1 => (None, Some(past.clone())),
            2 => (Some(date_after(5)), Some(date_after(18))),
            3 => (None, Some(date_after(23))),
            _ => (None, None),
        };
        let title = format!(
            "FX-{index:02} · {} · العربية · हिन्दी",
            titles[index % titles.len()]
        );
        tasks.push(
            db.create_task(
                TaskCreateRequest {
                    project_id: project_id.into(),
                    parent_id: None,
                    title,
                    description: None,
                    status: Some(
                        ["backlog", "todo", "in_progress", "review", "done"][index % 5].into(),
                    ),
                    priority: Some(["low", "medium", "high", "urgent"][index % 4].into()),
                    start_date,
                    due_date,
                    estimated_minutes: Some(if index % 2 == 0 { 62 } else { 185 }),
                    assignee_id: (index % 3 != 1).then(|| member.id.clone()),
                },
                DEVICE,
            )
            .expect("create multilingual task"),
        );
    }
    db.create_task_dependency(
        TaskDependencyCreateRequest {
            predecessor_id: tasks[0].id.clone(),
            successor_id: tasks[2].id.clone(),
            dependency_type: Some("finish_to_start".into()),
            lag_minutes: Some(90),
        },
        DEVICE,
    )
    .expect("create synthetic dependency");
    db.create_milestone(
        MilestoneCreateRequest {
            project_id: project_id.into(),
            title: MILESTONE_TITLE.into(),
            due_date: Some(date_after(3)),
            status: Some("pending".into()),
        },
        DEVICE,
    )
    .expect("create multilingual milestone");

    let category = db
        .create_budget_category(
            BudgetCategoryCreateRequest {
                project_id: project_id.into(),
                name: "Pilot equipment · Équipement · معدات · उपकरण".into(),
                amount_minor: PLANNED_MINOR,
                notes: None,
            },
            DEVICE,
        )
        .expect("create synthetic budget category");
    db.create_budget_allocation(
        BudgetAllocationCreateRequest {
            project_id: project_id.into(),
            category_id: category.id.clone(),
            donor_name: "Example pilot fund".into(),
            amount_minor: FUNDED_MINOR,
            notes: None,
        },
        DEVICE,
    )
    .expect("create synthetic donor allocation");
    for (donor, description, amount_minor) in [
        (
            Some("Example pilot fund"),
            "Facility printing · طباعة مواد العرض · रिपोर्ट की छपाई",
            LINKED_MINOR,
        ),
        (
            None,
            "Field materials · Matériel de terrain · مواد ميدانية · क्षेत्रीय सामग्री",
            UNLINKED_MINOR,
        ),
    ] {
        db.create_budget_expense_entry(
            BudgetExpenseEntryCreateRequest {
                project_id: project_id.into(),
                category_id: category.id.clone(),
                donor_name: donor.map(str::to_string),
                description: description.into(),
                amount_minor,
                spent_on: format_iso_date(today),
                notes: None,
            },
            DEVICE,
        )
        .expect("create synthetic budget expense");
    }
}

fn without_direction_marks(text: &str) -> String {
    text.chars()
        .filter(|character| {
            !matches!(
                character,
                '\u{061c}' | '\u{200e}' | '\u{200f}' | '\u{2066}'..='\u{2069}'
            )
        })
        .collect()
}

fn compact_pdf_text(text: &str) -> String {
    without_direction_marks(text)
        .chars()
        .filter(|character| !character.is_whitespace())
        .collect()
}

fn read_pdf(artifact: ExportArtifact) -> lopdf::Document {
    let bytes = fs::read(artifact.path).expect("read PDF fixture");
    assert_eq!(artifact.bytes_written, bytes.len());
    lopdf::Document::load_mem(&bytes).expect("parse exported PDF")
}

fn assert_cover(pdf: &lopdf::Document, locale: &LocaleCase, title: &str) {
    let cover = pdf.extract_text(&[1]).expect("extract PDF cover");
    let contents = compact_pdf_text(&cover);
    assert!(
        contents.contains("SiteReadiness"),
        "{} cover: {cover:?}",
        locale.code
    );
    if matches!(locale.code, "ar" | "hi") {
        // lopdf extracts shaped glyphs in drawing order. The exact strings
        // for these scripts are checked in the WhatsApp output and visually in the PDF.
        assert!(contents.contains("PDF"), "{} cover: {cover:?}", locale.code);
        assert!(!contents.contains(&compact_pdf_text(LOCALES[0].pack_title)));
        assert!(!contents.contains(&compact_pdf_text(LOCALES[0].report_title)));
    } else {
        assert!(
            contents.contains(&compact_pdf_text(title)),
            "{} cover: {cover:?}",
            locale.code
        );
    }
    let money = compact_pdf_text(locale.planned);
    assert!(
        contents.contains(&money),
        "{} planned amount ({money}): {cover:?}",
        locale.code
    );
}

fn assert_report_body(pdf: &lopdf::Document, page_count: usize, code: &str) {
    let pages = (2..=page_count as u32).collect::<Vec<_>>();
    let text = pdf.extract_text(&pages).expect("extract PDF report pages");
    let contents = compact_pdf_text(&text);
    for expected in ["Facility printing", "Field materials", "Example pilot fund"] {
        assert!(
            contents.contains(&compact_pdf_text(expected)),
            "{code} report body is missing {expected}: {text:?}"
        );
    }
}

fn assert_task_table(pdf: &lopdf::Document, report_page_count: usize, locale: &LocaleCase) {
    let mut row_count = 0;
    let mut table_pages = 0;
    for (page, id) in pdf.get_pages().into_iter().skip(report_page_count) {
        let content = pdf
            .get_and_decode_page_content(id)
            .expect("read page geometry");
        let row_bounds = content.operations.windows(4).filter_map(|ops| {
            if ops[0].operator != "m" || ops[1..].iter().any(|op| op.operator != "l") {
                return None;
            }
            let x = |i: usize| ops[i].operands[0].as_float().ok();
            let y = |i: usize| ops[i].operands[1].as_float().ok();
            (x(0) == Some(32.0) && x(1) == Some(580.0) && x(2) == Some(580.0))
                .then(|| (y(0).unwrap(), y(2).unwrap()))
        });
        let rows = row_bounds.collect::<Vec<_>>();
        if rows.is_empty() {
            break;
        }
        table_pages += 1;
        let text = pdf.extract_text(&[page]).expect("extract task list page");
        let contents = compact_pdf_text(&text);
        if !matches!(locale.code, "ar" | "hi") {
            assert!(
                contents.contains(&compact_pdf_text(locale.task_header)),
                "{} page {page}: {text:?}",
                locale.code
            );
        }
        let mut previous_offset = None;
        for (top, bottom) in rows {
            assert!(
                bottom - top > 24.0,
                "{} row {row_count} lacks room for wrapped text",
                locale.code
            );
            assert!(
                bottom <= 810.0,
                "{} row {row_count} extends past the page margin",
                locale.code
            );
            let task = format!("FX-{row_count:02}");
            let offset = contents
                .find(&task)
                .unwrap_or_else(|| panic!("{} page {page} missing {task}: {text:?}", locale.code));
            assert!(
                previous_offset.is_none_or(|previous| offset > previous),
                "{} page {page} task {task} is out of order",
                locale.code
            );
            previous_offset = Some(offset);
            row_count += 1;
        }
    }
    assert!(
        table_pages >= 2,
        "{} task table should repeat across pages",
        locale.code
    );
    assert_eq!(row_count, TASK_COUNT, "{} table row count", locale.code);
}

fn assert_summary(locale: &LocaleCase, snapshot: &ProjectReportSnapshot, empty: &str) {
    assert_eq!(snapshot.project_name, PROJECT_TITLE);
    assert_eq!(snapshot.dashboard.total_tasks, TASK_COUNT);
    assert_eq!(snapshot.dashboard.completed_tasks, TASK_COUNT / 5);
    assert_eq!(snapshot.dashboard.in_progress_tasks, TASK_COUNT / 5);
    assert_eq!(snapshot.dashboard.overdue_tasks, 1);
    assert_eq!(snapshot.budget_amount, Some(PLANNED_MINOR));
    assert_eq!(snapshot.funded_minor, FUNDED_MINOR);
    assert_eq!(snapshot.actual_minor, LINKED_MINOR + UNLINKED_MINOR);
    assert_eq!(
        snapshot.budget.donor_linked_actual_total_minor,
        LINKED_MINOR
    );
    assert_eq!(snapshot.budget.unlinked_actual_total_minor, UNLINKED_MINOR);

    let share = without_direction_marks(&snapshot.whatsapp_share_text);
    assert_eq!(share.lines().nth(2), Some(locale.progress));
    let updated_copy = match locale.code {
        "ar" => Some("التزامات المانحين"),
        "hi" => Some("दानदाताओं की प्रतिबद्ध राशि"),
        _ => None,
    };
    if let Some(expected) = updated_copy {
        assert!(share.contains(expected), "{} share: {share}", locale.code);
    }
    for expected in [
        locale.update,
        locale.budget,
        locale.planned,
        locale.upcoming,
        PROJECT_TITLE,
        MEMBER_NAME,
        MILESTONE_TITLE,
    ] {
        assert!(
            share.contains(expected),
            "{} share missing {expected}: {share}",
            locale.code
        );
    }
    assert!(
        !share.contains("FX-01"),
        "overdue events are outside the horizon"
    );
    assert!(
        !share.contains("FX-03"),
        "events more than 14 days away are outside the horizon"
    );
    assert_eq!(
        share.lines().filter(|line| line.starts_with("- ")).count(),
        4,
        "{} upcoming events: {share}",
        locale.code
    );
    let empty_text = without_direction_marks(empty);
    assert!(
        empty_text.contains(locale.empty),
        "{} empty share: {empty_text}",
        locale.code
    );
    assert!(!empty_text.contains(locale.budget));
}

#[test]
fn progress_counts_only_live_tasks_in_their_exact_lanes() {
    let temp = tempfile::tempdir().expect("create synthetic workspace directory");
    let db = WorkspaceDatabase::create(&temp.path().join("workspace.db"), false, None)
        .expect("create synthetic workspace");
    let project = create_project(&db, "Project progress", false);
    let other_project = create_project(&db, "Other project", false);
    let deleted_project = create_project(&db, "Deleted project", false);
    let yesterday = format_iso_date(Local::now().date_naive().pred_opt().unwrap());
    let create_task = |project: &ProjectSummary, title: &str, status: &str, past_due: bool| {
        db.create_task(
            TaskCreateRequest {
                project_id: project.id.clone(),
                parent_id: None,
                title: title.into(),
                description: None,
                status: Some(status.into()),
                priority: None,
                start_date: None,
                due_date: past_due.then(|| yesterday.clone()),
                estimated_minutes: None,
                assignee_id: None,
            },
            DEVICE,
        )
        .expect("create synthetic task")
    };
    for (status, past_due) in [
        ("backlog", false),
        ("todo", true),
        ("in_progress", false),
        ("review", false),
        ("done", true),
    ] {
        create_task(&project, status, status, past_due);
    }
    let deleted = create_task(&project, "Deleted task", "in_progress", true);
    db.delete_task(&deleted.id, DEVICE).expect("delete task");
    create_task(&other_project, "Other task", "in_progress", true);
    create_task(
        &deleted_project,
        "Deleted project task",
        "in_progress",
        true,
    );
    db.delete_project(&deleted_project.id, DEVICE)
        .expect("delete project with an overdue task");
    save_locale(&db, "en");

    let dashboard = db
        .project_dashboard(&project.id)
        .expect("project dashboard");
    assert_eq!(dashboard.total_tasks, 5);
    assert_eq!(dashboard.completed_tasks, 1);
    assert_eq!(dashboard.in_progress_tasks, 1);
    assert_eq!(dashboard.overdue_tasks, 1);
    assert!(db.project_dashboard(&deleted_project.id).is_err());

    let overview = db.overview().expect("workspace overview");
    assert_eq!(overview.total_projects, 2);
    assert_eq!(overview.total_tasks, 6);
    assert_eq!(overview.overdue_tasks, 2);

    let snapshot = db.project_report_snapshot(&project.id).unwrap();
    assert_eq!(
        snapshot.dashboard.in_progress_tasks,
        dashboard.in_progress_tasks
    );
    assert_eq!(snapshot.dashboard.overdue_tasks, dashboard.overdue_tasks);
    assert!(
        !snapshot.whatsapp_share_text.contains("- "),
        "the only dated tasks are done or past their local deadline"
    );
    assert_eq!(
        without_direction_marks(&snapshot.whatsapp_share_text)
            .lines()
            .nth(2),
        Some("Progress: 1/5 tasks done, 1 in progress, 1 overdue")
    );

    let artifact = db
        .export_project_report_csv(ExportProjectReportCsvRequest {
            project_id: project.id,
            output_path: temp.path().join("progress.csv").display().to_string(),
        })
        .expect("export progress CSV");
    let csv = fs::read_to_string(artifact.path).expect("read progress CSV");
    assert!(csv.lines().any(|line| line == "in_progress_tasks,1"));
    assert!(csv.lines().any(|line| line == "overdue_tasks,1"));
}

#[test]
fn overdue_counts_change_at_local_midnight() {
    let temp = tempfile::tempdir().expect("create synthetic workspace directory");
    let db = WorkspaceDatabase::create(&temp.path().join("workspace.db"), false, None)
        .expect("create synthetic workspace");
    let project = create_project(&db, "Local calendar", false);
    db.create_task(
        TaskCreateRequest {
            project_id: project.id.clone(),
            parent_id: None,
            title: "Due on June 14".into(),
            description: None,
            status: Some("todo".into()),
            priority: None,
            start_date: None,
            due_date: Some("2026-06-14".into()),
            estimated_minutes: None,
            assignee_id: None,
        },
        DEVICE,
    )
    .expect("create task with a local due date");

    for (before, midnight) in [
        ("2026-06-14T23:59:59+02:00", "2026-06-15T00:00:00+02:00"),
        ("2026-06-14T23:59:59-05:00", "2026-06-15T00:00:00-05:00"),
    ] {
        let before = chrono::DateTime::parse_from_rfc3339(before).unwrap();
        let midnight = chrono::DateTime::parse_from_rfc3339(midnight).unwrap();
        assert_eq!(before.naive_utc().date(), midnight.naive_utc().date());
        for (now, overdue) in [(before, 0), (midnight, 1)] {
            let today = now.date_naive();
            assert_eq!(db.overview_on(today).unwrap().overdue_tasks, overdue);
            assert_eq!(
                db.project_dashboard_on(&project.id, today)
                    .unwrap()
                    .overdue_tasks,
                overdue
            );
        }
    }
}

#[test]
fn share_describes_the_member_with_most_tracked_minutes() {
    let temp = tempfile::tempdir().expect("create synthetic workspace directory");
    let db = WorkspaceDatabase::create(&temp.path().join("workspace.db"), false, None)
        .expect("create synthetic workspace");
    let project = create_project(&db, "Time tracking fixture", false);
    let task = db
        .create_task(
            TaskCreateRequest {
                project_id: project.id.clone(),
                parent_id: None,
                title: "Record time".into(),
                description: None,
                status: None,
                priority: None,
                start_date: None,
                due_date: None,
                estimated_minutes: None,
                assignee_id: None,
            },
            DEVICE,
        )
        .expect("create task for both time entries");
    for (name, tracked_minutes, daily_capacity_minutes) in [
        ("Recorded longer", 120_i64, 480),
        ("Higher utilization", 60_i64, 30),
    ] {
        let member = db
            .create_team_member(
                TeamMemberCreateRequest {
                    name: name.into(),
                    email: None,
                    role: None,
                    avatar_color: None,
                },
                DEVICE,
            )
            .expect("create member");
        db.upsert_project_capacity_profile(
            ProjectCapacityProfileUpsertRequest {
                project_id: project.id.clone(),
                member_id: member.id.clone(),
                daily_capacity_minutes,
                notes: None,
            },
            DEVICE,
        )
        .expect("set member capacity");

        let duration_ms = tracked_minutes * 60_000;
        let ended_at = now_ms();
        let connection = db.writer.lock().expect("workspace writer");
        connection
            .execute(
                "INSERT INTO time_entries (
                    id, task_id, member_id, started_at, ended_at, duration_ms,
                    metadata, device_id, version
                ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, '{}', ?7, 1)",
                params![
                    Uuid::new_v4().to_string(),
                    task.id,
                    member.id,
                    ended_at - duration_ms,
                    ended_at,
                    duration_ms,
                    DEVICE,
                ],
            )
            .expect("record synthetic time");
    }

    for (code, prefix, ratio_label) in [
        ("en", "Most time tracked:", "utilization:"),
        (
            "fr",
            "Temps enregistré le plus élevé :",
            "taux d’utilisation :",
        ),
        ("es", "Mayor tiempo registrado:", "utilización:"),
        ("ar", "أطول وقت مسجّل:", "نسبة الاستفادة من الوقت:"),
        (
            "sw",
            "Muda mwingi zaidi uliorekodiwa:",
            "kiwango cha matumizi ya muda:",
        ),
        ("hi", "सबसे ज़्यादा दर्ज समय:", "समय के उपयोग की दर:"),
    ] {
        let snapshot = db
            .project_report_preview(&project.id, Some(code))
            .expect("get localized report");
        let [most_time, highest_ratio] = snapshot.utilization.as_slice() else {
            panic!("expected both members in report");
        };
        assert_eq!(most_time.member_name, "Recorded longer");
        assert_eq!(most_time.tracked_minutes, 120);
        assert_eq!(highest_ratio.tracked_minutes, 60);
        assert!(highest_ratio.utilization_ratio > most_time.utilization_ratio);

        let ratio = ReportLocale::from_setting(Some(code)).percent(most_time.utilization_ratio);
        let expected = format!("{prefix} Recorded longer ({ratio_label} {ratio})");
        let share = without_direction_marks(&snapshot.whatsapp_share_text);
        assert!(
            share.lines().any(|line| line == expected),
            "{code}: {share}"
        );
    }
}

struct LocaleOutput {
    locale: &'static LocaleCase,
    snapshot: ProjectReportSnapshot,
    empty_share: String,
    pack: ExportArtifact,
    report: ExportArtifact,
}

#[test]
fn saved_report_locale_reaches_both_pdf_exports_and_whatsapp() {
    let temp = tempfile::tempdir().expect("create synthetic workspace directory");
    let db = WorkspaceDatabase::create(&temp.path().join("workspace.db"), false, None)
        .expect("create synthetic workspace");
    let output_override = std::env::var_os("PROJECT_REPORT_TEST_OUTPUT").map(PathBuf::from);
    let output = output_override.as_deref().unwrap_or(temp.path());
    fs::create_dir_all(output).expect("create synthetic report output directory");
    let today = today_utc_date();
    let project = create_project(&db, PROJECT_TITLE, true);
    let empty_project = create_project(&db, "Empty horizon", false);
    populate_project(&db, &project.id, today);
    let make_request = |path: &Path| ExportProjectPdfRequest {
        project_id: project.id.clone(),
        output_path: path.display().to_string(),
    };
    let mut unsaved_preview = String::new();
    let mut exports = Vec::new();

    // Finish writing every language before checking PDF text or geometry, so
    // local visual review can inspect all files even if an assertion fails.
    for locale in LOCALES {
        save_locale(&db, locale.code);
        if locale.code == "fr" {
            unsaved_preview = db
                .project_report_preview(&project.id, Some("es"))
                .expect("preview Spanish without saving")
                .whatsapp_share_text;
        }
        let snapshot = db
            .project_report_snapshot(&project.id)
            .expect("load saved report locale");
        let empty_share = db
            .project_report_snapshot(&empty_project.id)
            .expect("load empty horizon")
            .whatsapp_share_text;
        let pack = db
            .export_project_pdf(make_request(
                &output.join(format!("{}-pack.pdf", locale.code)),
            ))
            .expect("export saved-language project pack");
        let report = db
            .export_project_report_pdf(make_request(
                &output.join(format!("{}-report.pdf", locale.code)),
            ))
            .expect("export saved-language report");
        if output_override.is_some() {
            fs::write(
                output.join(format!("{}-share.txt", locale.code)),
                &snapshot.whatsapp_share_text,
            )
            .expect("write synthetic WhatsApp summary");
            fs::write(
                output.join(format!("{}-empty-share.txt", locale.code)),
                &empty_share,
            )
            .expect("write empty synthetic WhatsApp summary");
        }
        exports.push(LocaleOutput {
            locale,
            snapshot,
            empty_share,
            pack,
            report,
        });
    }

    if output_override.is_some() {
        let locales = exports
            .iter()
            .map(|export| {
                serde_json::json!({
                    "locale": export.locale.code,
                    "pack_bytes": export.pack.bytes_written,
                    "report_bytes": export.report.bytes_written,
                })
            })
            .collect::<Vec<_>>();
        let metadata = serde_json::json!({
            "project_name": PROJECT_TITLE,
            "task_count": TASK_COUNT,
            "milestone": MILESTONE_TITLE,
            "assignee": MEMBER_NAME,
            "currency": "USD",
            "planned_minor": PLANNED_MINOR,
            "funded_minor": FUNDED_MINOR,
            "actual_minor": LINKED_MINOR + UNLINKED_MINOR,
            "today_utc": format_iso_date(today),
            "locales": locales,
        });
        fs::write(
            output.join("fixture.json"),
            serde_json::to_string_pretty(&metadata).unwrap(),
        )
        .expect("write synthetic fixture metadata");
    }

    assert!(unsaved_preview.contains("Actualización de 900Project:"));
    for LocaleOutput {
        locale,
        snapshot,
        empty_share,
        pack,
        report,
    } in exports
    {
        assert_summary(locale, &snapshot, &empty_share);
        let language = ReportLocale::from_setting(Some(locale.code));
        let rows = render_project_report_lines(&snapshot, language);
        // The PDF includes past events which the WhatsApp summary excludes.
        assert!(rows.iter().any(|row| row == language.calendar_heading()));
        assert!(rows.iter().any(|row| row.contains("FX-01")));
        assert!(rows.iter().all(|row| row != locale.upcoming));
        let pack = read_pdf(pack);
        let report = read_pdf(report);
        let report_pages = report.get_pages().len();
        let pack_pages = pack.get_pages().len();
        assert!(report_pages >= 3, "{} report should paginate", locale.code);
        assert!(
            pack_pages >= report_pages + 4,
            "{} pack should also include tasks, board, and timeline",
            locale.code
        );
        assert_cover(&pack, locale, locale.pack_title);
        assert_cover(&report, locale, locale.report_title);
        assert_report_body(&pack, report_pages, locale.code);
        assert_report_body(&report, report_pages, locale.code);
        assert_task_table(&pack, report_pages, locale);
    }
}

#[test]
fn unsaved_report_locale_is_used_only_for_preview() {
    let temp = tempfile::tempdir().expect("create synthetic workspace directory");
    let db = WorkspaceDatabase::create(&temp.path().join("workspace.db"), false, None)
        .expect("create synthetic workspace");
    let project = create_project(&db, "Preview sample", true);
    save_locale(&db, "en");

    let preview = db.project_report_preview(&project.id, Some("fr")).unwrap();
    assert!(preview.whatsapp_share_text.contains("Point sur le projet"));
    assert!(preview
        .whatsapp_share_text
        .contains("123\u{202f}456,78 USD"));
    let saved = db.project_report_snapshot(&project.id).unwrap();
    assert!(saved
        .whatsapp_share_text
        .contains("900Project update: Preview sample"));
    assert!(saved.whatsapp_share_text.contains("123,456.78 USD"));
    assert_eq!(preview.budget_amount, saved.budget_amount);
    assert!(db
        .list_app_settings()
        .unwrap()
        .iter()
        .any(|entry| entry.key == "locale" && entry.value == "en"));
}
