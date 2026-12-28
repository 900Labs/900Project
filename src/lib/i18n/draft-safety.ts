import type { SupportedLocale } from "../i18n";

type DraftSafetyCopy = {
  title: string;
  projectDescription: string;
  workspaceDescription: string;
  cancel: string;
  discard: string;
};

export const DRAFT_SAFETY_COPY: Record<SupportedLocale, DraftSafetyCopy> = {
  en: {
    title: "Discard unsaved changes?",
    projectDescription: "Unsaved changes for this project will be discarded.",
    workspaceDescription:
      "Unsaved changes in this workspace will be discarded.",
    cancel: "Keep editing",
    discard: "Discard and continue",
  },
  fr: {
    title: "Abandonner les modifications non enregistrées ?",
    projectDescription:
      "Les modifications non enregistrées de ce projet seront perdues.",
    workspaceDescription:
      "Les modifications non enregistrées de cet espace de travail seront perdues.",
    cancel: "Continuer la modification",
    discard: "Abandonner et continuer",
  },
  es: {
    title: "¿Descartar los cambios sin guardar?",
    projectDescription:
      "Se descartarán los cambios sin guardar de este proyecto.",
    workspaceDescription:
      "Se descartarán los cambios sin guardar de este espacio de trabajo.",
    cancel: "Seguir editando",
    discard: "Descartar y continuar",
  },
  ar: {
    title: "هل تريد تجاهل التغييرات غير المحفوظة؟",
    projectDescription: "سيتم تجاهل التغييرات غير المحفوظة في هذا المشروع.",
    workspaceDescription:
      "سيتم تجاهل التغييرات غير المحفوظة في مساحة العمل هذه.",
    cancel: "متابعة التحرير",
    discard: "تجاهل ومتابعة",
  },
  sw: {
    title: "Ungependa kuondoa mabadiliko ambayo hayajahifadhiwa?",
    projectDescription:
      "Mabadiliko ambayo hayajahifadhiwa katika mradi huu yataondolewa.",
    workspaceDescription:
      "Mabadiliko ambayo hayajahifadhiwa katika eneo hili la kazi yataondolewa.",
    cancel: "Endelea kuhariri",
    discard: "Ondoa na uendelee",
  },
  hi: {
    title: "बिना सहेजे गए बदलाव हटाएँ?",
    projectDescription: "इस प्रोजेक्ट के बिना सहेजे गए बदलाव हटा दिए जाएँगे।",
    workspaceDescription:
      "इस कार्यक्षेत्र के बिना सहेजे गए बदलाव हटा दिए जाएँगे।",
    cancel: "संपादन जारी रखें",
    discard: "हटाएँ और आगे बढ़ें",
  },
};
