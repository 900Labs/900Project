use std::collections::HashMap;

use chrono::{Days, NaiveDate, Utc};

mod canvas;

use canvas::{PdfColor, PdfDocument, PdfFont, PdfPage};

use crate::error::AppError;
use crate::models::{
    MilestoneSummary, ProjectReportSnapshot, TaskDependencySummary, TaskSummary, TeamMemberSummary,
};
use crate::report_format::ReportLocale;

const PORTRAIT_WIDTH: f32 = 612.0;
const PORTRAIT_HEIGHT: f32 = 842.0;
const LANDSCAPE_WIDTH: f32 = 842.0;
const LANDSCAPE_HEIGHT: f32 = 595.0;
const MARGIN: f32 = 32.0;
const PORTRAIT_BODY: f32 = PORTRAIT_WIDTH - MARGIN * 2.0;
const LANDSCAPE_BODY: f32 = LANDSCAPE_WIDTH - MARGIN * 2.0;

const TASK_STATUS_ORDER: &[&str] = &["backlog", "todo", "in_progress", "review", "done"];

#[derive(Clone, Copy, PartialEq, Eq)]
pub(crate) enum ProjectPdfMode {
    ProjectPack,
    ReportOnly,
}

pub(crate) struct ProjectPdfRenderData<'a> {
    pub snapshot: &'a ProjectReportSnapshot,
    pub locale: ReportLocale,
    pub report_lines: &'a [String],
    pub tasks: &'a [TaskSummary],
    pub dependencies: &'a [TaskDependencySummary],
    pub milestones: &'a [MilestoneSummary],
    pub team_members: &'a [TeamMemberSummary],
}

struct BoardColumn<'a> {
    status: &'a str,
    tasks: Vec<&'a TaskSummary>,
}

struct ScheduledTask<'a> {
    task: &'a TaskSummary,
    start: NaiveDate,
    end: NaiveDate,
}

pub(crate) fn render_project_pdf(
    mode: ProjectPdfMode,
    data: ProjectPdfRenderData<'_>,
) -> Result<Vec<u8>, AppError> {
    let mut document = PdfDocument::new(data.locale.is_rtl())?;

    render_cover_page(&mut document, mode, &data);
    render_report_pages(&mut document, &data);
    if mode == ProjectPdfMode::ProjectPack {
        render_task_list_pages(&mut document, &data);
        render_board_pages(&mut document, &data);
        render_timeline_pages(&mut document, &data);
    }

    document.into_bytes()
}

fn mirrored_x(locale: ReportLocale, page_width: f32, x: f32, width: f32) -> f32 {
    if locale.is_rtl() {
        page_width - x - width
    } else {
        x
    }
}

