import type { SupportedLocale } from "./types";

export const TASK_STATUS_LABELS: Record<
  SupportedLocale,
  Record<string, string>
> = {
  en: {
    backlog: "Backlog",
    todo: "Todo",
    in_progress: "In Progress",
    review: "Review",
    done: "Done",
  },
  fr: {
    backlog: "Backlog",
    todo: "A faire",
    in_progress: "En cours",
    review: "Revue",
    done: "Termine",
  },
  es: {
    backlog: "Backlog",
    todo: "Por hacer",
    in_progress: "En progreso",
    review: "Revision",
    done: "Hecho",
  },
  ar: {
    backlog: "المتراكم",
    todo: "للعمل",
    in_progress: "قيد التنفيذ",
    review: "مراجعة",
    done: "مكتمل",
  },
  sw: {
    backlog: "Foleni",
    todo: "Ya kufanya",
    in_progress: "Inaendelea",
    review: "Mapitio",
    done: "Imekamilika",
  },
  hi: {
    backlog: "बैकलॉग",
    todo: "करना है",
    in_progress: "प्रगति में",
    review: "समीक्षा",
    done: "पूर्ण",
  },
};

export const CALENDAR_EVENT_LABELS: Record<
  SupportedLocale,
  Record<string, string>
> = {
  en: {
    task_start: "Task start",
    task_due: "Task due",
    milestone: "Milestone",
    default: "Event",
  },
  fr: {
    task_start: "Debut de tache",
    task_due: "Echeance de tache",
    milestone: "Jalon",
    default: "Evenement",
  },
  es: {
    task_start: "Inicio de tarea",
    task_due: "Vencimiento de tarea",
    milestone: "Hito",
    default: "Evento",
  },
  ar: {
    task_start: "بداية المهمة",
    task_due: "استحقاق المهمة",
    milestone: "معلم",
    default: "حدث",
  },
  sw: {
    task_start: "Mwanzo wa kazi",
    task_due: "Mwisho wa kazi",
    milestone: "Hatua muhimu",
    default: "Tukio",
  },
  hi: {
    task_start: "कार्य आरंभ",
    task_due: "कार्य नियत तिथि",
    milestone: "माइलस्टोन",
    default: "इवेंट",
  },
};
