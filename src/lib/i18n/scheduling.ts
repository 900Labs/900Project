import type { Catalog } from "./ui";

export const SCHEDULING = {
  previousScheduledMonth: [
    "Previous scheduled month",
    "Mois planifié précédent",
    "Mes programado anterior",
    "الشهر السابق الذي يتضمن مواعيد",
    "Mwezi uliopita wenye ratiba",
    "पिछला महीना जिसमें काम तय है",
  ],
  nextScheduledMonth: [
    "Next scheduled month",
    "Mois planifié suivant",
    "Siguiente mes programado",
    "الشهر التالي الذي يتضمن مواعيد",
    "Mwezi unaofuata wenye ratiba",
    "अगला महीना जिसमें काम तय है",
  ],
  emptyMonth: [
    "No dated work this month.",
    "Aucun élément daté ce mois-ci.",
    "No hay tareas ni hitos con fecha este mes.",
    "لا توجد مهام أو مراحل رئيسية مؤرخة هذا الشهر.",
    "Hakuna kazi au hatua muhimu zenye tarehe mwezi huu.",
    "इस महीने किसी कार्य या माइलस्टोन की तारीख तय नहीं है।",
  ],
  compressedTimeline: [
    "The timeline groups dates across a long period. Select a task to edit its dates.",
    "La chronologie regroupe les dates sur une longue période. Sélectionnez une tâche pour modifier ses dates.",
    "La cronología agrupa las fechas de un periodo largo. Selecciona una tarea para editar sus fechas.",
    "يجمع المخطط الزمني التواريخ على مدى فترة طويلة. حدد مهمة لتعديل تواريخها.",
    "Ratiba huweka tarehe za kipindi kirefu katika makundi. Chagua kazi ili kubadili tarehe zake.",
    "समयरेखा लंबी अवधि की तारीखों को समूहों में दिखाती है। तारीखें बदलने के लिए कोई कार्य चुनें।",
  ],
} as const satisfies Catalog;
