import { formatNumber, regionalLocale } from "../format";
import type { SupportedLocale } from "./types";
import { bindCatalog, type Catalog, type Translations } from "./ui";

export const SHARED = {
  version: [
    "Release version v{version}",
    "Version v{version}",
    "Versión v{version}",
    "الإصدار v{version}",
    "Toleo v{version}",
    "संस्करण v{version}",
  ],
  unknown: [
    "Unknown",
    "Inconnu",
    "Desconocido",
    "غير معروف",
    "Haijulikani",
    "अज्ञात",
  ],
  workWeek: [
    "Default work week",
    "Semaine de travail par défaut",
    "Semana laboral predeterminada",
    "أسبوع العمل الافتراضي",
    "Wiki ya kazi chaguomsingi",
    "डिफ़ॉल्ट कार्य सप्ताह",
  ],
  selected: [
    "Selected: {count} / {total}",
    "Sélection : {count} / {total}",
    "Selección: {count} / {total}",
    "المحدد: {count} من {total}",
    "Zilizochaguliwa: {count} / {total}",
    "चुने गए: {count} / {total}",
  ],
  unresolved: [
    "Unresolved: {count}",
    "À résoudre : {count}",
    "Sin resolver: {count}",
    "دون حل: {count}",
    "Bado kutatuliwa: {count}",
    "अनसुलझे: {count}",
  ],
  inGroup: [
    "Selected: {count}",
    "Sélection : {count}",
    "Selección: {count}",
    "المحدد: {count}",
    "Zilizochaguliwa: {count}",
    "चुने गए: {count}",
  ],
  workspace: [
    "900Project workspace",
    "Espace de travail 900Project",
    "Espacio de trabajo de 900Project",
    "مساحة عمل 900Project",
    "Eneo la kazi la 900Project",
    "900Project कार्यक्षेत्र",
  ],
  pdf: [
    "PDF document",
    "Document PDF",
    "Documento PDF",
    "مستند PDF",
    "Hati ya PDF",
    "PDF दस्तावेज़",
  ],
  csv: [
    "CSV report",
    "Rapport CSV",
    "Informe CSV",
    "تقرير CSV",
    "Ripoti ya CSV",
    "CSV रिपोर्ट",
  ],
  bundle: [
    "900Project bundle",
    "Paquet 900Project",
    "Paquete de 900Project",
    "حزمة 900Project",
    "Kifurushi cha 900Project",
    "900Project पैकेज",
  ],
  review: [
    "Import review handoff",
    "Dossier de révision de l’importation",
    "Entrega de la revisión de importación",
    "تسليم مراجعة الاستيراد",
    "Makabidhiano ya ukaguzi wa uingizaji",
    "आयात समीक्षा का हस्तांतरण",
  ],
  support: [
    "Support bundle",
    "Dossier d’assistance",
    "Paquete de asistencia",
    "حزمة الدعم",
    "Kifurushi cha usaidizi",
    "सहायता पैकेज",
  ],
} satisfies Catalog;

