export const LOCALE_OPTIONS = [
  { value: "en", label: "English" },
  { value: "fr", label: "Francais" }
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
  | "settings.workspaceLockHelp";

const MESSAGES: Record<SupportedLocale, Record<MessageKey, string>> = {
  en: {
    "sidebar.lede":
      "Sprint 7 hardens the MVP with workspace locking, tighter desktop permissions, English and French shell copy, and release scaffolding on top of the offline planning core.",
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
    "hero.title": "MVP hardening, lock screen, and release scaffolding",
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
      "The current Sprint 7 language pack covers the main shell and Gantt headers, with English fallback for any untranslated copy.",
    "settings.workspaceLock": "Workspace lock",
    "settings.workspaceLockHelp":
      "The PIN hash is stored only in the local workspace settings table and the shell blocks all workspace commands while locked."
  },
  fr: {
    "sidebar.lede":
      "Le sprint 7 renforce le MVP avec le verrouillage de l'espace de travail, des permissions desktop plus strictes, une interface anglaise et francaise, et les bases du flux de release.",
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
    "hero.title": "Durcissement MVP, ecran de verrouillage et base de release",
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
      "Le pack linguistique du sprint 7 couvre la coque principale et les en-tetes Gantt, avec repli vers l'anglais pour le reste.",
    "settings.workspaceLock": "Verrouillage",
    "settings.workspaceLockHelp":
      "Le hachage du PIN reste uniquement dans la table locale `app_settings` et l'application bloque toutes les commandes du workspace tant qu'il est verrouille."
  }
};

export function normalizeLocale(value: string | null | undefined): SupportedLocale {
  return value === "fr" ? "fr" : "en";
}

export function translate(locale: string | null | undefined, key: MessageKey): string {
  const normalizedLocale = normalizeLocale(locale);
  return MESSAGES[normalizedLocale][key] ?? MESSAGES.en[key] ?? key;
}
