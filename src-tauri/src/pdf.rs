use std::collections::HashMap;

use chrono::{Days, NaiveDate, Utc};

use crate::models::{
    MilestoneSummary, ProjectReportSnapshot, TaskDependencySummary, TaskSummary, TeamMemberSummary,
};

const PORTRAIT_WIDTH: f32 = 612.0;
const PORTRAIT_HEIGHT: f32 = 842.0;
const LANDSCAPE_WIDTH: f32 = 842.0;
const LANDSCAPE_HEIGHT: f32 = 595.0;
const MARGIN: f32 = 32.0;

const TASK_STATUS_ORDER: &[&str] = &["backlog", "todo", "in_progress", "review", "done"];

#[derive(Clone, Copy, PartialEq, Eq)]
pub(crate) enum ProjectPdfMode {
    ProjectPack,
    ReportOnly,
}

pub(crate) struct ProjectPdfRenderData<'a> {
    pub snapshot: &'a ProjectReportSnapshot,
    pub report_lines: &'a [String],
    pub tasks: &'a [TaskSummary],
    pub dependencies: &'a [TaskDependencySummary],
    pub milestones: &'a [MilestoneSummary],
    pub team_members: &'a [TeamMemberSummary],
}

#[derive(Clone, Copy)]
struct PdfColor(f32, f32, f32);

#[derive(Clone, Copy)]
enum PdfFont {
    Regular,
    Bold,
}

#[derive(Clone, Copy)]
struct PageSize {
    width: f32,
    height: f32,
}

struct PdfPage {
    size: PageSize,
    commands: String,
}

struct PdfDocument {
    pages: Vec<PdfPage>,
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

impl PdfDocument {
    fn new() -> Self {
        Self { pages: Vec::new() }
    }

    fn add_page(&mut self, width: f32, height: f32) -> usize {
        self.pages.push(PdfPage {
            size: PageSize { width, height },
            commands: String::new(),
        });
        self.pages.len() - 1
    }

    fn page_mut(&mut self, index: usize) -> &mut PdfPage {
        &mut self.pages[index]
    }

    fn into_bytes(self) -> Vec<u8> {
        let mut objects = Vec::new();
        let mut page_object_ids = Vec::new();

        objects.push("1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj".to_string());
        objects.push(String::new());
        objects
            .push("3 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj".into());
        objects.push(
            "4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >> endobj".into(),
        );

        let mut next_object_id = 5usize;
        for page in self.pages {
            let page_object_id = next_object_id;
            let content_object_id = next_object_id + 1;
            next_object_id += 2;

            page_object_ids.push(page_object_id);
            objects.push(format!(
                "{page_object_id} 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 {} {}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents {content_object_id} 0 R >> endobj",
                page.size.width.round(),
                page.size.height.round()
            ));
            objects.push(format!(
                "{content_object_id} 0 obj << /Length {} >> stream\n{}\nendstream endobj",
                page.commands.len(),
                page.commands
            ));
        }

        objects[1] = format!(
            "2 0 obj << /Type /Pages /Kids [{}] /Count {} >> endobj",
            page_object_ids
                .iter()
                .map(|id| format!("{id} 0 R"))
                .collect::<Vec<_>>()
                .join(" "),
            page_object_ids.len()
        );

        let mut pdf = String::from("%PDF-1.4\n");
        let mut offsets = vec![0usize];
        for object in &objects {
            offsets.push(pdf.len());
            pdf.push_str(object);
            pdf.push('\n');
        }
        let xref_offset = pdf.len();
        pdf.push_str(&format!("xref\n0 {}\n", objects.len() + 1));
        pdf.push_str("0000000000 65535 f \n");
        for offset in offsets.iter().skip(1) {
            pdf.push_str(&format!("{offset:010} 00000 n \n"));
        }
        pdf.push_str(&format!(
            "trailer << /Size {} /Root 1 0 R >>\nstartxref\n{}\n%%EOF\n",
            objects.len() + 1,
            xref_offset
        ));
        pdf.into_bytes()
    }
}

impl PdfPage {
    fn draw_rect(
        &mut self,
        x: f32,
        top: f32,
        width: f32,
        height: f32,
        fill: Option<PdfColor>,
        stroke: Option<PdfColor>,
        line_width: f32,
    ) {
        if let Some(color) = fill {
            self.set_fill_color(color);
        }
        if let Some(color) = stroke {
            self.set_stroke_color(color);
            self.commands.push_str(&format!("{line_width:.2} w\n"));
        }
        let y = self.size.height - top - height;
        let operator = match (fill, stroke) {
            (Some(_), Some(_)) => "B",
            (Some(_), None) => "f",
            (None, Some(_)) => "S",
            (None, None) => return,
        };
        self.commands.push_str(&format!(
            "{x:.2} {y:.2} {width:.2} {height:.2} re {operator}\n"
        ));
    }

