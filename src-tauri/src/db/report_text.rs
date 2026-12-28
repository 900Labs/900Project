use super::*;

const UPCOMING_DAYS: u64 = 14;
const UPCOMING: [&str; 6] = [
    "Upcoming:",
    "À venir :",
    "Próximamente:",
    "القادم:",
    "Matukio yajayo:",
    "आगामी:",
];

pub(super) fn format_project_whatsapp_share(
    locale: ReportLocale,
    today: NaiveDate,
    project: &ProjectRecord,
    dashboard: &ProjectDashboard,
    budget: &ProjectBudgetSnapshot,
    calendar_events: &[CalendarEventSummary],
    utilization: &[UtilizationSummary],
) -> String {
    let money = |amount| locale.user(&locale.money(amount, budget.budget_currency.as_deref()));
    let tracked_minutes: i64 = utilization
        .iter()
        .map(|summary| summary.tracked_minutes)
        .sum();
    let mut lines = vec![
        locale.phrase(
            [
                "900Project update: {project}",
                "Point sur le projet {project} dans 900Project",
                "Actualización de 900Project: {project}",
                "تحديث المشروع في 900Project: {project}",
                "Taarifa ya mradi katika 900Project: {project}",
                "900Project में प्रोजेक्ट की जानकारी: {project}",
            ],
            &[("project", locale.user(&project.name))],
        ),
        status_line(locale, &project.status),
        locale.phrase(
            [
                "Progress: {completed}/{total} tasks done, {in_progress} in progress, {overdue} overdue",
                "Tâches terminées : {completed}/{total} · En cours : {in_progress} · En retard : {overdue}",
                "Tareas completadas: {completed}/{total} · En progreso: {in_progress} · Vencidas: {overdue}",
                "تقدّم المهام: المكتمل {completed} من {total}، قيد التنفيذ {in_progress}، والمتأخر {overdue}",
                "Maendeleo ya kazi: zilizokamilika {completed} kati ya {total}, zinazoendelea {in_progress}, zilizochelewa {overdue}",
                "प्रगति: {total} में से {completed} कार्य पूरे, {in_progress} प्रगति में, {overdue} की समय सीमा पार",
            ],
            &[
                ("completed", number(locale, dashboard.completed_tasks)),
                ("total", number(locale, dashboard.total_tasks)),
                ("in_progress", number(locale, dashboard.in_progress_tasks)),
                ("overdue", number(locale, dashboard.overdue_tasks)),
            ],
        ),
        locale.phrase(
            [
                "Tracked time (last 28d): {duration}",
                "Temps enregistré (28 derniers jours) : {duration}",
                "Tiempo registrado (últimos 28 días): {duration}",
                "الوقت المسجّل (آخر ٢٨ يومًا): {duration}",
                "Muda uliorekodiwa (siku 28 zilizopita): {duration}",
                "दर्ज समय (पिछले 28 दिन): {duration}",
            ],
            &[("duration", locale.compact_minutes(tracked_minutes))],
        ),
    ];

    if let Some(line) = budget_line(
        locale,
        budget.budget_amount,
        budget.allocation_total_minor,
        budget.actual_total_minor,
        &money,
    ) {
        lines.push(line);
        if budget.budget_amount.is_some() {
            lines.push(locale.phrase(
                [
                    "Variance: {budget} budget, {funding} funding",
                    "Écarts : budget {budget}, financement {funding}",
                    "Desviaciones: presupuesto {budget}, financiación {funding}",
                    "الفروق: الميزانية {budget}، والتمويل {funding}",
                    "Tofauti: bajeti {budget}, ufadhili {funding}",
                    "अंतर: बजट {budget}, फ़ंडिंग {funding}",
                ],
                &[
                    (
                        "budget",
                        money(budget.budget_variance_minor.unwrap_or_default()),
                    ),
                    ("funding", money(budget.funding_variance_minor)),
                ],
            ));
        }
    }

    if budget.actual_total_minor != 0 {
        lines.push(actual_mix_line(locale, budget, &money));
    }

    if let Some(most_time_tracked) = utilization.first() {
        lines.push(locale.phrase(
            [
                "Most time tracked: {member} (utilization: {percent})",
                "Temps enregistré le plus élevé : {member} (taux d’utilisation : {percent})",
                "Mayor tiempo registrado: {member} (utilización: {percent})",
                "أطول وقت مسجّل: {member} (نسبة الاستفادة من الوقت: {percent})",
                "Muda mwingi zaidi uliorekodiwa: {member} (kiwango cha matumizi ya muda: {percent})",
                "सबसे ज़्यादा दर्ज समय: {member} (समय के उपयोग की दर: {percent})",
            ],
            &[
                ("member", utilization_member(locale, most_time_tracked)),
                (
                    "percent",
                    numeric_text(locale, locale.percent(most_time_tracked.utilization_ratio)),
                ),
            ],
        ));
    }

    lines.extend(upcoming_share_lines(locale, calendar_events, today));
    lines.join("\n")
}