fn render_cover_page(
    document: &mut PdfDocument,
    mode: ProjectPdfMode,
    data: &ProjectPdfRenderData<'_>,
) {
    document.add_page(PORTRAIT_WIDTH, PORTRAIT_HEIGHT, |page| {
        let locale = data.locale;
        let ink = PdfColor(0.09, 0.11, 0.14);
        let accent = PdfColor(0.08, 0.42, 0.56);
        let muted = PdfColor(0.43, 0.48, 0.53);
        let card_fill = PdfColor(0.94, 0.97, 0.98);

        let title_top = 22.0;
        let title_gap = 4.0;
        let subtitle_gap = 4.0;
        let status_offset = 22.0;
        let status_space = 15.0 + 8.0;
        let max_banner_height = 160.0;
        let max_title_height =
            max_banner_height - title_top - subtitle_gap - status_offset - status_space;
        let project_name = &data.snapshot.project_name;
        let layout_title = |page: &mut PdfPage<'_>, size| {
            page.layout_wrapped_text(project_name, PORTRAIT_BODY, PdfFont::Bold, size, 2)
        };
        let mut title = layout_title(page, 24.0);
        // Two lines using the tallest bundled font need a smaller size to fit the banner.
        for size in [22.0, 20.0] {
            if title.height(title_gap) <= max_title_height {
                break;
            }
            title = layout_title(page, size);
        }
        let subtitle_top = (title_top + title.height(title_gap) + subtitle_gap).max(58.0);
        let banner_height = (subtitle_top + status_offset + status_space).max(132.0);
        let banner_growth = banner_height - 132.0;
        page.draw_rect(
            0.0,
            0.0,
            PORTRAIT_WIDTH,
            banner_height,
            Some(accent),
            None,
            0.0,
        );
        page.draw_measured_text(
            MARGIN,
            title_top,
            PdfColor(1.0, 1.0, 1.0),
            &title,
            title_gap,
        );
        page.draw_label(
            MARGIN,
            subtitle_top,
            PORTRAIT_BODY,
            PdfFont::Regular,
            13.0,
            PdfColor(1.0, 1.0, 1.0),
            if mode == ProjectPdfMode::ProjectPack {
                locale.text([
                    "Print-ready project PDF pack",
                    "Dossier de projet PDF prêt à imprimer",
                    "Paquete del proyecto en PDF listo para imprimir",
                    "حزمة المشروع بصيغة PDF جاهزة للطباعة",
                    "Kifurushi cha PDF cha mradi, tayari kuchapishwa",
                    "प्रिंट के लिए तैयार प्रोजेक्ट PDF पैक",
                ])
            } else {
                locale.text([
                    "Project report PDF",
                    "Rapport de projet en PDF",
                    "Informe del proyecto en PDF",
                    "تقرير المشروع بصيغة PDF",
                    "Ripoti ya mradi katika PDF",
                    "प्रोजेक्ट रिपोर्ट PDF",
                ])
            },
        );
        page.draw_label(
            MARGIN,
            subtitle_top + status_offset,
            PORTRAIT_BODY,
            PdfFont::Regular,
            11.0,
            PdfColor(0.89, 0.95, 0.98),
            &locale.phrase(
                [
                    "Generated {generated} | Status {status}",
                    "Généré le {generated} | Statut : {status}",
                    "Generado el {generated} | Estado: {status}",
                    "أُنشئ في {generated} | الحالة: {status}",
                    "Imetolewa {generated} | Hali: {status}",
                    "{generated} को बनाया गया | स्थिति: {status}",
                ],
                &[
                    ("generated", locale.user(&locale.timestamp(data.snapshot.generated_at))),
                    ("status", locale.project_status(&data.snapshot.project_status).to_owned()),
                ],
            ),
        );

        let card_top = 144.0 + banner_growth;
        let card_width = (PORTRAIT_BODY - 18.0) / 2.0;
        let card_height = 78.0;
        let cards = [
            (
                locale.text(["Total tasks", "Total des tâches", "Total de tareas", "إجمالي المهام", "Jumla ya kazi", "कुल कार्य"]),
                locale.number(data.snapshot.dashboard.total_tasks),
                locale.text([
                    "All tasks in this project.",
                    "Toutes les tâches du projet.",
                    "Todas las tareas del proyecto.",
                    "جميع مهام المشروع.",
                    "Kazi zote za mradi.",
                    "प्रोजेक्ट के सभी कार्य।",
                ]),
            ),
            (
                locale.text(["Completed", "Terminées", "Completadas", "مكتملة", "Zilizokamilika", "पूरे हुए"]),
                locale.number(data.snapshot.dashboard.completed_tasks),
                locale.text([
                    "Tasks completed in this report.",
                    "Tâches terminées dans ce rapport.",
                    "Tareas completadas en este informe.",
                    "المهام المكتملة في هذا التقرير.",
                    "Kazi zilizomalizika katika ripoti hii.",
                    "इस रिपोर्ट में पूरे हुए कार्य।",
                ]),
            ),
            (
                locale.text(["In progress", "En cours", "En curso", "قيد التنفيذ", "Zinazoendelea", "प्रगति में"]),
                locale.number(data.snapshot.dashboard.in_progress_tasks),
                locale.text([
                    "Tasks currently underway.",
                    "Tâches en cours de réalisation.",
                    "Tareas que se están realizando.",
                    "المهام الجاري العمل عليها.",
                    "Kazi zinazofanywa sasa.",
                    "कार्य जिन पर अभी काम चल रहा है।",
                ]),
            ),
            (
                locale.text(["Overdue", "En retard", "Vencidas", "متأخرة", "Zilizochelewa", "समय सीमा पार"]),
                locale.number(data.snapshot.dashboard.overdue_tasks),
                locale.text([
                    "Open tasks past their due date.",
                    "Tâches ouvertes après leur échéance.",
                    "Tareas abiertas fuera de plazo.",
                    "مهام مفتوحة تجاوزت موعدها.",
                    "Kazi ambazo muda wake umepita.",
                    "अधूरे कार्य जिनकी समय सीमा बीत गई।",
                ]),
            ),
        ];
        for (index, (title, value, note)) in cards.iter().enumerate() {
            let x = mirrored_x(
                locale,
                PORTRAIT_WIDTH,
                MARGIN + (index % 2) as f32 * (card_width + 18.0),
                card_width,
            );
            let y = card_top + (index / 2) as f32 * (card_height + 16.0);
            page.draw_rect(
                x,
                y,
                card_width,
                card_height,
                Some(card_fill),
                Some(PdfColor(0.84, 0.89, 0.92)),
                0.8,
            );
            let text_width = card_width - 32.0;
            page.draw_label(x + 16.0, y + 14.0, text_width, PdfFont::Regular, 10.0, muted, title);
            let value_top = if locale.is_rtl() { 25.0 } else { 27.0 };
            page.draw_label(x + 16.0, y + value_top, text_width, PdfFont::Bold, 24.0, ink, value);
            page.draw_label(
                x + 16.0,
                y + 58.0,
                text_width,
                PdfFont::Regular,
                9.0,
                muted,
                note,
            );
        }

        let summary_top = 336.0 + banner_growth;
        page.draw_label(
            MARGIN,
            summary_top,
            PORTRAIT_BODY,
            PdfFont::Bold,
            16.0,
            ink,
            locale.text(["PDF contents", "Contenu du PDF", "Contenido del PDF", "محتويات الملف", "Yaliyomo kwenye PDF", "PDF की सामग्री"]),
        );
        let contents = cover_contents(mode);
        for (index, line) in contents.iter().enumerate() {
            let text = format!("- {}", locale.text(*line));
            let x = mirrored_x(locale, PORTRAIT_WIDTH, MARGIN + 12.0, PORTRAIT_BODY - 12.0);
            page.draw_label(
                x,
                summary_top + 28.0 + index as f32 * 18.0,
                PORTRAIT_BODY - 12.0,
                PdfFont::Regular,
                11.0,
                ink,
                &text,
            );
        }

        let budget_card_top = 448.0 + banner_growth;
        page.draw_rect(
            MARGIN,
            budget_card_top,
            PORTRAIT_BODY,
            140.0 - banner_growth,
            Some(PdfColor(0.98, 0.99, 1.0)),
            Some(PdfColor(0.84, 0.89, 0.92)),
            0.8,
        );
        page.draw_label(
            MARGIN + 18.0,
            budget_card_top + 16.0,
            PORTRAIT_BODY - 36.0,
            PdfFont::Bold,
            14.0,
            ink,
            locale.text(["Budget and schedule", "Budget et calendrier", "Presupuesto y calendario", "الميزانية والجدول الزمني", "Bajeti na ratiba", "बजट और समय-सारणी"]),
        );
        let budget_line = cover_budget_line(data);
        let budget_height = page.draw_wrapped_text(
            MARGIN + 18.0,
            budget_card_top + 38.0,
            PORTRAIT_BODY - 36.0,
            PdfFont::Regular,
            11.0,
            ink,
            &budget_line,
            3,
        );
        page.draw_wrapped_text(
            MARGIN + 18.0,
            budget_card_top + (38.0 + budget_height + 4.0).max(64.0),
            PORTRAIT_BODY - 36.0,
            PdfFont::Regular,
            10.0,
            muted,
            &locale.phrase(
                [
                    "{days} working days | {minutes} default minutes/day | {holidays} holiday overrides",
                    "Jours ouvrés : {days} | Min/jour par défaut : {minutes} | Jours fériés dérogatoires : {holidays}",
                    "Días laborables: {days} | Min/día por defecto: {minutes} | Excepciones por festivos: {holidays}",
                    "أيام العمل: {days} | الدقائق اليومية الافتراضية: {minutes} | استثناءات العطلات: {holidays}",
                    "Siku za kazi: {days} | Dakika za kawaida kwa siku: {minutes} | Tofauti za sikukuu: {holidays}",
                    "कार्य दिवस: {days} | डिफ़ॉल्ट मिनट प्रति दिन: {minutes} | छुट्टी के अपवाद: {holidays}",
                ],
                &[
                    ("days", locale.number(data.snapshot.schedule.working_day_count)),
                    ("minutes", locale.number(data.snapshot.schedule.work_calendar.default_daily_capacity_minutes)),
                    ("holidays", locale.number(data.snapshot.schedule.window_holiday_dates.len())),
                ],
            ),
            2,
        );

        page.draw_label(
            MARGIN,
            606.0,
            PORTRAIT_BODY,
            PdfFont::Bold,
            16.0,
            ink,
            locale.calendar_heading().trim_end_matches(':').trim_end(),
        );
        let events = &data.snapshot.calendar_events;
        let events_top = 634.0;
        let max_events = 5;
        if events.is_empty() {
            page.draw_wrapped_text(
                MARGIN,
                events_top,
                PORTRAIT_BODY,
                PdfFont::Regular,
                11.0,
                muted,
                locale.text([
                    "No dated tasks or milestones in this reporting period.",
                    "Aucune tâche ni aucun jalon daté dans la période du rapport.",
                    "No hay tareas ni hitos con fecha en el período del informe.",
                    "لا توجد مهام أو مراحل رئيسية مؤرخة في فترة التقرير.",
                    "Hakuna kazi au hatua muhimu zenye tarehe katika kipindi hiki cha ripoti.",
                    "इस रिपोर्ट की अवधि में कोई कार्य या मुख्य पड़ाव तारीख के साथ दर्ज नहीं है।",
                ]),
                2,
            );
        } else {
            let row_height = (PORTRAIT_HEIGHT - MARGIN - events_top) / max_events as f32;
            let line_gap = 1.0;
            let max_text_height = row_height - 3.0;
            for (index, event) in events.iter().take(max_events).enumerate() {
                let caption = format!(
                    "{} | {} ({})",
                    locale.user(&locale.date_text(&event.date)),
                    locale.user(&event.title),
                    locale.event(&event.source_type),
                );
                let layout = |page: &mut PdfPage<'_>, size, max_lines| {
                    page.layout_wrapped_text(
                        &caption, PORTRAIT_BODY, PdfFont::Regular, size, max_lines,
                    )
                };
                let size = 11.0;
                let mut text = layout(page, size, 2);
                let height = text.height(line_gap);
                if height > max_text_height {
                    let fitted = (size * (max_text_height - line_gap) / height).max(7.5);
                    text = layout(page, fitted, 2);
                }
                if text.height(line_gap) > max_text_height {
                    text = layout(page, size, 1);
                }
                page.draw_measured_text(
                    MARGIN,
                    events_top + index as f32 * row_height,
                    ink,
                    &text,
                    line_gap,
                );
            }
        }
    });
}