    fn draw_line(
        &mut self,
        from_x: f32,
        from_top: f32,
        to_x: f32,
        to_top: f32,
        color: PdfColor,
        line_width: f32,
        dash_pattern: Option<&str>,
    ) {
        self.set_stroke_color(color);
        self.commands.push_str(&format!("{line_width:.2} w\n"));
        if let Some(pattern) = dash_pattern {
            self.commands.push_str(pattern);
            self.commands.push('\n');
        } else {
            self.commands.push_str("[] 0 d\n");
        }
        let from_y = self.size.height - from_top;
        let to_y = self.size.height - to_top;
        self.commands.push_str(&format!(
            "{from_x:.2} {from_y:.2} m {to_x:.2} {to_y:.2} l S\n"
        ));
    }

    fn draw_text(
        &mut self,
        x: f32,
        top: f32,
        font: PdfFont,
        size: f32,
        color: PdfColor,
        text: &str,
    ) {
        let font_ref = match font {
            PdfFont::Regular => "F1",
            PdfFont::Bold => "F2",
        };
        let y = self.size.height - top - size;
        self.set_fill_color(color);
        self.commands.push_str(&format!(
            "BT\n/{font_ref} {size:.2} Tf\n1 0 0 1 {x:.2} {y:.2} Tm\n({}) Tj\nET\n",
            escape_pdf_text(text)
        ));
    }

    fn draw_wrapped_text(
        &mut self,
        x: f32,
        top: f32,
        width: f32,
        font: PdfFont,
        size: f32,
        color: PdfColor,
        text: &str,
        max_lines: usize,
    ) -> f32 {
        let max_chars = ((width / (size * 0.52)).floor() as usize).max(8);
        let lines = wrap_text(text, max_chars, max_lines);
        let line_height = size * 1.35;
        for (index, line) in lines.iter().enumerate() {
            self.draw_text(x, top + index as f32 * line_height, font, size, color, line);
        }
        lines.len() as f32 * line_height
    }

    fn set_fill_color(&mut self, color: PdfColor) {
        self.commands.push_str(&format!(
            "{:.3} {:.3} {:.3} rg\n",
            color.0, color.1, color.2
        ));
    }

