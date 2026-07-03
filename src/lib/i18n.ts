export const LOCALE_OPTIONS = [
  { value: "en", label: "English" },
  { value: "fr", label: "Francais" },
  { value: "es", label: "Espanol" },
  { value: "ar", label: "العربية" },
  { value: "sw", label: "Kiswahili" },
  { value: "hi", label: "हिन्दी" },
] as const;

export type SupportedLocale = (typeof LOCALE_OPTIONS)[number]["value"];

type MessageKey =
  | "sidebar.lede"
  | "workspace.create"
  | "workspace.open"
  | "workspace.sqlitePath"
  | "workspace.encrypt"
  | "workspace.passphrase"
  | "workspace.fileDialogHint"
  | "common.create"
  | "common.open"
  | "common.browse"
  | "common.locked"
  | "common.loading"
  | "common.none"
  | "common.clear"
  | "common.save"
  | "error.title"
  | "status.open"
  | "status.closed"
  | "hero.title"
  | "overview.deviceId"
  | "overview.workspace"
  | "overview.projects"
  | "overview.tasks"
  | "overview.notOpen"
  | "overview.emptyHint"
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
  | "updater.title"
  | "updater.note"
  | "updater.currentVersion"
  | "updater.platform"
  | "updater.check"
  | "updater.install"
  | "updater.restart"
  | "updater.availableVersion"
  | "updater.notes"
  | "updater.publishedAt"
  | "updater.noUpdate"
  | "updater.ready"
  | "updater.installed"
  | "updater.disabledMissingPublicKey"
  | "updater.disabledMissingEndpoints"
  | "updater.disabledWindowsOfflineVariant"
  | "attachments.title"
  | "attachments.sourcePath"
  | "attachments.fileName"
  | "attachments.linkTask"
  | "attachments.projectLevel"
  | "attachments.deletedTask"
  | "attachments.reassignHint"
  | "attachments.reassignTask"
  | "attachments.add"
  | "attachments.empty"
  | "attachments.storagePath"
  | "attachments.bundleNote"
  | "attachments.open"
  | "attachments.showInFolder"
  | "attachments.preview"
  | "attachments.previewTooLarge"
  | "attachments.previewUnsupported"
  | "attachments.previewArchive"
  | "attachments.previewOfficeDocument"
  | "attachments.previewMediaFile"
  | "attachments.previewBinaryText"
  | "attachments.previewTruncated"
  | "exports.pdfTitle"
  | "exports.outputPath"
  | "exports.pdfButton"
  | "exports.pdfNote"
  | "exports.pdfPlaceholder"
  | "exports.pdfProjectRequired"
  | "exports.pdfPathRequired"
  | "exports.reportCsvPath"
  | "exports.reportCsvButton"
  | "exports.reportNote"
  | "transfer.title"
  | "transfer.backupPath"
  | "transfer.backupButton"
  | "transfer.supportBundlePath"
  | "transfer.supportBundleButton"
  | "transfer.bundleExportPath"
  | "transfer.bundleExportButton"
  | "transfer.bundleImportPath"
  | "transfer.bundleImportButton"
  | "transfer.supportBundleNote"
  | "transfer.note"
  | "transfer.importReportTitle"
  | "transfer.project"
  | "transfer.appliedEntities"
  | "transfer.skippedEntities"
  | "transfer.importedHistory"
  | "transfer.resolvedEntities"
  | "transfer.conflictCount"
  | "transfer.importNoConflicts"
  | "transfer.importBlocked"
  | "transfer.importGuidance"
  | "transfer.importEmpty"
  | "transfer.keepLocal"
  | "transfer.keepLocalFile"
  | "transfer.useIncoming"
  | "transfer.useIncomingFile"
  | "transfer.bulkHybridAttachmentHint"
  | "transfer.focusFiltersTitle"
  | "transfer.focusFiltersGuidance"
  | "transfer.entityFilterLabel"
  | "transfer.entityFilterAll"
  | "transfer.attachmentFilterLabel"
  | "transfer.attachmentFilterAll"
  | "transfer.attachmentFilterAny"
  | "transfer.attachmentFilterLocal"
  | "transfer.attachmentFilterIncoming"
  | "transfer.attachmentFilterCompare"
  | "transfer.attachmentFilterHybrid"
  | "transfer.focusFilterEmpty"
  | "transfer.resetFocusFilters"
  | "transfer.focusFiltersActive"
  | "transfer.reviewModeLabel"
  | "transfer.reviewUnresolvedOnly"
  | "transfer.reviewSelectedOnly"
  | "transfer.reviewAllConflicts"
  | "transfer.unresolvedReviewComplete"
  | "transfer.selectedReviewEmpty"
  | "transfer.unresolvedInGroup"
  | "transfer.selectedInGroup"
  | "transfer.resetSelections"
  | "transfer.clearGroupSelections"
  | "transfer.clearSelection"
  | "transfer.groupActionsLabel"
  | "transfer.conflictActionsLabel"
  | "transfer.detailsActionsLabel"
  | "transfer.applyResolutions"
  | "transfer.resolutionProgress"
  | "transfer.resolutionReady"
  | "transfer.resolutionPending"
  | "transfer.visibleConflicts"
  | "transfer.selectionAuditTitle"
  | "transfer.selectionAuditGuidance"
  | "transfer.handoffTitle"
  | "transfer.handoffGuidance"
  | "transfer.handoffOutputPath"
  | "transfer.copyHandoffSummary"
  | "transfer.exportHandoffJson"
  | "transfer.handoffSummaryLabel"
  | "transfer.handoffSummaryCopied"
  | "transfer.handoffSelectedResolutions"
  | "transfer.handoffRemainingConflicts"
  | "transfer.handoffResolutionList"
  | "transfer.localVersion"
  | "transfer.incomingVersion"
  | "transfer.viewDetails"
  | "transfer.detailsEmpty"
  | "transfer.localValue"
  | "transfer.incomingValue"
  | "transfer.focusRecord"
  | "transfer.deletedState"
  | "transfer.compareVersions"
  | "transfer.attachmentSameContent"
  | "transfer.attachmentContentChanged"
  | "transfer.attachmentRenameOnly"
  | "transfer.attachmentScopeOnly"
  | "transfer.attachmentMetadataChanged"
  | "dialog.workspaceCreate"
  | "dialog.workspaceOpen"
  | "dialog.attachmentOpen"
  | "dialog.pdfSave"
  | "dialog.reportCsvSave"
  | "dialog.backupSave"
  | "dialog.supportBundleSave"
  | "dialog.bundleExport"
  | "dialog.bundleImport"
  | "dialog.importReviewHandoffSave"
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
      "Sprint 19 adds field-level import conflict details and local record jump actions on top of the reviewed retry workflow.",
    "workspace.create": "Create workspace",
    "workspace.open": "Open workspace",
    "workspace.sqlitePath": "SQLite path",
    "workspace.encrypt": "Encrypt with SQLCipher",
    "workspace.passphrase": "Passphrase",
    "workspace.fileDialogHint":
      "Use a native file dialog or type a path directly.",
    "common.create": "Create",
    "common.open": "Open",
    "common.browse": "Browse",
    "common.locked": "Locked",
    "common.loading": "Loading...",
    "common.none": "none",
    "common.clear": "Clear",
    "common.save": "Save",
    "error.title": "Last error",
    "status.open": "Workspace open",
    "status.closed": "No workspace open",
    "hero.title": "Field-level conflict detail for bundle imports",
    "overview.deviceId": "Device ID",
    "overview.workspace": "Workspace",
    "overview.projects": "Projects",
    "overview.tasks": "Tasks",
    "overview.notOpen": "Not open",
    "overview.emptyHint": "Create or open a workspace to start.",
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
      "Sprint 19 extends the locale pack across conflict-detail labels, side-by-side values, and record focus actions.",
    "settings.workspaceLock": "Workspace lock",
    "settings.workspaceLockHelp":
      "The PIN hash is stored only in the local workspace settings table and the shell blocks all workspace commands while locked.",
    "updater.title": "Updates",
    "updater.note":
      "Sprint 24 wires the signed desktop release feed into the shell. Offline Windows builds stay intentionally updater-disabled.",
    "updater.currentVersion": "Current version",
    "updater.platform": "Platform",
    "updater.check": "Check for updates",
    "updater.install": "Install update",
    "updater.restart": "Restart app",
    "updater.availableVersion": "Available version",
    "updater.notes": "Release notes",
    "updater.publishedAt": "Published",
    "updater.noUpdate":
      "No newer release is available for this build right now.",
    "updater.ready":
      "An update is available. Install it now or continue working and apply it later.",
    "updater.installed":
      "The update has been installed. Restart the app to finish applying it.",
    "updater.disabledMissingPublicKey":
      "This build cannot verify updater signatures because no public key was embedded.",
    "updater.disabledMissingEndpoints":
      "This build does not have any updater endpoints configured.",
    "updater.disabledWindowsOfflineVariant":
      "The offline Windows installer intentionally disables in-app updates.",
    "attachments.title": "Attachments",
    "attachments.sourcePath": "Source file path",
    "attachments.fileName": "Display name",
    "attachments.linkTask": "Link to task",
    "attachments.projectLevel": "Project-level attachment",
    "attachments.deletedTask": "Linked task was deleted",
    "attachments.reassignHint":
      "Reassign this attachment to a live task or keep it at the project level.",
    "attachments.reassignTask": "Reassign task",
    "attachments.add": "Add attachment",
    "attachments.empty": "No attachments stored for this project yet.",
    "attachments.storagePath": "Stored at",
    "attachments.bundleNote":
      "Bundles now carry attachment metadata plus deduplicated content-addressed blobs for live attachments.",
    "attachments.open": "Open",
    "attachments.showInFolder": "Show in folder",
    "attachments.preview": "Preview",
    "attachments.previewTooLarge":
      "Inline preview is unavailable because this file is too large to render locally.",
    "attachments.previewUnsupported":
      "Inline preview is unavailable for this file type.",
    "attachments.previewArchive":
      "Inline preview is unavailable for archive files. Use Open or Show in folder for inspection.",
    "attachments.previewOfficeDocument":
      "Inline preview is unavailable for office documents. Use Open to inspect the original file.",
    "attachments.previewMediaFile":
      "Inline preview is unavailable for audio or video files in this desktop shell.",
    "attachments.previewBinaryText":
      "This text preview includes replacement characters because the file is not valid UTF-8.",
    "attachments.previewTruncated": "Preview truncated to the first 128 KB.",
    "exports.pdfTitle": "Project PDF pack",
    "exports.outputPath": "PDF pack path",
    "exports.pdfButton": "Export project PDF pack",
    "exports.pdfNote":
      "Exports the offline Rust-rendered project PDF pack with report, list, board, and timeline views.",
    "exports.pdfPlaceholder": "/path/to/export/project-pdf-pack.pdf",
    "exports.pdfProjectRequired":
      "Select a project before exporting the PDF pack.",
    "exports.pdfPathRequired": "PDF pack output path is required.",
    "exports.reportCsvPath": "Report CSV path",
    "exports.reportCsvButton": "Export report CSV",
    "exports.reportNote":
      "Sprint 12 routes PDF, CSV, bundle, backup, and attachment flows through native desktop dialogs.",
    "transfer.title": "Backup and transfer",
    "transfer.backupPath": "Workspace backup path",
    "transfer.backupButton": "Backup workspace",
    "transfer.supportBundlePath": "Support bundle path",
    "transfer.supportBundleButton": "Export support bundle",
    "transfer.bundleExportPath": "`.900proj` export path",
    "transfer.bundleExportButton": "Export project bundle",
    "transfer.bundleImportPath": "`.900proj` import path",
    "transfer.bundleImportButton": "Import project bundle",
    "transfer.supportBundleNote":
      "Exports a deterministic, redacted maintainer JSON with safe app, workspace, updater, and repo-evidence summaries only.",
    "transfer.note":
      "Bundle import validates the manifest, checksum, and attachment blobs before any write is committed.",
    "transfer.importReportTitle": "Import report",
    "transfer.project": "Project",
    "transfer.appliedEntities": "Applied entities",
    "transfer.skippedEntities": "Skipped entities",
    "transfer.importedHistory": "Imported history",
    "transfer.resolvedEntities": "Resolved entities",
    "transfer.conflictCount": "Conflicts",
    "transfer.importNoConflicts":
      "Import completed with no detected conflicts.",
    "transfer.importBlocked":
      "Import was blocked because conflicting history was detected. No partial writes were committed.",
    "transfer.importGuidance":
      "Choose keep-local or use-incoming actions below, then retry the same bundle import to apply every selected resolution in one transaction.",
    "transfer.importEmpty":
      "Bundle import results and conflict summaries appear here.",
    "transfer.keepLocal": "Keep local",
    "transfer.keepLocalFile": "Keep local file",
    "transfer.useIncoming": "Use incoming",
    "transfer.useIncomingFile": "Use incoming file",
    "transfer.bulkHybridAttachmentHint":
      "File-level bulk actions apply only to eligible attachment conflicts in this group.",
    "transfer.focusFiltersTitle": "Focus filters",
    "transfer.focusFiltersGuidance":
      "Narrow the current review queue by entity type or attachment capability without changing the pending retry payload.",
    "transfer.entityFilterLabel": "Entity type",
    "transfer.entityFilterAll": "All entity types",
    "transfer.attachmentFilterLabel": "Attachment capability",
    "transfer.attachmentFilterAll": "All conflict capabilities",
    "transfer.attachmentFilterAny": "Any attachment conflict",
    "transfer.attachmentFilterLocal": "Local attachment actions available",
    "transfer.attachmentFilterIncoming":
      "Incoming attachment actions available",
    "transfer.attachmentFilterCompare": "Both attachment versions available",
    "transfer.attachmentFilterHybrid": "Hybrid file actions available",
    "transfer.focusFilterEmpty":
      "No conflicts match the current focus filters.",
    "transfer.resetFocusFilters": "Reset focus filters",
    "transfer.focusFiltersActive": "Focus filters are active.",
    "transfer.reviewModeLabel": "Review queue mode",
    "transfer.reviewUnresolvedOnly": "Unresolved only",
    "transfer.reviewSelectedOnly": "Selected only",
    "transfer.reviewAllConflicts": "All conflicts",
    "transfer.unresolvedReviewComplete":
      "Every conflict currently has a selection. Switch back to all conflicts to review earlier choices before retrying the import.",
    "transfer.selectedReviewEmpty":
      "No conflicts are selected yet. Choose resolutions from the unresolved or full queue to review the retry payload here.",
    "transfer.unresolvedInGroup": "unresolved in this group",
    "transfer.selectedInGroup": "already selected",
    "transfer.resetSelections": "Reset selections",
    "transfer.groupActionsLabel": "group actions",
    "transfer.conflictActionsLabel": "conflict actions",
    "transfer.detailsActionsLabel": "detail actions",
    "transfer.clearGroupSelections": "Clear selected group actions",
    "transfer.clearSelection": "Clear selection",
    "transfer.applyResolutions": "Retry import with selections",
    "transfer.resolutionProgress": "conflicts selected",
    "transfer.resolutionReady":
      "All conflicts have a selected action. Retry the import to apply them together.",
    "transfer.resolutionPending":
      "Select one action for each conflict before retrying the import.",
    "transfer.visibleConflicts": "visible conflicts",
    "transfer.selectionAuditTitle": "Pending retry payload",
    "transfer.selectionAuditGuidance":
      "This strategy summary is derived from the same explicit selections that will be sent back with the retry request.",
    "transfer.handoffTitle": "Review handoff",
    "transfer.handoffGuidance":
      "Copy a read-only summary or export the same selected resolutions and summary as a backend-written JSON handoff artifact.",
    "transfer.handoffOutputPath": "Handoff export path",
    "transfer.copyHandoffSummary": "Copy handoff summary",
    "transfer.exportHandoffJson": "Export handoff JSON",
    "transfer.handoffSummaryLabel": "Read-only handoff summary",
    "transfer.handoffSummaryCopied": "Handoff summary copied to the clipboard.",
    "transfer.handoffSelectedResolutions": "Selected resolutions",
    "transfer.handoffRemainingConflicts": "Remaining unresolved conflicts",
    "transfer.handoffResolutionList": "Reviewed resolutions",
    "transfer.localVersion": "local",
    "transfer.incomingVersion": "incoming",
    "transfer.viewDetails": "View conflict details",
    "transfer.detailsEmpty":
      "No field-level differences were captured for this conflict.",
    "transfer.localValue": "Local value",
    "transfer.incomingValue": "Incoming value",
    "transfer.focusRecord": "Open local record",
    "transfer.deletedState": "Deleted",
    "transfer.compareVersions": "Compare versions",
    "transfer.attachmentSameContent":
      "Both versions point to the same file contents.",
    "transfer.attachmentContentChanged":
      "The incoming attachment changes the stored file contents.",
    "transfer.attachmentRenameOnly": "Only the attachment name changed.",
    "transfer.attachmentScopeOnly": "Only the task placement changed.",
    "transfer.attachmentMetadataChanged": "Only attachment metadata changed.",
    "dialog.workspaceCreate": "Choose a new workspace file",
    "dialog.workspaceOpen": "Choose an existing workspace file",
    "dialog.attachmentOpen": "Choose a source file to attach",
    "dialog.pdfSave": "Choose a project PDF pack path",
    "dialog.reportCsvSave": "Choose a CSV export path",
    "dialog.backupSave": "Choose a workspace backup path",
    "dialog.supportBundleSave": "Choose a support bundle path",
    "dialog.bundleExport": "Choose a bundle export path",
    "dialog.bundleImport": "Choose a bundle to import",
    "dialog.importReviewHandoffSave": "Choose an import review handoff path",
    "templates.title": "Templates",
    "template.custom": "Custom",
    "template.noneSelected": "Not selected",
  },
  fr: {
    "sidebar.lede":
      "Le sprint 19 ajoute les details de conflit champ par champ et des actions pour ouvrir l'enregistrement local apres revision.",
    "workspace.create": "Creer un espace de travail",
    "workspace.open": "Ouvrir un espace de travail",
    "workspace.sqlitePath": "Chemin SQLite",
    "workspace.encrypt": "Chiffrer avec SQLCipher",
    "workspace.passphrase": "Phrase secrete",
    "workspace.fileDialogHint":
      "Utilisez un dialogue natif ou saisissez le chemin directement.",
    "common.create": "Creer",
    "common.open": "Ouvrir",
    "common.browse": "Parcourir",
    "common.locked": "Verrouille",
    "common.loading": "Chargement...",
    "common.none": "aucun",
    "common.clear": "Effacer",
    "common.save": "Enregistrer",
    "error.title": "Derniere erreur",
    "status.open": "Espace de travail ouvert",
    "status.closed": "Aucun espace de travail ouvert",
    "hero.title":
      "Details de conflit champ par champ pour les imports de bundle",
    "overview.deviceId": "ID appareil",
    "overview.workspace": "Espace de travail",
    "overview.projects": "Projets",
    "overview.tasks": "Taches",
    "overview.notOpen": "Non ouvert",
    "overview.emptyHint": "Creez ou ouvrez un espace pour commencer.",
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
      "Le sprint 19 etend la localisation aux details de conflit, aux valeurs cote a cote et aux actions d'ouverture d'enregistrement.",
    "settings.workspaceLock": "Verrouillage",
    "settings.workspaceLockHelp":
      "Le hachage du PIN reste uniquement dans la table locale `app_settings` et l'application bloque toutes les commandes du workspace tant qu'il est verrouille.",
    "updater.title": "Mises a jour",
    "updater.note":
      "Le sprint 24 relie le flux de publication signe a l'application. La version Windows hors ligne garde volontairement le client de mise a jour desactive.",
    "updater.currentVersion": "Version actuelle",
    "updater.platform": "Plateforme",
    "updater.check": "Verifier les mises a jour",
    "updater.install": "Installer la mise a jour",
    "updater.restart": "Redemarrer l'application",
    "updater.availableVersion": "Version disponible",
    "updater.notes": "Notes de version",
    "updater.publishedAt": "Publiee le",
    "updater.noUpdate":
      "Aucune version plus recente n'est disponible pour cette build.",
    "updater.ready":
      "Une mise a jour est disponible. Installez-la maintenant ou plus tard.",
    "updater.installed":
      "La mise a jour est installee. Redemarrez l'application pour terminer.",
    "updater.disabledMissingPublicKey":
      "Cette build ne peut pas verifier les signatures de mise a jour car aucune cle publique n'est integree.",
    "updater.disabledMissingEndpoints":
      "Cette build n'a aucun point de terminaison de mise a jour configure.",
    "updater.disabledWindowsOfflineVariant":
      "L'installateur Windows hors ligne desactive volontairement les mises a jour integrees.",
    "attachments.title": "Pieces jointes",
    "attachments.sourcePath": "Chemin du fichier source",
    "attachments.fileName": "Nom affiche",
    "attachments.linkTask": "Lier a la tache",
    "attachments.projectLevel": "Piece jointe au niveau projet",
    "attachments.deletedTask": "La tache liee a ete supprimee",
    "attachments.reassignHint":
      "Reassignez cette piece jointe a une tache active ou gardez-la au niveau projet.",
    "attachments.reassignTask": "Reaffecter la tache",
    "attachments.add": "Ajouter la piece jointe",
    "attachments.empty": "Aucune piece jointe pour ce projet.",
    "attachments.storagePath": "Stocke dans",
    "attachments.bundleNote":
      "Les bundles transportent maintenant les metadonnees des pieces jointes et les blobs adresses par contenu pour les fichiers actifs.",
    "attachments.open": "Ouvrir",
    "attachments.showInFolder": "Montrer dans le dossier",
    "attachments.preview": "Apercu",
    "attachments.previewTooLarge":
      "L'aperçu integre est indisponible car ce fichier est trop volumineux pour un rendu local.",
    "attachments.previewUnsupported":
      "L'aperçu integre n'est pas disponible pour ce type de fichier.",
    "attachments.previewArchive":
      "L'aperçu integre n'est pas disponible pour les archives. Utilisez Ouvrir ou Montrer dans le dossier.",
    "attachments.previewOfficeDocument":
      "L'aperçu integre n'est pas disponible pour les documents bureautiques. Utilisez Ouvrir pour voir le fichier d'origine.",
    "attachments.previewMediaFile":
      "L'aperçu integre n'est pas disponible pour les fichiers audio ou video dans ce shell desktop.",
    "attachments.previewBinaryText":
      "Cet apercu texte contient des caracteres de remplacement car le fichier n'est pas en UTF-8 valide.",
    "attachments.previewTruncated": "Apercu tronque aux 128 Ko initiaux.",
    "exports.pdfTitle": "Pack PDF du projet",
    "exports.outputPath": "Chemin du pack PDF",
    "exports.pdfButton": "Exporter le pack PDF du projet",
    "exports.pdfNote":
      "Exporte le pack PDF du projet rendu hors ligne par Rust avec les vues rapport, liste, tableau et chronologie.",
    "exports.pdfPlaceholder": "/path/to/export/project-pdf-pack.pdf",
    "exports.pdfProjectRequired":
      "Selectionnez un projet avant d'exporter le pack PDF.",
    "exports.pdfPathRequired": "Le chemin du pack PDF est obligatoire.",
    "exports.reportCsvPath": "Chemin du CSV rapport",
    "exports.reportCsvButton": "Exporter le CSV rapport",
    "exports.reportNote":
      "Le sprint 12 fait passer PDF, CSV, bundle, sauvegarde et pieces jointes par des dialogues natifs.",
    "transfer.title": "Sauvegarde et transfert",
    "transfer.backupPath": "Chemin de sauvegarde workspace",
    "transfer.backupButton": "Sauvegarder le workspace",
    "transfer.supportBundlePath": "Chemin du bundle support",
    "transfer.supportBundleButton": "Exporter le bundle support",
    "transfer.bundleExportPath": "Chemin d'export `.900proj`",
    "transfer.bundleExportButton": "Exporter le bundle projet",
    "transfer.bundleImportPath": "Chemin d'import `.900proj`",
    "transfer.bundleImportButton": "Importer le bundle projet",
    "transfer.supportBundleNote":
      "Exporte un JSON mainteneur deterministe et expurge avec seulement des resumes surs de l'application, du workspace, du module de mise a jour et des preuves du depot.",
    "transfer.note":
      "L'import bundle valide le manifeste, la somme de controle et les blobs avant toute ecriture.",
    "transfer.importReportTitle": "Rapport d'import",
    "transfer.project": "Projet",
    "transfer.appliedEntities": "Entites appliquees",
    "transfer.skippedEntities": "Entites ignorees",
    "transfer.importedHistory": "Historique importe",
    "transfer.resolvedEntities": "Entites resolues",
    "transfer.conflictCount": "Conflits",
    "transfer.importNoConflicts": "Import termine sans conflit detecte.",
    "transfer.importBlocked":
      "L'import a ete bloque car un historique divergent a ete detecte. Aucune ecriture partielle n'a ete validee.",
    "transfer.importGuidance":
      "Choisissez ci-dessous de garder le local ou d'utiliser l'entrant, puis relancez le meme import pour appliquer tous les choix dans une seule transaction.",
    "transfer.importEmpty":
      "Les resultats d'import et les resumes de conflit apparaissent ici.",
    "transfer.keepLocal": "Garder local",
    "transfer.keepLocalFile": "Garder le fichier local",
    "transfer.useIncoming": "Utiliser entrant",
    "transfer.useIncomingFile": "Utiliser le fichier entrant",
    "transfer.bulkHybridAttachmentHint":
      "Les actions de groupe sur le fichier ne s'appliquent qu'aux conflits de piece jointe eligibles dans ce groupe.",
    "transfer.focusFiltersTitle": "Filtres de focus",
    "transfer.focusFiltersGuidance":
      "Reduisez la file de revision par type d'entite ou capacite de piece jointe sans changer la charge utile de relance en attente.",
    "transfer.entityFilterLabel": "Type d'entite",
    "transfer.entityFilterAll": "Tous les types d'entite",
    "transfer.attachmentFilterLabel": "Capacite de piece jointe",
    "transfer.attachmentFilterAll": "Toutes les capacites de conflit",
    "transfer.attachmentFilterAny": "Tout conflit de piece jointe",
    "transfer.attachmentFilterLocal":
      "Actions de piece jointe locale disponibles",
    "transfer.attachmentFilterIncoming":
      "Actions de piece jointe entrante disponibles",
    "transfer.attachmentFilterCompare":
      "Deux versions de piece jointe disponibles",
    "transfer.attachmentFilterHybrid":
      "Actions hybrides de fichier disponibles",
    "transfer.focusFilterEmpty":
      "Aucun conflit ne correspond aux filtres de focus actuels.",
    "transfer.resetFocusFilters": "Reinitialiser les filtres de focus",
    "transfer.focusFiltersActive": "Les filtres de focus sont actifs.",
    "transfer.reviewModeLabel": "Mode de file de revision",
    "transfer.reviewUnresolvedOnly": "Non resolus seulement",
    "transfer.reviewSelectedOnly": "Selectionnes seulement",
    "transfer.reviewAllConflicts": "Tous les conflits",
    "transfer.unresolvedReviewComplete":
      "Chaque conflit a actuellement un choix. Revenez a tous les conflits pour revoir les decisions precedentes avant de relancer l'import.",
    "transfer.selectedReviewEmpty":
      "Aucun conflit n'a encore de choix. Choisissez des resolutions depuis la file non resolue ou complete pour revoir ici la charge utile de reprise.",
    "transfer.unresolvedInGroup": "non resolus dans ce groupe",
    "transfer.selectedInGroup": "deja selectionnes",
    "transfer.resetSelections": "Reinitialiser les choix",
    "transfer.groupActionsLabel": "actions du groupe",
    "transfer.conflictActionsLabel": "actions du conflit",
    "transfer.detailsActionsLabel": "actions du detail",
    "transfer.clearGroupSelections": "Effacer les choix du groupe",
    "transfer.clearSelection": "Effacer le choix",
    "transfer.applyResolutions": "Relancer l'import avec les choix",
    "transfer.resolutionProgress": "conflits selectionnes",
    "transfer.resolutionReady":
      "Tous les conflits ont une action choisie. Relancez l'import pour les appliquer ensemble.",
    "transfer.resolutionPending":
      "Choisissez une action pour chaque conflit avant de relancer l'import.",
    "transfer.visibleConflicts": "conflits visibles",
    "transfer.selectionAuditTitle": "Charge utile du nouvel essai",
    "transfer.selectionAuditGuidance":
      "Ce resume par strategie est derive des memes choix explicites qui seront renvoyes avec la nouvelle tentative.",
    "transfer.handoffTitle": "Transmission de revue",
    "transfer.handoffGuidance":
      "Copiez un resume en lecture seule ou exportez les memes resolutions choisies et leur resume dans un artefact JSON ecrit par le backend.",
    "transfer.handoffOutputPath": "Chemin d'export de transmission",
    "transfer.copyHandoffSummary": "Copier le resume de transmission",
    "transfer.exportHandoffJson": "Exporter le JSON de transmission",
    "transfer.handoffSummaryLabel": "Resume de transmission en lecture seule",
    "transfer.handoffSummaryCopied":
      "Le resume de transmission a ete copie dans le presse-papiers.",
    "transfer.handoffSelectedResolutions": "Resolutions choisies",
    "transfer.handoffRemainingConflicts": "Conflits non resolus restants",
    "transfer.handoffResolutionList": "Resolutions revues",
    "transfer.localVersion": "locale",
    "transfer.incomingVersion": "entrante",
    "transfer.viewDetails": "Voir les details du conflit",
    "transfer.detailsEmpty":
      "Aucune difference de champ n'a ete capturee pour ce conflit.",
    "transfer.localValue": "Valeur locale",
    "transfer.incomingValue": "Valeur entrante",
    "transfer.focusRecord": "Ouvrir l'enregistrement local",
    "transfer.deletedState": "Supprime",
    "transfer.compareVersions": "Comparer versions",
    "transfer.attachmentSameContent":
      "Les deux versions pointent vers le meme contenu de fichier.",
    "transfer.attachmentContentChanged":
      "L'attachement entrant change le contenu du fichier stocke.",
    "transfer.attachmentRenameOnly": "Seul le nom du fichier a change.",
    "transfer.attachmentScopeOnly": "Seul le rattachement a la tache a change.",
    "transfer.attachmentMetadataChanged":
      "Seules les metadonnees de l'attachement ont change.",
    "dialog.workspaceCreate": "Choisir un nouveau fichier workspace",
    "dialog.workspaceOpen": "Choisir un fichier workspace existant",
    "dialog.attachmentOpen": "Choisir un fichier source a joindre",
    "dialog.pdfSave": "Choisir un chemin de pack PDF du projet",
    "dialog.reportCsvSave": "Choisir un chemin CSV",
    "dialog.backupSave": "Choisir un chemin de sauvegarde",
    "dialog.supportBundleSave": "Choisir un chemin pour le bundle support",
    "dialog.bundleExport": "Choisir un chemin de bundle",
    "dialog.bundleImport": "Choisir un bundle a importer",
    "dialog.importReviewHandoffSave":
      "Choisir un chemin de transmission de revue",
    "templates.title": "Modeles",
    "template.custom": "Personnalise",
    "template.noneSelected": "Aucune selection",
  },
  es: {
    "sidebar.lede":
      "El sprint 19 agrega detalles de conflicto por campo y acciones para abrir el registro local sobre el flujo de reintento ya revisado.",
    "workspace.create": "Crear espacio de trabajo",
    "workspace.open": "Abrir espacio de trabajo",
    "workspace.sqlitePath": "Ruta SQLite",
    "workspace.encrypt": "Cifrar con SQLCipher",
    "workspace.passphrase": "Contrasena",
    "workspace.fileDialogHint":
      "Usa un dialogo nativo o escribe la ruta directamente.",
    "common.create": "Crear",
    "common.open": "Abrir",
    "common.browse": "Examinar",
    "common.locked": "Bloqueado",
    "common.loading": "Cargando...",
    "common.none": "ninguno",
    "common.clear": "Limpiar",
    "common.save": "Guardar",
    "error.title": "Ultimo error",
    "status.open": "Espacio de trabajo abierto",
    "status.closed": "No hay espacio de trabajo abierto",
    "hero.title":
      "Detalle de conflicto por campo para importaciones de bundles",
    "overview.deviceId": "ID del dispositivo",
    "overview.workspace": "Espacio de trabajo",
    "overview.projects": "Proyectos",
    "overview.tasks": "Tareas",
    "overview.notOpen": "No abierto",
    "overview.emptyHint": "Crea o abre un espacio para empezar.",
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
      "El sprint 19 amplia el catalogo a etiquetas de conflicto, valores lado a lado y acciones para abrir registros.",
    "settings.workspaceLock": "Bloqueo del espacio",
    "settings.workspaceLockHelp":
      "El hash del PIN solo se guarda en la tabla local de configuracion y la interfaz bloquea todos los comandos del espacio mientras esta bloqueado.",
    "updater.title": "Actualizaciones",
    "updater.note":
      "El sprint 24 conecta el feed firmado de lanzamientos de escritorio con la aplicacion. La variante Windows offline mantiene el actualizador deshabilitado a proposito.",
    "updater.currentVersion": "Version actual",
    "updater.platform": "Plataforma",
    "updater.check": "Buscar actualizaciones",
    "updater.install": "Instalar actualizacion",
    "updater.restart": "Reiniciar aplicacion",
    "updater.availableVersion": "Version disponible",
    "updater.notes": "Notas de version",
    "updater.publishedAt": "Publicada",
    "updater.noUpdate":
      "No hay una version mas reciente disponible para esta build.",
    "updater.ready":
      "Hay una actualizacion disponible. Puedes instalarla ahora o mas tarde.",
    "updater.installed":
      "La actualizacion se instalo. Reinicia la aplicacion para terminar.",
    "updater.disabledMissingPublicKey":
      "Esta build no puede verificar firmas de actualizacion porque no incluye clave publica.",
    "updater.disabledMissingEndpoints":
      "Esta build no tiene endpoints de actualizacion configurados.",
    "updater.disabledWindowsOfflineVariant":
      "El instalador Windows offline desactiva adrede las actualizaciones integradas.",
    "attachments.title": "Adjuntos",
    "attachments.sourcePath": "Ruta del archivo origen",
    "attachments.fileName": "Nombre visible",
    "attachments.linkTask": "Vincular a tarea",
    "attachments.projectLevel": "Adjunto a nivel de proyecto",
    "attachments.deletedTask": "La tarea vinculada fue eliminada",
    "attachments.reassignHint":
      "Reasigna este adjunto a una tarea activa o mantenlo al nivel del proyecto.",
    "attachments.reassignTask": "Reasignar tarea",
    "attachments.add": "Agregar adjunto",
    "attachments.empty": "Todavia no hay adjuntos para este proyecto.",
    "attachments.storagePath": "Guardado en",
    "attachments.bundleNote":
      "Los bundles ahora incluyen metadatos de adjuntos y blobs deduplicados direccionados por contenido para adjuntos activos.",
    "attachments.open": "Abrir",
    "attachments.showInFolder": "Mostrar en carpeta",
    "attachments.preview": "Vista previa",
    "attachments.previewTooLarge":
      "La vista previa integrada no esta disponible porque este archivo es demasiado grande para renderizarlo localmente.",
    "attachments.previewUnsupported":
      "La vista previa integrada no esta disponible para este tipo de archivo.",
    "attachments.previewArchive":
      "La vista previa integrada no esta disponible para archivos comprimidos. Usa Abrir o Mostrar en carpeta para revisarlos.",
    "attachments.previewOfficeDocument":
      "La vista previa integrada no esta disponible para documentos de oficina. Usa Abrir para inspeccionar el archivo original.",
    "attachments.previewMediaFile":
      "La vista previa integrada no esta disponible para archivos de audio o video en este shell de escritorio.",
    "attachments.previewBinaryText":
      "Esta vista previa de texto incluye caracteres de reemplazo porque el archivo no es UTF-8 valido.",
    "attachments.previewTruncated":
      "Vista previa truncada a los primeros 128 KB.",
    "exports.pdfTitle": "Paquete PDF del proyecto",
    "exports.outputPath": "Ruta del paquete PDF",
    "exports.pdfButton": "Exportar paquete PDF del proyecto",
    "exports.pdfNote":
      "Exporta el paquete PDF del proyecto renderizado offline en Rust con vistas de reporte, lista, tablero y cronograma.",
    "exports.pdfPlaceholder": "/path/to/export/project-pdf-pack.pdf",
    "exports.pdfProjectRequired":
      "Selecciona un proyecto antes de exportar el paquete PDF.",
    "exports.pdfPathRequired":
      "La ruta del paquete PDF es obligatoria.",
    "exports.reportCsvPath": "Ruta del CSV del reporte",
    "exports.reportCsvButton": "Exportar CSV del reporte",
    "exports.reportNote":
      "El sprint 12 lleva PDF, CSV, bundle, backup y adjuntos a dialogos nativos del escritorio.",
    "transfer.title": "Respaldo y transferencia",
    "transfer.backupPath": "Ruta del respaldo del espacio",
    "transfer.backupButton": "Respaldar espacio",
    "transfer.supportBundlePath": "Ruta del bundle de soporte",
    "transfer.supportBundleButton": "Exportar bundle de soporte",
    "transfer.bundleExportPath": "Ruta de exportacion `.900proj`",
    "transfer.bundleExportButton": "Exportar bundle del proyecto",
    "transfer.bundleImportPath": "Ruta de importacion `.900proj`",
    "transfer.bundleImportButton": "Importar bundle del proyecto",
    "transfer.supportBundleNote":
      "Exporta un JSON determinista y redactado para mantenimiento con solo resumenes seguros de app, workspace, updater y evidencia del repo.",
    "transfer.note":
      "La importacion valida manifiesto, checksum y blobs adjuntos antes de confirmar cualquier escritura.",
    "transfer.importReportTitle": "Reporte de importacion",
    "transfer.project": "Proyecto",
    "transfer.appliedEntities": "Entidades aplicadas",
    "transfer.skippedEntities": "Entidades omitidas",
    "transfer.importedHistory": "Historial importado",
    "transfer.resolvedEntities": "Entidades resueltas",
    "transfer.conflictCount": "Conflictos",
    "transfer.importNoConflicts":
      "La importacion termino sin conflictos detectados.",
    "transfer.importBlocked":
      "La importacion fue bloqueada porque se detecto historial en conflicto. No se confirmaron escrituras parciales.",
    "transfer.importGuidance":
      "Elige abajo conservar lo local o usar lo entrante y luego repite la misma importacion para aplicar todas las decisiones en una sola transaccion.",
    "transfer.importEmpty":
      "Los resultados de importacion y los resumenes de conflicto apareceran aqui.",
    "transfer.keepLocal": "Conservar local",
    "transfer.keepLocalFile": "Conservar archivo local",
    "transfer.useIncoming": "Usar entrante",
    "transfer.useIncomingFile": "Usar archivo entrante",
    "transfer.bulkHybridAttachmentHint":
      "Las acciones masivas a nivel de archivo solo se aplican a conflictos de adjuntos elegibles en este grupo.",
    "transfer.focusFiltersTitle": "Filtros de enfoque",
    "transfer.focusFiltersGuidance":
      "Reduzca la cola de revision actual por tipo de entidad o capacidad de adjunto sin cambiar la carga pendiente del reintento.",
    "transfer.entityFilterLabel": "Tipo de entidad",
    "transfer.entityFilterAll": "Todos los tipos de entidad",
    "transfer.attachmentFilterLabel": "Capacidad de adjunto",
    "transfer.attachmentFilterAll": "Todas las capacidades de conflicto",
    "transfer.attachmentFilterAny": "Cualquier conflicto de adjunto",
    "transfer.attachmentFilterLocal": "Acciones de adjunto local disponibles",
    "transfer.attachmentFilterIncoming":
      "Acciones de adjunto entrante disponibles",
    "transfer.attachmentFilterCompare":
      "Ambas versiones del adjunto disponibles",
    "transfer.attachmentFilterHybrid":
      "Acciones hibridas de archivo disponibles",
    "transfer.focusFilterEmpty":
      "Ningun conflicto coincide con los filtros de enfoque actuales.",
    "transfer.resetFocusFilters": "Restablecer filtros de enfoque",
    "transfer.focusFiltersActive": "Los filtros de enfoque estan activos.",
    "transfer.reviewModeLabel": "Modo de la cola de revision",
    "transfer.reviewUnresolvedOnly": "Solo sin resolver",
    "transfer.reviewSelectedOnly": "Solo seleccionados",
    "transfer.reviewAllConflicts": "Todos los conflictos",
    "transfer.unresolvedReviewComplete":
      "Cada conflicto ya tiene una decision. Vuelve a todos los conflictos para revisar elecciones anteriores antes de reintentar la importacion.",
    "transfer.selectedReviewEmpty":
      "Todavia no hay conflictos seleccionados. Elige resoluciones desde la cola sin resolver o completa para revisar aqui la carga del reintento.",
    "transfer.unresolvedInGroup": "sin resolver en este grupo",
    "transfer.selectedInGroup": "ya seleccionados",
    "transfer.resetSelections": "Restablecer decisiones",
    "transfer.groupActionsLabel": "acciones del grupo",
    "transfer.conflictActionsLabel": "acciones del conflicto",
    "transfer.detailsActionsLabel": "acciones del detalle",
    "transfer.clearGroupSelections": "Limpiar decisiones del grupo",
    "transfer.clearSelection": "Limpiar decision",
    "transfer.applyResolutions": "Reintentar importacion con decisiones",
    "transfer.resolutionProgress": "conflictos seleccionados",
    "transfer.resolutionReady":
      "Todos los conflictos tienen una accion elegida. Reintenta la importacion para aplicarlas juntas.",
    "transfer.resolutionPending":
      "Elige una accion para cada conflicto antes de reintentar la importacion.",
    "transfer.visibleConflicts": "conflictos visibles",
    "transfer.selectionAuditTitle": "Carga pendiente del reintento",
    "transfer.selectionAuditGuidance":
      "Este resumen por estrategia se deriva de las mismas selecciones explicitas que se enviaran con el reintento.",
    "transfer.handoffTitle": "Entrega de revision",
    "transfer.handoffGuidance":
      "Copia un resumen de solo lectura o exporta las mismas resoluciones elegidas y su resumen en un artefacto JSON escrito por el backend.",
    "transfer.handoffOutputPath": "Ruta de exportacion de entrega",
    "transfer.copyHandoffSummary": "Copiar resumen de entrega",
    "transfer.exportHandoffJson": "Exportar JSON de entrega",
    "transfer.handoffSummaryLabel": "Resumen de entrega solo lectura",
    "transfer.handoffSummaryCopied":
      "El resumen de entrega se copio al portapapeles.",
    "transfer.handoffSelectedResolutions": "Resoluciones seleccionadas",
    "transfer.handoffRemainingConflicts": "Conflictos sin resolver restantes",
    "transfer.handoffResolutionList": "Resoluciones revisadas",
    "transfer.localVersion": "local",
    "transfer.incomingVersion": "entrante",
    "transfer.viewDetails": "Ver detalles del conflicto",
    "transfer.detailsEmpty":
      "No se registraron diferencias de campos para este conflicto.",
    "transfer.localValue": "Valor local",
    "transfer.incomingValue": "Valor entrante",
    "transfer.focusRecord": "Abrir registro local",
    "transfer.deletedState": "Eliminado",
    "transfer.compareVersions": "Comparar versiones",
    "transfer.attachmentSameContent":
      "Ambas versiones apuntan al mismo contenido de archivo.",
    "transfer.attachmentContentChanged":
      "El adjunto entrante cambia el contenido almacenado.",
    "transfer.attachmentRenameOnly": "Solo cambio el nombre del adjunto.",
    "transfer.attachmentScopeOnly": "Solo cambio la asignacion a la tarea.",
    "transfer.attachmentMetadataChanged":
      "Solo cambiaron los metadatos del adjunto.",
    "dialog.workspaceCreate": "Elegir un nuevo archivo de espacio",
    "dialog.workspaceOpen": "Elegir un archivo de espacio existente",
    "dialog.attachmentOpen": "Elegir un archivo fuente para adjuntar",
    "dialog.pdfSave": "Elegir una ruta del paquete PDF del proyecto",
    "dialog.reportCsvSave": "Elegir una ruta CSV",
    "dialog.backupSave": "Elegir una ruta de respaldo",
    "dialog.supportBundleSave": "Elegir una ruta para el bundle de soporte",
    "dialog.bundleExport": "Elegir una ruta de bundle",
    "dialog.bundleImport": "Elegir un bundle para importar",
    "dialog.importReviewHandoffSave": "Elegir una ruta de entrega de revision",
    "templates.title": "Plantillas",
    "template.custom": "Personalizado",
    "template.noneSelected": "No seleccionado",
  },
  ar: {
    "sidebar.lede":
      "يضيف السبرنت 19 تفاصيل تعارض على مستوى الحقول وازرارا لفتح السجل المحلي فوق مسار اعادة المحاولة المراجع.",
    "workspace.create": "إنشاء مساحة عمل",
    "workspace.open": "فتح مساحة عمل",
    "workspace.sqlitePath": "مسار SQLite",
    "workspace.encrypt": "تشفير باستخدام SQLCipher",
    "workspace.passphrase": "عبارة المرور",
    "workspace.fileDialogHint":
      "استخدم حوار ملفات اصليا او اكتب المسار مباشرة.",
    "common.create": "إنشاء",
    "common.open": "فتح",
    "common.browse": "استعراض",
    "common.locked": "مقفل",
    "common.loading": "جار التحميل...",
    "common.none": "لا يوجد",
    "common.clear": "مسح",
    "common.save": "حفظ",
    "error.title": "اخر خطا",
    "status.open": "مساحة العمل مفتوحة",
    "status.closed": "لا توجد مساحة عمل مفتوحة",
    "hero.title": "تفاصيل تعارض على مستوى الحقول لاستيراد الحزم",
    "overview.deviceId": "معرف الجهاز",
    "overview.workspace": "مساحة العمل",
    "overview.projects": "المشروعات",
    "overview.tasks": "المهام",
    "overview.notOpen": "غير مفتوحة",
    "overview.emptyHint": "انشئ مساحة عمل او افتحها للبدء.",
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
      "يوسع السبرنت 19 الترجمة لتشمل تسميات تفاصيل التعارض والقيم المتقابلة وازرار فتح السجل.",
    "settings.workspaceLock": "قفل مساحة العمل",
    "settings.workspaceLockHelp":
      "يتم حفظ تجزئة رمز PIN في جدول الإعدادات المحلي فقط وتمنع الواجهة كل أوامر مساحة العمل أثناء القفل.",
    "updater.title": "التحديثات",
    "updater.note":
      "يوصل السبرنت 24 موجز الإصدارات الموقعة بواجهة التطبيق. ويظل إصدار Windows غير المتصل معطلا للتحديثات داخل التطبيق عن قصد.",
    "updater.currentVersion": "الإصدار الحالي",
    "updater.platform": "المنصة",
    "updater.check": "التحقق من التحديثات",
    "updater.install": "تثبيت التحديث",
    "updater.restart": "إعادة تشغيل التطبيق",
    "updater.availableVersion": "الإصدار المتاح",
    "updater.notes": "ملاحظات الإصدار",
    "updater.publishedAt": "تاريخ النشر",
    "updater.noUpdate": "لا يوجد إصدار أحدث متاح لهذا البناء حاليا.",
    "updater.ready":
      "يوجد تحديث متاح. يمكنك تثبيته الآن أو متابعة العمل وتطبيقه لاحقا.",
    "updater.installed": "تم تثبيت التحديث. أعد تشغيل التطبيق لإكمال التطبيق.",
    "updater.disabledMissingPublicKey":
      "لا يستطيع هذا البناء التحقق من توقيعات التحديث لأنه لا يحتوي على مفتاح عام مضمن.",
    "updater.disabledMissingEndpoints":
      "لا توجد نقاط نهاية مهيأة للتحديث في هذا البناء.",
    "updater.disabledWindowsOfflineVariant":
      "يعطل مثبت Windows غير المتصل التحديثات داخل التطبيق عن قصد.",
    "attachments.title": "المرفقات",
    "attachments.sourcePath": "مسار الملف المصدر",
    "attachments.fileName": "اسم العرض",
    "attachments.linkTask": "الربط بمهمة",
    "attachments.projectLevel": "مرفق على مستوى المشروع",
    "attachments.deletedTask": "تم حذف المهمة المرتبطة",
    "attachments.reassignHint":
      "أعد ربط هذا المرفق بمهمة نشطة أو اتركه على مستوى المشروع.",
    "attachments.reassignTask": "إعادة تعيين المهمة",
    "attachments.add": "إضافة مرفق",
    "attachments.empty": "لا توجد مرفقات محفوظة لهذا المشروع بعد.",
    "attachments.storagePath": "المسار المخزن",
    "attachments.bundleNote":
      "أصبحت الحزم تحمل بيانات المرفقات الوصفية مع ملفات المحتوى المعنونة بالمحتوى للمرفقات النشطة.",
    "attachments.open": "فتح",
    "attachments.showInFolder": "إظهار في المجلد",
    "attachments.preview": "معاينة",
    "attachments.previewTooLarge":
      "المعاينة المضمنة غير متاحة لأن هذا الملف كبير جدا على العرض المحلي.",
    "attachments.previewUnsupported":
      "المعاينة المضمنة غير متاحة لهذا النوع من الملفات.",
    "attachments.previewArchive":
      "المعاينة المضمنة غير متاحة لملفات الارشيف. استخدم فتح أو إظهار في المجلد للفحص.",
    "attachments.previewOfficeDocument":
      "المعاينة المضمنة غير متاحة لمستندات المكتب. استخدم فتح لمراجعة الملف الاصلي.",
    "attachments.previewMediaFile":
      "المعاينة المضمنة غير متاحة لملفات الصوت أو الفيديو في هذا الغلاف المكتبي.",
    "attachments.previewBinaryText":
      "تحتوي معاينة النص هذه على محارف بديلة لأن الملف ليس UTF-8 صالحا.",
    "attachments.previewTruncated": "تم اقتطاع المعاينة إلى أول 128 كيلوبايت.",
    "exports.pdfTitle": "حزمة PDF للمشروع",
    "exports.outputPath": "مسار حزمة PDF",
    "exports.pdfButton": "تصدير حزمة PDF للمشروع",
    "exports.pdfNote":
      "يصدر حزمة PDF للمشروع المولدة محليا عبر Rust مع طرق عرض التقرير والقائمة واللوحة والمخطط الزمني.",
    "exports.pdfPlaceholder": "/path/to/export/project-pdf-pack.pdf",
    "exports.pdfProjectRequired":
      "اختر مشروعا قبل تصدير حزمة PDF.",
    "exports.pdfPathRequired": "مسار حزمة PDF مطلوب.",
    "exports.reportCsvPath": "مسار CSV التقرير",
    "exports.reportCsvButton": "تصدير CSV التقرير",
    "exports.reportNote":
      "ينقل السبرنت 12 PDF وCSV والحزم والنسخ الاحتياطي والمرفقات الى حوارات سطح مكتب اصلية.",
    "transfer.title": "نسخ احتياطي ونقل",
    "transfer.backupPath": "مسار النسخة الاحتياطية",
    "transfer.backupButton": "نسخ مساحة العمل احتياطيا",
    "transfer.supportBundlePath": "مسار حزمة الدعم",
    "transfer.supportBundleButton": "تصدير حزمة الدعم",
    "transfer.bundleExportPath": "مسار تصدير `.900proj`",
    "transfer.bundleExportButton": "تصدير حزمة المشروع",
    "transfer.bundleImportPath": "مسار استيراد `.900proj`",
    "transfer.bundleImportButton": "استيراد حزمة المشروع",
    "transfer.supportBundleNote":
      "يصدر ملف JSON حتميا ومنقحا للصيانة يتضمن فقط ملخصات آمنة عن التطبيق ومساحة العمل والمحدث وادلة المستودع.",
    "transfer.note":
      "يتحقق الاستيراد من البيان والمجموع الاختباري وملفات المرفقات قبل اعتماد اي كتابة.",
    "transfer.importReportTitle": "تقرير الاستيراد",
    "transfer.project": "المشروع",
    "transfer.appliedEntities": "السجلات المطبقة",
    "transfer.skippedEntities": "السجلات المتخطاة",
    "transfer.importedHistory": "السجل المستورد",
    "transfer.resolvedEntities": "السجلات المحلولة",
    "transfer.conflictCount": "التعارضات",
    "transfer.importNoConflicts": "اكتمل الاستيراد بدون تعارضات مكتشفة.",
    "transfer.importBlocked":
      "تم ايقاف الاستيراد بسبب سجل متعارض. لم يتم اعتماد اي كتابة جزئية.",
    "transfer.importGuidance":
      "اختر ادناه الاحتفاظ بالمحلي او استخدام الوارد ثم اعد نفس الاستيراد لتطبيق كل القرارات في معاملة واحدة.",
    "transfer.importEmpty": "ستظهر هنا نتائج الاستيراد وملخصات التعارض.",
    "transfer.keepLocal": "الاحتفاظ بالمحلي",
    "transfer.keepLocalFile": "الاحتفاظ بالملف المحلي",
    "transfer.useIncoming": "استخدام الوارد",
    "transfer.useIncomingFile": "استخدام الملف الوارد",
    "transfer.bulkHybridAttachmentHint":
      "تنطبق اجراءات الملفات المجمعة فقط على تعارضات المرفقات المؤهلة داخل هذه المجموعة.",
    "transfer.focusFiltersTitle": "مرشحات التركيز",
    "transfer.focusFiltersGuidance":
      "ضيّق قائمة المراجعة الحالية حسب نوع الكيان او قدرات المرفق من دون تغيير حمولة اعادة المحاولة المعلقة.",
    "transfer.entityFilterLabel": "نوع الكيان",
    "transfer.entityFilterAll": "كل انواع الكيانات",
    "transfer.attachmentFilterLabel": "قدرات المرفق",
    "transfer.attachmentFilterAll": "كل قدرات التعارض",
    "transfer.attachmentFilterAny": "اي تعارض مرفق",
    "transfer.attachmentFilterLocal": "تتوفر اجراءات المرفق المحلي",
    "transfer.attachmentFilterIncoming": "تتوفر اجراءات المرفق الوارد",
    "transfer.attachmentFilterCompare": "نسختا المرفق متاحتان",
    "transfer.attachmentFilterHybrid": "تتوفر اجراءات الملف الهجينة",
    "transfer.focusFilterEmpty":
      "لا توجد تعارضات تطابق مرشحات التركيز الحالية.",
    "transfer.resetFocusFilters": "اعادة تعيين مرشحات التركيز",
    "transfer.focusFiltersActive": "مرشحات التركيز مفعلة.",
    "transfer.reviewModeLabel": "وضع قائمة المراجعة",
    "transfer.reviewUnresolvedOnly": "غير المحلول فقط",
    "transfer.reviewSelectedOnly": "المحدد فقط",
    "transfer.reviewAllConflicts": "كل التعارضات",
    "transfer.unresolvedReviewComplete":
      "كل تعارض لديه اختيار حاليا. ارجع الى كل التعارضات لمراجعة الاختيارات السابقة قبل اعادة الاستيراد.",
    "transfer.selectedReviewEmpty":
      "لا توجد تعارضات محددة بعد. اختر القرارات من قائمة غير المحلول او القائمة الكاملة لمراجعة حمولة اعادة المحاولة هنا.",
    "transfer.unresolvedInGroup": "غير محلول في هذه المجموعة",
    "transfer.selectedInGroup": "تم اختياره بالفعل",
    "transfer.resetSelections": "اعادة تعيين الاختيارات",
    "transfer.groupActionsLabel": "اجراءات المجموعة",
    "transfer.conflictActionsLabel": "اجراءات التعارض",
    "transfer.detailsActionsLabel": "اجراءات التفاصيل",
    "transfer.clearGroupSelections": "مسح اختيارات المجموعة",
    "transfer.clearSelection": "مسح الاختيار",
    "transfer.applyResolutions": "اعادة الاستيراد بالاختيارات",
    "transfer.resolutionProgress": "تعارضات محددة",
    "transfer.resolutionReady":
      "كل التعارضات لها اجراء محدد. اعد الاستيراد لتطبيقها معا.",
    "transfer.resolutionPending": "اختر اجراء لكل تعارض قبل اعادة الاستيراد.",
    "transfer.visibleConflicts": "تعارضات ظاهرة",
    "transfer.selectionAuditTitle": "حمولة اعادة المحاولة المعلقة",
    "transfer.selectionAuditGuidance":
      "هذا الملخص حسب الاستراتيجية مشتق من نفس الاختيارات الصريحة التي سترسل مع طلب اعادة المحاولة.",
    "transfer.handoffTitle": "تسليم المراجعة",
    "transfer.handoffGuidance":
      "انسخ ملخصا للقراءة فقط او صدر نفس القرارات المختارة وملخصها في ملف JSON يكتبه الجانب الخلفي.",
    "transfer.handoffOutputPath": "مسار تصدير التسليم",
    "transfer.copyHandoffSummary": "انسخ ملخص التسليم",
    "transfer.exportHandoffJson": "صدر JSON للتسليم",
    "transfer.handoffSummaryLabel": "ملخص تسليم للقراءة فقط",
    "transfer.handoffSummaryCopied": "تم نسخ ملخص التسليم الى الحافظة.",
    "transfer.handoffSelectedResolutions": "القرارات المختارة",
    "transfer.handoffRemainingConflicts": "التعارضات غير المحلولة المتبقية",
    "transfer.handoffResolutionList": "القرارات التي تمت مراجعتها",
    "transfer.localVersion": "المحلي",
    "transfer.incomingVersion": "الوارد",
    "transfer.viewDetails": "عرض تفاصيل التعارض",
    "transfer.detailsEmpty": "لم يتم تسجيل فروق على مستوى الحقول لهذا التعارض.",
    "transfer.localValue": "القيمة المحلية",
    "transfer.incomingValue": "القيمة الواردة",
    "transfer.focusRecord": "فتح السجل المحلي",
    "transfer.deletedState": "محذوف",
    "transfer.compareVersions": "قارن النسختين",
    "transfer.attachmentSameContent":
      "كلتا النسختين تشيران الى نفس محتوى الملف.",
    "transfer.attachmentContentChanged":
      "المرفق الوارد يغير محتوى الملف المخزن.",
    "transfer.attachmentRenameOnly": "تغير اسم المرفق فقط.",
    "transfer.attachmentScopeOnly": "تغير ربط المهمة فقط.",
    "transfer.attachmentMetadataChanged": "تغيرت بيانات المرفق فقط.",
    "dialog.workspaceCreate": "اختر ملف مساحة عمل جديدا",
    "dialog.workspaceOpen": "اختر ملف مساحة عمل موجودا",
    "dialog.attachmentOpen": "اختر ملفا لاضافته كمرفق",
    "dialog.pdfSave": "اختر مسار حزمة PDF للمشروع",
    "dialog.reportCsvSave": "اختر مسار CSV",
    "dialog.backupSave": "اختر مسار النسخة الاحتياطية",
    "dialog.supportBundleSave": "اختر مسار حزمة الدعم",
    "dialog.bundleExport": "اختر مسار تصدير الحزمة",
    "dialog.bundleImport": "اختر حزمة لاستيرادها",
    "dialog.importReviewHandoffSave": "اختر مسار تسليم مراجعة الاستيراد",
    "templates.title": "القوالب",
    "template.custom": "مخصص",
    "template.noneSelected": "غير محدد",
  },
  sw: {
    "sidebar.lede":
      "Sprint 19 inaongeza maelezo ya mgongano kwa kila sehemu na vitendo vya kufungua rekodi ya hapa juu ya njia ya kurudia iliyokwisha kaguziwa.",
    "workspace.create": "Unda workspace",
    "workspace.open": "Fungua workspace",
    "workspace.sqlitePath": "Njia ya SQLite",
    "workspace.encrypt": "Funga kwa SQLCipher",
    "workspace.passphrase": "Nenosiri",
    "workspace.fileDialogHint":
      "Tumia dirisha la faili asilia au andika njia moja kwa moja.",
    "common.create": "Unda",
    "common.open": "Fungua",
    "common.browse": "Vinjari",
    "common.locked": "Imefungwa",
    "common.loading": "Inapakia...",
    "common.none": "hakuna",
    "common.clear": "Futa",
    "common.save": "Hifadhi",
    "error.title": "Hitilafu ya mwisho",
    "status.open": "Workspace imefunguliwa",
    "status.closed": "Hakuna workspace iliyofunguliwa",
    "hero.title": "Maelezo ya mgongano kwa kila sehemu kwa uingizaji wa bundle",
    "overview.deviceId": "Kitambulisho cha kifaa",
    "overview.workspace": "Workspace",
    "overview.projects": "Miradi",
    "overview.tasks": "Kazi",
    "overview.notOpen": "Haijafunguliwa",
    "overview.emptyHint": "Unda au fungua workspace ili kuanza.",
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
      "Sprint 19 inaongeza tafsiri kwa lebo za maelezo ya mgongano, thamani za pande mbili, na vitendo vya kufungua rekodi.",
    "settings.workspaceLock": "Kufuli ya workspace",
    "settings.workspaceLockHelp":
      "Hash ya PIN huhifadhiwa tu kwenye jedwali la mipangilio ya ndani na shell huzuia amri zote za workspace wakati imefungwa.",
    "updater.title": "Masasisho",
    "updater.note":
      "Sprint 24 inaunganisha feed iliyosainiwa ya matoleo ya desktop kwenye shell. Toleo la Windows offline linaacha updater ya ndani ikiwa imezimwa kwa makusudi.",
    "updater.currentVersion": "Toleo la sasa",
    "updater.platform": "Jukwaa",
    "updater.check": "Angalia masasisho",
    "updater.install": "Sakinisha sasisho",
    "updater.restart": "Anzisha upya programu",
    "updater.availableVersion": "Toleo linalopatikana",
    "updater.notes": "Maelezo ya toleo",
    "updater.publishedAt": "Limechapishwa",
    "updater.noUpdate":
      "Hakuna toleo jipya zaidi linalopatikana kwa build hii sasa hivi.",
    "updater.ready":
      "Sasisho linapatikana. Lisakinishe sasa au endelea kufanya kazi uweke baadaye.",
    "updater.installed":
      "Sasisho limesakinishwa. Anzisha upya programu kukamilisha utekelezaji.",
    "updater.disabledMissingPublicKey":
      "Build hii haiwezi kuthibitisha sahihi za sasisho kwa sababu hakuna ufunguo wa umma uliowekwa ndani.",
    "updater.disabledMissingEndpoints":
      "Build hii haina endpoints zozote za updater zilizosanidiwa.",
    "updater.disabledWindowsOfflineVariant":
      "Kisakinishi cha Windows offline huzima masasisho ya ndani kwa makusudi.",
    "attachments.title": "Viambatisho",
    "attachments.sourcePath": "Njia ya faili chanzo",
    "attachments.fileName": "Jina la kuonyesha",
    "attachments.linkTask": "Unganisha kwa kazi",
    "attachments.projectLevel": "Kiambatisho cha ngazi ya mradi",
    "attachments.deletedTask": "Kazi iliyounganishwa ilifutwa",
    "attachments.reassignHint":
      "Hamisha kiambatisho hiki hadi kazi hai au ukihifadhi kwenye ngazi ya mradi.",
    "attachments.reassignTask": "Hamisha kazi",
    "attachments.add": "Ongeza kiambatisho",
    "attachments.empty": "Bado hakuna viambatisho kwa mradi huu.",
    "attachments.storagePath": "Imehifadhiwa katika",
    "attachments.bundleNote":
      "Bundle sasa hubeba metadata ya viambatisho na blobs zilizopunguzwa kwa anwani ya maudhui kwa viambatisho hai.",
    "attachments.open": "Fungua",
    "attachments.showInFolder": "Onyesha kwenye folda",
    "attachments.preview": "Hakiki",
    "attachments.previewTooLarge":
      "Hakiki ya ndani haipatikani kwa sababu faili hili ni kubwa mno kulionyesha ndani ya programu.",
    "attachments.previewUnsupported":
      "Hakiki ya ndani haipatikani kwa aina hii ya faili.",
    "attachments.previewArchive":
      "Hakiki ya ndani haipatikani kwa mafaili ya kumbukumbu. Tumia Fungua au Onyesha kwenye folda kuyakagua.",
    "attachments.previewOfficeDocument":
      "Hakiki ya ndani haipatikani kwa nyaraka za ofisi. Tumia Fungua kuona faili halisi.",
    "attachments.previewMediaFile":
      "Hakiki ya ndani haipatikani kwa mafaili ya sauti au video kwenye shell hii ya eneo-kazi.",
    "attachments.previewBinaryText":
      "Hakiki hii ya maandishi ina herufi mbadala kwa sababu faili si UTF-8 halali.",
    "attachments.previewTruncated": "Hakiki imekatwa hadi KB 128 za kwanza.",
    "exports.pdfTitle": "Kifurushi cha PDF cha mradi",
    "exports.outputPath": "Njia ya kifurushi cha PDF",
    "exports.pdfButton": "Hamisha kifurushi cha PDF cha mradi",
    "exports.pdfNote":
      "Husafirisha kifurushi cha PDF cha mradi kinachorendewa nje ya mtandao kwa Rust chenye mwonekano wa ripoti, orodha, bodi, na ratiba.",
    "exports.pdfPlaceholder": "/path/to/export/project-pdf-pack.pdf",
    "exports.pdfProjectRequired":
      "Chagua mradi kabla ya kuhamisha kifurushi cha PDF.",
    "exports.pdfPathRequired":
      "Njia ya kifurushi cha PDF inahitajika.",
    "exports.reportCsvPath": "Njia ya CSV ya ripoti",
    "exports.reportCsvButton": "Hamisha CSV ya ripoti",
    "exports.reportNote":
      "Sprint 12 inaleta PDF, CSV, bundle, backup, na viambatisho kwenye madirisha asilia ya desktop.",
    "transfer.title": "Hifadhi na hamisha",
    "transfer.backupPath": "Njia ya backup ya workspace",
    "transfer.backupButton": "Backup workspace",
    "transfer.supportBundlePath": "Njia ya bundle ya msaada",
    "transfer.supportBundleButton": "Hamisha bundle ya msaada",
    "transfer.bundleExportPath": "Njia ya export `.900proj`",
    "transfer.bundleExportButton": "Hamisha bundle ya mradi",
    "transfer.bundleImportPath": "Njia ya import `.900proj`",
    "transfer.bundleImportButton": "Ingiza bundle ya mradi",
    "transfer.supportBundleNote":
      "Hutoa JSON ya msaada iliyo thabiti na iliyofichwa yenye muhtasari salama wa app, workspace, updater, na ushahidi wa repo pekee.",
    "transfer.note":
      "Uingizaji hukagua manifest, checksum, na blobs za viambatisho kabla ya kuthibitisha uandishi wowote.",
    "transfer.importReportTitle": "Ripoti ya uingizaji",
    "transfer.project": "Mradi",
    "transfer.appliedEntities": "Rekodi zilizotumika",
    "transfer.skippedEntities": "Rekodi zilizorukwa",
    "transfer.importedHistory": "Historia iliyoingizwa",
    "transfer.resolvedEntities": "Rekodi zilizotatuliwa",
    "transfer.conflictCount": "Migongano",
    "transfer.importNoConflicts":
      "Uingizaji umekamilika bila migongano iliyogunduliwa.",
    "transfer.importBlocked":
      "Uingizaji ulisimamishwa kwa sababu historia inayokinzana iligunduliwa. Hakuna uandishi wa sehemu uliothibitishwa.",
    "transfer.importGuidance":
      "Chagua hapa chini kubaki na ya hapa au kutumia inayoingia, halafu rudia uingizaji huo huo ili kutumia maamuzi yote kwa muamala mmoja.",
    "transfer.importEmpty":
      "Matokeo ya uingizaji na muhtasari wa migongano yataonekana hapa.",
    "transfer.keepLocal": "Baki na ya hapa",
    "transfer.keepLocalFile": "Baki na faili ya hapa",
    "transfer.useIncoming": "Tumia inayoingia",
    "transfer.useIncomingFile": "Tumia faili inayoingia",
    "transfer.bulkHybridAttachmentHint":
      "Vitendo vya pamoja vya kiwango cha faili hutumika tu kwa migongano ya viambatisho vinavyostahili ndani ya kundi hili.",
    "transfer.focusFiltersTitle": "Vichujio vya kuzingatia",
    "transfer.focusFiltersGuidance":
      "Punguza foleni ya mapitio ya sasa kwa aina ya rekodi au uwezo wa kiambatisho bila kubadili mzigo wa marudio unaosubiri.",
    "transfer.entityFilterLabel": "Aina ya rekodi",
    "transfer.entityFilterAll": "Aina zote za rekodi",
    "transfer.attachmentFilterLabel": "Uwezo wa kiambatisho",
    "transfer.attachmentFilterAll": "Uwezo wote wa mgogoro",
    "transfer.attachmentFilterAny": "Mgogoro wowote wa kiambatisho",
    "transfer.attachmentFilterLocal":
      "Hatua za kiambatisho cha ndani zinapatikana",
    "transfer.attachmentFilterIncoming":
      "Hatua za kiambatisho kinachoingia zinapatikana",
    "transfer.attachmentFilterCompare":
      "Matoleo yote ya kiambatisho yanapatikana",
    "transfer.attachmentFilterHybrid": "Hatua mseto za faili zinapatikana",
    "transfer.focusFilterEmpty":
      "Hakuna migogoro inayolingana na vichujio vya sasa vya kuzingatia.",
    "transfer.resetFocusFilters": "Weka upya vichujio vya kuzingatia",
    "transfer.focusFiltersActive": "Vichujio vya kuzingatia vimewashwa.",
    "transfer.reviewModeLabel": "Hali ya foleni ya uhakiki",
    "transfer.reviewUnresolvedOnly": "Ambazo hazijatatuliwa tu",
    "transfer.reviewSelectedOnly": "Zilizochaguliwa tu",
    "transfer.reviewAllConflicts": "Migongano yote",
    "transfer.unresolvedReviewComplete":
      "Kila mgongano tayari una uamuzi. Rudi kwenye migongano yote kukagua chaguo za awali kabla ya kurudia uingizaji.",
    "transfer.selectedReviewEmpty":
      "Bado hakuna migongano iliyochaguliwa. Chagua maamuzi kutoka foleni ya ambayo hayajatatuliwa au yote ili kukagua mzigo wa kurudia hapa.",
    "transfer.unresolvedInGroup": "hazijatatuliwa kwenye kundi hili",
    "transfer.selectedInGroup": "tayari zimechaguliwa",
    "transfer.resetSelections": "Weka upya maamuzi",
    "transfer.groupActionsLabel": "hatua za kundi",
    "transfer.conflictActionsLabel": "hatua za mgogoro",
    "transfer.detailsActionsLabel": "hatua za maelezo",
    "transfer.clearGroupSelections": "Futa maamuzi ya kundi",
    "transfer.clearSelection": "Futa uamuzi",
    "transfer.applyResolutions": "Rudia uingizaji na maamuzi",
    "transfer.resolutionProgress": "migongano imechaguliwa",
    "transfer.resolutionReady":
      "Migongano yote ina hatua iliyochaguliwa. Rudia uingizaji ili kuzitumia pamoja.",
    "transfer.resolutionPending":
      "Chagua hatua moja kwa kila mgongano kabla ya kurudia uingizaji.",
    "transfer.visibleConflicts": "migongano inayoonekana",
    "transfer.selectionAuditTitle": "Mzigo wa marudio unaosubiri",
    "transfer.selectionAuditGuidance":
      "Muhtasari huu wa mikakati umetokana na chaguo zilezile wazi zitakazotumwa pamoja na ombi la kurudia.",
    "transfer.handoffTitle": "Makabidhiano ya uhakiki",
    "transfer.handoffGuidance":
      "Nakili muhtasari wa kusoma tu au hamisha maamuzi yale yale yaliyoteuliwa pamoja na muhtasari wake kama faili ya JSON inayoandikwa na backend.",
    "transfer.handoffOutputPath": "Njia ya export ya makabidhiano",
    "transfer.copyHandoffSummary": "Nakili muhtasari wa makabidhiano",
    "transfer.exportHandoffJson": "Hamisha JSON ya makabidhiano",
    "transfer.handoffSummaryLabel": "Muhtasari wa makabidhiano wa kusoma tu",
    "transfer.handoffSummaryCopied":
      "Muhtasari wa makabidhiano umenakiliwa kwenye clipboard.",
    "transfer.handoffSelectedResolutions": "Maamuzi yaliyochaguliwa",
    "transfer.handoffRemainingConflicts":
      "Migongano iliyobaki ambayo haijatatuliwa",
    "transfer.handoffResolutionList": "Maamuzi yaliyokaguliwa",
    "transfer.localVersion": "ya hapa",
    "transfer.incomingVersion": "inayoingia",
    "transfer.viewDetails": "Angalia maelezo ya mgongano",
    "transfer.detailsEmpty":
      "Hakuna tofauti za sehemu zilizorekodiwa kwa mgongano huu.",
    "transfer.localValue": "Thamani ya hapa",
    "transfer.incomingValue": "Thamani inayoingia",
    "transfer.focusRecord": "Fungua rekodi ya hapa",
    "transfer.deletedState": "Imefutwa",
    "transfer.compareVersions": "Linganisha matoleo",
    "transfer.attachmentSameContent":
      "Matoleo yote mawili yanaonyesha maudhui yale yale ya faili.",
    "transfer.attachmentContentChanged":
      "Kiambatisho kinachoingia kinabadilisha maudhui yaliyohifadhiwa.",
    "transfer.attachmentRenameOnly":
      "Jina la kiambatisho pekee ndilo limebadilika.",
    "transfer.attachmentScopeOnly": "Mahali pa task pekee ndilo limebadilika.",
    "transfer.attachmentMetadataChanged":
      "Metadata ya kiambatisho pekee ndiyo imebadilika.",
    "dialog.workspaceCreate": "Chagua faili mpya ya workspace",
    "dialog.workspaceOpen": "Chagua faili iliyopo ya workspace",
    "dialog.attachmentOpen": "Chagua faili chanzo cha kuambatisha",
    "dialog.pdfSave": "Chagua njia ya kifurushi cha PDF cha mradi",
    "dialog.reportCsvSave": "Chagua njia ya CSV",
    "dialog.backupSave": "Chagua njia ya backup",
    "dialog.supportBundleSave": "Chagua njia ya bundle ya msaada",
    "dialog.bundleExport": "Chagua njia ya bundle",
    "dialog.bundleImport": "Chagua bundle ya kuingiza",
    "dialog.importReviewHandoffSave": "Chagua njia ya makabidhiano ya uhakiki",
    "templates.title": "Templeti",
    "template.custom": "Maalum",
    "template.noneSelected": "Haijachaguliwa",
  },
  hi: {
    "sidebar.lede":
      "स्प्रिंट 19 reviewed retry flow के ऊपर field स्तर के conflict details और local record खोलने के actions जोड़ता है।",
    "workspace.create": "वर्कस्पेस बनाएं",
    "workspace.open": "वर्कस्पेस खोलें",
    "workspace.sqlitePath": "SQLite पथ",
    "workspace.encrypt": "SQLCipher से एन्क्रिप्ट करें",
    "workspace.passphrase": "पासफ्रेज",
    "workspace.fileDialogHint":
      "मूल फाइल डायलॉग का उपयोग करें या पथ सीधे लिखें।",
    "common.create": "बनाएं",
    "common.open": "खोलें",
    "common.browse": "ब्राउज",
    "common.locked": "लॉक है",
    "common.loading": "लोड हो रहा है...",
    "common.none": "कोई नहीं",
    "common.clear": "साफ करें",
    "common.save": "सहेजें",
    "error.title": "पिछली त्रुटि",
    "status.open": "वर्कस्पेस खुला है",
    "status.closed": "कोई वर्कस्पेस खुला नहीं है",
    "hero.title": "Bundle import के लिए field स्तर का conflict detail",
    "overview.deviceId": "डिवाइस आईडी",
    "overview.workspace": "वर्कस्पेस",
    "overview.projects": "प्रोजेक्ट",
    "overview.tasks": "कार्य",
    "overview.notOpen": "खुला नहीं",
    "overview.emptyHint": "शुरू करने के लिए वर्कस्पेस बनाएं या खोलें।",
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
      "स्प्रिंट 19 भाषा कवरेज को conflict detail labels, side-by-side values, और record focus actions तक बढ़ाता है।",
    "settings.workspaceLock": "वर्कस्पेस लॉक",
    "settings.workspaceLockHelp":
      "PIN हैश केवल लोकल सेटिंग्स टेबल में रखा जाता है और लॉक रहने पर शेल सभी वर्कस्पेस कमांड रोक देता है।",
    "updater.title": "अपडेट्स",
    "updater.note":
      "स्प्रिंट 24 signed desktop release feed को shell से जोड़ता है। Windows offline variant जानबूझकर in-app updater को बंद रखता है।",
    "updater.currentVersion": "वर्तमान संस्करण",
    "updater.platform": "प्लेटफॉर्म",
    "updater.check": "अपडेट जांचें",
    "updater.install": "अपडेट इंस्टॉल करें",
    "updater.restart": "ऐप पुनःचालू करें",
    "updater.availableVersion": "उपलब्ध संस्करण",
    "updater.notes": "रिलीज नोट्स",
    "updater.publishedAt": "प्रकाशित",
    "updater.noUpdate": "इस build के लिए अभी कोई नया संस्करण उपलब्ध नहीं है।",
    "updater.ready":
      "एक अपडेट उपलब्ध है। इसे अभी इंस्टॉल करें या बाद में लागू करें।",
    "updater.installed":
      "अपडेट इंस्टॉल हो गया है। इसे पूरा करने के लिए ऐप पुनःचालू करें।",
    "updater.disabledMissingPublicKey":
      "यह build updater signatures सत्यापित नहीं कर सकता क्योंकि इसमें public key शामिल नहीं है।",
    "updater.disabledMissingEndpoints":
      "इस build में कोई updater endpoints कॉन्फ़िगर नहीं हैं।",
    "updater.disabledWindowsOfflineVariant":
      "Windows offline installer जानबूझकर in-app updates बंद रखता है।",
    "attachments.title": "अटैचमेंट्स",
    "attachments.sourcePath": "स्रोत फाइल पथ",
    "attachments.fileName": "दिखने वाला नाम",
    "attachments.linkTask": "कार्य से जोड़ें",
    "attachments.projectLevel": "प्रोजेक्ट-स्तर अटैचमेंट",
    "attachments.deletedTask": "जुड़ा हुआ कार्य हटा दिया गया",
    "attachments.reassignHint":
      "इस अटैचमेंट को किसी सक्रिय कार्य से फिर जोड़ें या इसे प्रोजेक्ट स्तर पर रखें।",
    "attachments.reassignTask": "कार्य पुनः असाइन करें",
    "attachments.add": "अटैचमेंट जोड़ें",
    "attachments.empty": "इस प्रोजेक्ट के लिए अभी कोई अटैचमेंट नहीं है।",
    "attachments.storagePath": "संग्रहित पथ",
    "attachments.bundleNote":
      "बंडल अब सक्रिय अटैचमेंट्स के लिए अटैचमेंट मेटाडेटा और डिडुप्लिकेटेड कंटेंट-एड्रेस्ड ब्लॉब्स दोनों ले जाते हैं।",
    "attachments.open": "खोलें",
    "attachments.showInFolder": "फ़ोल्डर में दिखाएं",
    "attachments.preview": "पूर्वावलोकन",
    "attachments.previewTooLarge":
      "इनलाइन पूर्वावलोकन उपलब्ध नहीं है क्योंकि यह फाइल स्थानीय रेंडरिंग के लिए बहुत बड़ी है।",
    "attachments.previewUnsupported":
      "इस फाइल प्रकार के लिए इनलाइन पूर्वावलोकन उपलब्ध नहीं है।",
    "attachments.previewArchive":
      "आर्काइव फाइलों के लिए इनलाइन पूर्वावलोकन उपलब्ध नहीं है। जांच के लिए खोलें या फ़ोल्डर में दिखाएं का उपयोग करें।",
    "attachments.previewOfficeDocument":
      "ऑफिस दस्तावेज़ों के लिए इनलाइन पूर्वावलोकन उपलब्ध नहीं है। मूल फाइल देखने के लिए खोलें का उपयोग करें।",
    "attachments.previewMediaFile":
      "इस डेस्कटॉप शेल में ऑडियो या वीडियो फाइलों के लिए इनलाइन पूर्वावलोकन उपलब्ध नहीं है।",
    "attachments.previewBinaryText":
      "इस टेक्स्ट पूर्वावलोकन में replacement characters हैं क्योंकि फाइल वैध UTF-8 नहीं है।",
    "attachments.previewTruncated": "पूर्वावलोकन पहले 128 KB तक सीमित है।",
    "exports.pdfTitle": "प्रोजेक्ट PDF पैक",
    "exports.outputPath": "PDF पैक पथ",
    "exports.pdfButton": "प्रोजेक्ट PDF पैक एक्सपोर्ट करें",
    "exports.pdfNote":
      "रिपोर्ट, सूची, बोर्ड और टाइमलाइन व्यू के साथ ऑफलाइन Rust-rendered प्रोजेक्ट PDF पैक एक्सपोर्ट करता है।",
    "exports.pdfPlaceholder": "/path/to/export/project-pdf-pack.pdf",
    "exports.pdfProjectRequired":
      "PDF पैक एक्सपोर्ट करने से पहले कोई प्रोजेक्ट चुनें।",
    "exports.pdfPathRequired": "PDF पैक आउटपुट पथ आवश्यक है।",
    "exports.reportCsvPath": "रिपोर्ट CSV पथ",
    "exports.reportCsvButton": "रिपोर्ट CSV एक्सपोर्ट करें",
    "exports.reportNote":
      "स्प्रिंट 12 PDF, CSV, bundle, backup, और attachment flows को मूल desktop dialogs में लाता है।",
    "transfer.title": "बैकअप और ट्रांसफर",
    "transfer.backupPath": "वर्कस्पेस बैकअप पथ",
    "transfer.backupButton": "वर्कस्पेस बैकअप करें",
    "transfer.supportBundlePath": "सपोर्ट बंडल पथ",
    "transfer.supportBundleButton": "सपोर्ट बंडल एक्सपोर्ट करें",
    "transfer.bundleExportPath": "`.900proj` एक्सपोर्ट पथ",
    "transfer.bundleExportButton": "प्रोजेक्ट bundle एक्सपोर्ट करें",
    "transfer.bundleImportPath": "`.900proj` इम्पोर्ट पथ",
    "transfer.bundleImportButton": "प्रोजेक्ट bundle इम्पोर्ट करें",
    "transfer.supportBundleNote":
      "केवल सुरक्षित app, workspace, updater, और repo-evidence summaries वाला deterministic और redacted maintainer JSON एक्सपोर्ट करता है।",
    "transfer.note":
      "इम्पोर्ट किसी भी लिखाई से पहले manifest, checksum, और attachment blobs की जांच करता है।",
    "transfer.importReportTitle": "इम्पोर्ट रिपोर्ट",
    "transfer.project": "प्रोजेक्ट",
    "transfer.appliedEntities": "लागू रिकॉर्ड",
    "transfer.skippedEntities": "छोड़े गए रिकॉर्ड",
    "transfer.importedHistory": "इम्पोर्ट किया गया इतिहास",
    "transfer.resolvedEntities": "सुलझाए गए रिकॉर्ड",
    "transfer.conflictCount": "संघर्ष",
    "transfer.importNoConflicts": "इम्पोर्ट बिना किसी संघर्ष के पूरा हुआ।",
    "transfer.importBlocked":
      "संघर्षपूर्ण इतिहास मिलने के कारण इम्पोर्ट रोका गया। कोई आंशिक लिखाई commit नहीं हुई।",
    "transfer.importGuidance":
      "नीचे local ko rakhein ya incoming ko use karein, फिर उसी import ko dobara chala kar sabhi chuni hui decisions ko ek transaction mein apply karein.",
    "transfer.importEmpty":
      "Bundle import परिणाम और conflict summaries यहां दिखाई देंगे।",
    "transfer.keepLocal": "Local रखें",
    "transfer.keepLocalFile": "Local file रखें",
    "transfer.useIncoming": "Incoming लें",
    "transfer.useIncomingFile": "Incoming file लें",
    "transfer.bulkHybridAttachmentHint":
      "File-level bulk actions इस group में सिर्फ eligible attachment conflicts पर लागू होते हैं.",
    "transfer.focusFiltersTitle": "फोकस फिल्टर",
    "transfer.focusFiltersGuidance":
      "Entity type या attachment capability के आधार पर मौजूदा review queue को सीमित करें, बिना pending retry payload बदले.",
    "transfer.entityFilterLabel": "एंटिटी प्रकार",
    "transfer.entityFilterAll": "सभी एंटिटी प्रकार",
    "transfer.attachmentFilterLabel": "अटैचमेंट क्षमता",
    "transfer.attachmentFilterAll": "सभी conflict capacities",
    "transfer.attachmentFilterAny": "कोई भी attachment conflict",
    "transfer.attachmentFilterLocal": "Local attachment actions उपलब्ध",
    "transfer.attachmentFilterIncoming": "Incoming attachment actions उपलब्ध",
    "transfer.attachmentFilterCompare": "दोनों attachment versions उपलब्ध",
    "transfer.attachmentFilterHybrid": "Hybrid file actions उपलब्ध",
    "transfer.focusFilterEmpty":
      "मौजूदा focus filters से मेल खाने वाला कोई conflict नहीं है।",
    "transfer.resetFocusFilters": "फोकस फिल्टर रीसेट करें",
    "transfer.focusFiltersActive": "Focus filters चालू हैं।",
    "transfer.reviewModeLabel": "Review queue mode",
    "transfer.reviewUnresolvedOnly": "सिर्फ unresolved",
    "transfer.reviewSelectedOnly": "सिर्फ selected",
    "transfer.reviewAllConflicts": "सभी conflicts",
    "transfer.unresolvedReviewComplete":
      "हर conflict के लिए अभी एक selection है. Import दोबारा चलाने से पहले पुरानी choices देखने के लिए सभी conflicts पर लौटें.",
    "transfer.selectedReviewEmpty":
      "अभी कोई conflict selected नहीं है. Retry payload यहां review करने के लिए unresolved या full queue से resolutions चुनें.",
    "transfer.unresolvedInGroup": "इस group में unresolved",
    "transfer.selectedInGroup": "पहले से selected",
    "transfer.resetSelections": "Selections reset करें",
    "transfer.groupActionsLabel": "group actions",
    "transfer.conflictActionsLabel": "conflict actions",
    "transfer.detailsActionsLabel": "detail actions",
    "transfer.clearGroupSelections": "Group selections clear करें",
    "transfer.clearSelection": "Selection clear करें",
    "transfer.applyResolutions": "चुने गए actions के साथ import दोबारा चलाएं",
    "transfer.resolutionProgress": "conflicts selected",
    "transfer.resolutionReady":
      "सभी conflicts के लिए action चुन लिया गया है। उन्हें साथ में apply करने के लिए import दोबारा चलाएं।",
    "transfer.resolutionPending":
      "Import दोबारा चलाने से पहले हर conflict के लिए एक action चुनिए।",
    "transfer.visibleConflicts": "visible conflicts",
    "transfer.selectionAuditTitle": "Pending retry payload",
    "transfer.selectionAuditGuidance":
      "यह strategy summary उन्हीं explicit selections से निकाला गया है जो retry request के साथ भेजे जाएंगे।",
    "transfer.handoffTitle": "Review handoff",
    "transfer.handoffGuidance":
      "Read-only summary copy karein ya wahi selected resolutions aur unka summary backend-written JSON handoff artifact ke roop mein export karein.",
    "transfer.handoffOutputPath": "Handoff export path",
    "transfer.copyHandoffSummary": "Handoff summary copy karein",
    "transfer.exportHandoffJson": "Handoff JSON export karein",
    "transfer.handoffSummaryLabel": "Read-only handoff summary",
    "transfer.handoffSummaryCopied":
      "Handoff summary clipboard par copy ho gaya hai.",
    "transfer.handoffSelectedResolutions": "Selected resolutions",
    "transfer.handoffRemainingConflicts": "Remaining unresolved conflicts",
    "transfer.handoffResolutionList": "Reviewed resolutions",
    "transfer.localVersion": "स्थानीय",
    "transfer.incomingVersion": "आगमन",
    "transfer.viewDetails": "संघर्ष विवरण देखें",
    "transfer.detailsEmpty":
      "इस संघर्ष के लिए फ़ील्ड स्तर के अंतर रिकॉर्ड नहीं हुए।",
    "transfer.localValue": "स्थानीय मान",
    "transfer.incomingValue": "आगमन मान",
    "transfer.focusRecord": "स्थानीय रिकॉर्ड खोलें",
    "transfer.deletedState": "हटाया गया",
    "transfer.compareVersions": "Versions compare करें",
    "transfer.attachmentSameContent":
      "दोनों versions एक ही file content को दिखाती हैं।",
    "transfer.attachmentContentChanged":
      "Incoming attachment stored file content बदल देता है।",
    "transfer.attachmentRenameOnly": "सिर्फ attachment का नाम बदला है।",
    "transfer.attachmentScopeOnly": "सिर्फ task placement बदला है।",
    "transfer.attachmentMetadataChanged": "सिर्फ attachment metadata बदला है।",
    "dialog.workspaceCreate": "नई workspace फाइल चुनें",
    "dialog.workspaceOpen": "मौजूदा workspace फाइल चुनें",
    "dialog.attachmentOpen": "अटैच करने के लिए स्रोत फाइल चुनें",
    "dialog.pdfSave": "प्रोजेक्ट PDF पैक पथ चुनें",
    "dialog.reportCsvSave": "CSV पथ चुनें",
    "dialog.backupSave": "बैकअप पथ चुनें",
    "dialog.supportBundleSave": "सपोर्ट बंडल पथ चुनें",
    "dialog.bundleExport": "bundle एक्सपोर्ट पथ चुनें",
    "dialog.bundleImport": "इम्पोर्ट के लिए bundle चुनें",
    "dialog.importReviewHandoffSave": "Import review handoff path chunen",
    "templates.title": "टेम्पलेट्स",
    "template.custom": "कस्टम",
    "template.noneSelected": "चयनित नहीं",
  },
};

