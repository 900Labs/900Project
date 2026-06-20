export const LOCALE_OPTIONS = [
  { value: "en", label: "English" },
  { value: "fr", label: "Francais" },
  { value: "es", label: "Espanol" },
  { value: "ar", label: "العربية" },
  { value: "sw", label: "Kiswahili" },
  { value: "hi", label: "हिन्दी" }
] as const;

export type SupportedLocale = (typeof LOCALE_OPTIONS)[number]["value"];

type MessageKey =
  | "sidebar.lede"
  | "workspace.create"
  | "workspace.open"
  | "workspace.sqlitePath"
  | "workspace.encrypt"
  | "workspace.passphrase"
  | "common.create"
  | "common.open"
  | "common.locked"
  | "common.loading"
  | "common.save"
  | "status.open"
  | "status.closed"
  | "hero.title"
  | "overview.deviceId"
  | "overview.workspace"
  | "overview.projects"
  | "overview.tasks"
  | "lock.title"
  | "lock.body"
  | "lock.pin"
  | "lock.enable"
  | "lock.disable"
  | "lock.unlock"
  | "lock.lockNow"
  | "lock.enabled"
  | "settings.title"
  | "settings.language"
  | "settings.languageHelp"
  | "settings.workspaceLock"
  | "settings.workspaceLockHelp"
  | "attachments.title"
  | "attachments.sourcePath"
  | "attachments.fileName"
  | "attachments.linkTask"
  | "attachments.projectLevel"
  | "attachments.add"
  | "attachments.empty"
  | "attachments.storagePath"
  | "attachments.bundleNote"
  | "templates.title"
  | "template.custom"
  | "template.noneSelected";

type TemplateLocalization = {
  name: string;
  description: string;
  sector: string;
};

const RTL_LOCALES = new Set<SupportedLocale>(["ar"]);