    fn set_stroke_color(&mut self, color: PdfColor) {
        self.commands.push_str(&format!(
            "{:.3} {:.3} {:.3} RG\n",
            color.0, color.1, color.2
        ));
    }
}

pub(crate) fn render_project_pdf(mode: ProjectPdfMode, data: ProjectPdfRenderData<'_>) -> Vec<u8> {
    let mut document = PdfDocument::new();

    render_cover_page(&mut document, mode, &data);
    render_report_pages(&mut document, mode, &data);
    if mode == ProjectPdfMode::ProjectPack {
        render_task_list_pages(&mut document, &data);
        render_board_pages(&mut document, &data);
        render_timeline_pages(&mut document, &data);
    }

    document.into_bytes()
}

fn render_cover_page(
    document: &mut PdfDocument,
    mode: ProjectPdfMode,
    data: &ProjectPdfRenderData<'_>,
) {
    let page_index = document.add_page(PORTRAIT_WIDTH, PORTRAIT_HEIGHT);
    let page = document.page_mut(page_index);
    let ink = PdfColor(0.09, 0.11, 0.14);
    let accent = PdfColor(0.08, 0.42, 0.56);
    let muted = PdfColor(0.43, 0.48, 0.53);
    let card_fill = PdfColor(0.94, 0.97, 0.98);

    page.draw_rect(0.0, 0.0, PORTRAIT_WIDTH, 112.0, Some(accent), None, 0.0);
    page.draw_text(
        MARGIN,
        28.0,
        PdfFont::Bold,
        24.0,
        PdfColor(1.0, 1.0, 1.0),
        &data.snapshot.project_name,
    );
    page.draw_text(
        MARGIN,
        58.0,
        PdfFont::Regular,
        13.0,
        PdfColor(1.0, 1.0, 1.0),
        if mode == ProjectPdfMode::ProjectPack {
            "Print-ready project PDF pack"
        } else {
            "Project report PDF"
        },
    );
    page.draw_text(
        MARGIN,
        80.0,
        PdfFont::Regular,
        11.0,
        PdfColor(0.89, 0.95, 0.98),
        &format!(
            "Generated {} | Status {}",
            format_report_timestamp(data.snapshot.generated_at),
            status_label(&data.snapshot.project_status)
        ),
    );

    let card_top = 144.0;
    let card_width = (PORTRAIT_WIDTH - MARGIN * 2.0 - 18.0) / 2.0;
    let card_height = 78.0;
    let cards = [
        (
            "Total tasks",
            data.snapshot.dashboard.total_tasks.to_string(),
            "Across the full local project model.",
        ),
        (
            "Completed",
            data.snapshot.dashboard.completed_tasks.to_string(),
            "Done tasks from the current report snapshot.",
        ),
        (
            "In progress",
            data.snapshot.dashboard.in_progress_tasks.to_string(),
            "Active execution work right now.",
        ),
        (
            "Overdue",
            data.snapshot.dashboard.overdue_tasks.to_string(),
            "Tasks with past due dates still open.",
        ),
    ];
    for (index, (title, value, note)) in cards.iter().enumerate() {
        let x = MARGIN + (index % 2) as f32 * (card_width + 18.0);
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
        page.draw_text(x + 16.0, y + 14.0, PdfFont::Regular, 10.0, muted, title);
        page.draw_text(x + 16.0, y + 30.0, PdfFont::Bold, 24.0, ink, value);
        page.draw_wrapped_text(
            x + 16.0,
            y + 56.0,
            card_width - 32.0,
            PdfFont::Regular,
            9.0,
            muted,
            note,
            2,
        );
    }

    let summary_top = 336.0;
    page.draw_text(
        MARGIN,
        summary_top,
        PdfFont::Bold,
        16.0,
        ink,
        "Pack contents",
    );
    let contents = if mode == ProjectPdfMode::ProjectPack {
        vec![
            "Report summary pages from the stable local report snapshot.",
            "Ordered task list pages derived from persisted task state.",
            "Kanban board pages grouped by the live task status model.",
            "Timeline pages using scheduled tasks, milestones, and dependencies.",
        ]
    } else {
        vec![
            "Report summary pages from the stable local report snapshot.",
            "Budget, schedule, utilization, and upcoming work evidence.",
            "Offline Rust rendering with no browser print pipeline.",
        ]
    };
    for (index, line) in contents.iter().enumerate() {
        page.draw_text(
            MARGIN + 12.0,
            summary_top + 28.0 + index as f32 * 18.0,
            PdfFont::Regular,
            11.0,
            ink,
            &format!("- {line}"),
        );
    }

    let budget_card_top = 448.0;
    page.draw_rect(
        MARGIN,
        budget_card_top,
        PORTRAIT_WIDTH - MARGIN * 2.0,
        132.0,
        Some(PdfColor(0.98, 0.99, 1.0)),
        Some(PdfColor(0.84, 0.89, 0.92)),
        0.8,
    );
    page.draw_text(
        MARGIN + 18.0,
        budget_card_top + 16.0,
        PdfFont::Bold,
        14.0,
        ink,
        "Budget and schedule",
    );
    let budget_line = if let (Some(amount), Some(currency)) = (
        data.snapshot.budget_amount,
        data.snapshot.budget_currency.as_deref(),
    ) {
        format!(
            "{amount} {currency} planned | {} funded | {} spent",
            data.snapshot.funded_minor, data.snapshot.actual_minor
        )
    } else {
        format!(
            "{} funded | {} spent",
            data.snapshot.funded_minor, data.snapshot.actual_minor
        )
    };
    page.draw_wrapped_text(
        MARGIN + 18.0,
        budget_card_top + 42.0,
        PORTRAIT_WIDTH - MARGIN * 2.0 - 36.0,
        PdfFont::Regular,
        11.0,
        ink,
        &budget_line,
        2,
    );
    page.draw_wrapped_text(
        MARGIN + 18.0,
        budget_card_top + 70.0,
        PORTRAIT_WIDTH - MARGIN * 2.0 - 36.0,
        PdfFont::Regular,
        10.0,
        muted,
        &format!(
            "{} working days | {} default minutes/day | {} holiday overrides",
            data.snapshot.schedule.working_day_count,
            data.snapshot
                .schedule
                .work_calendar
                .default_daily_capacity_minutes,
            data.snapshot.schedule.window_holiday_dates.len()
        ),
        2,
    );

    page.draw_text(MARGIN, 606.0, PdfFont::Bold, 16.0, ink, "Upcoming");
    let upcoming = data
        .snapshot
        .calendar_events
        .iter()
        .take(5)
        .collect::<Vec<_>>();
    if upcoming.is_empty() {
        page.draw_text(
            MARGIN,
            634.0,
            PdfFont::Regular,
            11.0,
            muted,
            "No dated tasks or milestones in the current snapshot window.",
        );
    } else {
        for (index, event) in upcoming.iter().enumerate() {
            page.draw_wrapped_text(
                MARGIN,
                634.0 + index as f32 * 22.0,
                PORTRAIT_WIDTH - MARGIN * 2.0,
                PdfFont::Regular,
                11.0,
                ink,
                &format!(
                    "{} | {} ({})",
                    event.date,
                    event.title,
                    calendar_event_label(event.source_type.as_str())
                ),
                2,
            );
        }
    }
}

fn render_report_pages(
    document: &mut PdfDocument,
    mode: ProjectPdfMode,
    data: &ProjectPdfRenderData<'_>,
) {
    let lines_per_page = if mode == ProjectPdfMode::ProjectPack {
        28
    } else {
        34
    };
    for (page_index, chunk) in data.report_lines.chunks(lines_per_page).enumerate() {
        let page_id = document.add_page(PORTRAIT_WIDTH, PORTRAIT_HEIGHT);
        let page = document.page_mut(page_id);
        let ink = PdfColor(0.09, 0.11, 0.14);
        let muted = PdfColor(0.43, 0.48, 0.53);
        let border = PdfColor(0.84, 0.89, 0.92);
        page.draw_text(
            MARGIN,
            34.0,
            PdfFont::Bold,
            20.0,
            ink,
            if page_index == 0 {
                "Report summary"
            } else {
                "Report summary (continued)"
            },
        );
        page.draw_text(
            MARGIN,
            62.0,
            PdfFont::Regular,
            10.0,
            muted,
            "Generated from the local report snapshot used for CSV, WhatsApp share, and offline PDF export.",
        );

        let mut top = 94.0;
        for line in chunk {
            let height = page.draw_wrapped_text(
                MARGIN,
                top,
                PORTRAIT_WIDTH - MARGIN * 2.0,
                if line.ends_with(':') {
                    PdfFont::Bold
                } else {
                    PdfFont::Regular
                },
                10.5,
                ink,
                line,
                4,
            );
            top += height + 7.0;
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
    }
}

fn render_task_list_pages(document: &mut PdfDocument, data: &ProjectPdfRenderData<'_>) {
    let mut tasks = data.tasks.iter().collect::<Vec<_>>();
    tasks.sort_by(|left, right| {
        left.position
            .cmp(&right.position)
            .then_with(|| left.created_at.cmp(&right.created_at))
            .then_with(|| left.id.cmp(&right.id))
    });

    let rows_per_page = 28usize;
    let member_lookup = team_member_lookup(data.team_members);
    for (page_index, chunk) in tasks.chunks(rows_per_page).enumerate() {
        let page_id = document.add_page(PORTRAIT_WIDTH, PORTRAIT_HEIGHT);
        let page = document.page_mut(page_id);
        let ink = PdfColor(0.09, 0.11, 0.14);
        let muted = PdfColor(0.43, 0.48, 0.53);
        let header_fill = PdfColor(0.08, 0.42, 0.56);
        let row_border = PdfColor(0.87, 0.9, 0.93);

        page.draw_text(
            MARGIN,
            34.0,
            PdfFont::Bold,
            20.0,
            ink,
            if page_index == 0 {
                "Task list"
            } else {
                "Task list (continued)"
            },
        );
        page.draw_text(
            MARGIN,
            62.0,
            PdfFont::Regular,
            10.0,
            muted,
            "Ordered from the persisted task position model used by list and board views.",
        );

        let column_top = 94.0;
        let columns = [
            ("Task", 182.0),
            ("Status", 72.0),
            ("Assignee", 92.0),
            ("Start", 70.0),
            ("Due", 70.0),
            ("Estimate", 62.0),
        ];
        let mut x = MARGIN;
        for (label, width) in columns {
            page.draw_rect(
                x,
                column_top,
                width,
                22.0,
                Some(header_fill),
                Some(header_fill),
                0.5,
            );
            page.draw_text(
                x + 8.0,
                column_top + 4.0,
                PdfFont::Bold,
                10.0,
                PdfColor(1.0, 1.0, 1.0),
                label,
            );
            x += width;
        }

        let mut row_top = column_top + 22.0;
        for task in chunk {
            page.draw_rect(
                MARGIN,
                row_top,
                PORTRAIT_WIDTH - MARGIN * 2.0,
                24.0,
                None,
                Some(row_border),
                0.4,
            );
            let values = [
                task.title.clone(),
                status_label(&task.status),
                assignee_name(task.assignee_id.as_deref(), &member_lookup),
                task.start_date.clone().unwrap_or_else(|| "-".into()),
                task.due_date.clone().unwrap_or_else(|| "-".into()),
                task.estimated_minutes
                    .map(format_compact_minutes)
                    .unwrap_or_else(|| "-".into()),
            ];
            let widths = [182.0, 72.0, 92.0, 70.0, 70.0, 62.0];
            let mut cell_x = MARGIN;
            for (index, value) in values.iter().enumerate() {
                let color = if index == 0 { ink } else { muted };
                page.draw_wrapped_text(
                    cell_x + 8.0,
                    row_top + 4.0,
                    widths[index] - 16.0,
                    PdfFont::Regular,
                    9.5,
                    color,
                    value,
                    2,
                );
                cell_x += widths[index];
            }
            row_top += 24.0;
        }
    }
}

fn render_board_pages(document: &mut PdfDocument, data: &ProjectPdfRenderData<'_>) {
    let columns = build_board_columns(data.tasks);
    if columns.is_empty() {
        return;
    }

    let cards_per_page = 8usize;
    let max_pages = columns
        .iter()
        .map(|column| column.tasks.len().div_ceil(cards_per_page))
        .max()
        .unwrap_or(1)
        .max(1);

    for page_index in 0..max_pages {
        let page_id = document.add_page(LANDSCAPE_WIDTH, LANDSCAPE_HEIGHT);
        let page = document.page_mut(page_id);
        let ink = PdfColor(0.09, 0.11, 0.14);
        let muted = PdfColor(0.43, 0.48, 0.53);
        let border = PdfColor(0.82, 0.86, 0.9);
        let lane_fill = PdfColor(0.97, 0.98, 0.99);

        page.draw_text(
            MARGIN,
            28.0,
            PdfFont::Bold,
            20.0,
            ink,
            if page_index == 0 {
                "Board view"
            } else {
                "Board view (continued)"
            },
        );
        page.draw_text(
            MARGIN,
            54.0,
            PdfFont::Regular,
            10.0,
            muted,
            "Grouped from the same persisted status and position model used by the interactive Kanban board.",
        );

        let gap = 12.0;
        let lane_width = (LANDSCAPE_WIDTH - MARGIN * 2.0 - gap * (columns.len() as f32 - 1.0))
            / columns.len() as f32;
        let lane_top = 82.0;
        let card_height = 48.0;

        for (column_index, column) in columns.iter().enumerate() {
            let lane_x = MARGIN + column_index as f32 * (lane_width + gap);
            page.draw_rect(
                lane_x,
                lane_top,
                lane_width,
                LANDSCAPE_HEIGHT - lane_top - MARGIN,
                Some(lane_fill),
                Some(border),
                0.6,
            );
            page.draw_text(
                lane_x + 12.0,
                lane_top + 12.0,
                PdfFont::Bold,
                12.0,
                ink,
                &format!("{} ({})", status_label(column.status), column.tasks.len()),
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
                page.draw_wrapped_text(
                    lane_x + 18.0,
                    card_top + 8.0,
                    lane_width - 36.0,
                    PdfFont::Bold,
                    10.0,
                    ink,
                    &task.title,
                    2,
                );
                page.draw_wrapped_text(
                    lane_x + 18.0,
                    card_top + 28.0,
                    lane_width - 36.0,
                    PdfFont::Regular,
                    8.8,
                    muted,
                    &board_card_meta(task),
                    2,
                );
                card_top += card_height + 10.0;
            }
        }
    }
}

fn render_timeline_pages(document: &mut PdfDocument, data: &ProjectPdfRenderData<'_>) {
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
        let page_id = document.add_page(LANDSCAPE_WIDTH, LANDSCAPE_HEIGHT);
        let page = document.page_mut(page_id);
        page.draw_text(
            MARGIN,
            34.0,
            PdfFont::Bold,
            20.0,
            PdfColor(0.09, 0.11, 0.14),
            "Timeline",
        );
        page.draw_text(
            MARGIN,
            70.0,
            PdfFont::Regular,
            11.0,
            PdfColor(0.43, 0.48, 0.53),
            "No scheduled tasks or milestones are available for timeline rendering yet.",
        );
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
    let span_days = (latest - earliest).num_days().max(1) as f32;
    let unscheduled_count = data.tasks.len().saturating_sub(scheduled.len());
    let milestone_rows_per_page = 8usize;
    let milestone_row_height = 16.0;
    let row_height = 26.0;
    let mut page_index = 0usize;
    let mut scheduled_cursor = 0usize;
    let mut milestone_cursor = 0usize;
    let mut rendered_page = false;

    while scheduled_cursor < scheduled.len()
        || milestone_cursor < milestones.len()
        || !rendered_page
    {
        rendered_page = true;
        let page_id = document.add_page(LANDSCAPE_WIDTH, LANDSCAPE_HEIGHT);
        let page = document.page_mut(page_id);
        let ink = PdfColor(0.09, 0.11, 0.14);
        let muted = PdfColor(0.43, 0.48, 0.53);
        let grid = PdfColor(0.89, 0.91, 0.94);
        let axis = PdfColor(0.7, 0.74, 0.79);
        let label_width = 196.0;
        let timeline_left = MARGIN + label_width + 12.0;
        let timeline_width = LANDSCAPE_WIDTH - timeline_left - MARGIN;
        let header_top = 30.0;
        let milestone_band_top = 78.0;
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

        page.draw_text(
            MARGIN,
            header_top,
            PdfFont::Bold,
            20.0,
            ink,
            if page_index == 0 {
                "Timeline"
            } else {
                "Timeline (continued)"
            },
        );
        page.draw_text(
            MARGIN,
            header_top + 28.0,
            PdfFont::Regular,
            10.0,
            muted,
            &format!(
                "{} scheduled tasks | {} unscheduled | {} milestones",
                scheduled.len(),
                unscheduled_count,
                milestones.len()
            ),
        );

        for tick in 0..=6 {
            let ratio = tick as f32 / 6.0;
            let tick_x = timeline_left + timeline_width * ratio;
            page.draw_line(
                tick_x,
                milestone_band_top,
                tick_x,
                LANDSCAPE_HEIGHT - MARGIN,
                grid,
                0.4,
                None,
            );
            let tick_date = earliest
                .checked_add_days(Days::new((span_days * ratio).round() as u64))
                .unwrap_or(earliest);
            page.draw_text(
                tick_x - 18.0,
                header_top + 26.0,
                PdfFont::Regular,
                8.8,
                muted,
                &format_iso_date(tick_date),
            );
        }
        page.draw_line(
            timeline_left,
            milestone_band_top + milestone_band_height,
            timeline_left + timeline_width,
            milestone_band_top + milestone_band_height,
            axis,
            0.6,
            None,
        );

        for (index, (milestone, date)) in milestone_chunk.iter().enumerate() {
            let x = timeline_left + timeline_width * day_ratio(earliest, latest, *date);
            let row_y = milestone_band_top + 12.0 + index as f32 * milestone_row_height;
            draw_milestone(page, x, row_y, PdfColor(0.08, 0.42, 0.56));
            page.draw_wrapped_text(
                x + 8.0,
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
                let start_x =
                    timeline_left + timeline_width * day_ratio(earliest, latest, entry.start);
                let end_x = timeline_left + timeline_width * day_ratio(earliest, latest, entry.end);
                (
                    entry.task.id.as_str(),
                    (start_x, end_x.max(start_x + 8.0), y),
                )
            })
            .collect::<HashMap<_, _>>();

        for (index, entry) in chunk.iter().enumerate() {
            let top = row_top + index as f32 * row_height;
            page.draw_text(
                MARGIN,
                top + 2.0,
                PdfFont::Regular,
                9.4,
                ink,
                &entry.task.title,
            );
            page.draw_text(
                MARGIN,
                top + 14.0,
                PdfFont::Regular,
                8.4,
                muted,
                &format!(
                    "{} | {}",
                    status_label(&entry.task.status),
                    date_span_label(entry.task)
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
            let Some((to_start, to_end, to_y)) = row_lookup.get(dependency.successor_id.as_str())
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

fn assignee_name(assignee_id: Option<&str>, member_lookup: &HashMap<&str, &str>) -> String {
    assignee_id
        .and_then(|id| member_lookup.get(id).copied())
        .unwrap_or("Unassigned")
        .to_string()
}

fn board_card_meta(task: &TaskSummary) -> String {
    let mut parts = vec![status_label(&task.status)];
    if let Some(start_date) = task.start_date.as_deref() {
        parts.push(start_date.into());
    }
    if let Some(due_date) = task.due_date.as_deref() {
        if task.start_date.as_deref() != Some(due_date) {
            parts.push(due_date.into());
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

fn dependency_dash_pattern(dependency_type: &str) -> Option<&'static str> {
    match dependency_type {
        "start_to_start" => Some("[6 4] 0 d"),
        "finish_to_finish" => Some("[2 3] 0 d"),
        "start_to_finish" => Some("[8 3 2 3] 0 d"),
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
    page: &mut PdfPage,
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

fn draw_milestone(page: &mut PdfPage, center_x: f32, center_top: f32, color: PdfColor) {
    let size = 5.0;
    page.set_fill_color(color);
    let top_y = page.size.height - center_top;
    let left_x = center_x - size;
    let right_x = center_x + size;
    let top = top_y + size;
    let bottom = top_y - size;
    page.commands.push_str(&format!(
        "{center_x:.2} {top:.2} m {right_x:.2} {top_y:.2} l {center_x:.2} {bottom:.2} l {left_x:.2} {top_y:.2} l h f\n"
    ));
}

fn wrap_text(text: &str, max_chars: usize, max_lines: usize) -> Vec<String> {
    let normalized = normalize_pdf_text(text);
    let mut lines = Vec::new();
    for raw_line in normalized.split('\n') {
        let mut current = String::new();
        for word in raw_line.split_whitespace() {
            if current.is_empty() {
                current.push_str(word);
                continue;
            }
            if current.len() + 1 + word.len() <= max_chars {
                current.push(' ');
                current.push_str(word);
            } else {
                lines.push(current);
                current = word.to_string();
                if lines.len() == max_lines {
                    break;
                }
            }
        }
        if lines.len() == max_lines {
            break;
        }
        if !current.is_empty() {
            lines.push(current);
        }
        if lines.len() == max_lines {
            break;
        }
    }
    if lines.is_empty() {
        lines.push(String::new());
    }
    if lines.len() > max_lines {
        lines.truncate(max_lines);
    }
    if let Some(last_line) = lines.last_mut() {
        if last_line.len() > max_chars {
            last_line.truncate(max_chars.saturating_sub(3));
            last_line.push_str("...");
        }
    }
    lines
}

fn escape_pdf_text(value: &str) -> String {
    normalize_pdf_text(value)
        .replace('\\', "\\\\")
        .replace('(', "\\(")
        .replace(')', "\\)")
}

fn normalize_pdf_text(value: &str) -> String {
    let mut normalized = String::with_capacity(value.len());
    for character in value.chars() {
        match character {
            '\n' => normalized.push('\n'),
            '\r' => {}
            '\t' | '\u{00a0}' | '\u{202f}' => normalized.push(' '),
            '\u{2018}' | '\u{2019}' | '\u{201a}' | '\u{201b}' => normalized.push('\''),
            '\u{201c}' | '\u{201d}' | '\u{201e}' => normalized.push('"'),
            '\u{2013}' | '\u{2014}' | '\u{2212}' => normalized.push('-'),
            '\u{2022}' => normalized.push('*'),
            '\u{2026}' => normalized.push_str("..."),
            _ if character.is_ascii() => normalized.push(character),
            _ if character.is_whitespace() => normalized.push(' '),
            _ => normalized.push('?'),
        }
    }
    normalized
}

fn parse_iso_date(value: &str) -> Option<NaiveDate> {
    NaiveDate::parse_from_str(value, "%Y-%m-%d").ok()
}

fn today_utc_date() -> NaiveDate {
    Utc::now().date_naive()
}

fn format_report_timestamp(timestamp: i64) -> String {
    chrono::DateTime::<Utc>::from_timestamp_millis(timestamp)
        .map(|value| value.format("%Y-%m-%d %H:%M UTC").to_string())
        .unwrap_or_else(|| timestamp.to_string())
}

fn format_iso_date(date: NaiveDate) -> String {
    date.format("%Y-%m-%d").to_string()
}

fn status_label(status: &str) -> String {
    match status {
        "todo" => "To do".into(),
        "in_progress" => "In progress".into(),
        "done" => "Done".into(),
        _ => status
            .split('_')
            .map(|segment| {
                let mut chars = segment.chars();
                match chars.next() {
                    Some(first) => {
                        format!("{}{}", first.to_uppercase(), chars.collect::<String>())
                    }
                    None => String::new(),
                }
            })
            .collect::<Vec<_>>()
            .join(" "),
    }
}

fn format_compact_minutes(total_minutes: i64) -> String {
    let total_minutes = total_minutes.max(0);
    let hours = total_minutes / 60;
    let minutes = total_minutes % 60;
    if hours > 0 {
        format!("{hours}h {minutes}m")
    } else {
        format!("{minutes}m")
    }
}

fn date_span_label(task: &TaskSummary) -> String {
    match (task.start_date.as_deref(), task.due_date.as_deref()) {
        (Some(start), Some(end)) if start != end => format!("{start} to {end}"),
        (Some(start), Some(_)) => start.into(),
        (Some(start), None) => format!("Starts {start}"),
        (None, Some(end)) => format!("Due {end}"),
        (None, None) => "No dates".into(),
    }
}

fn calendar_event_label(source_type: &str) -> &'static str {
    match source_type {
        "task_start" => "Task start",
        "task_due" => "Task due",
        "milestone" => "Milestone",
        _ => "Calendar event",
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
    use crate::{
        db::WorkspaceDatabase,
        models::{ExportProjectPdfRequest, ProjectCreateRequest, TaskCreateRequest},
    };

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
        let pdf = std::fs::read_to_string(path).unwrap();
        let boards: Vec<_> = pdf
            .split("stream\n")
            .filter(|stream| {
                stream.contains("(Board view")
                    && stream.contains("Grouped from the same persisted status")
            })
            .collect();
        assert_eq!(boards.len(), 3);
        for (status, count) in [("backlog", 17), ("todo", 8), ("done", 1)] {
            for index in 0..count {
                let title = format!("({status}-{index:02}) Tj");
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
}