const IMPORT_CONFLICT_REASON_LABELS: Record<
  SupportedLocale,
  Record<string, string>
> = {
  en: {
    edit_vs_edit: "Concurrent edits",
    delete_vs_edit: "Delete vs edit",
    no_common_ancestor: "No common ancestor",
    default: "Conflict",
  },
  fr: {
    edit_vs_edit: "Modifications concurrentes",
    delete_vs_edit: "Suppression contre modification",
    no_common_ancestor: "Aucun ancetre commun",
    default: "Conflit",
  },
  es: {
    edit_vs_edit: "Ediciones concurrentes",
    delete_vs_edit: "Eliminacion contra edicion",
    no_common_ancestor: "Sin ancestro comun",
    default: "Conflicto",
  },
  ar: {
    edit_vs_edit: "تعديلات متزامنة",
    delete_vs_edit: "حذف مقابل تعديل",
    no_common_ancestor: "لا يوجد اصل مشترك",
    default: "تعارض",
  },
  sw: {
    edit_vs_edit: "Marekebisho ya pande zote",
    delete_vs_edit: "Futa dhidi ya hariri",
    no_common_ancestor: "Hakuna historia ya pamoja",
    default: "Mgongano",
  },
  hi: {
    edit_vs_edit: "एक साथ बदलाव",
    delete_vs_edit: "हटाना बनाम बदलाव",
    no_common_ancestor: "कोई साझा आधार नहीं",
    default: "संघर्ष",
  },
};

