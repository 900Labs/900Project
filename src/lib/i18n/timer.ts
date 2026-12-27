import type { Catalog } from "./ui";

export const TIMER = {
  taskDetails: [
    "Task details",
    "Détails de la tâche",
    "Detalles de la tarea",
    "تفاصيل المهمة",
    "Maelezo ya kazi",
    "कार्य का विवरण",
  ],
  elapsed: [
    "Elapsed time",
    "Temps écoulé",
    "Tiempo transcurrido",
    "الوقت المنقضي",
    "Muda uliopita",
    "बीता समय",
  ],
  saved: [
    "Time entry saved",
    "Suivi du temps enregistré",
    "Registro de tiempo guardado",
    "تم حفظ سجل الوقت",
    "Rekodi ya muda imehifadhiwa",
    "समय प्रविष्टि सहेजी गई",
  ],
  reportRefreshFailed: [
    "Refresh the project to update its reports.",
    "Actualisez le projet pour mettre à jour ses rapports.",
    "Actualiza el proyecto para poner al día sus informes.",
    "حدّث المشروع لتحديث تقاريره.",
    "Onyesha upya mradi ili kusasisha ripoti zake.",
    "रिपोर्ट अपडेट करने के लिए प्रोजेक्ट रीफ़्रेश करें।",
  ],
} as const satisfies Catalog;