fn upcoming_share_lines(
    locale: ReportLocale,
    calendar_events: &[CalendarEventSummary],
    today: NaiveDate,
) -> Vec<String> {
    let horizon = today
        .checked_add_days(Days::new(UPCOMING_DAYS))
        .unwrap_or(today);
    let mut rows = calendar_events
        .iter()
        .filter(|event| event.status != "done")
        .filter_map(|event| {
            parse_iso_date(&event.date)
                .ok()
                .filter(|date| *date >= today && *date <= horizon)
                .map(|date| (date, event))
        })
        .take(5)
        .peekable();

    if rows.peek().is_none() {
        return vec![locale.phrase(
            [
                "Upcoming: no unfinished tasks or milestones have dates in the next {days} days.",
                "À venir : aucune tâche ni aucun jalon en attente dans les {days} prochains jours.",
                "Próximamente: no hay tareas ni hitos pendientes con fecha en los próximos {days} días.",
                "القادم: لا توجد مهام أو معالم غير مكتملة لها مواعيد خلال الأيام الـ{days} القادمة.",
                "Matukio yajayo: hakuna kazi au hatua muhimu ambazo hazijakamilika zenye tarehe katika siku {days} zijazo.",
                "आगामी: अगले {days} दिनों में किसी भी अधूरे कार्य या लंबित मुख्य पड़ाव की तारीख नहीं है।",
            ],
            // The Arabic digits in الـ١٤ stay attached to their prefix.
            &[("days", locale.number(UPCOMING_DAYS))],
        )];
    }

    let mut lines = vec![locale.text(UPCOMING).into()];
    lines.extend(rows.map(|(date, event)| {
        locale.phrase(
            [
                "- {date}: {title} ({event})",
                "- {date} : {title} ({event})",
                "- {date}: {title} ({event})",
                "- {date}: {title} ({event})",
                "- {date}: {title} ({event})",
                "- {date}: {title} ({event})",
            ],
            &[
                ("date", numeric_text(locale, locale.date(date))),
                ("title", locale.user(&event.title)),
                ("event", locale.event(&event.source_type).into()),
            ],
        )
    }));
    lines
}