const IMPORT_CONFLICT_GUIDANCE: Record<
  SupportedLocale,
  Record<string, string>
> = {
  en: {
    edit_vs_edit:
      "Both workspaces changed the same record after their shared history split.",
    delete_vs_edit:
      "One workspace deleted the record while the other continued editing it.",
    no_common_ancestor:
      "The local and incoming histories do not share a logged ancestor for this record.",
    default: "Review both sides before retrying the import.",
  },
  fr: {
    edit_vs_edit:
      "Les deux workspaces ont modifie le meme registre apres la divergence de leur historique.",
    delete_vs_edit:
      "Un workspace a supprime le registre pendant que l'autre continuait a le modifier.",
    no_common_ancestor:
      "Les historiques local et entrant ne partagent pas d'ancetre enregistre pour ce registre.",
    default: "Examinez les deux versions avant de relancer l'import.",
  },
  es: {
    edit_vs_edit:
      "Ambos espacios cambiaron el mismo registro despues de separar su historial compartido.",
    delete_vs_edit:
      "Un espacio elimino el registro mientras el otro siguio editandolo.",
    no_common_ancestor:
      "Los historiales local y entrante no comparten un ancestro registrado para este registro.",
    default: "Revisa ambos lados antes de intentar la importacion otra vez.",
  },
  ar: {
    edit_vs_edit: "عدلت مساحتا العمل السجل نفسه بعد انقسام تاريخهما المشترك.",
    delete_vs_edit: "حذفت مساحة عمل السجل بينما واصلت الاخرى تعديله.",
    no_common_ancestor:
      "لا يشترك التاريخ المحلي والوارد في سلف مسجل لهذا السجل.",
    default: "راجع الجانبين قبل اعادة محاولة الاستيراد.",
  },
  sw: {
    edit_vs_edit:
      "Workspace zote mbili zilibadilisha rekodi ile ile baada ya historia ya pamoja kutengana.",
    delete_vs_edit:
      "Workspace moja ilifuta rekodi huku nyingine ikiendelea kuihariri.",
    no_common_ancestor:
      "Historia za ndani na zinazoingia hazina babu aliyorekodiwa kwa rekodi hii.",
    default: "Kagua pande zote mbili kabla ya kujaribu import tena.",
  },
  hi: {
    edit_vs_edit:
      "दोनों workspace ने साझा इतिहास अलग होने के बाद उसी रिकॉर्ड को बदला।",
    delete_vs_edit:
      "एक workspace ने रिकॉर्ड हटाया जबकि दूसरे ने उसी पर काम जारी रखा।",
    no_common_ancestor:
      "इस रिकॉर्ड के लिए स्थानीय और आने वाले इतिहास में कोई दर्ज साझा आधार नहीं है।",
    default: "इम्पोर्ट दोबारा चलाने से पहले दोनों पक्षों की समीक्षा करें।",
  },
};