fn cover_contents(mode: ProjectPdfMode) -> &'static [[&'static str; 6]] {
    const REPORT_SUMMARY: [&str; 6] = [
        "Summary based on the project data stored on this device.",
        "Synthèse d’après les données locales du rapport.",
        "Resumen a partir de los datos locales del informe.",
        "ملخص يستند إلى بيانات التقرير المحلية.",
        "Muhtasari kutoka kwenye data ya ripoti iliyohifadhiwa kwenye kifaa.",
        "स्थानीय रिपोर्ट के डेटा पर आधारित सारांश।",
    ];
    match mode {
        ProjectPdfMode::ProjectPack => &[
            REPORT_SUMMARY,
            [
                "Task list in saved order.",
                "Liste des tâches dans l’ordre enregistré.",
                "Lista de tareas en el orden guardado.",
                "قائمة المهام وفق ترتيبها المحفوظ.",
                "Orodha ya kazi kwa mpangilio uliohifadhiwa.",
                "सहेजे गए क्रम में कार्यों की सूची।",
            ],
            [
                "Kanban board with tasks grouped by status.",
                "Tableau Kanban regroupé par statut des tâches.",
                "Tablero Kanban con tareas agrupadas por estado.",
                "لوحة كانبان تُجمّع المهام حسب حالتها.",
                "Ubao wa Kanban wenye kazi zilizopangwa kulingana na hali.",
                "कानबन बोर्ड में स्थिति के अनुसार समूहबद्ध कार्य।",
            ],
            [
                "Timeline of scheduled tasks, milestones and dependencies.",
                "Chronologie des tâches planifiées, jalons et dépendances.",
                "Cronograma de tareas programadas, hitos y dependencias.",
                "جدول زمني للمهام المجدولة والمراحل الرئيسية والتبعيات.",
                "Ratiba ya kazi zilizopangwa, hatua muhimu na utegemezi.",
                "निर्धारित कार्यों, मुख्य पड़ावों और निर्भरताओं की समयरेखा।",
            ],
        ],
        ProjectPdfMode::ReportOnly => &[
            REPORT_SUMMARY,
            [
                "Budget, schedule, time utilization and calendar events.",
                "Budget, planning, taux d’utilisation et événements du calendrier.",
                "Presupuesto, planificación, uso del tiempo y eventos del calendario.",
                "الميزانية والجدول الزمني ونسبة الاستفادة من الوقت وأحداث التقويم.",
                "Bajeti, ratiba, matumizi ya muda na matukio ya kalenda.",
                "बजट, समय-सारणी, समय का उपयोग और कैलेंडर के इवेंट।",
            ],
            [
                "This PDF was generated offline.",
                "Ce PDF a été créé hors ligne.",
                "Este PDF se generó sin conexión.",
                "أُنشئ ملف PDF هذا دون اتصال بالإنترنت.",
                "PDF hii iliundwa bila muunganisho wa intaneti.",
                "यह PDF ऑफ़लाइन बनाई गई है।",
            ],
        ],
    }
}

fn cover_budget_line(data: &ProjectPdfRenderData<'_>) -> String {
    let locale = data.locale;
    let money =
        |amount| locale.user(&locale.money(amount, data.snapshot.budget_currency.as_deref()));
    let funding = locale.phrase(
        [
            "{funded} funded | {spent} spent",
            "Financé : {funded} | Dépensé : {spent}",
            "Financiado: {funded} | Gastado: {spent}",
            "التزامات المانحين: {funded} | الإنفاق: {spent}",
            "Ufadhili: {funded} | Matumizi: {spent}",
            "दानदाताओं की प्रतिबद्ध राशि: {funded} | खर्च: {spent}",
        ],
        &[
            ("funded", money(data.snapshot.funded_minor)),
            ("spent", money(data.snapshot.actual_minor)),
        ],
    );
    if let Some(amount) = data.snapshot.budget_amount {
        locale.phrase(
            [
                "{planned} planned | {funding}",
                "Prévu : {planned} | {funding}",
                "Previsto: {planned} | {funding}",
                "المخطط: {planned} | {funding}",
                "Iliyopangwa: {planned} | {funding}",
                "नियोजित: {planned} | {funding}",
            ],
            &[("planned", money(amount)), ("funding", funding)],
        )
    } else {
        funding
    }
}

fn render_report_pages(document: &mut PdfDocument, data: &ProjectPdfRenderData<'_>) {
    let locale = data.locale;
    let mut next_row = data.report_lines.iter();
    let mut pending_row = None;
    let mut first_page = true;
    while pending_row.is_some() || next_row.len() > 0 {
        document.add_page(PORTRAIT_WIDTH, PORTRAIT_HEIGHT, |page| {
            let ink = PdfColor(0.09, 0.11, 0.14);
            let muted = PdfColor(0.43, 0.48, 0.53);
            let border = PdfColor(0.84, 0.89, 0.92);
            page.draw_label(
                MARGIN,
                if locale.is_rtl() { 31.0 } else { 34.0 },
                PORTRAIT_BODY,
                PdfFont::Bold,
                20.0,
                ink,
                if first_page {
                    locale.text(["Report summary", "Synthèse du rapport", "Resumen del informe", "ملخص التقرير", "Muhtasari wa ripoti", "रिपोर्ट का सारांश"])
                } else {
                    locale.text([
                        "Report summary (continued)",
                        "Synthèse du rapport (suite)",
                        "Resumen del informe (continuación)",
                        "ملخص التقرير (تابع)",
                        "Muhtasari wa ripoti (inaendelea)",
                        "रिपोर्ट का सारांश (जारी)",
                    ])
                },
            );
            page.draw_wrapped_text(
                MARGIN,
                if locale.is_rtl() { 64.0 } else { 62.0 },
                PORTRAIT_BODY,
                PdfFont::Regular,
                10.0,
                muted,
                locale.text([
                    "CSV exports, WhatsApp summaries and offline PDFs use the same project data.",
                    "Les exports CSV et PDF hors ligne et le partage sur WhatsApp utilisent les mêmes données locales.",
                    "Las exportaciones CSV, los resúmenes para WhatsApp y los PDF sin conexión usan los mismos datos del proyecto.",
                    "تُستخدم بيانات التقرير المحلية نفسها لتصدير CSV وPDF دون اتصال والمشاركة عبر WhatsApp.",
                    "Data hii ya kwenye kifaa hutumiwa pia kwa CSV, kushiriki kwenye WhatsApp na kuhamisha PDF bila intaneti.",
                    "CSV, WhatsApp पर साझा करने और ऑफ़लाइन PDF निर्यात में इसी स्थानीय रिपोर्ट का डेटा उपयोग होता है।",
                ]),
                2,
            );

            let mut top = 94.0;
            loop {
                if pending_row.is_none() {
                    let Some(row) = next_row.next() else { break };
                    let font = if row.ends_with(':') {
                        PdfFont::Bold
                    } else {
                        PdfFont::Regular
                    };
                    let text = page.layout_text(row, PORTRAIT_BODY, font, 10.5);
                    pending_row = Some((text, 0));
                }
                let (text, line) = pending_row.as_mut().unwrap();
                while *line < text.lines() {
                    let height = text.line_height(*line);
                    if top + height + 14.0 > PORTRAIT_HEIGHT - MARGIN {
                        return;
                    }
                    page.draw_text_line(MARGIN, top, ink, text, *line);
                    top += height;
                    *line += 1;
                }
                pending_row = None;
                top += 7.0;
                page.draw_line(
                    MARGIN,
                    top,
                    PORTRAIT_WIDTH - MARGIN,
                    top,
                    border,
                    0.35,
                    None,
                );
                top += 7.0;
            }
        });
        first_page = false;
    }
}