const MESSAGES: Record<SupportedLocale, Record<MessageKey, string>> = {
  en: {
    "sidebar.lede":
      "Sprint 11 expands the offline planning core with content-addressed attachments, broader localization, RTL support, and new sector templates for shared field delivery.",
    "workspace.create": "Create workspace",
    "workspace.open": "Open workspace",
    "workspace.sqlitePath": "SQLite path",
    "workspace.encrypt": "Encrypt with SQLCipher",
    "workspace.passphrase": "Passphrase",
    "common.create": "Create",
    "common.open": "Open",
    "common.locked": "Locked",
    "common.loading": "Loading...",
    "common.save": "Save",
    "status.open": "Workspace open",
    "status.closed": "No workspace open",
    "hero.title": "Attachments, broader i18n, and RTL support",
    "overview.deviceId": "Device ID",
    "overview.workspace": "Workspace",
    "overview.projects": "Projects",
    "overview.tasks": "Tasks",
    "lock.title": "Workspace locked",
    "lock.body":
      "This workspace requires a PIN before tasks, dashboards, exports, and history are loaded into the shell.",
    "lock.pin": "Workspace PIN",
    "lock.enable": "Enable workspace lock",
    "lock.disable": "Disable workspace lock",
    "lock.unlock": "Unlock workspace",
    "lock.lockNow": "Lock now",
    "lock.enabled": "Workspace lock is enabled for this file.",
    "settings.title": "Settings",
    "settings.language": "Language",
    "settings.languageHelp":
      "Sprint 11 extends the locale pack across shell copy, task statuses, template labels, attachment flows, and RTL document direction for Arabic.",
    "settings.workspaceLock": "Workspace lock",
    "settings.workspaceLockHelp":
      "The PIN hash is stored only in the local workspace settings table and the shell blocks all workspace commands while locked.",
    "attachments.title": "Attachments",
    "attachments.sourcePath": "Source file path",
    "attachments.fileName": "Display name",
    "attachments.linkTask": "Link to task",
    "attachments.projectLevel": "Project-level attachment",
    "attachments.add": "Add attachment",
    "attachments.empty": "No attachments stored for this project yet.",
    "attachments.storagePath": "Stored at",
    "attachments.bundleNote":
      "Bundles now carry attachment metadata plus deduplicated content-addressed blobs for live attachments.",
    "templates.title": "Templates",
    "template.custom": "Custom",
    "template.noneSelected": "Not selected"
  },
  fr: {
    "sidebar.lede":
      "Le sprint 11 etend le coeur hors ligne avec des pieces jointes adressees par contenu, une localisation plus large, le support RTL et de nouveaux modeles sectoriels.",
    "workspace.create": "Creer un espace de travail",
    "workspace.open": "Ouvrir un espace de travail",
    "workspace.sqlitePath": "Chemin SQLite",
    "workspace.encrypt": "Chiffrer avec SQLCipher",
    "workspace.passphrase": "Phrase secrete",
    "common.create": "Creer",
    "common.open": "Ouvrir",
    "common.locked": "Verrouille",
    "common.loading": "Chargement...",
    "common.save": "Enregistrer",
    "status.open": "Espace de travail ouvert",
    "status.closed": "Aucun espace de travail ouvert",
    "hero.title": "Pieces jointes, i18n elargie et support RTL",
    "overview.deviceId": "ID appareil",
    "overview.workspace": "Espace de travail",
    "overview.projects": "Projets",
    "overview.tasks": "Taches",
    "lock.title": "Espace de travail verrouille",
    "lock.body":
      "Cet espace de travail exige un code PIN avant de charger les taches, tableaux de bord, exports et l'historique dans l'application.",
    "lock.pin": "PIN de l'espace de travail",
    "lock.enable": "Activer le verrouillage",
    "lock.disable": "Desactiver le verrouillage",
    "lock.unlock": "Deverrouiller l'espace",
    "lock.lockNow": "Verrouiller maintenant",
    "lock.enabled": "Le verrouillage est active pour ce fichier.",
    "settings.title": "Parametres",
    "settings.language": "Langue",
    "settings.languageHelp":
      "Le sprint 11 etend la localisation aux textes de l'application, aux statuts, aux modeles, aux pieces jointes et a la direction RTL pour l'arabe.",
    "settings.workspaceLock": "Verrouillage",
    "settings.workspaceLockHelp":
      "Le hachage du PIN reste uniquement dans la table locale `app_settings` et l'application bloque toutes les commandes du workspace tant qu'il est verrouille.",
    "attachments.title": "Pieces jointes",
    "attachments.sourcePath": "Chemin du fichier source",
    "attachments.fileName": "Nom affiche",
    "attachments.linkTask": "Lier a la tache",
    "attachments.projectLevel": "Piece jointe au niveau projet",
    "attachments.add": "Ajouter la piece jointe",
    "attachments.empty": "Aucune piece jointe pour ce projet.",
    "attachments.storagePath": "Stocke dans",
    "attachments.bundleNote":
      "Les bundles transportent maintenant les metadonnees des pieces jointes et les blobs adresses par contenu pour les fichiers actifs.",
    "templates.title": "Modeles",
    "template.custom": "Personnalise",
    "template.noneSelected": "Aucune selection"
  },
  es: {
    "sidebar.lede":
      "El sprint 11 amplia la base offline con adjuntos direccionados por contenido, localizacion mas amplia, soporte RTL y nuevas plantillas sectoriales.",
    "workspace.create": "Crear espacio de trabajo",
    "workspace.open": "Abrir espacio de trabajo",
    "workspace.sqlitePath": "Ruta SQLite",
    "workspace.encrypt": "Cifrar con SQLCipher",
    "workspace.passphrase": "Contrasena",
    "common.create": "Crear",
    "common.open": "Abrir",
    "common.locked": "Bloqueado",
    "common.loading": "Cargando...",
    "common.save": "Guardar",
    "status.open": "Espacio de trabajo abierto",
    "status.closed": "No hay espacio de trabajo abierto",
    "hero.title": "Adjuntos, i18n ampliado y soporte RTL",
    "overview.deviceId": "ID del dispositivo",
    "overview.workspace": "Espacio de trabajo",
    "overview.projects": "Proyectos",
    "overview.tasks": "Tareas",
    "lock.title": "Espacio bloqueado",
    "lock.body":
      "Este espacio requiere un PIN antes de cargar tareas, paneles, exportaciones e historial en la aplicacion.",
    "lock.pin": "PIN del espacio",
    "lock.enable": "Activar bloqueo",
    "lock.disable": "Desactivar bloqueo",
    "lock.unlock": "Desbloquear espacio",
    "lock.lockNow": "Bloquear ahora",
    "lock.enabled": "El bloqueo del espacio esta habilitado para este archivo.",
    "settings.title": "Configuracion",
    "settings.language": "Idioma",
    "settings.languageHelp":
      "El sprint 11 extiende el paquete de idioma al shell, los estados, las plantillas, los adjuntos y la direccion RTL para arabe.",
    "settings.workspaceLock": "Bloqueo del espacio",
    "settings.workspaceLockHelp":
      "El hash del PIN solo se guarda en la tabla local de configuracion y la interfaz bloquea todos los comandos del espacio mientras esta bloqueado.",
    "attachments.title": "Adjuntos",
    "attachments.sourcePath": "Ruta del archivo origen",
    "attachments.fileName": "Nombre visible",
    "attachments.linkTask": "Vincular a tarea",
    "attachments.projectLevel": "Adjunto a nivel de proyecto",
    "attachments.add": "Agregar adjunto",
    "attachments.empty": "Todavia no hay adjuntos para este proyecto.",
    "attachments.storagePath": "Guardado en",
    "attachments.bundleNote":
      "Los bundles ahora incluyen metadatos de adjuntos y blobs deduplicados direccionados por contenido para adjuntos activos.",
    "templates.title": "Plantillas",
    "template.custom": "Personalizado",
    "template.noneSelected": "No seleccionado"
  },
  ar: {
    "sidebar.lede":
      "يوسع السبرنت 11 الاساس المحلي بالكامل عبر المرفقات المعنونة بالمحتوى، وتعدد اللغات، ودعم الواجهة من اليمين إلى اليسار، وقوالب قطاعات جديدة.",
    "workspace.create": "إنشاء مساحة عمل",
    "workspace.open": "فتح مساحة عمل",
    "workspace.sqlitePath": "مسار SQLite",
    "workspace.encrypt": "تشفير باستخدام SQLCipher",
    "workspace.passphrase": "عبارة المرور",
    "common.create": "إنشاء",
    "common.open": "فتح",
    "common.locked": "مقفل",
    "common.loading": "جار التحميل...",
    "common.save": "حفظ",
    "status.open": "مساحة العمل مفتوحة",
    "status.closed": "لا توجد مساحة عمل مفتوحة",
    "hero.title": "مرفقات ودعم لغات أوسع وواجهة RTL",
    "overview.deviceId": "معرف الجهاز",
    "overview.workspace": "مساحة العمل",
    "overview.projects": "المشروعات",
    "overview.tasks": "المهام",
    "lock.title": "مساحة العمل مقفلة",
    "lock.body":
      "تتطلب مساحة العمل هذه رمز PIN قبل تحميل المهام ولوحات المعلومات وعمليات التصدير والسجل داخل الواجهة.",
    "lock.pin": "رمز PIN لمساحة العمل",
    "lock.enable": "تفعيل قفل مساحة العمل",
    "lock.disable": "تعطيل قفل مساحة العمل",
    "lock.unlock": "فتح مساحة العمل",
    "lock.lockNow": "اقفل الآن",
    "lock.enabled": "قفل مساحة العمل مفعل لهذا الملف.",
    "settings.title": "الإعدادات",
    "settings.language": "اللغة",
    "settings.languageHelp":
      "يوسع السبرنت 11 حزمة اللغات عبر نصوص الواجهة وحالات المهام والقوالب وتدفقات المرفقات واتجاه المستند العربي من اليمين إلى اليسار.",
    "settings.workspaceLock": "قفل مساحة العمل",
    "settings.workspaceLockHelp":
      "يتم حفظ تجزئة رمز PIN في جدول الإعدادات المحلي فقط وتمنع الواجهة كل أوامر مساحة العمل أثناء القفل.",
    "attachments.title": "المرفقات",
    "attachments.sourcePath": "مسار الملف المصدر",
    "attachments.fileName": "اسم العرض",
    "attachments.linkTask": "الربط بمهمة",
    "attachments.projectLevel": "مرفق على مستوى المشروع",
    "attachments.add": "إضافة مرفق",
    "attachments.empty": "لا توجد مرفقات محفوظة لهذا المشروع بعد.",
    "attachments.storagePath": "المسار المخزن",
    "attachments.bundleNote":
      "أصبحت الحزم تحمل بيانات المرفقات الوصفية مع ملفات المحتوى المعنونة بالمحتوى للمرفقات النشطة.",
    "templates.title": "القوالب",
    "template.custom": "مخصص",
    "template.noneSelected": "غير محدد"
  },
  sw: {
    "sidebar.lede":
      "Sprint 11 inaongeza msingi wa kufanya kazi bila mtandao kwa viambatisho vya anwani ya maudhui, lugha zaidi, usaidizi wa RTL, na templeti mpya za sekta.",
    "workspace.create": "Unda workspace",
    "workspace.open": "Fungua workspace",
    "workspace.sqlitePath": "Njia ya SQLite",
    "workspace.encrypt": "Funga kwa SQLCipher",
    "workspace.passphrase": "Nenosiri",
    "common.create": "Unda",
    "common.open": "Fungua",
    "common.locked": "Imefungwa",
    "common.loading": "Inapakia...",
    "common.save": "Hifadhi",
    "status.open": "Workspace imefunguliwa",
    "status.closed": "Hakuna workspace iliyofunguliwa",
    "hero.title": "Viambatisho, i18n pana, na usaidizi wa RTL",
    "overview.deviceId": "Kitambulisho cha kifaa",
    "overview.workspace": "Workspace",
    "overview.projects": "Miradi",
    "overview.tasks": "Kazi",
    "lock.title": "Workspace imefungwa",
    "lock.body":
      "Workspace hii inahitaji PIN kabla ya kazi, dashibodi, uhamisho wa nje, na historia kupakiwa kwenye shell.",
    "lock.pin": "PIN ya workspace",
    "lock.enable": "Washa kufuli ya workspace",
    "lock.disable": "Zima kufuli ya workspace",
    "lock.unlock": "Fungua workspace",
    "lock.lockNow": "Funga sasa",
    "lock.enabled": "Kufuli ya workspace imewashwa kwa faili hii.",
    "settings.title": "Mipangilio",
    "settings.language": "Lugha",
    "settings.languageHelp":
      "Sprint 11 inaongeza pakiti ya lugha kwenye maandishi ya shell, hali za kazi, templeti, viambatisho, na mwelekeo wa RTL kwa Kiarabu.",
    "settings.workspaceLock": "Kufuli ya workspace",
    "settings.workspaceLockHelp":
      "Hash ya PIN huhifadhiwa tu kwenye jedwali la mipangilio ya ndani na shell huzuia amri zote za workspace wakati imefungwa.",
    "attachments.title": "Viambatisho",
    "attachments.sourcePath": "Njia ya faili chanzo",
    "attachments.fileName": "Jina la kuonyesha",
    "attachments.linkTask": "Unganisha kwa kazi",
    "attachments.projectLevel": "Kiambatisho cha ngazi ya mradi",
    "attachments.add": "Ongeza kiambatisho",
    "attachments.empty": "Bado hakuna viambatisho kwa mradi huu.",
    "attachments.storagePath": "Imehifadhiwa katika",
    "attachments.bundleNote":
      "Bundle sasa hubeba metadata ya viambatisho na blobs zilizopunguzwa kwa anwani ya maudhui kwa viambatisho hai.",
    "templates.title": "Templeti",
    "template.custom": "Maalum",
    "template.noneSelected": "Haijachaguliwa"
  },
  hi: {
    "sidebar.lede":
      "स्प्रिंट 11 ऑफलाइन आधार को कंटेंट-एड्रेस्ड अटैचमेंट्स, व्यापक लोकलाइजेशन, RTL समर्थन, और नए सेक्टर टेम्पलेट्स के साथ आगे बढ़ाता है।",
    "workspace.create": "वर्कस्पेस बनाएं",
    "workspace.open": "वर्कस्पेस खोलें",
    "workspace.sqlitePath": "SQLite पथ",
    "workspace.encrypt": "SQLCipher से एन्क्रिप्ट करें",
    "workspace.passphrase": "पासफ्रेज",
    "common.create": "बनाएं",
    "common.open": "खोलें",
    "common.locked": "लॉक है",
    "common.loading": "लोड हो रहा है...",
    "common.save": "सहेजें",
    "status.open": "वर्कस्पेस खुला है",
    "status.closed": "कोई वर्कस्पेस खुला नहीं है",
    "hero.title": "अटैचमेंट्स, विस्तृत i18n, और RTL समर्थन",
    "overview.deviceId": "डिवाइस आईडी",
    "overview.workspace": "वर्कस्पेस",
    "overview.projects": "प्रोजेक्ट",
    "overview.tasks": "कार्य",
    "lock.title": "वर्कस्पेस लॉक है",
    "lock.body":
      "इस वर्कस्पेस में कार्य, डैशबोर्ड, निर्यात, और इतिहास लोड होने से पहले PIN आवश्यक है।",
    "lock.pin": "वर्कस्पेस PIN",
    "lock.enable": "वर्कस्पेस लॉक चालू करें",
    "lock.disable": "वर्कस्पेस लॉक बंद करें",
    "lock.unlock": "वर्कस्पेस अनलॉक करें",
    "lock.lockNow": "अभी लॉक करें",
    "lock.enabled": "इस फाइल के लिए वर्कस्पेस लॉक चालू है।",
    "settings.title": "सेटिंग्स",
    "settings.language": "भाषा",
    "settings.languageHelp":
      "स्प्रिंट 11 भाषा पैक को शेल कॉपी, कार्य स्थितियों, टेम्पलेट लेबल्स, अटैचमेंट फ्लो, और अरबी RTL दस्तावेज दिशा तक बढ़ाता है।",
    "settings.workspaceLock": "वर्कस्पेस लॉक",
    "settings.workspaceLockHelp":
      "PIN हैश केवल लोकल सेटिंग्स टेबल में रखा जाता है और लॉक रहने पर शेल सभी वर्कस्पेस कमांड रोक देता है।",
    "attachments.title": "अटैचमेंट्स",
    "attachments.sourcePath": "स्रोत फाइल पथ",
    "attachments.fileName": "दिखने वाला नाम",
    "attachments.linkTask": "कार्य से जोड़ें",
    "attachments.projectLevel": "प्रोजेक्ट-स्तर अटैचमेंट",
    "attachments.add": "अटैचमेंट जोड़ें",
    "attachments.empty": "इस प्रोजेक्ट के लिए अभी कोई अटैचमेंट नहीं है।",
    "attachments.storagePath": "संग्रहित पथ",
    "attachments.bundleNote":
      "बंडल अब सक्रिय अटैचमेंट्स के लिए अटैचमेंट मेटाडेटा और डिडुप्लिकेटेड कंटेंट-एड्रेस्ड ब्लॉब्स दोनों ले जाते हैं।",
    "templates.title": "टेम्पलेट्स",
    "template.custom": "कस्टम",
    "template.noneSelected": "चयनित नहीं"
  }
};