const IMPORT_CONFLICT_ENTITY_LABELS: Record<
  SupportedLocale,
  Record<string, string>
> = {
  en: {
    projects: "Projects",
    tasks: "Tasks",
    task_dependencies: "Dependencies",
    team_members: "Team members",
    budget_categories: "Budget categories",
    budget_allocations: "Budget allocations",
    budget_expense_entries: "Budget expenses",
    labels: "Labels",
    milestones: "Milestones",
    time_entries: "Time entries",
    attachments: "Attachments",
    default: "Records",
  },
  fr: {
    projects: "Projets",
    tasks: "Taches",
    task_dependencies: "Dependances",
    team_members: "Membres",
    budget_categories: "Categories budgetaires",
    budget_allocations: "Affectations budgetaires",
    budget_expense_entries: "Depenses budgetaires",
    labels: "Etiquettes",
    milestones: "Jalons",
    time_entries: "Entrees de temps",
    attachments: "Pieces jointes",
    default: "Registres",
  },
  es: {
    projects: "Proyectos",
    tasks: "Tareas",
    task_dependencies: "Dependencias",
    team_members: "Miembros",
    budget_categories: "Categorias de presupuesto",
    budget_allocations: "Asignaciones de presupuesto",
    budget_expense_entries: "Gastos presupuestarios",
    labels: "Etiquetas",
    milestones: "Hitos",
    time_entries: "Entradas de tiempo",
    attachments: "Adjuntos",
    default: "Registros",
  },
  ar: {
    projects: "المشروعات",
    tasks: "المهام",
    task_dependencies: "التبعيات",
    team_members: "اعضاء الفريق",
    budget_categories: "فئات الميزانية",
    budget_allocations: "تخصيصات الميزانية",
    budget_expense_entries: "نفقات الميزانية",
    labels: "الملصقات",
    milestones: "المعالم",
    time_entries: "سجلات الوقت",
    attachments: "المرفقات",
    default: "السجلات",
  },
  sw: {
    projects: "Miradi",
    tasks: "Kazi",
    task_dependencies: "Utegemezi",
    team_members: "Wanatimu",
    budget_categories: "Makundi ya bajeti",
    budget_allocations: "Mgao ya bajeti",
    budget_expense_entries: "Matumizi ya bajeti",
    labels: "Lebo",
    milestones: "Hatua kuu",
    time_entries: "Rekodi za muda",
    attachments: "Viambatisho",
    default: "Rekodi",
  },
  hi: {
    projects: "प्रोजेक्ट",
    tasks: "टास्क",
    task_dependencies: "डिपेंडेंसी",
    team_members: "टीम सदस्य",
    budget_categories: "बजट श्रेणियां",
    budget_allocations: "बजट आवंटन",
    budget_expense_entries: "बजट खर्च",
    labels: "लेबल",
    milestones: "माइलस्टोन",
    time_entries: "टाइम एंट्री",
    attachments: "अटैचमेंट्स",
    default: "रिकॉर्ड",
  },
};