fn render_task_list_pages(document: &mut PdfDocument, data: &ProjectPdfRenderData<'_>) {
    let locale = data.locale;
    let mut tasks = data.tasks.iter().collect::<Vec<_>>();
    tasks.sort_by(|left, right| {
        left.position
            .cmp(&right.position)
            .then_with(|| left.created_at.cmp(&right.created_at))
            .then_with(|| left.id.cmp(&right.id))
    });

    let member_lookup = team_member_lookup(data.team_members);
    let mut tasks = tasks.into_iter().peekable();
    let mut page_index = 0;
    while tasks.peek().is_some() {
        document.add_page(PORTRAIT_WIDTH, PORTRAIT_HEIGHT, |page| {
            let ink = PdfColor(0.09, 0.11, 0.14);
            let muted = PdfColor(0.43, 0.48, 0.53);
            let header_fill = PdfColor(0.08, 0.42, 0.56);
            let row_border = PdfColor(0.87, 0.9, 0.93);

            page.draw_label(
                MARGIN,
                if locale.is_rtl() { 31.0 } else { 34.0 },
                PORTRAIT_BODY,
                PdfFont::Bold,
                20.0,
                ink,
                if page_index == 0 {
                    locale.text([
                        "Task list",
                        "Liste des tâches",
                        "Lista de tareas",
                        "قائمة المهام",
                        "Orodha ya kazi",
                        "कार्य सूची",
                    ])
                } else {
                    locale.text([
                        "Task list (continued)",
                        "Liste des tâches (suite)",
                        "Lista de tareas (continuación)",
                        "قائمة المهام (تابع)",
                        "Orodha ya kazi (inaendelea)",
                        "कार्य सूची (जारी)",
                    ])
                },
            );
            page.draw_wrapped_text(
                MARGIN,
                if locale.is_rtl() { 64.0 } else { 62.0 },
                PORTRAIT_BODY,
                PdfFont::Regular,
                10.0,
                muted,
                locale.text([
                    "Tasks follow the saved order from the list and board.",
                    "Suit l’ordre enregistré pour la liste et le tableau.",
                    "Sigue el orden guardado para la lista y el tablero.",
                    "وفق الترتيب المحفوظ لعرضَي القائمة واللوحة.",
                    "Hufuata mpangilio uliohifadhiwa wa orodha na ubao.",
                    "सूची और बोर्ड के लिए सहेजे गए क्रम में।",
                ]),
                2,
            );

            let column_top = 94.0;
            let columns = [
                (
                    locale.text(["Task", "Tâche", "Tarea", "المهمة", "Kazi", "कार्य"]),
                    182.0,
                ),
                (
                    locale.text(["Status", "Statut", "Estado", "الحالة", "Hali", "स्थिति"]),
                    72.0,
                ),
                (
                    locale.text([
                        "Assignee",
                        "Responsable",
                        "Responsable",
                        "المسند إليه",
                        "Mhusika",
                        "ज़िम्मेदार",
                    ]),
                    92.0,
                ),
                (
                    locale.text(["Start", "Début", "Inicio", "البداية", "Mwanzo", "शुरुआत"]),
                    70.0,
                ),
                (
                    locale.text([
                        "Due",
                        "Échéance",
                        "Vence",
                        "الاستحقاق",
                        "Makataa",
                        "समय सीमा",
                    ]),
                    70.0,
                ),
                (
                    locale.text([
                        "Estimate",
                        "Estim.",
                        "Estim.",
                        "التقدير",
                        "Makadirio",
                        "अनुमान",
                    ]),
                    62.0,
                ),
            ];
            let mut left = MARGIN;
            for (label, width) in columns {
                let x = mirrored_x(locale, PORTRAIT_WIDTH, left, width);
                page.draw_rect(
                    x,
                    column_top,
                    width,
                    22.0,
                    Some(header_fill),
                    Some(header_fill),
                    0.5,
                );
                page.draw_label(
                    x + 8.0,
                    column_top + 4.0,
                    width - 16.0,
                    PdfFont::Bold,
                    10.0,
                    PdfColor(1.0, 1.0, 1.0),
                    label,
                );
                left += width;
            }

            let mut row_top = column_top + 22.0;
            let cell_gap = 1.0;
            while let Some(task) = tasks.peek() {
                let values = [
                    task.title.clone(),
                    locale.task_status(&task.status).to_owned(),
                    assignee_name(task.assignee_id.as_deref(), &member_lookup, locale),
                    task.start_date
                        .as_deref()
                        .map(|date| locale.date_text(date))
                        .unwrap_or_else(|| "-".into()),
                    task.due_date
                        .as_deref()
                        .map(|date| locale.date_text(date))
                        .unwrap_or_else(|| "-".into()),
                    task.estimated_minutes
                        .map(|minutes| locale.compact_minutes(minutes))
                        .unwrap_or_else(|| "-".into()),
                ];
                let cells = std::array::from_fn::<_, 6, _>(|index| {
                    page.layout_wrapped_text(
                        &values[index],
                        columns[index].1 - 16.0,
                        PdfFont::Regular,
                        9.0,
                        2,
                    )
                });
                let tallest_cell = cells
                    .iter()
                    .map(|text| text.height(cell_gap))
                    .fold(0.0, f32::max);
                let row_height = (tallest_cell + 6.0).max(24.0);
                if row_top + row_height > PORTRAIT_HEIGHT - MARGIN {
                    break;
                }
                page.draw_rect(
                    MARGIN,
                    row_top,
                    PORTRAIT_BODY,
                    row_height,
                    None,
                    Some(row_border),
                    0.4,
                );
                let mut left = MARGIN;
                for (index, text) in cells.iter().enumerate() {
                    let width = columns[index].1;
                    let x = mirrored_x(locale, PORTRAIT_WIDTH, left, width);
                    let color = if index == 0 { ink } else { muted };
                    page.draw_measured_text(
                        x + 8.0,
                        row_top + (row_height - text.height(cell_gap)) / 2.0,
                        color,
                        text,
                        cell_gap,
                    );
                    left += width;
                }
                row_top += row_height;
                tasks.next();
            }
        });
        page_index += 1;
    }
}

fn render_board_pages(document: &mut PdfDocument, data: &ProjectPdfRenderData<'_>) {
    let locale = data.locale;
    let columns = build_board_columns(data.tasks);
    if columns.is_empty() {
        return;
    }

    let (cards_per_page, card_height) =
        if matches!(locale, ReportLocale::Arabic | ReportLocale::Hindi) {
            (7, 57.0)
        } else {
            (8, 50.0)
        };
    let max_pages = columns
        .iter()
        .map(|column| column.tasks.len().div_ceil(cards_per_page))
        .max()
        .unwrap_or(1)
        .max(1);

    for page_index in 0..max_pages {
        document.add_page(LANDSCAPE_WIDTH, LANDSCAPE_HEIGHT, |page| {
            let ink = PdfColor(0.09, 0.11, 0.14);
            let muted = PdfColor(0.43, 0.48, 0.53);
            let border = PdfColor(0.82, 0.86, 0.9);
            let lane_fill = PdfColor(0.97, 0.98, 0.99);

            page.draw_label(
                MARGIN,
                if locale.is_rtl() { 25.0 } else { 28.0 },
                LANDSCAPE_BODY,
                PdfFont::Bold,
                20.0,
                ink,
                if page_index == 0 {
                    locale.text(["Board view", "Vue tableau", "Vista de tablero", "عرض اللوحة", "Mwonekano wa ubao", "बोर्ड दृश्य"])
                } else {
                    locale.text([
                        "Board view (continued)",
                        "Vue tableau (suite)",
                        "Vista de tablero (continuación)",
                        "عرض اللوحة (تابع)",
                        "Mwonekano wa ubao (unaendelea)",
                        "बोर्ड दृश्य (जारी)",
                    ])
                },
            );
            page.draw_wrapped_text(
                MARGIN,
                if locale.is_rtl() { 57.0 } else { 54.0 },
                LANDSCAPE_BODY,
                PdfFont::Regular,
                10.0,
                muted,
                locale.text([
                    "Tasks are grouped by status in the same order as on the Kanban board.",
                    "Tâches regroupées par statut et dans l’ordre du tableau Kanban interactif.",
                    "Tareas agrupadas por estado y ordenadas como en el tablero Kanban interactivo.",
                    "المهام مجمّعة حسب الحالة ومرتبة كما في لوحة كانبان التفاعلية.",
                    "Kazi zimepangwa kwa hali na kwa mpangilio wa ubao shirikishi wa Kanban.",
                    "कार्य इंटरैक्टिव कानबन बोर्ड की स्थिति और क्रम के अनुसार समूहबद्ध हैं।",
                ]),
                2,
            );

            let gap = 12.0;
            let lane_width = (LANDSCAPE_BODY - gap * (columns.len() as f32 - 1.0))
                / columns.len() as f32;
            let lane_top = 82.0;

            for (column_index, column) in columns.iter().enumerate() {
                let lane_x = mirrored_x(
                    locale,
                    LANDSCAPE_WIDTH,
                    MARGIN + column_index as f32 * (lane_width + gap),
                    lane_width,
                );
                page.draw_rect(
                    lane_x,
                    lane_top,
                    lane_width,
                    LANDSCAPE_HEIGHT - lane_top - MARGIN,
                    Some(lane_fill),
                    Some(border),
                    0.6,
                );
                page.draw_label(
                    lane_x + 12.0,
                    lane_top + 12.0,
                    lane_width - 24.0,
                    PdfFont::Bold,
                    12.0,
                    ink,
                    &format!("{} ({})", locale.task_status(column.status), locale.number(column.tasks.len())),
                );

                let start = (page_index * cards_per_page).min(column.tasks.len());
                let end = (start + cards_per_page).min(column.tasks.len());
                let mut card_top = lane_top + 40.0;
                for task in &column.tasks[start..end] {
                    page.draw_rect(
                        lane_x + 10.0,
                        card_top,
                        lane_width - 20.0,
                        card_height,
                        Some(PdfColor(1.0, 1.0, 1.0)),
                        Some(border),
                        0.5,
                    );
                    let text_width = lane_width - 36.0;
                    let meta = page.layout_wrapped_text(
                        &board_card_meta(task, locale),
                        text_width,
                        PdfFont::Regular,
                        8.2,
                        2,
                    );
                    let meta_bottom = card_top + card_height - 2.0;
                    let meta_top = meta_bottom - meta.height(0.0);
                    let title_top = card_top + 3.0;
                    let title_space = meta_top - title_top - 2.0;
                    let mut title =
                        page.layout_wrapped_text(&task.title, text_width, PdfFont::Bold, 10.0, 2);
                    if title.height(0.0) > title_space {
                        title = page.layout_wrapped_text(
                            &task.title, text_width, PdfFont::Bold, 9.0, 2,
                        );
                    }
                    if title.height(0.0) > title_space {
                        title = page.layout_wrapped_text(
                            &task.title, text_width, PdfFont::Bold, 9.0, 1,
                        );
                    }
                    page.draw_measured_text(lane_x + 18.0, title_top, ink, &title, 0.0);
                    let meta_top = (title_top + title.height(0.0) + 2.0)
                        .max(card_top + 28.0)
                        .min(meta_top);
                    page.draw_measured_text(lane_x + 18.0, meta_top, muted, &meta, 0.0);
                    card_top += card_height + 6.0;
                }
            }
        });
    }
}