const TASK_STATUS_LABELS: Record<SupportedLocale, Record<string, string>> = {
  en: { backlog: "Backlog", todo: "Todo", in_progress: "In Progress", review: "Review", done: "Done" },
  fr: { backlog: "Backlog", todo: "A faire", in_progress: "En cours", review: "Revue", done: "Termine" },
  es: { backlog: "Backlog", todo: "Por hacer", in_progress: "En progreso", review: "Revision", done: "Hecho" },
  ar: { backlog: "المتراكم", todo: "للعمل", in_progress: "قيد التنفيذ", review: "مراجعة", done: "مكتمل" },
  sw: { backlog: "Foleni", todo: "Ya kufanya", in_progress: "Inaendelea", review: "Mapitio", done: "Imekamilika" },
  hi: { backlog: "बैकलॉग", todo: "करना है", in_progress: "प्रगति में", review: "समीक्षा", done: "पूर्ण" }
};

const CALENDAR_EVENT_LABELS: Record<SupportedLocale, Record<string, string>> = {
  en: { task_start: "Task start", task_due: "Task due", milestone: "Milestone", default: "Event" },
  fr: { task_start: "Debut de tache", task_due: "Echeance de tache", milestone: "Jalon", default: "Evenement" },
  es: { task_start: "Inicio de tarea", task_due: "Vencimiento de tarea", milestone: "Hito", default: "Evento" },
  ar: { task_start: "بداية المهمة", task_due: "استحقاق المهمة", milestone: "معلم", default: "حدث" },
  sw: { task_start: "Mwanzo wa kazi", task_due: "Mwisho wa kazi", milestone: "Hatua muhimu", default: "Tukio" },
  hi: { task_start: "कार्य आरंभ", task_due: "कार्य नियत तिथि", milestone: "माइलस्टोन", default: "इवेंट" }
};