const IMPORT_CONFLICT_OPERATION_LABELS: Record<
  SupportedLocale,
  Record<string, string>
> = {
  en: {
    insert: "insert",
    update: "update",
    delete: "delete",
    unknown: "unknown",
  },
  fr: {
    insert: "insertion",
    update: "mise a jour",
    delete: "suppression",
    unknown: "inconnu",
  },
  es: {
    insert: "insercion",
    update: "actualizacion",
    delete: "eliminacion",
    unknown: "desconocido",
  },
  ar: { insert: "اضافة", update: "تحديث", delete: "حذف", unknown: "غير معروف" },
  sw: {
    insert: "ongeza",
    update: "sasisha",
    delete: "futa",
    unknown: "haijulikani",
  },
  hi: { insert: "जोड़ना", update: "अपडेट", delete: "हटाना", unknown: "अज्ञात" },
};

const IMPORT_CONFLICT_FIELD_LABELS: Record<
  SupportedLocale,
  Record<string, string>
> = {
  en: {
    name: "Name",
    description: "Description",
    status: "Status",
    template_id: "Template",
    budget_amount: "Budget amount",
    budget_currency: "Budget currency",
    email: "Email",
    role: "Role",
    avatar_color: "Avatar color",
    amount_minor: "Amount (minor units)",
    spent_on: "Spent on",
    notes: "Notes",
    sort_order: "Sort order",
    donor_name: "Donor",
    category_id: "Budget category",
    color: "Color",
    project_id: "Project scope",
    parent_id: "Parent task",
    title: "Title",
    priority: "Priority",
    assignee_id: "Assignee",
    start_date: "Start date",
    due_date: "Due date",
    estimated_minutes: "Estimate (minutes)",
    recurrence_rule_id: "Recurrence rule",
    predecessor_id: "Predecessor task",
    successor_id: "Successor task",
    dependency_type: "Dependency type",
    lag_minutes: "Lag minutes",
    task_id: "Task",
    member_id: "Team member",
    started_at: "Started at (ms)",
    ended_at: "Ended at (ms)",
    duration_ms: "Duration (ms)",
    file_name: "File name",
    media_type: "Media type",
    byte_size: "Byte size",
    sha256: "SHA-256",
  },
  fr: {
    name: "Nom",
    description: "Description",
    status: "Statut",
    template_id: "Modele",
    budget_amount: "Montant du budget",
    budget_currency: "Devise du budget",
    email: "Email",
    role: "Role",
    avatar_color: "Couleur d'avatar",
    amount_minor: "Montant (unites mineures)",
    spent_on: "Date de depense",
    notes: "Notes",
    sort_order: "Ordre de tri",
    donor_name: "Bailleur",
    category_id: "Categorie budgetaire",
    color: "Couleur",
    project_id: "Portee du projet",
    parent_id: "Tache parente",
    title: "Titre",
    priority: "Priorite",
    assignee_id: "Responsable",
    start_date: "Date de debut",
    due_date: "Date d'echeance",
    estimated_minutes: "Estimation (minutes)",
    recurrence_rule_id: "Regle de recurrence",
    predecessor_id: "Tache predecesseur",
    successor_id: "Tache successeur",
    dependency_type: "Type de dependance",
    lag_minutes: "Decalage (minutes)",
    task_id: "Tache",
    member_id: "Membre",
    started_at: "Debut (ms)",
    ended_at: "Fin (ms)",
    duration_ms: "Duree (ms)",
    file_name: "Nom du fichier",
    media_type: "Type de media",
    byte_size: "Taille en octets",
    sha256: "SHA-256",
  },
  es: {
    name: "Nombre",
    description: "Descripcion",
    status: "Estado",
    template_id: "Plantilla",
    budget_amount: "Monto del presupuesto",
    budget_currency: "Moneda del presupuesto",
    email: "Email",
    role: "Rol",
    avatar_color: "Color del avatar",
    amount_minor: "Monto (unidades menores)",
    spent_on: "Fecha de gasto",
    notes: "Notas",
    sort_order: "Orden",
    donor_name: "Donante",
    category_id: "Categoria presupuestaria",
    color: "Color",
    project_id: "Alcance del proyecto",
    parent_id: "Tarea padre",
    title: "Titulo",
    priority: "Prioridad",
    assignee_id: "Responsable",
    start_date: "Fecha de inicio",
    due_date: "Fecha limite",
    estimated_minutes: "Estimacion (minutos)",
    recurrence_rule_id: "Regla de recurrencia",
    predecessor_id: "Tarea predecesora",
    successor_id: "Tarea sucesora",
    dependency_type: "Tipo de dependencia",
    lag_minutes: "Retraso (minutos)",
    task_id: "Tarea",
    member_id: "Miembro",
    started_at: "Inicio (ms)",
    ended_at: "Fin (ms)",
    duration_ms: "Duracion (ms)",
    file_name: "Nombre del archivo",
    media_type: "Tipo de medio",
    byte_size: "Tamano en bytes",
    sha256: "SHA-256",
  },
  ar: {
    name: "الاسم",
    description: "الوصف",
    status: "الحالة",
    template_id: "القالب",
    budget_amount: "مبلغ الميزانية",
    budget_currency: "عملة الميزانية",
    email: "البريد الإلكتروني",
    role: "الدور",
    avatar_color: "لون الصورة",
    amount_minor: "المبلغ (وحدات صغرى)",
    spent_on: "تاريخ الإنفاق",
    notes: "الملاحظات",
    sort_order: "ترتيب العرض",
    donor_name: "الجهة المانحة",
    category_id: "فئة الميزانية",
    color: "اللون",
    project_id: "نطاق المشروع",
    parent_id: "المهمة الاب",
    title: "العنوان",
    priority: "الاولوية",
    assignee_id: "المسؤول",
    start_date: "تاريخ البدء",
    due_date: "تاريخ الاستحقاق",
    estimated_minutes: "التقدير (بالدقائق)",
    recurrence_rule_id: "قاعدة التكرار",
    predecessor_id: "المهمة السابقة",
    successor_id: "المهمة اللاحقة",
    dependency_type: "نوع التبعية",
    lag_minutes: "دقائق التاخير",
    task_id: "المهمة",
    member_id: "عضو الفريق",
    started_at: "وقت البدء (مللي ثانية)",
    ended_at: "وقت الانتهاء (مللي ثانية)",
    duration_ms: "المدة (مللي ثانية)",
    file_name: "اسم الملف",
    media_type: "نوع الوسائط",
    byte_size: "حجم البايتات",
    sha256: "SHA-256",
  },
  sw: {
    name: "Jina",
    description: "Maelezo",
    status: "Hali",
    template_id: "Kiolezo",
    budget_amount: "Kiasi cha bajeti",
    budget_currency: "Sarafu ya bajeti",
    email: "Barua pepe",
    role: "Wajibu",
    avatar_color: "Rangi ya avatar",
    amount_minor: "Kiasi (vitengo vidogo)",
    spent_on: "Tarehe ya matumizi",
    notes: "Vidokezo",
    sort_order: "Mpangilio",
    donor_name: "Mfadhili",
    category_id: "Kundi la bajeti",
    color: "Rangi",
    project_id: "Wigo wa mradi",
    parent_id: "Kazi mzazi",
    title: "Kichwa",
    priority: "Kipaumbele",
    assignee_id: "Aliyekabidhiwa",
    start_date: "Tarehe ya kuanza",
    due_date: "Tarehe ya mwisho",
    estimated_minutes: "Makadirio (dakika)",
    recurrence_rule_id: "Sheria ya marudio",
    predecessor_id: "Kazi tangulizi",
    successor_id: "Kazi fuatizi",
    dependency_type: "Aina ya utegemezi",
    lag_minutes: "Dakika za pengo",
    task_id: "Kazi",
    member_id: "Mwanatimu",
    started_at: "Ilianza (ms)",
    ended_at: "Iliisha (ms)",
    duration_ms: "Muda (ms)",
    file_name: "Jina la faili",
    media_type: "Aina ya media",
    byte_size: "Ukubwa wa baiti",
    sha256: "SHA-256",
  },
  hi: {
    name: "नाम",
    description: "विवरण",
    status: "स्थिति",
    template_id: "टेम्पलेट",
    budget_amount: "बजट राशि",
    budget_currency: "बजट मुद्रा",
    email: "ईमेल",
    role: "भूमिका",
    avatar_color: "अवतार रंग",
    amount_minor: "राशि (माइनर यूनिट)",
    spent_on: "व्यय तिथि",
    notes: "टिप्पणियां",
    sort_order: "क्रम",
    donor_name: "दाता",
    category_id: "बजट श्रेणी",
    color: "रंग",
    project_id: "प्रोजेक्ट दायरा",
    parent_id: "मूल टास्क",
    title: "शीर्षक",
    priority: "प्राथमिकता",
    assignee_id: "असाइनी",
    start_date: "आरंभ तिथि",
    due_date: "नियत तिथि",
    estimated_minutes: "अनुमान (मिनट)",
    recurrence_rule_id: "पुनरावृत्ति नियम",
    predecessor_id: "पूर्ववर्ती टास्क",
    successor_id: "उत्तरवर्ती टास्क",
    dependency_type: "डिपेंडेंसी प्रकार",
    lag_minutes: "अंतराल मिनट",
    task_id: "टास्क",
    member_id: "टीम सदस्य",
    started_at: "शुरुआत (ms)",
    ended_at: "समाप्ति (ms)",
    duration_ms: "अवधि (ms)",
    file_name: "फाइल नाम",
    media_type: "मीडिया प्रकार",
    byte_size: "बाइट आकार",
    sha256: "SHA-256",
  },
};