fn render_timeline_pages(document: &mut PdfDocument, data: &ProjectPdfRenderData<'_>) {
    let locale = data.locale;
    let timeline_title = locale.text([
        "Timeline",
        "Chronologie",
        "Cronograma",
        "الجدول الزمني",
        "Ratiba",
        "समयरेखा",
    ]);
    let mut scheduled = data
        .tasks
        .iter()
        .filter_map(|task| to_scheduled_task(task))
        .collect::<Vec<_>>();
    scheduled.sort_by(|left, right| {
        left.task
            .position
            .cmp(&right.task.position)
            .then_with(|| left.task.created_at.cmp(&right.task.created_at))
            .then_with(|| left.task.id.cmp(&right.task.id))
    });
    let milestones = data
        .milestones
        .iter()
        .filter_map(|milestone| {
            milestone
                .due_date
                .as_deref()
                .and_then(parse_iso_date)
                .map(|date| (milestone, date))
        })
        .collect::<Vec<_>>();
    if scheduled.is_empty() && milestones.is_empty() {
        document.add_page(LANDSCAPE_WIDTH, LANDSCAPE_HEIGHT, |page| {
            page.draw_label(
                MARGIN,
                34.0,
                LANDSCAPE_BODY,
                PdfFont::Bold,
                20.0,
                PdfColor(0.09, 0.11, 0.14),
                timeline_title,
            );
            page.draw_wrapped_text(
                MARGIN,
                70.0,
                LANDSCAPE_BODY,
                PdfFont::Regular,
                11.0,
                PdfColor(0.43, 0.48, 0.53),
                locale.text([
                    "No scheduled tasks or milestones are available for timeline rendering yet.",
                    "Aucune tâche planifiée ni aucun jalon daté à afficher.",
                    "No hay tareas programadas ni hitos con fecha que mostrar.",
                    "لا توجد مهام مجدولة أو مراحل رئيسية مؤرخة لعرضها.",
                    "Hakuna kazi zilizopangwa au hatua muhimu zenye tarehe za kuonyesha.",
                    "दिखाने के लिए किसी कार्य या मुख्य पड़ाव की तारीख तय नहीं है।",
                ]),
                2,
            );
        });
        return;
    }

    let earliest = scheduled
        .iter()
        .map(|entry| entry.start)
        .chain(milestones.iter().map(|(_, date)| *date))
        .min()
        .unwrap_or_else(today_utc_date);
    let latest = scheduled
        .iter()
        .map(|entry| entry.end)
        .chain(milestones.iter().map(|(_, date)| *date))
        .max()
        .unwrap_or(earliest);
    let span_days = (latest - earliest).num_days();
    let tick_intervals = span_days.min(6);
    let unscheduled_count = data.tasks.len().saturating_sub(scheduled.len());
    let milestone_rows_per_page = 8usize;
    let milestone_row_height = 16.0;
    let row_height = 32.0;
    let mut page_index = 0usize;
    let mut scheduled_cursor = 0usize;
    let mut milestone_cursor = 0usize;
    let mut rendered_page = false;

    while scheduled_cursor < scheduled.len()
        || milestone_cursor < milestones.len()
        || !rendered_page
    {
        rendered_page = true;
        document.add_page(LANDSCAPE_WIDTH, LANDSCAPE_HEIGHT, |page| {
            let ink = PdfColor(0.09, 0.11, 0.14);
            let muted = PdfColor(0.43, 0.48, 0.53);
            let grid = PdfColor(0.89, 0.91, 0.94);
            let axis = PdfColor(0.7, 0.74, 0.79);
            let label_width = 196.0;
            let label_left = mirrored_x(locale, LANDSCAPE_WIDTH, MARGIN, label_width);
            let timeline_left = if locale.is_rtl() { MARGIN } else { MARGIN + label_width + 12.0 };
            let timeline_width = LANDSCAPE_BODY - label_width - 12.0;
            let timeline_right = timeline_left + timeline_width;
            let header_top = 30.0;
            let milestone_band_top = 93.0;
            let milestone_end = (milestone_cursor + milestone_rows_per_page).min(milestones.len());
            let milestone_chunk = &milestones[milestone_cursor..milestone_end];
            let milestone_band_height = if milestone_chunk.is_empty() {
                26.0
            } else {
                14.0 + milestone_chunk.len() as f32 * milestone_row_height
            };
            let row_top = milestone_band_top + milestone_band_height + 22.0;
            let rows_per_page =
                (((LANDSCAPE_HEIGHT - MARGIN - row_top) / row_height).floor() as usize).max(1);
            let scheduled_end = (scheduled_cursor + rows_per_page).min(scheduled.len());
            let chunk = &scheduled[scheduled_cursor..scheduled_end];

            page.draw_label(
                MARGIN,
                if locale.is_rtl() { header_top - 3.0 } else { header_top },
                LANDSCAPE_BODY,
                PdfFont::Bold,
                20.0,
                ink,
                if page_index == 0 {
                    timeline_title
                } else {
                    locale.text([
                        "Timeline (continued)",
                        "Chronologie (suite)",
                        "Cronograma (continuación)",
                        "الجدول الزمني (تابع)",
                        "Ratiba (inaendelea)",
                        "समयरेखा (जारी)",
                    ])
                },
            );
            page.draw_label(
                MARGIN,
                header_top + 28.0,
                LANDSCAPE_BODY,
                PdfFont::Regular,
                10.0,
                muted,
                &locale.phrase(
                    [
                        "{scheduled} scheduled tasks | {unscheduled} unscheduled | {milestones} milestones",
                        "Tâches planifiées : {scheduled} | Non planifiées : {unscheduled} | Jalons : {milestones}",
                        "Tareas programadas: {scheduled} | Sin programar: {unscheduled} | Hitos: {milestones}",
                        "المهام المجدولة: {scheduled} | غير المجدولة: {unscheduled} | المراحل الرئيسية: {milestones}",
                        "Kazi zilizopangwa: {scheduled} | Zisizopangwa: {unscheduled} | Hatua muhimu: {milestones}",
                        "निर्धारित कार्य: {scheduled} | बिना तारीख के: {unscheduled} | मुख्य पड़ाव: {milestones}",
                    ],
                    &[
                        ("scheduled", locale.number(scheduled.len())),
                        ("unscheduled", locale.number(unscheduled_count)),
                        ("milestones", locale.number(milestones.len())),
                    ],
                ),
            );

            for tick in 0..=tick_intervals {
                let offset = (span_days * tick + tick_intervals / 2) / tick_intervals.max(1);
                let tick_date = earliest
                    .checked_add_days(Days::new(offset as u64))
                    .unwrap_or(earliest);
                let tick_x =
                    timeline_left + timeline_width * day_ratio(earliest, latest, tick_date);
                page.draw_line(
                    tick_x,
                    milestone_band_top,
                    tick_x,
                    LANDSCAPE_HEIGHT - MARGIN,
                    grid,
                    0.4,
                    None,
                );
                let tick_width = 52.0;
                let tick_left =
                    (tick_x - tick_width / 2.0).clamp(timeline_left, timeline_right - tick_width);
                page.draw_label(
                    tick_left,
                    header_top + 44.0,
                    tick_width,
                    PdfFont::Regular,
                    8.8,
                    muted,
                    &locale.date(tick_date),
                );
            }
            page.draw_line(
                timeline_left,
                milestone_band_top + milestone_band_height,
                timeline_right,
                milestone_band_top + milestone_band_height,
                axis,
                0.6,
                None,
            );

            for (index, (milestone, date)) in milestone_chunk.iter().enumerate() {
                let x = timeline_left + timeline_width * day_ratio(earliest, latest, *date);
                let row_y = milestone_band_top + 12.0 + index as f32 * milestone_row_height;
                page.draw_diamond(x, row_y, 5.0, PdfColor(0.08, 0.42, 0.56));
                let label_x = if x + 100.0 > timeline_right
                    || (locale.is_rtl() && x - 100.0 >= timeline_left)
                {
                    x - 100.0
                } else {
                    x + 8.0
                };
                page.draw_wrapped_text(
                    label_x,
                    row_y - 6.0,
                    92.0,
                    PdfFont::Regular,
                    8.2,
                    muted,
                    &milestone.title,
                    1,
                );
            }

            let row_lookup = chunk
                .iter()
                .enumerate()
                .map(|(index, entry)| {
                    let y = row_top + index as f32 * row_height;
                    let start = timeline_left + timeline_width * day_ratio(earliest, latest, entry.start);
                    let end = timeline_left + timeline_width * day_ratio(earliest, latest, entry.end);
                    let start_x = start.min(timeline_right - 8.0);
                    let end_x = end.max(start_x + 8.0).min(timeline_right);
                    (entry.task.id.as_str(), (start_x, end_x, y))
                })
                .collect::<HashMap<_, _>>();

            for (index, entry) in chunk.iter().enumerate() {
                let top = row_top + index as f32 * row_height;
                page.draw_wrapped_text(
                    label_left,
                    top + 2.0,
                    label_width,
                    PdfFont::Regular,
                    9.4,
                    ink,
                    &entry.task.title,
                    1,
                );
                page.draw_label(
                    label_left,
                    top + 18.0,
                    label_width,
                    PdfFont::Regular,
                    8.4,
                    muted,
                    &format!(
                        "{} | {}",
                        locale.task_status(&entry.task.status),
                        date_span_label(entry.task, locale)
                    ),
                );

                let (start_x, end_x, bar_top) = row_lookup[entry.task.id.as_str()];
                page.draw_rect(
                    start_x,
                    bar_top + 4.0,
                    end_x - start_x,
                    12.0,
                    Some(status_color(&entry.task.status)),
                    Some(status_color(&entry.task.status)),
                    0.5,
                );
            }

            for dependency in data.dependencies {
                let Some((from_start, from_end, from_y)) =
                    row_lookup.get(dependency.predecessor_id.as_str())
                else {
                    continue;
                };
                let Some((to_start, to_end, to_y)) =
                    row_lookup.get(dependency.successor_id.as_str())
                else {
                    continue;
                };
                let (start_x, end_x) = dependency_anchor_points(
                    dependency.dependency_type.as_str(),
                    *from_start,
                    *from_end,
                    *to_start,
                    *to_end,
                );
                let color = if dependency_is_critical(dependency, data.dependencies, chunk) {
                    PdfColor(0.73, 0.18, 0.18)
                } else {
                    PdfColor(0.27, 0.42, 0.49)
                };
                let dash = dependency_dash_pattern(dependency.dependency_type.as_str());
                let from_mid = *from_y + 10.0;
                let to_mid = *to_y + 10.0;
                page.draw_line(start_x, from_mid, end_x, to_mid, color, 0.8, dash);
                draw_arrow_head(page, start_x, from_mid, end_x, to_mid, color);
            }

            scheduled_cursor = scheduled_end;
            milestone_cursor = milestone_end;
            page_index += 1;
        });
    }
}