pub(super) fn render_project_report_lines(
    snapshot: &ProjectReportSnapshot,
    locale: ReportLocale,
) -> Vec<String> {
    let money = |amount| locale.user(&locale.money(amount, snapshot.budget_currency.as_deref()));
    let mut lines = vec![
        locale.phrase(
            [
                "900Project Report: {project}",
                "Rapport 900Project : {project}",
                "Informe de 900Project: {project}",
                "تقرير 900Project: {project}",
                "Ripoti ya 900Project: {project}",
                "900Project रिपोर्ट: {project}",
            ],
            &[("project", locale.user(&snapshot.project_name))],
        ),
        locale.phrase(
            [
                "Generated at: {timestamp}",
                "Généré le : {timestamp}",
                "Generado el: {timestamp}",
                "وقت إنشاء التقرير: {timestamp}",
                "Ripoti imetolewa: {timestamp}",
                "रिपोर्ट बनाने का समय: {timestamp}",
            ],
            &[("timestamp", numeric_text(locale, locale.timestamp(snapshot.generated_at)))],
        ),
        status_line(locale, &snapshot.project_status),
        locale.phrase(
            [
                "Tasks: total {total}, completed {completed}, in progress {in_progress}, overdue {overdue}",
                "Tâches : total {total}, terminées {completed}, en cours {in_progress}, en retard {overdue}",
                "Tareas: total {total}, completadas {completed}, en progreso {in_progress}, vencidas {overdue}",
                "المهام: الإجمالي {total}، المكتمل {completed}، قيد التنفيذ {in_progress}، والمتأخر {overdue}",
                "Kazi: jumla {total}, zilizokamilika {completed}, zinazoendelea {in_progress}, zilizochelewa {overdue}",
                "कार्य: कुल {total}, पूरे {completed}, प्रगति में {in_progress}, समय सीमा पार {overdue}",
            ],
            &[
                ("total", number(locale, snapshot.dashboard.total_tasks)),
                ("completed", number(locale, snapshot.dashboard.completed_tasks)),
                ("in_progress", number(locale, snapshot.dashboard.in_progress_tasks)),
                ("overdue", number(locale, snapshot.dashboard.overdue_tasks)),
            ],
        ),
        locale.phrase(
            [
                "Tracked time (ms): {duration}",
                "Temps enregistré (ms) : {duration}",
                "Tiempo registrado (ms): {duration}",
                "الوقت المسجّل (بالملي ثانية): {duration}",
                "Muda uliorekodiwa (milisekunde): {duration}",
                "दर्ज समय (मिलीसेकंड): {duration}",
            ],
            &[("duration", number(locale, snapshot.dashboard.tracked_duration_ms))],
        ),
    ];

    if let Some(line) = budget_line(
        locale,
        snapshot.budget_amount,
        snapshot.funded_minor,
        snapshot.actual_minor,
        &money,
    ) {
        lines.push(line);
        let funding = money(snapshot.funding_variance_minor);
        if snapshot.budget_amount.is_some() {
            lines.push(locale.phrase(
                [
                    "Budget variance: {budget} | Funding variance: {funding}",
                    "Écart budgétaire : {budget} | Écart de financement : {funding}",
                    "Desviación del presupuesto: {budget} | Desviación de la financiación: {funding}",
                    "فرق الميزانية: {budget} | فرق التمويل: {funding}",
                    "Tofauti ya bajeti: {budget} | Tofauti ya ufadhili: {funding}",
                    "बजट का अंतर: {budget} | फ़ंडिंग का अंतर: {funding}",
                ],
                &[
                    ("budget", money(snapshot.budget_variance_minor.unwrap_or_default())),
                    ("funding", funding),
                ],
            ));
        } else {
            lines.push(locale.phrase(
                [
                    "Funding variance: {funding}",
                    "Écart de financement : {funding}",
                    "Desviación de la financiación: {funding}",
                    "فرق التمويل: {funding}",
                    "Tofauti ya ufadhili: {funding}",
                    "फ़ंडिंग का अंतर: {funding}",
                ],
                &[("funding", funding)],
            ));
        }
    }

    if snapshot.actual_minor != 0 {
        lines.push(actual_mix_line(locale, &snapshot.budget, &money));
    }

    if !snapshot.budget.categories.is_empty() {
        lines.push(
            locale
                .text([
                    "Budget categories:",
                    "Catégories budgétaires :",
                    "Categorías del presupuesto:",
                    "فئات الميزانية:",
                    "Vipengele vya bajeti:",
                    "बजट की श्रेणियाँ:",
                ])
                .into(),
        );
        for category in snapshot.budget.categories.iter().take(6) {
            lines.push(locale.phrase(
                [
                    "- {name}: planned {planned}, funded {funded}, spent {spent}, variance {variance}, expenses {expenses}",
                    "- {name} : prévu {planned}, financé {funded}, dépensé {spent}, écart {variance}, dépenses {expenses}",
                    "- {name}: previsto {planned}, financiado {funded}, gastado {spent}, desviación {variance}, gastos {expenses}",
                    "- {name}: المخطط {planned}، التزامات المانحين {funded}، المنفق {spent}، الفرق {variance}، عدد النفقات {expenses}",
                    "- {name}: iliyopangwa {planned}, iliyofadhiliwa {funded}, iliyotumika {spent}, tofauti {variance}, idadi ya matumizi {expenses}",
                    "- {name}: तय राशि {planned}, दानदाताओं की प्रतिबद्ध राशि {funded}, खर्च {spent}, अंतर {variance}, खर्च की प्रविष्टियाँ {expenses}",
                ],
                &[
                    ("name", locale.user(&category.name)),
                    ("planned", money(category.amount_minor)),
                    ("funded", money(category.allocated_minor)),
                    ("spent", money(category.actual_minor)),
                    ("variance", money(category.variance_minor)),
                    ("expenses", number(locale, category.expense_count)),
                ],
            ));
        }
    }

    if !snapshot.budget.expenses.is_empty() {
        lines.push(
            locale
                .text([
                    "Recent expenses:",
                    "Dépenses récentes :",
                    "Gastos recientes:",
                    "النفقات الأخيرة:",
                    "Matumizi ya hivi karibuni:",
                    "हाल के खर्च:",
                ])
                .into(),
        );
        for expense in snapshot.budget.expenses.iter().take(6) {
            lines.push(
                locale.phrase(
                    [
                        "- {date} {amount} {description} ({source})",
                        "- {date} {amount} {description} ({source})",
                        "- {date} {amount} {description} ({source})",
                        "- {date}، المبلغ {amount}: {description} ({source})",
                        "- {date} {amount} {description} ({source})",
                        "- {date} {amount} {description} ({source})",
                    ],
                    &[
                        ("date", date_text(locale, &expense.spent_on)),
                        ("amount", money(expense.amount_minor)),
                        ("description", locale.user(&expense.description)),
                        (
                            "source",
                            locale.user(
                                expense
                                    .donor_name
                                    .as_deref()
                                    .unwrap_or(&expense.category_name),
                            ),
                        ),
                    ],
                ),
            );
        }
    }

    lines.push(locale.phrase(
        [
            "Capacity basis: {days} working days, {minutes} default minutes/day, weekdays {weekdays}",
            "Base de calcul de la capacité : jours ouvrés {days}, temps par défaut {minutes} min/jour, jours travaillés {weekdays}",
            "Base de cálculo de la capacidad: días laborables {days}, tiempo diario predeterminado {minutes} min, días de trabajo {weekdays}",
            "أساس حساب السعة: عدد أيام العمل {days}، الدقائق اليومية الافتراضية {minutes}، أيام العمل {weekdays}",
            "Msingi wa kukokotoa muda wa kazi: siku za kazi {days}, dakika za kawaida kwa siku {minutes}, siku za kazi za wiki: {weekdays}",
            "कार्य समय की गणना: {days} कार्य दिवस, रोज़ाना तय समय {minutes} मिनट, काम के दिन: {weekdays}",
        ],
        &[
            ("days", number(locale, snapshot.schedule.working_day_count)),
            (
                "minutes",
                number(locale, snapshot.schedule.work_calendar.default_daily_capacity_minutes),
            ),
            ("weekdays", locale.weekdays(&snapshot.schedule.work_calendar.working_weekdays)),
        ],
    ));

    if !snapshot.schedule.window_holiday_dates.is_empty() {
        let dates = snapshot
            .schedule
            .window_holiday_dates
            .iter()
            .map(|date| date_text(locale, date))
            .collect::<Vec<_>>()
            .join(if locale.is_rtl() { "، " } else { ", " });
        lines.push(locale.phrase(
            [
                "Window holidays: {dates}",
                "Jours fériés de la période : {dates}",
                "Festivos del período: {dates}",
                "العطلات خلال الفترة: {dates}",
                "Sikukuu katika kipindi hiki: {dates}",
                "इस अवधि की छुट्टियाँ: {dates}",
            ],
            &[("dates", dates)],
        ));
    }

    if !snapshot.schedule.capacity_profiles.is_empty() {
        lines.push(
            locale
                .text([
                    "Capacity overrides:",
                    "Capacités individuelles :",
                    "Ajustes individuales de capacidad:",
                    "السعة المخصّصة لكل عضو:",
                    "Muda wa kazi uliowekwa kwa kila mshiriki:",
                    "सदस्यों के लिए तय अलग कार्य समय:",
                ])
                .into(),
        );
        for profile in snapshot.schedule.capacity_profiles.iter().take(6) {
            let member = match profile.member_name.as_deref() {
                Some(name) => locale.user(name),
                None => locale.phrase(
                    [
                        "{id}",
                        "Membre introuvable ({id})",
                        "Miembro no encontrado ({id})",
                        "عضو غير موجود ({id})",
                        "Mshiriki hajapatikana ({id})",
                        "सदस्य नहीं मिला ({id})",
                    ],
                    &[("id", locale.user(&profile.member_id))],
                ),
            };
            lines.push(locale.phrase(
                [
                    "- {member}: {minutes} minutes/day",
                    "- {member} : {minutes} min/jour",
                    "- {member}: {minutes} min/día",
                    "- {member}: الدقائق يوميًا {minutes}",
                    "- {member}: dakika {minutes} kwa siku",
                    "- {member}: {minutes} मिनट प्रति दिन",
                ],
                &[
                    ("member", member),
                    ("minutes", number(locale, profile.daily_capacity_minutes)),
                ],
            ));
        }
    }

    lines.push(
        locale
            .text([
                "Burndown:",
                "Travail restant :",
                "Trabajo pendiente:",
                "العمل المتبقي:",
                "Kazi iliyobaki:",
                "बाकी काम:",
            ])
            .into(),
    );
    for point in snapshot
        .burndown
        .iter()
        .skip(snapshot.burndown.len().saturating_sub(7))
    {
        lines.push(locale.phrase(
            [
                "- {date} remaining {remaining}",
                "- {date} : reste à faire {remaining}",
                "- {date}: pendientes {remaining}",
                "- {date}: المتبقي {remaining}",
                "- {date}: kazi zilizobaki {remaining}",
                "- {date}: बाकी कार्य {remaining}",
            ],
            &[
                ("date", date_text(locale, &point.date)),
                ("remaining", number(locale, point.remaining_tasks)),
            ],
        ));
    }

    lines.push(
        locale
            .text([
                "Velocity:",
                "Vélocité :",
                "Velocidad:",
                "سرعة الإنجاز:",
                "Kasi ya kazi:",
                "काम पूरा करने की रफ़्तार:",
            ])
            .into(),
    );
    for bucket in snapshot
        .velocity
        .iter()
        .skip(snapshot.velocity.len().saturating_sub(6))
    {
        lines.push(locale.phrase(
            [
                "- {start} to {end}: {tasks} tasks, {minutes} estimated minutes",
                "- Du {start} au {end} : tâches terminées {tasks}, durée estimée {minutes} min",
                "- Del {start} al {end}: tareas completadas {tasks}, tiempo estimado {minutes} min",
                "- من {start} إلى {end}: عدد المهام المكتملة {tasks}، والوقت المقدّر بالدقائق {minutes}",
                "- {start} hadi {end}: kazi zilizokamilika {tasks}, muda uliokadiriwa dakika {minutes}",
                "- {start} से {end} तक: पूरे कार्य {tasks}, अनुमानित समय {minutes} मिनट",
            ],
            &[
                ("start", date_text(locale, &bucket.week_start)),
                ("end", date_text(locale, &bucket.week_end)),
                ("tasks", number(locale, bucket.completed_task_count)),
                ("minutes", number(locale, bucket.completed_estimated_minutes)),
            ],
        ));
    }

    lines.push(
        locale
            .text([
                "Utilization:",
                "Taux d’utilisation :",
                "Utilización:",
                "نسبة الاستفادة من الوقت:",
                "Matumizi ya muda:",
                "समय का उपयोग:",
            ])
            .into(),
    );
    for summary in snapshot.utilization.iter().take(6) {
        lines.push(locale.phrase(
            [
                "- {member}: {minutes} tracked minutes ({percent})",
                "- {member} : {minutes} min enregistrées ({percent})",
                "- {member}: {minutes} min registrados ({percent})",
                "- {member}: الدقائق المسجّلة {minutes} ({percent})",
                "- {member}: dakika {minutes} zilizorekodiwa ({percent})",
                "- {member}: दर्ज समय {minutes} मिनट ({percent})",
            ],
            &[
                ("member", utilization_member(locale, summary)),
                ("minutes", number(locale, summary.tracked_minutes)),
                (
                    "percent",
                    numeric_text(locale, locale.percent(summary.utilization_ratio)),
                ),
            ],
        ));
    }

    lines.push(locale.calendar_heading().into());
    for event in snapshot.calendar_events.iter().take(8) {
        lines.push(format!(
            "- {} \u{2068}{}\u{2069} ({})",
            date_text(locale, &event.date),
            event.title,
            locale.event(&event.source_type),
        ));
    }

    lines
}

