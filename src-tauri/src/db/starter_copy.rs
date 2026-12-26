use crate::report_format::ReportLocale;

pub(super) enum StarterField {
    Label,
    Task,
    Milestone,
}

pub(super) fn default_work_calendar_name(locale: ReportLocale) -> &'static str {
    select(
        locale,
        "Default work week",
        [
            "Semaine de travail par défaut",
            "Semana laboral predeterminada",
            "أسبوع العمل الافتراضي",
            "Wiki ya kazi chaguomsingi",
            "डिफ़ॉल्ट कार्य सप्ताह",
        ],
    )
}

pub(super) fn localize<'a>(
    locale: ReportLocale,
    template_id: &str,
    field: StarterField,
    english: &'a str,
) -> &'a str {
    use StarterField::{Label, Milestone, Task};

    if matches!(locale, ReportLocale::English) {
        return english;
    }

    // Older workspaces store the English text in each built-in template. Match
    // that original text within its template and field to preserve custom copy.
    // Each entry lists French, Spanish, Arabic, Swahili, and Hindi in that order.
    let translated = match (template_id, field, english) {
        ("blank", Label, "Priority") => [
            "Priorité",
            "Prioridad",
            "الأولوية",
            "Kipaumbele",
            "प्राथमिकता",
        ],
        ("blank" | "ngo" | "agriculture" | "government", Label, "Field") => [
            "Terrain",
            "Campo",
            "العمل الميداني",
            "Kazi za nyanjani",
            "मैदानी काम",
        ],
        ("software-sprint", Label, "Bug") => ["Anomalie", "Error", "خلل", "Hitilafu", "त्रुटि"],
        ("software-sprint", Label, "Feature") => [
            "Fonctionnalité",
            "Funcionalidad",
            "ميزة",
            "Kipengele",
            "सुविधा",
        ],
        ("software-sprint", Label, "QA") => [
            "Assurance qualité",
            "Control de calidad",
            "ضمان الجودة",
            "Uhakikisho wa ubora",
            "गुणवत्ता आश्वासन",
        ],
        ("software-sprint", Task, "Sprint planning") => [
            "Planification du sprint",
            "Planificación del sprint",
            "تخطيط دورة التطوير",
            "Kupanga awamu ya maendeleo",
            "स्प्रिंट की योजना",
        ],
        ("software-sprint", Task, "Implementation") => [
            "Développement",
            "Implementación",
            "التنفيذ",
            "Utekelezaji",
            "कार्यान्वयन",
        ],
        ("software-sprint", Task, "QA sweep") => [
            "Contrôle qualité général",
            "Revisión general de calidad",
            "مراجعة شاملة للجودة",
            "Ukaguzi wa jumla wa ubora",
            "समग्र गुणवत्ता जाँच",
        ],
        ("software-sprint", Milestone, "Sprint demo") => [
            "Démo du sprint",
            "Demostración del sprint",
            "عرض نتائج دورة التطوير",
            "Onyesho la matokeo ya awamu",
            "स्प्रिंट के परिणामों का प्रदर्शन",
        ],
        ("software-sprint", Milestone, "Release readiness") => [
            "Version prête à publier",
            "Versión lista para publicar",
            "النسخة جاهزة للإصدار",
            "Toleo liko tayari kuchapishwa",
            "संस्करण जारी करने के लिए तैयार",
        ],
        ("ngo", Label, "Donor") => [
            "Bailleur de fonds",
            "Donante",
            "الجهة المانحة",
            "Mfadhili",
            "दानदाता",
        ],
        ("ngo", Label, "Report") => ["Rapport", "Informe", "تقرير", "Ripoti", "रिपोर्ट"],
        ("ngo", Task, "Community kickoff") => [
            "Lancement avec la communauté",
            "Inicio con la comunidad",
            "بدء العمل مع المجتمع المحلي",
            "Uzinduzi pamoja na jamii",
            "स्थानीय समुदाय के साथ शुरुआत",
        ],
        ("ngo", Task, "Field execution") => [
            "Mise en œuvre sur le terrain",
            "Ejecución en campo",
            "التنفيذ الميداني",
            "Utekelezaji nyanjani",
            "मैदानी कार्य का संचालन",
        ],
        ("ngo", Task, "Donor report draft") => [
            "Brouillon du rapport au bailleur",
            "Borrador del informe para el donante",
            "مسودة التقرير للجهة المانحة",
            "Rasimu ya ripoti kwa mfadhili",
            "दानदाता के लिए रिपोर्ट का मसौदा",
        ],
        ("ngo", Milestone, "Field launch") => [
            "Début des activités sur le terrain",
            "Inicio de las actividades en campo",
            "بدء الأنشطة الميدانية",
            "Kuanza kwa shughuli za nyanjani",
            "मैदानी गतिविधियों की शुरुआत",
        ],
        ("ngo", Milestone, "Donor submission") => [
            "Remise du rapport au bailleur",
            "Entrega del informe al donante",
            "تسليم التقرير للجهة المانحة",
            "Kuwasilisha ripoti kwa mfadhili",
            "दानदाता को रिपोर्ट सौंपना",
        ],
        ("construction", Label, "Site") => [
            "Chantier",
            "Obra",
            "موقع البناء",
            "Eneo la ujenzi",
            "निर्माण स्थल",
        ],
        ("construction", Label, "Procurement") => {
            ["Achats", "Compras", "المشتريات", "Ununuzi", "खरीद"]
        }
        ("construction", Label, "Safety") => {
            ["Sécurité", "Seguridad", "السلامة", "Usalama", "सुरक्षा"]
        }
        ("construction", Task, "Site mobilization") => [
            "Installation du chantier",
            "Preparación de la obra",
            "تجهيز موقع البناء",
            "Kuandaa eneo la ujenzi",
            "निर्माण स्थल की तैयारी",
        ],
        ("construction", Task, "Material procurement") => [
            "Approvisionnement en matériaux",
            "Compra de materiales",
            "شراء مواد البناء",
            "Ununuzi wa vifaa vya ujenzi",
            "निर्माण सामग्री की खरीद",
        ],
        ("construction", Task, "Quality inspection") => [
            "Inspection qualité",
            "Inspección de calidad",
            "فحص الجودة",
            "Ukaguzi wa ubora",
            "गुणवत्ता निरीक्षण",
        ],
        ("construction", Milestone, "Foundation complete") => [
            "Fondations terminées",
            "Cimentación terminada",
            "اكتمال الأساسات",
            "Msingi umekamilika",
            "नींव का काम पूरा",
        ],
        ("construction", Milestone, "Client handover") => [
            "Remise de l’ouvrage au client",
            "Entrega de la obra al cliente",
            "تسليم المشروع للعميل",
            "Kukabidhi mradi kwa mteja",
            "ग्राहक को निर्माण कार्य सौंपना",
        ],
        ("agriculture", Label, "Input") => [
            "Intrants",
            "Insumos",
            "مستلزمات زراعية",
            "Pembejeo",
            "कृषि सामग्री",
        ],
        ("agriculture", Label, "Harvest") => ["Récolte", "Cosecha", "الحصاد", "Mavuno", "कटाई"],
        ("agriculture", Task, "Season kickoff") => [
            "Lancement de la saison",
            "Inicio de la temporada",
            "بدء الموسم الزراعي",
            "Kuanza kwa msimu wa kilimo",
            "खेती के मौसम की शुरुआत",
        ],
        ("agriculture", Task, "Field monitoring") => [
            "Suivi des parcelles",
            "Seguimiento de las parcelas",
            "متابعة الحقول",
            "Ufuatiliaji wa mashamba",
            "खेतों की निगरानी",
        ],
        ("agriculture", Task, "Yield review") => [
            "Analyse du rendement",
            "Revisión del rendimiento",
            "مراجعة الإنتاجية",
            "Tathmini ya mavuno",
            "उपज की समीक्षा",
        ],
        ("agriculture", Milestone, "Planting complete") => [
            "Plantation terminée",
            "Siembra terminada",
            "اكتمال الزراعة",
            "Upandaji umekamilika",
            "बुवाई पूरी",
        ],
        ("agriculture", Milestone, "Harvest report") => [
            "Bilan de la récolte",
            "Informe de cosecha",
            "تقرير الحصاد",
            "Ripoti ya mavuno",
            "कटाई की रिपोर्ट",
        ],
        ("government", Label, "Approval") => {
            ["Approbation", "Aprobación", "الموافقة", "Idhini", "अनुमोदन"]
        }
        ("government", Label, "Policy") => ["Politique", "Política", "السياسة", "Sera", "नीति"],
        ("government", Task, "Stakeholder alignment") => [
            "Concertation avec les parties prenantes",
            "Coordinación con las partes interesadas",
            "التنسيق مع أصحاب المصلحة",
            "Kuratibu wadau",
            "हितधारकों के साथ समन्वय",
        ],
        ("government", Task, "Implementation rollout") => [
            "Déploiement du programme",
            "Puesta en marcha del programa",
            "إطلاق تنفيذ البرنامج",
            "Kuanzisha utekelezaji wa mpango",
            "कार्यक्रम लागू करना",
        ],
        ("government", Task, "Public status brief") => [
            "Note publique sur l’avancement",
            "Resumen público del avance",
            "موجز للجمهور عن سير العمل",
            "Taarifa fupi kwa umma kuhusu maendeleo",
            "जनता के लिए प्रगति का संक्षिप्त विवरण",
        ],
        ("government", Milestone, "Approval received") => [
            "Approbation obtenue",
            "Aprobación recibida",
            "الحصول على الموافقة",
            "Idhini imepatikana",
            "अनुमोदन मिला",
        ],
        ("government", Milestone, "Public launch") => [
            "Lancement public",
            "Lanzamiento público",
            "الإطلاق العام",
            "Uzinduzi kwa umma",
            "सार्वजनिक शुभारंभ",
        ],
        _ => return english,
    };
    select(locale, english, translated)
}