fn build_board_columns(tasks: &[TaskSummary]) -> Vec<BoardColumn<'_>> {
    let mut ordered = tasks.iter().collect::<Vec<_>>();
    ordered.sort_by(|left, right| {
        left.position
            .cmp(&right.position)
            .then_with(|| left.created_at.cmp(&right.created_at))
            .then_with(|| left.id.cmp(&right.id))
    });
    let mut grouped = HashMap::<&str, Vec<&TaskSummary>>::new();
    for task in ordered {
        grouped.entry(task.status.as_str()).or_default().push(task);
    }
    let mut statuses = TASK_STATUS_ORDER
        .iter()
        .filter(|status| grouped.contains_key(**status))
        .map(|status| *status)
        .collect::<Vec<_>>();
    let mut extras = grouped
        .keys()
        .copied()
        .filter(|status| !TASK_STATUS_ORDER.contains(status))
        .collect::<Vec<_>>();
    extras.sort_unstable();
    statuses.extend(extras);
    statuses
        .into_iter()
        .map(|status| BoardColumn {
            status,
            tasks: grouped.remove(status).unwrap_or_default(),
        })
        .collect()
}

fn team_member_lookup(team_members: &[TeamMemberSummary]) -> HashMap<&str, &str> {
    team_members
        .iter()
        .map(|member| (member.id.as_str(), member.name.as_str()))
        .collect()
}

fn assignee_name(
    assignee_id: Option<&str>,
    member_lookup: &HashMap<&str, &str>,
    locale: ReportLocale,
) -> String {
    assignee_id
        .and_then(|id| member_lookup.get(id))
        .map_or_else(|| locale.unassigned().to_owned(), |name| (*name).to_owned())
}

fn board_card_meta(task: &TaskSummary, locale: ReportLocale) -> String {
    let mut parts = vec![locale.task_status(&task.status).to_owned()];
    if let Some(start_date) = task.start_date.as_deref() {
        parts.push(locale.user(&locale.date_text(start_date)));
    }
    if let Some(due_date) = task.due_date.as_deref() {
        if task.start_date.as_deref() != Some(due_date) {
            parts.push(locale.user(&locale.date_text(due_date)));
        }
    }
    parts.join(" | ")
}

fn to_scheduled_task(task: &TaskSummary) -> Option<ScheduledTask<'_>> {
    let start = task.start_date.as_deref().and_then(parse_iso_date);
    let end = task.due_date.as_deref().and_then(parse_iso_date);
    let normalized_start = start.or(end)?;
    let normalized_end = end.or(start).unwrap_or(normalized_start);
    Some(ScheduledTask {
        task,
        start: normalized_start.min(normalized_end),
        end: normalized_start.max(normalized_end),
    })
}

fn day_ratio(start: NaiveDate, end: NaiveDate, current: NaiveDate) -> f32 {
    let span = (end - start).num_days().max(1) as f32;
    let offset = (current - start).num_days().clamp(0, span as i64) as f32;
    offset / span
}

fn dependency_anchor_points(
    dependency_type: &str,
    predecessor_start_x: f32,
    predecessor_end_x: f32,
    successor_start_x: f32,
    successor_end_x: f32,
) -> (f32, f32) {
    let start_x = if matches!(dependency_type, "start_to_start" | "start_to_finish") {
        predecessor_start_x
    } else {
        predecessor_end_x
    };
    let end_x = if matches!(dependency_type, "finish_to_finish" | "start_to_finish") {
        successor_end_x
    } else {
        successor_start_x
    };
    (start_x, end_x)
}

fn dependency_dash_pattern(dependency_type: &str) -> Option<&'static [f32]> {
    match dependency_type {
        "start_to_start" => Some(&[6.0, 4.0]),
        "finish_to_finish" => Some(&[2.0, 3.0]),
        "start_to_finish" => Some(&[8.0, 3.0, 2.0, 3.0]),
        _ => None,
    }
}

