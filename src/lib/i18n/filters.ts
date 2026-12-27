import type { Catalog } from "./ui";

export const FILTERS = {
  resetAll: [
    "Reset all",
    "Tout réinitialiser",
    "Restablecer todo",
    "إعادة ضبط الكل",
    "Weka upya vyote",
    "सभी रीसेट करें",
  ],
  remove: [
    "Remove filter · {filter}",
    "Supprimer le filtre · {filter}",
    "Quitar filtro · {filter}",
    "إزالة عامل التصفية · {filter}",
    "Ondoa kichujio · {filter}",
    "फ़िल्टर हटाएँ · {filter}",
  ],
  searchMatches: [
    "Search matches",
    "Résultats de recherche",
    "Resultados de búsqueda",
    "نتائج البحث",
    "Matokeo ya utafutaji",
    "खोज के नतीजे",
  ],
  matchingTasks: [
    "Matching tasks",
    "Tâches correspondantes",
    "Tareas coincidentes",
    "المهام المطابقة",
    "Kazi zinazolingana",
    "मेल खाने वाले कार्य",
  ],
  parentContext: [
    "Parent shown for context",
    "Tâche parente affichée pour le contexte",
    "Tarea principal visible como referencia",
    "مهمة رئيسية معروضة لتوضيح السياق",
    "Kazi kuu imeonyeshwa kwa ufafanuzi",
    "संदर्भ के लिए मूल कार्य दिखाया गया है",
  ],
  searchFailed: [
    "Search failed. Try again or reset the filters.",
    "La recherche a échoué. Réessayez ou réinitialisez les filtres.",
    "No se pudo buscar. Inténtalo de nuevo o restablece los filtros.",
    "تعذّر البحث. أعد المحاولة أو أعد ضبط عوامل التصفية.",
    "Utafutaji umeshindikana. Jaribu tena au weka upya vichujio.",
    "खोज पूरी नहीं हुई। फिर कोशिश करें या फ़िल्टर रीसेट करें।",
  ],
} satisfies Catalog;
