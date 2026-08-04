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
      sector: "General",
    },
    es: {
      name: "En blanco",
      description: "Comenzar con un espacio de trabajo vacio.",
      sector: "General",
    },
    ar: { name: "فارغ", description: "ابدأ بمساحة عمل فارغة.", sector: "عام" },
    sw: {
      name: "Tupu",
      description: "Anza na workspace tupu ya utoaji.",
      sector: "Jumla",
    },
    hi: {
      name: "खाली",
      description: "खाली डिलीवरी वर्कस्पेस से शुरू करें।",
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
      description: "Backlog, implementation, QA et base de release.",
      sector: "Logiciel",
    },
    es: {
      name: "Sprint de software",
      description: "Backlog, implementacion, QA y base de release.",
      sector: "Software",
    },
    ar: {
      name: "سبرنت برمجي",
      description: "تراكم وتنفيذ وضمان جودة وهيكل إصدار.",
      sector: "برمجيات",
    },
    sw: {
      name: "Sprint ya programu",
      description: "Backlog, utekelezaji, QA, na msingi wa release.",
      sector: "Programu",
    },
    hi: {
      name: "सॉफ्टवेयर स्प्रिंट",
      description: "बैकलॉग, इम्प्लीमेंटेशन, QA और रिलीज आधार।",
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
      description: "Execution terrain, reporting bailleur et jalons.",
      sector: "ONG",
    },
    es: {
      name: "Programa ONG",
      description: "Trabajo de campo, reportes a donantes y jalones.",
      sector: "ONG",
    },
    ar: {
      name: "برنامج منظمة",
      description: "تنفيذ ميداني وتقارير مانحين وهيكل معالم.",
      sector: "منظمة",
    },
    sw: {
      name: "Programu ya NGO",
      description:
        "Utekelezaji wa shambani, ripoti za wafadhili, na hatua muhimu.",
      sector: "NGO",
    },
    hi: {
      name: "NGO कार्यक्रम",
      description: "मैदानी कार्य, दाता रिपोर्टिंग, और माइलस्टोन ढांचा।",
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
      name: "Livraison construction",
      description: "Planification de site, achats et remise finale.",
      sector: "Construction",
    },
    es: {
      name: "Entrega de construccion",
      description: "Planificacion de obra, compras y entrega final.",
      sector: "Construccion",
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
      name: "निर्माण डिलीवरी",
      description: "साइट योजना, खरीद, और हैंडओवर ढांचा।",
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
        "Planification de saison, execution terrain et rapport de recolte.",
      sector: "Agriculture",
    },
    es: {
      name: "Programa agricola",
      description:
        "Plan de temporada, ejecucion en campo y reporte de cosecha.",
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
      description: "मौसम योजना, फील्ड कार्यान्वयन, और फसल रिपोर्टिंग।",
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
      name: "Livraison gouvernementale",
      description:
        "Etapes d'approbation, suivi d'execution et reporting public.",
      sector: "Gouvernement",
    },
    es: {
      name: "Entrega gubernamental",
      description:
        "Aprobaciones, seguimiento de implementacion y reporte publico.",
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
      name: "सरकारी डिलीवरी",
      description:
        "अनुमोदन चरण, कार्यान्वयन ट्रैकिंग, और सार्वजनिक रिपोर्टिंग।",
      sector: "सरकार",
    },
  },
};