const TEMPLATE_COPY: Record<string, Record<SupportedLocale, TemplateLocalization>> = {
  blank: {
    en: { name: "Blank", description: "Start from an empty delivery workspace.", sector: "General" },
    fr: { name: "Vide", description: "Commencer avec un espace de travail vide.", sector: "General" },
    es: { name: "En blanco", description: "Comenzar con un espacio de trabajo vacio.", sector: "General" },
    ar: { name: "فارغ", description: "ابدأ بمساحة عمل فارغة.", sector: "عام" },
    sw: { name: "Tupu", description: "Anza na workspace tupu ya utoaji.", sector: "Jumla" },
    hi: { name: "खाली", description: "खाली डिलीवरी वर्कस्पेस से शुरू करें।", sector: "सामान्य" }
  },
  "software-sprint": {
    en: { name: "Software Sprint", description: "Backlog, implementation, QA, and release scaffolding.", sector: "Software" },
    fr: { name: "Sprint logiciel", description: "Backlog, implementation, QA et base de release.", sector: "Logiciel" },
    es: { name: "Sprint de software", description: "Backlog, implementacion, QA y base de release.", sector: "Software" },
    ar: { name: "سبرنت برمجي", description: "تراكم وتنفيذ وضمان جودة وهيكل إصدار.", sector: "برمجيات" },
    sw: { name: "Sprint ya programu", description: "Backlog, utekelezaji, QA, na msingi wa release.", sector: "Programu" },
    hi: { name: "सॉफ्टवेयर स्प्रिंट", description: "बैकलॉग, इम्प्लीमेंटेशन, QA और रिलीज आधार।", sector: "सॉफ्टवेयर" }
  },
  ngo: {
    en: { name: "NGO Program", description: "Field delivery, donor reporting, and milestone scaffolding.", sector: "NGO" },
    fr: { name: "Programme ONG", description: "Execution terrain, reporting bailleur et jalons.", sector: "ONG" },
    es: { name: "Programa ONG", description: "Trabajo de campo, reportes a donantes y jalones.", sector: "ONG" },
    ar: { name: "برنامج منظمة", description: "تنفيذ ميداني وتقارير مانحين وهيكل معالم.", sector: "منظمة" },
    sw: { name: "Programu ya NGO", description: "Utekelezaji wa shambani, ripoti za wafadhili, na hatua muhimu.", sector: "NGO" },
    hi: { name: "NGO कार्यक्रम", description: "मैदानी कार्य, दाता रिपोर्टिंग, और माइलस्टोन ढांचा।", sector: "NGO" }
  },
  construction: {
    en: { name: "Construction Delivery", description: "Site planning, procurement, and handover scaffolding.", sector: "Construction" },
    fr: { name: "Livraison construction", description: "Planification de site, achats et remise finale.", sector: "Construction" },
    es: { name: "Entrega de construccion", description: "Planificacion de obra, compras y entrega final.", sector: "Construccion" },
    ar: { name: "تسليم إنشائي", description: "تخطيط الموقع والمشتريات وهيكل التسليم.", sector: "إنشاءات" },
    sw: { name: "Utekelezaji wa ujenzi", description: "Mipango ya eneo, ununuzi, na kukabidhi mradi.", sector: "Ujenzi" },
    hi: { name: "निर्माण डिलीवरी", description: "साइट योजना, खरीद, और हैंडओवर ढांचा।", sector: "निर्माण" }
  },
  agriculture: {
    en: { name: "Agriculture Program", description: "Season planning, field execution, and harvest reporting.", sector: "Agriculture" },
    fr: { name: "Programme agricole", description: "Planification de saison, execution terrain et rapport de recolte.", sector: "Agriculture" },
    es: { name: "Programa agricola", description: "Plan de temporada, ejecucion en campo y reporte de cosecha.", sector: "Agricultura" },
    ar: { name: "برنامج زراعي", description: "تخطيط الموسم والتنفيذ الحقلي وتقارير الحصاد.", sector: "زراعة" },
    sw: { name: "Programu ya kilimo", description: "Mipango ya msimu, utekelezaji shambani, na ripoti ya mavuno.", sector: "Kilimo" },
    hi: { name: "कृषि कार्यक्रम", description: "मौसम योजना, फील्ड कार्यान्वयन, और फसल रिपोर्टिंग।", sector: "कृषि" }
  },
  government: {
    en: { name: "Government Delivery", description: "Approval gates, implementation tracking, and public reporting.", sector: "Government" },
    fr: { name: "Livraison gouvernementale", description: "Etapes d'approbation, suivi d'execution et reporting public.", sector: "Gouvernement" },
    es: { name: "Entrega gubernamental", description: "Aprobaciones, seguimiento de implementacion y reporte publico.", sector: "Gobierno" },
    ar: { name: "تنفيذ حكومي", description: "بوابات اعتماد ومتابعة التنفيذ وتقارير عامة.", sector: "حكومة" },
    sw: { name: "Utekelezaji wa serikali", description: "Hatua za idhini, ufuatiliaji wa utekelezaji, na ripoti za umma.", sector: "Serikali" },
    hi: { name: "सरकारी डिलीवरी", description: "अनुमोदन चरण, कार्यान्वयन ट्रैकिंग, और सार्वजनिक रिपोर्टिंग।", sector: "सरकार" }
  }
};