fn status_line(locale: ReportLocale, status: &str) -> String {
    locale.phrase(
        [
            "Status: {status}",
            "Statut : {status}",
            "Estado: {status}",
            "الحالة: {status}",
            "Hali: {status}",
            "स्थिति: {status}",
        ],
        &[("status", locale.user(locale.project_status(status)))],
    )
}

fn budget_line(
    locale: ReportLocale,
    planned: Option<i64>,
    funded: i64,
    spent: i64,
    money: impl Fn(i64) -> String,
) -> Option<String> {
    if let Some(planned) = planned {
        Some(locale.phrase(
            [
                "Budget: {planned} planned, {funded} funded, {spent} spent",
                "Budget : {planned} prévus, {funded} financés, {spent} dépensés",
                "Presupuesto: {planned} previstos, {funded} financiados, {spent} gastados",
                "الميزانية: المخطط {planned}، التزامات المانحين {funded}، والمنفق {spent}",
                "Bajeti: iliyopangwa {planned}, iliyofadhiliwa {funded}, iliyotumika {spent}",
                "बजट: तय राशि {planned}, दानदाताओं की प्रतिबद्ध राशि {funded}, खर्च {spent}",
            ],
            &[
                ("planned", money(planned)),
                ("funded", money(funded)),
                ("spent", money(spent)),
            ],
        ))
    } else if funded != 0 || spent != 0 {
        Some(locale.phrase(
            [
                "Budget: {funded} funded, {spent} spent",
                "Budget : {funded} financés, {spent} dépensés",
                "Presupuesto: {funded} financiados, {spent} gastados",
                "الميزانية: التزامات المانحين {funded}، والمنفق {spent}",
                "Bajeti: iliyofadhiliwa {funded}, iliyotumika {spent}",
                "बजट: दानदाताओं की प्रतिबद्ध राशि {funded}, खर्च {spent}",
            ],
            &[("funded", money(funded)), ("spent", money(spent))],
        ))
    } else {
        None
    }
}

