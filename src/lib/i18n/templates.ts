import type { SupportedLocale, TemplateLocalization } from "./types";

export const TEMPLATE_COPY: Record<
  string,
  Record<SupportedLocale, TemplateLocalization>
> = {
  blank: {
    en: {
      name: "Blank",
      description: "Start from an empty delivery workspace.",
      sector: "General",
    },
    fr: {
      name: "Vide",
      description: "Commencer avec un espace de travail vide.",
      sector: "Général",
    },
    es: {
      name: "En blanco",
      description: "Comenzar con un espacio de trabajo vacío.",
      sector: "General",
    },
    ar: { name: "فارغ", description: "ابدأ بمساحة عمل فارغة.", sector: "عام" },
    sw: {
      name: "Tupu",
      description: "Anza na eneo la kazi tupu.",
      sector: "Jumla",
    },
    hi: {
      name: "खाली",
      description: "एक खाली कार्यक्षेत्र से शुरू करें।",
      sector: "सामान्य",
    },
  },
  "software-sprint": {
    en: {
      name: "Software Sprint",
      description: "Backlog, implementation, QA, and release scaffolding.",
      sector: "Software",
    },
    fr: {
      name: "Sprint logiciel",
      description: "Tâches en attente, développement, contrôle qualité et préparation de la version.",
      sector: "Logiciel",
    },
    es: {
      name: "Sprint de software",
      description: "Tareas pendientes, implementación, control de calidad y preparación de la versión.",
      sector: "Desarrollo de software",
    },
    ar: {
      name: "سبرنت برمجي",
      description:
        "قائمة بالمهام المتبقية، وتنفيذ البرمجيات، وفحص الجودة، والتحضير للإصدار.",
      sector: "برمجيات",
    },
    sw: {
      name: "Sprint ya programu",
      description: "Kazi zinazosubiri, utekelezaji, ukaguzi wa ubora na maandalizi ya toleo.",
      sector: "Programu",
    },
    hi: {
      name: "सॉफ्टवेयर स्प्रिंट",
      description: "लंबित कार्य, क्रियान्वयन, गुणवत्ता जाँच और रिलीज़ की तैयारी।",
      sector: "सॉफ्टवेयर",
    },
  },
  ngo: {
    en: {
      name: "NGO Program",
      description:
        "Field delivery, donor reporting, and milestone scaffolding.",
      sector: "NGO",
    },
    fr: {
      name: "Programme ONG",
      description: "Travail sur le terrain, rapports aux bailleurs et jalons.",
      sector: "ONG",
    },
    es: {
      name: "Programa ONG",
      description: "Trabajo de campo, reportes a donantes e hitos.",
      sector: "ONG",
    },
    ar: {
      name: "برنامج منظمة غير حكومية",
      description: "تنفيذ ميداني وتقارير مانحين وهيكل معالم.",
      sector: "منظمة",
    },
    sw: {
      name: "Programu ya NGO",
      description:
        "Kazi katika eneo la mradi, ripoti kwa wafadhili na hatua muhimu.",
      sector: "NGO",
    },
    hi: {
      name: "गैर-सरकारी संगठन का कार्यक्रम",
      description: "मैदानी कार्य, दाताओं के लिए रिपोर्ट और मुख्य पड़ाव।",
      sector: "NGO",
    },
  },
  construction: {
    en: {
      name: "Construction Delivery",
      description: "Site planning, procurement, and handover scaffolding.",
      sector: "Construction",
    },
    fr: {
      name: "Livraison d’un chantier",
      description: "Planification de site, achats et remise finale.",
      sector: "Construction",
    },
    es: {
      name: "Entrega de obra",
      description: "Planificación de obra, compras y entrega final.",
      sector: "Construcción",
    },
    ar: {
      name: "تسليم إنشائي",
      description: "تخطيط الموقع والمشتريات وهيكل التسليم.",
      sector: "إنشاءات",
    },
    sw: {
      name: "Utekelezaji wa ujenzi",
      description: "Mipango ya eneo, ununuzi, na kukabidhi mradi.",
      sector: "Ujenzi",
    },
    hi: {
      name: "निर्माण परियोजना",
      description: "निर्माण स्थल की योजना, खरीद और परियोजना सौंपने की तैयारी।",
      sector: "निर्माण",
    },
  },
  agriculture: {
    en: {
      name: "Agriculture Program",
      description: "Season planning, field execution, and harvest reporting.",
      sector: "Agriculture",
    },
    fr: {
      name: "Programme agricole",
      description:
        "Planification de la saison, travail sur le terrain et bilan de la récolte.",
      sector: "Agriculture",
    },
    es: {
      name: "Programa agrícola",
      description:
        "Plan de temporada, ejecución en campo y reporte de cosecha.",
      sector: "Agricultura",
    },
    ar: {
      name: "برنامج زراعي",
      description: "تخطيط الموسم والتنفيذ الحقلي وتقارير الحصاد.",
      sector: "زراعة",
    },
    sw: {
      name: "Programu ya kilimo",
      description:
        "Mipango ya msimu, utekelezaji shambani, na ripoti ya mavuno.",
      sector: "Kilimo",
    },
    hi: {
      name: "कृषि कार्यक्रम",
      description: "खेती के मौसम की योजना, खेत का काम और फसल की रिपोर्ट।",
      sector: "कृषि",
    },
  },
  government: {
    en: {
      name: "Government Delivery",
      description:
        "Approval gates, implementation tracking, and public reporting.",
      sector: "Government",
    },
    fr: {
      name: "Projet d’administration publique",
      description:
        "Étapes d’approbation, suivi de l’exécution et rapports publics.",
      sector: "Gouvernement",
    },
    es: {
      name: "Proyecto de la administración pública",
      description:
        "Aprobaciones, seguimiento de la implementación e informes públicos.",
      sector: "Gobierno",
    },
    ar: {
      name: "تنفيذ حكومي",
      description: "بوابات اعتماد ومتابعة التنفيذ وتقارير عامة.",
      sector: "حكومة",
    },
    sw: {
      name: "Utekelezaji wa serikali",
      description:
        "Hatua za idhini, ufuatiliaji wa utekelezaji, na ripoti za umma.",
      sector: "Serikali",
    },
    hi: {
      name: "सरकारी परियोजना",
      description:
        "मंज़ूरी के चरण, क्रियान्वयन की निगरानी और सार्वजनिक रिपोर्ट।",
      sector: "सरकार",
    },
  },
};