export function normalizeLocale(value: string | null | undefined): SupportedLocale {
  const normalized = value?.toLowerCase().split(/[-_]/)[0];
  if (
    normalized === "fr" ||
    normalized === "es" ||
    normalized === "ar" ||
    normalized === "sw" ||
    normalized === "hi"
  ) {
    return normalized;
  }

  return "en";
}

export function localeDirection(value: string | null | undefined): "ltr" | "rtl" {
  return RTL_LOCALES.has(normalizeLocale(value)) ? "rtl" : "ltr";
}

export function translate(locale: string | null | undefined, key: MessageKey): string {
  const normalizedLocale = normalizeLocale(locale);
  return MESSAGES[normalizedLocale][key] ?? MESSAGES.en[key] ?? key;
}

export function translateTaskStatus(locale: string | null | undefined, status: string): string {
  const normalizedLocale = normalizeLocale(locale);
  return (
    TASK_STATUS_LABELS[normalizedLocale][status] ??
    TASK_STATUS_LABELS.en[status] ??
    status.replaceAll("_", " ")
  );
}

export function translateCalendarEventLabel(
  locale: string | null | undefined,
  sourceType: string
): string {
  const normalizedLocale = normalizeLocale(locale);
  return (
    CALENDAR_EVENT_LABELS[normalizedLocale][sourceType] ??
    CALENDAR_EVENT_LABELS.en[sourceType] ??
    CALENDAR_EVENT_LABELS[normalizedLocale].default
  );
}

export function localizeTemplateName(
  locale: string | null | undefined,
  templateId: string | null,
  fallback: string
): string {
  if (!templateId) {
    return translate(locale, "template.custom");
  }

  return TEMPLATE_COPY[templateId]?.[normalizeLocale(locale)]?.name ?? fallback;
}

export function localizeTemplateDescription(
  locale: string | null | undefined,
  templateId: string,
  fallback: string | null
): string | null {
  return TEMPLATE_COPY[templateId]?.[normalizeLocale(locale)]?.description ?? fallback;
}

export function localizeTemplateSector(
  locale: string | null | undefined,
  templateId: string,
  fallback: string | null
): string | null {
  return TEMPLATE_COPY[templateId]?.[normalizeLocale(locale)]?.sector ?? fallback;
}