fn dependency_is_critical(
    dependency: &TaskDependencySummary,
    dependencies: &[TaskDependencySummary],
    scheduled_chunk: &[ScheduledTask<'_>],
) -> bool {
    let visible_ids = scheduled_chunk
        .iter()
        .map(|entry| entry.task.id.as_str())
        .collect::<Vec<_>>();
    visible_ids.contains(&dependency.predecessor_id.as_str())
        && visible_ids.contains(&dependency.successor_id.as_str())
        && dependencies
            .iter()
            .any(|candidate| candidate.id == dependency.id && candidate.lag_minutes == 0)
}

fn draw_arrow_head(
    page: &mut PdfPage<'_>,
    from_x: f32,
    from_top: f32,
    to_x: f32,
    to_top: f32,
    color: PdfColor,
) {
    let dx = to_x - from_x;
    let dy = to_top - from_top;
    let length = (dx * dx + dy * dy).sqrt();
    if length <= 1.0 {
        return;
    }
    let ux = dx / length;
    let uy = dy / length;
    let wing = 5.0;
    let back_x = to_x - ux * 8.0;
    let back_y = to_top - uy * 8.0;
    page.draw_line(
        to_x,
        to_top,
        back_x - uy * wing,
        back_y + ux * wing,
        color,
        0.8,
        None,
    );
    page.draw_line(
        to_x,
        to_top,
        back_x + uy * wing,
        back_y - ux * wing,
        color,
        0.8,
        None,
    );
}

fn parse_iso_date(value: &str) -> Option<NaiveDate> {
    NaiveDate::parse_from_str(value, "%Y-%m-%d").ok()
}

fn today_utc_date() -> NaiveDate {
    Utc::now().date_naive()
}

fn date_span_label(task: &TaskSummary, locale: ReportLocale) -> String {
    let date = |value| locale.user(&locale.date_text(value));
    match (task.start_date.as_deref(), task.due_date.as_deref()) {
        (Some(start), Some(end)) if start != end => locale.phrase(
            [
                "{start} to {end}",
                "Du {start} au {end}",
                "Del {start} al {end}",
                "من {start} إلى {end}",
                "{start} hadi {end}",
                "{start} से {end} तक",
            ],
            &[("start", date(start)), ("end", date(end))],
        ),
        (Some(start), Some(_)) => date(start),
        (Some(start), None) => locale.phrase(
            [
                "Starts {date}",
                "Début le {date}",
                "Comienza el {date}",
                "يبدأ في {date}",
                "Inaanza {date}",
                "{date} से शुरू",
            ],
            &[("date", date(start))],
        ),
        (None, Some(end)) => locale.phrase(
            [
                "Due {date}",
                "Échéance le {date}",
                "Vence el {date}",
                "يستحق في {date}",
                "Makataa {date}",
                "{date} तक",
            ],
            &[("date", date(end))],
        ),
        (None, None) => locale
            .text([
                "No dates",
                "Sans date",
                "Sin fechas",
                "بلا تواريخ",
                "Hakuna tarehe",
                "कोई तारीख नहीं",
            ])
            .into(),
    }
}

fn status_color(status: &str) -> PdfColor {
    match status {
        "backlog" => PdfColor(0.61, 0.67, 0.74),
        "todo" => PdfColor(0.13, 0.49, 0.72),
        "in_progress" => PdfColor(0.17, 0.62, 0.52),
        "review" => PdfColor(0.91, 0.58, 0.12),
        "done" => PdfColor(0.2, 0.55, 0.28),
        _ => PdfColor(0.33, 0.42, 0.51),
    }
}

#[cfg(test)]
mod tests {
    use std::collections::BTreeSet;

    use super::{
        render_project_pdf, render_task_list_pages, PdfDocument, ProjectPdfMode,
        ProjectPdfRenderData, MARGIN, PORTRAIT_HEIGHT, PORTRAIT_WIDTH,
    };
    use crate::{
        db::WorkspaceDatabase,
        models::{
            ExportProjectPdfRequest, MilestoneCreateRequest, ProjectCreateRequest,
            ProjectReportSnapshot, TaskCreateRequest, TaskSummary, TeamMemberSummary,
        },
    };

    fn snapshot_for_pdf_layout(name: &str) -> ProjectReportSnapshot {
        let temp = tempfile::tempdir().unwrap();
        let db = WorkspaceDatabase::create(&temp.path().join("workspace.db"), false, None).unwrap();
        let project = db
            .create_project(
                ProjectCreateRequest {
                    name: name.into(),
                    description: None,
                    template_id: None,
                    budget_amount: None,
                    budget_currency: None,
                },
                "test",
            )
            .unwrap();
        db.project_report_snapshot(&project.id).unwrap()
    }

    #[test]
    fn wrapped_cover_titles_clear_each_other_and_the_subtitle() {
        for name in [
            "Synthetic QA | Återställning | خطة المشروع | परियोजना योजना".into(),
            "A long synthetic portfolio | Révision du café | خطة المشروع | परियोजना योजना | "
                .repeat(4),
        ] {
            let snapshot = snapshot_for_pdf_layout(&name);
            for mode in [ProjectPdfMode::ProjectPack, ProjectPdfMode::ReportOnly] {
                let bytes = render_project_pdf(
                    mode,
                    ProjectPdfRenderData {
                        snapshot: &snapshot,
                        locale: Default::default(),
                        report_lines: &[],
                        tasks: &[],
                        dependencies: &[],
                        milestones: &[],
                        team_members: &[],
                    },
                )
                .unwrap();
                let pdf = lopdf::Document::load_mem(&bytes).unwrap();
                let cover = pdf
                    .get_and_decode_page_content(pdf.get_pages()[&1])
                    .unwrap();
                let mut first_baselines = Vec::new();
                let mut font_size = 0.0;
                for operation in cover.operations {
                    if operation.operator == "Tf" {
                        font_size = operation.operands[1].as_float().unwrap();
                    } else if operation.operator == "Tm"
                        && operation.operands[4].as_float().unwrap() == MARGIN
                    {
                        first_baselines.push(operation.operands[5].as_float().unwrap());
                        if font_size == 13.0 {
                            break;
                        }
                    }
                }
                let [first, second, subtitle] = first_baselines[..] else {
                    panic!("expected two title lines and a subtitle, got {first_baselines:?}");
                };
                assert!(second - first >= 35.0, "title baselines: {first}, {second}");
                assert!(
                    subtitle - second >= 24.0,
                    "second title line: {second}, subtitle: {subtitle}"
                );
            }
        }
    }

    #[test]
    fn task_list_fits_wrapped_titles_and_assignees_before_breaking_pages() {
        let snapshot = snapshot_for_pdf_layout("Synthetic QA");
        let tasks = (0..56)
            .map(|index| {
                let mut title = format!("QA-{index:03}");
                if index % 3 == 1 {
                    title.push_str(
                        " Vérifier le café | Revisión | Kazi | اختبار المهمة | कार्य की जाँच",
                    );
                }
                TaskSummary {
                    id: index.to_string(),
                    project_id: snapshot.project_id.clone(),
                    parent_id: None,
                    title,
                    description: None,
                    status: "todo".into(),
                    priority: "medium".into(),
                    position: index,
                    assignee_id: (index % 3 == 2).then(|| "assignee".into()),
                    start_date: None,
                    due_date: None,
                    estimated_minutes: None,
                    created_at: 0,
                    updated_at: 0,
                }
            })
            .collect::<Vec<_>>();
        let mut document = PdfDocument::new(false).unwrap();
        render_task_list_pages(
            &mut document,
            &ProjectPdfRenderData {
                snapshot: &snapshot,
                locale: Default::default(),
                report_lines: &[],
                tasks: &tasks,
                dependencies: &[],
                milestones: &[],
                team_members: &[TeamMemberSummary {
                    id: "assignee".into(),
                    name: "Révision du café | مسؤول المهمة | कार्य निरीक्षक".into(),
                    email: None,
                    role: "member".into(),
                    avatar_color: None,
                    created_at: 0,
                }],
            },
        );

        let pdf = lopdf::Document::load_mem(&document.into_bytes().unwrap()).unwrap();
        let pages = pdf.get_pages();
        let mut index = 0;
        for (page, id) in &pages {
            let text = pdf.extract_text(&[*page]).unwrap();
            assert!(text.contains(if *page == 1 {
                "Task list"
            } else {
                "Task list (continued)"
            }));
            assert!(text.contains("Assignee"));
            let content = pdf.get_and_decode_page_content(*id).unwrap();
            let row_bounds = content.operations.windows(4).filter_map(|ops| {
                if ops[0].operator != "m" || ops[1..].iter().any(|op| op.operator != "l") {
                    return None;
                }
                let x = |i: usize| ops[i].operands[0].as_float().unwrap();
                let y = |i: usize| ops[i].operands[1].as_float().unwrap();
                (x(0) == MARGIN && x(1) == PORTRAIT_WIDTH - MARGIN).then(|| (y(0), y(2)))
            });
            let mut last_bottom = 116.0;
            let mut last_title_offset = 0;
            for (top, bottom) in row_bounds {
                assert!((top - last_bottom).abs() < 0.01);
                assert!(bottom <= PORTRAIT_HEIGHT - MARGIN);
                if index % 3 == 0 {
                    assert!((bottom - top - 24.0).abs() < 0.01);
                } else {
                    assert!(bottom - top >= 31.0, "row {index} does not fit two lines");
                }
                let title = format!("QA-{index:03}");
                let mut matches = text.match_indices(&title);
                let (offset, _) = matches.next().expect("row text was rendered");
                assert!(matches.next().is_none());
                assert!(offset > last_title_offset, "row {index} is out of order");
                last_title_offset = offset;
                last_bottom = bottom;
                index += 1;
            }
        }
        assert_eq!(index, tasks.len());
        assert!(pages.len() >= 3);
    }

    #[test]
    fn project_pdf_paginates_uneven_board_columns() {
        let temp = tempfile::tempdir().unwrap();
        let db = WorkspaceDatabase::create(&temp.path().join("workspace.db"), false, None).unwrap();
        let project = db
            .create_project(
                ProjectCreateRequest {
                    name: "Pagination test".into(),
                    description: None,
                    template_id: None,
                    budget_amount: None,
                    budget_currency: None,
                },
                "test",
            )
            .unwrap();

        for (status, count) in [("backlog", 17), ("todo", 8), ("done", 1)] {
            for index in 0..count {
                db.create_task(
                    TaskCreateRequest {
                        project_id: project.id.clone(),
                        parent_id: None,
                        title: format!("{status}-{index:02}"),
                        description: None,
                        status: Some(status.into()),
                        priority: None,
                        start_date: None,
                        due_date: None,
                        estimated_minutes: None,
                        assignee_id: None,
                    },
                    "test",
                )
                .unwrap();
            }
        }
        let path = temp.path().join("project.pdf");
        db.export_project_pdf(ExportProjectPdfRequest {
            project_id: project.id,
            output_path: path.display().to_string(),
        })
        .unwrap();
        let pdf = lopdf::Document::load(path).unwrap();
        let boards: Vec<_> = pdf
            .get_pages()
            .into_keys()
            .map(|page| pdf.extract_text(&[page]).unwrap())
            .filter(|text| text.contains("Board view"))
            .collect();
        assert_eq!(boards.len(), 3);
        for (status, count) in [("backlog", 17), ("todo", 8), ("done", 1)] {
            for index in 0..count {
                let title = format!("{status}-{index:02}");
                for (page, board) in boards.iter().enumerate() {
                    assert_eq!(
                        board.contains(&title),
                        page == index / 8,
                        "{title} on board page {page}"
                    );
                }
            }
        }
    }

    #[test]
    fn wrapped_multilingual_report_rows_continue_onto_the_next_page() {
        let temp = tempfile::tempdir().unwrap();
        let db = WorkspaceDatabase::create(&temp.path().join("workspace.db"), false, None).unwrap();
        let project = db
            .create_project(
                ProjectCreateRequest {
                    name: "Åtgärdsplan".into(),
                    description: None,
                    template_id: None,
                    budget_amount: None,
                    budget_currency: None,
                },
                "test",
            )
            .unwrap();
        let snapshot = db.project_report_snapshot(&project.id).unwrap();
        let bytes = render_project_pdf(
            ProjectPdfMode::ReportOnly,
            ProjectPdfRenderData {
                snapshot: &snapshot,
                locale: Default::default(),
                report_lines: &[format!("{} Résumé final", "É".repeat(5400))],
                tasks: &[],
                dependencies: &[],
                milestones: &[],
                team_members: &[],
            },
        )
        .unwrap();

        let pdf = lopdf::Document::load_mem(&bytes).unwrap();
        let pages = pdf.get_pages().into_keys().collect::<Vec<_>>();
        assert!(pages.len() >= 3);
        let text = pdf.extract_text(&pages[1..]).unwrap();
        assert_eq!(text.matches('É').count(), 5400);
        assert!(text.contains("Résumé final"));
    }

    #[test]
    fn project_pdf_embeds_fonts_for_multilingual_content() {
        let temp = tempfile::tempdir().unwrap();
        let db = WorkspaceDatabase::create(&temp.path().join("workspace.db"), false, None).unwrap();
        let project = db
            .create_project(
                ProjectCreateRequest {
                    name: "Åtgärdsplan (123) خطة الإطلاق – हिन्दी परीक्षण".into(),
                    description: None,
                    template_id: None,
                    budget_amount: None,
                    budget_currency: None,
                },
                "test",
            )
            .unwrap();
        let due_date = super::ReportLocale::English.date(
            super::today_utc_date()
                .checked_add_days(super::Days::new(2))
                .unwrap(),
        );
        for (i, title) in [
            "Échéance à Noël",
            "Revisión del año",
            "Mpango wa mradi — ng’ambo",
            "خُطَّة الإطلاق (123)",
            "हिन्दी परीक्षण — क्षितिज १२३",
        ]
        .into_iter()
        .enumerate()
        {
            db.create_task(
                TaskCreateRequest {
                    project_id: project.id.clone(),
                    parent_id: None,
                    title: title.into(),
                    description: None,
                    status: Some(super::TASK_STATUS_ORDER[i].into()),
                    priority: None,
                    start_date: None,
                    due_date: Some(due_date.clone()),
                    estimated_minutes: Some(60),
                    assignee_id: None,
                },
                "test",
            )
            .unwrap();
        }
        db.create_milestone(
            MilestoneCreateRequest {
                project_id: project.id.clone(),
                title: "Översyn (हिन्दी)".into(),
                due_date: Some(due_date),
                status: Some("pending".into()),
            },
            "test",
        )
        .unwrap();

        for mode in [ProjectPdfMode::ProjectPack, ProjectPdfMode::ReportOnly] {
            let path = temp.path().join(if mode == ProjectPdfMode::ProjectPack {
                "multilingual-pack.pdf"
            } else {
                "multilingual-report.pdf"
            });
            let request = ExportProjectPdfRequest {
                project_id: project.id.clone(),
                output_path: path.display().to_string(),
            };
            if mode == ProjectPdfMode::ProjectPack {
                db.export_project_pdf(request).unwrap();
            } else {
                db.export_project_report_pdf(request).unwrap();
            }
            let pdf = lopdf::Document::load(path).unwrap();
            let pages = pdf.get_pages();
            let mut font_names = BTreeSet::new();
            for page_id in pages.values() {
                for font in pdf.get_page_fonts(*page_id).unwrap().values() {
                    assert!(font.has(b"ToUnicode"));
                    let descendants = font.get(b"DescendantFonts").unwrap().as_array().unwrap();
                    let descendant = pdf
                        .get_dictionary(descendants[0].as_reference().unwrap())
                        .unwrap();
                    let descriptor = descendant
                        .get(b"FontDescriptor")
                        .unwrap()
                        .as_reference()
                        .unwrap();
                    assert!(pdf.get_dictionary(descriptor).unwrap().has(b"FontFile2"));
                    let name = font.get(b"BaseFont").unwrap().as_name().unwrap();
                    font_names.insert(std::str::from_utf8(name).unwrap().to_owned());
                }
            }
            for family in ["NotoSans", "NotoSansArabic", "NotoSansDevanagari"] {
                for weight in ["Regular", "Bold"] {
                    let suffix = format!("+{family}-{weight}");
                    assert!(
                        font_names.iter().any(|name| name.ends_with(&suffix)),
                        "{font_names:?} missing {suffix}"
                    );
                }
            }
            let text = pdf
                .extract_text(&pages.into_keys().collect::<Vec<_>>())
                .unwrap();
            for phrase in [
                "Åtgärdsplan",
                "Échéance à Noël",
                "Revisión del año",
                "Mpango wa mradi",
            ] {
                assert!(text.contains(phrase), "missing {phrase:?} in {text:?}");
            }
        }
    }
}