export const ENUM_LABELS = {
  priority: {
    low: ["Low", "Faible", "Baja", "منخفضة", "Chini", "कम"],
    medium: ["Medium", "Moyenne", "Media", "متوسطة", "Wastani", "मध्यम"],
    high: ["High", "Élevée", "Alta", "مرتفعة", "Juu", "उच्च"],
    urgent: ["Urgent", "Urgente", "Urgente", "عاجلة", "Haraka", "अत्यावश्यक"],
  },
  projectStatus: {
    active: ["Active", "Actif", "Activo", "نشط", "Inaendelea", "सक्रिय"],
    archived: [
      "Archived",
      "Archivé",
      "Archivado",
      "مؤرشف",
      "Imehifadhiwa kwenye kumbukumbu",
      "संग्रहीत",
    ],
    completed: [
      "Completed",
      "Terminé",
      "Completado",
      "مكتمل",
      "Imekamilika",
      "पूर्ण",
    ],
    on_hold: [
      "On hold",
      "En attente",
      "En pausa",
      "معلّق",
      "Imesitishwa",
      "स्थगित",
    ],
  },
  milestoneStatus: {
    pending: [
      "Pending",
      "En attente",
      "Pendiente",
      "قيد الانتظار",
      "Inasubiri",
      "लंबित",
    ],
    done: ["Done", "Terminé", "Hecho", "مكتمل", "Imekamilika", "पूर्ण"],
  },
  role: {
    admin: [
      "Admin",
      "Administrateur",
      "Administrador",
      "مسؤول",
      "Msimamizi",
      "व्यवस्थापक",
    ],
    manager: [
      "Manager",
      "Responsable",
      "Responsable",
      "مدير",
      "Meneja",
      "प्रबंधक",
    ],
    member: ["Member", "Membre", "Miembro", "عضو", "Mwanachama", "सदस्य"],
    viewer: ["Viewer", "Lecteur", "Lector", "مشاهد", "Mtazamaji", "दर्शक"],
    lead: [
      "Team lead",
      "Chef d’équipe",
      "Líder del equipo",
      "قائد الفريق",
      "Kiongozi wa timu",
      "टीम प्रमुख",
    ],
  },
} satisfies Record<string, Catalog>;

export function enumLabel(
  locale: SupportedLocale,
  kind: keyof typeof ENUM_LABELS,
  value: string | null | undefined,
): string {
  if (!value) return bindCatalog(SHARED, locale)("unknown");
  const entries: Catalog = ENUM_LABELS[kind];
  return Object.hasOwn(entries, value)
    ? bindCatalog(entries, locale)(value)
    : value;
}

type CountForms = {
  one: Translations;
  other: Translations;
  arabic: Record<"zero" | "two" | "few" | "many", string>;
};

const TASK_FORMS: CountForms = {
  one: [
    "{n} task",
    "{n} tâche",
    "{n} tarea",
    "مهمة واحدة",
    "Kazi {n}",
    "{n} कार्य",
  ],
  other: [
    "{n} tasks",
    "{n} tâches",
    "{n} tareas",
    "{n} مهمة",
    "Kazi {n}",
    "{n} कार्य",
  ],
  arabic: {
    zero: "لا توجد مهام",
    two: "مهمتان",
    few: "{n} مهام",
    many: "{n} مهمة",
  },
};
const CONFLICT_FORMS: CountForms = {
  one: [
    "{n} visible conflict",
    "{n} conflit visible",
    "{n} conflicto visible",
    "تعارض واحد ظاهر",
    "Mgongano {n} unaoonekana",
    "{n} टकराव दिख रहा है",
  ],
  other: [
    "{n} visible conflicts",
    "{n} conflits visibles",
    "{n} conflictos visibles",
    "{n} تعارض ظاهر",
    "Migongano {n} inayoonekana",
    "{n} टकराव दिख रहे हैं",
  ],
  arabic: {
    zero: "لا توجد تعارضات ظاهرة",
    two: "تعارضان ظاهران",
    few: "{n} تعارضات ظاهرة",
    many: "{n} تعارضًا ظاهرًا",
  },
};

function counted(locale: SupportedLocale, count: number, forms: CountForms) {
  const category = new Intl.PluralRules(regionalLocale(locale)).select(count);
  const n = formatNumber(count, locale);
  if (locale === "ar" && category !== "one" && category !== "other") {
    return forms.arabic[category].replace("{n}", n);
  }
  return bindCatalog({ one: forms.one, other: forms.other }, locale)(
    category === "one" ? "one" : "other",
    { n },
  );
}

export function taskCount(locale: SupportedLocale, count: number) {
  return counted(locale, count, TASK_FORMS);
}

export function visibleConflictCount(locale: SupportedLocale, count: number) {
  return counted(locale, count, CONFLICT_FORMS);
}