fn select<'a>(locale: ReportLocale, english: &'a str, translated: [&'a str; 5]) -> &'a str {
    let [french, spanish, arabic, swahili, hindi] = translated;
    match locale {
        ReportLocale::English => english,
        ReportLocale::French => french,
        ReportLocale::Spanish => spanish,
        ReportLocale::Arabic => arabic,
        ReportLocale::Swahili => swahili,
        ReportLocale::Hindi => hindi,
    }
}

#[cfg(test)]
mod tests {
    use std::collections::BTreeSet;

    use tempfile::tempdir;

    use super::super::WorkspaceDatabase;
    use crate::models::{
        AppSettingUpsertRequest, ExportProjectBundleRequest, ImportProjectBundleRequest,
        ProjectCreateRequest, ProjectWorkCalendarUpsertRequest,
    };

    fn project_request(template_id: &str) -> ProjectCreateRequest {
        ProjectCreateRequest {
            name: "Synthetic starter project".into(),
            description: Some("Conteúdo editável — نص قابل للتحرير".into()),
            template_id: Some(template_id.into()),
            budget_amount: None,
            budget_currency: None,
        }
    }

    #[test]
    fn localized_templates_seed_all_builtin_records_and_keep_domain_codes() {
        let dir = tempdir().unwrap();
        let db = WorkspaceDatabase::create(&dir.path().join("workspace.sqlite"), false, None)
            .expect("create workspace");
        for (template_id, task_count, milestone_count, label_count) in [
            ("blank", 0, 0, 2),
            ("software-sprint", 3, 2, 3),
            ("ngo", 3, 2, 3),
            ("construction", 3, 2, 3),
            ("agriculture", 3, 2, 3),
            ("government", 3, 2, 3),
        ] {
            let request = project_request(template_id);
            let english = db.create_project(request.clone(), "device-test").unwrap();
            let original = db.build_project_bundle_payload(&english.id).unwrap();
            let original_tasks = db.list_tasks(&english.id).unwrap();
            assert_eq!(original_tasks.len(), task_count, "{template_id}");
            assert_eq!(original.milestones.len(), milestone_count, "{template_id}");
            assert_eq!(original.labels.len(), label_count, "{template_id}");

            for locale in ["fr", "es", "ar", "sw", "hi"] {
                let project = db
                    .create_project_with_locale(request.clone(), "device-test", Some(locale))
                    .unwrap();
                assert_eq!(project.template_id.as_deref(), Some(template_id));
                assert_eq!(project.description, request.description);
                let payload = db.build_project_bundle_payload(&project.id).unwrap();
                let tasks = db.list_tasks(&project.id).unwrap();
                let public_brief = match (template_id, locale) {
                    ("government", "ar") => Some("موجز للجمهور عن سير العمل"),
                    ("government", "hi") => Some("जनता के लिए प्रगति का संक्षिप्त विवरण"),
                    _ => None,
                };
                if let Some(title) = public_brief {
                    assert!(tasks.iter().any(|task| task.title == title));
                }
                let fixture = format!("{template_id}/{locale}");
                assert_eq!(tasks.len(), task_count, "{fixture}");
                assert_eq!(payload.milestones.len(), milestone_count, "{fixture}");
                assert_eq!(payload.labels.len(), label_count, "{fixture}");
                assert!(payload.project_work_calendars.is_empty(), "{fixture}");

                for (task, original_task) in tasks.iter().zip(&original_tasks) {
                    assert_ne!(task.title, original_task.title, "{fixture}");
                    assert_eq!(task.description, original_task.description, "{fixture}");
                    assert_eq!(task.status, original_task.status, "{fixture}");
                    assert_eq!(task.priority, original_task.priority, "{fixture}");
                    assert_eq!(task.position, original_task.position, "{fixture}");
                }
                for milestone in &payload.milestones {
                    assert!(original
                        .milestones
                        .iter()
                        .all(|original| original.title != milestone.title));
                    assert_eq!(milestone.status, "pending");
                }
                let colors = |payload: &crate::models::ProjectBundlePayload| {
                    payload
                        .labels
                        .iter()
                        .map(|label| label.color.clone())
                        .collect::<BTreeSet<_>>()
                };
                assert_eq!(colors(&payload), colors(&original), "{fixture}");
                for label in &payload.labels {
                    assert!(original
                        .labels
                        .iter()
                        .all(|original| original.name != label.name));
                }
            }
        }
    }

    #[test]
    fn localized_starter_copy_uses_saved_locale_and_survives_transfer() {
        let dir = tempdir().unwrap();
        let db = WorkspaceDatabase::create(&dir.path().join("source.sqlite"), false, None).unwrap();
        let request = project_request("software-sprint");
        let existing = db.create_project(request.clone(), "device-test").unwrap();
        db.upsert_app_setting(AppSettingUpsertRequest {
            key: "locale".into(),
            value: "fr-CA".into(),
        })
        .unwrap();
        let saved = db.create_project(request.clone(), "device-test").unwrap();
        let live = db
            .create_project_with_locale(request, "device-test", Some("hi-IN"))
            .unwrap();

        assert_eq!(
            db.list_tasks(&existing.id).unwrap()[0].title,
            "Sprint planning"
        );
        assert_eq!(
            db.list_tasks(&saved.id).unwrap()[0].title,
            "Planification du sprint"
        );
        assert_eq!(db.list_tasks(&live.id).unwrap()[0].title, "स्प्रिंट की योजना");
        assert_eq!(db.list_app_settings().unwrap()[0].value, "fr-CA");

        let bundle_path = dir.path().join("project.zip");
        db.export_project_bundle(ExportProjectBundleRequest {
            project_id: live.id.clone(),
            output_path: bundle_path.display().to_string(),
        })
        .unwrap();
        let target =
            WorkspaceDatabase::create(&dir.path().join("target.sqlite"), false, None).unwrap();
        target
            .import_project_bundle(
                ImportProjectBundleRequest {
                    input_path: bundle_path.display().to_string(),
                    resolutions: Vec::new(),
                },
                "device-target",
            )
            .unwrap();
        let mut imported = target.build_project_bundle_payload(&live.id).unwrap();
        let mut source = db.build_project_bundle_payload(&live.id).unwrap();
        // Records with matching creation times can have a different query order
        // after import. Compare their contents using the stable record IDs.
        for payload in [&mut imported, &mut source] {
            payload.labels.sort_by(|left, right| left.id.cmp(&right.id));
            payload
                .milestones
                .sort_by(|left, right| left.id.cmp(&right.id));
            payload
                .change_log
                .sort_by(|left, right| left.id.cmp(&right.id));
        }
        assert_eq!(
            serde_json::to_value(imported).unwrap(),
            serde_json::to_value(source).unwrap()
        );
    }

    #[test]
    fn localized_default_calendar_preserves_user_calendar_and_export_copy() {
        let dir = tempdir().unwrap();
        let db = WorkspaceDatabase::create(&dir.path().join("workspace.sqlite"), false, None)
            .expect("create workspace");
        let project = db
            .create_project(project_request("blank"), "device-test")
            .unwrap();
        db.upsert_app_setting(AppSettingUpsertRequest {
            key: "locale".into(),
            value: "es".into(),
        })
        .unwrap();
        let schedule = db.project_schedule_summary(&project.id).unwrap();
        assert_eq!(schedule.work_calendar.name, "Semana laboral predeterminada");
        assert!(schedule.work_calendar.is_default);
        assert_eq!(schedule.work_calendar.id, None);
        for (locale, title) in [
            ("en", "Default work week"),
            ("fr", "Semaine de travail par défaut"),
            ("es", "Semana laboral predeterminada"),
            ("ar", "أسبوع العمل الافتراضي"),
            ("sw", "Wiki ya kazi chaguomsingi"),
            ("hi", "डिफ़ॉल्ट कार्य सप्ताह"),
        ] {
            let report = db
                .project_report_preview(&project.id, Some(locale))
                .unwrap();
            assert_eq!(report.schedule.work_calendar.name, title);
        }
        let saved_report = db.project_report_preview(&project.id, None).unwrap();
        assert_eq!(
            saved_report.schedule.work_calendar.name,
            schedule.work_calendar.name
        );
        let export_snapshot = db.project_report_snapshot(&project.id).unwrap();
        assert_eq!(
            export_snapshot.schedule.work_calendar.name,
            "Default work week"
        );

        let custom_name = "Default work week";
        db.upsert_project_work_calendar(
            ProjectWorkCalendarUpsertRequest {
                project_id: project.id.clone(),
                name: custom_name.into(),
                working_weekdays: vec![0, 1, 2, 3, 4],
                holiday_dates: Vec::new(),
                default_daily_capacity_minutes: 480,
            },
            "device-test",
        )
        .unwrap();
        let custom = db.project_report_preview(&project.id, Some("ar")).unwrap();
        assert_eq!(custom.schedule.work_calendar.name, custom_name);
        assert!(!custom.schedule.work_calendar.is_default);
    }
}