fn actual_mix_line(
    locale: ReportLocale,
    budget: &ProjectBudgetSnapshot,
    money: impl Fn(i64) -> String,
) -> String {
    locale.phrase(
        [
            "Actual mix: {linked} donor-linked, {unlinked} unlinked",
            "Répartition des dépenses : {linked} avec donateur associé, {unlinked} sans donateur associé",
            "Distribución del gasto: {linked} con donante asociado, {unlinked} sin donante asociado",
            "توزيع الإنفاق الفعلي: {linked} مرتبط بمانحين، و{unlinked} غير مرتبط بمانحين",
            "Mgawanyo wa matumizi halisi: {linked} yanahusishwa na wafadhili, {unlinked} hayahusishwi na wafadhili",
            "वास्तविक खर्च का बँटवारा: दानदाताओं से जुड़ा {linked}, दानदाताओं से जुड़े बिना {unlinked}",
        ],
        &[
            ("linked", money(budget.donor_linked_actual_total_minor)),
            ("unlinked", money(budget.unlinked_actual_total_minor)),
        ],
    )
}

fn utilization_member(locale: ReportLocale, summary: &UtilizationSummary) -> String {
    if !summary.member_name_missing {
        locale.user(&summary.member_name)
    } else {
        locale.unassigned().into()
    }
}