const TASK_STATUS_LABELS: Record<SupportedLocale, Record<string, string>> = {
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

const CALENDAR_EVENT_LABELS: Record<SupportedLocale, Record<string, string>> = {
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

const TEMPLATE_COPY: Record<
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

export function normalizeLocale(
  value: string | null | undefined,
): SupportedLocale {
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

export function localeDirection(
  value: string | null | undefined,
): "ltr" | "rtl" {
  return RTL_LOCALES.has(normalizeLocale(value)) ? "rtl" : "ltr";
}

export function translate(
  locale: string | null | undefined,
  key: MessageKey,
): string {
  const normalizedLocale = normalizeLocale(locale);
  return MESSAGES[normalizedLocale][key] ?? MESSAGES.en[key] ?? key;
}

export function translateTaskStatus(
  locale: string | null | undefined,
  status: string,
): string {
  const normalizedLocale = normalizeLocale(locale);
  return (
    TASK_STATUS_LABELS[normalizedLocale][status] ??
    TASK_STATUS_LABELS.en[status] ??
    status.replaceAll("_", " ")
  );
}

export function translateCalendarEventLabel(
  locale: string | null | undefined,
  sourceType: string,
): string {
  const normalizedLocale = normalizeLocale(locale);
  return (
    CALENDAR_EVENT_LABELS[normalizedLocale][sourceType] ??
    CALENDAR_EVENT_LABELS.en[sourceType] ??
    CALENDAR_EVENT_LABELS[normalizedLocale].default
  );
}

export function translateImportConflictReason(
  locale: string | null | undefined,
  reason: string,
): string {
  const normalizedLocale = normalizeLocale(locale);
  return (
    IMPORT_CONFLICT_REASON_LABELS[normalizedLocale][reason] ??
    IMPORT_CONFLICT_REASON_LABELS.en[reason] ??
    IMPORT_CONFLICT_REASON_LABELS[normalizedLocale].default
  );
}

export function translateImportConflictGuidance(
  locale: string | null | undefined,
  reason: string,
): string {
  const normalizedLocale = normalizeLocale(locale);
  return (
    IMPORT_CONFLICT_GUIDANCE[normalizedLocale][reason] ??
    IMPORT_CONFLICT_GUIDANCE.en[reason] ??
    IMPORT_CONFLICT_GUIDANCE[normalizedLocale].default
  );
}

export function translateImportConflictEntityType(
  locale: string | null | undefined,
  entityType: string,
): string {
  const normalizedLocale = normalizeLocale(locale);
  return (
    IMPORT_CONFLICT_ENTITY_LABELS[normalizedLocale][entityType] ??
    IMPORT_CONFLICT_ENTITY_LABELS.en[entityType] ??
    entityType.replaceAll("_", " ")
  );
}

export function translateImportConflictOperation(
  locale: string | null | undefined,
  operation: string | null | undefined,
): string {
  const normalizedLocale = normalizeLocale(locale);
  const key = operation ?? "unknown";
  return (
    IMPORT_CONFLICT_OPERATION_LABELS[normalizedLocale][key] ??
    IMPORT_CONFLICT_OPERATION_LABELS.en[key] ??
    IMPORT_CONFLICT_OPERATION_LABELS[normalizedLocale].unknown
  );
}

export function translateImportConflictFieldLabel(
  locale: string | null | undefined,
  field: string,
  fallback: string,
): string {
  const normalizedLocale = normalizeLocale(locale);
  return (
    IMPORT_CONFLICT_FIELD_LABELS[normalizedLocale][field] ??
    IMPORT_CONFLICT_FIELD_LABELS.en[field] ??
    fallback
  );
}

export function localizeTemplateName(
  locale: string | null | undefined,
  templateId: string | null,
  fallback: string,
): string {
  if (!templateId) {
    return translate(locale, "template.custom");
  }

  return TEMPLATE_COPY[templateId]?.[normalizeLocale(locale)]?.name ?? fallback;
}

export function localizeTemplateDescription(
  locale: string | null | undefined,
  templateId: string,
  fallback: string | null,
): string | null {
  return (
    TEMPLATE_COPY[templateId]?.[normalizeLocale(locale)]?.description ??
    fallback
  );
}

export function localizeTemplateSector(
  locale: string | null | undefined,
  templateId: string,
  fallback: string | null,
): string | null {
  return (
    TEMPLATE_COPY[templateId]?.[normalizeLocale(locale)]?.sector ?? fallback
  );
}