fn date_text(locale: ReportLocale, date: &str) -> String {
    numeric_text(locale, locale.date_text(date))
}

fn number(locale: ReportLocale, value: impl std::fmt::Display) -> String {
    numeric_text(locale, locale.number(value))
}

fn numeric_text(locale: ReportLocale, text: String) -> String {
    if locale.is_rtl() {
        format!("\u{2066}{text}\u{2069}")
    } else {
        text
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn event(title: &str, date: &str) -> CalendarEventSummary {
        CalendarEventSummary {
            id: title.into(),
            source_type: "task_due".into(),
            source_id: title.into(),
            title: title.into(),
            date: date.into(),
            status: "todo".into(),
            assignee_name: None,
            priority: None,
        }
    }

    #[test]
    fn share_localizes_events_within_the_inclusive_date_window() {
        let today = NaiveDate::from_ymd_opt(2026, 12, 26).expect("fixture date");
        let events = [
            event("Previous day", "2026-12-25"),
            event("Undated", ""),
            event("First day {event}", "2026-12-26"),
            event("Within window 1", "2026-12-27"),
            event("Within window 2", "2027-01-03"),
            event("Within window 3", "2027-01-08"),
            event("Last day", "2027-01-09"),
            event("Sixth dated entry", "2027-01-09"),
            event("After window", "2027-01-10"),
        ];
        for (locale, heading, date, label) in [
            (ReportLocale::English, "Upcoming:", "2026-12-26", "Task due"),
            (
                ReportLocale::French,
                "À venir :",
                "26/12/2026",
                "Échéance de la tâche",
            ),
            (
                ReportLocale::Spanish,
                "Próximamente:",
                "26/12/2026",
                "Vencimiento de tarea",
            ),
            (
                ReportLocale::Arabic,
                "القادم:",
                "٢٦/١٢/٢٠٢٦",
                "استحقاق المهمة",
            ),
            (
                ReportLocale::Swahili,
                "Matukio yajayo:",
                "26/12/2026",
                "Tarehe ya mwisho ya kazi",
            ),
            (
                ReportLocale::Hindi,
                "आगामी:",
                "26/12/2026",
                "कार्य की नियत तिथि",
            ),
        ] {
            let lines = upcoming_share_lines(locale, &events, today);
            assert_eq!(lines.len(), 6);
            assert_eq!(lines[0], heading);
            assert!(lines[1].contains(date), "{:?}", lines[1]);
            assert!(lines[1].contains("First day {event}"));
            assert!(lines[1].ends_with(&format!("({label})")));
            assert!(lines[5].contains("Last day"));
            assert!(lines.iter().all(|line| !line.contains("Sixth dated entry")));

            let outside = [events[0].clone(), events[1].clone(), events[8].clone()];
            let empty = upcoming_share_lines(locale, &outside, today);
            assert_eq!(empty.len(), 1);
            assert!(empty[0].starts_with(heading));
            assert!(empty[0].contains(if locale.is_rtl() { "١٤" } else { "14" }));
        }
    }

    #[test]
    fn upcoming_share_excludes_finished_work_before_limiting_rows() {
        let today = NaiveDate::from_ymd_opt(2026, 12, 26).expect("fixture date");
        let finished_events = [
            CalendarEventSummary {
                source_type: "milestone".into(),
                status: "done".into(),
                ..event("Finished milestone", "2026-12-26")
            },
            CalendarEventSummary {
                source_type: "task_start".into(),
                status: "done".into(),
                ..event("Finished task start", "2026-12-27")
            },
            CalendarEventSummary {
                status: "done".into(),
                ..event("Finished task due", "2026-12-28")
            },
        ];
        let mut events = finished_events.to_vec();
        events.extend([
            event("Remaining task 1", "2026-12-29"),
            event("Remaining task 2", "2026-12-30"),
            event("Remaining task 3", "2026-12-31"),
            event("Remaining task 4", "2027-01-01"),
            CalendarEventSummary {
                source_type: "milestone".into(),
                status: "pending".into(),
                ..event("Pending milestone", "2027-01-02")
            },
        ]);
        let locale = ReportLocale::English;
        let lines = upcoming_share_lines(locale, &events, today);
        assert_eq!(lines.len(), 6);
        assert!(lines.iter().all(|line| !line.contains("Finished")));
        assert!(lines[5].contains("Pending milestone"));
        assert_eq!(
            upcoming_share_lines(locale, &finished_events, today),
            upcoming_share_lines(locale, &[], today)
        );
    }

    #[test]
    fn share_localizes_unassigned_without_replacing_a_members_name() {
        let locale = ReportLocale::French;
        let mut summary = UtilizationSummary {
            member_id: None,
            member_name: "Unassigned".into(),
            member_name_missing: true,
            tracked_minutes: 20,
            available_minutes: 0,
            utilization_ratio: 0.,
        };
        assert_eq!(utilization_member(locale, &summary), "Sans responsable");

        summary.member_id = Some("former-member".into());
        assert_eq!(utilization_member(locale, &summary), "Sans responsable");
        assert!(serde_json::to_value(&summary)
            .unwrap()
            .get("member_name_missing")
            .is_none());

        summary.member_id = Some("fixture-member".into());
        summary.member_name_missing = false;
        assert_eq!(utilization_member(locale, &summary), "Unassigned");
    }
}
