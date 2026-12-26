import { describe, expect, it } from "vitest";

import {
  localeDirection,
  localizeTemplateName,
  normalizeLocale,
  translate,
  translateImportConflictEntityType,
  translateImportConflictFieldLabel,
  translateImportConflictGuidance,
  translateImportConflictOperation,
  translateImportConflictReason,
  translateTaskStatus,
} from "./i18n";
import { MESSAGES } from "./i18n/messages";
import { RECOVERY_COPY } from "./i18n/recovery";

describe("i18n", () => {
  it("normalizes locale variants and unsupported locales", () => {
    expect(normalizeLocale("sw-TZ")).toBe("sw");
    expect(normalizeLocale("pt-BR")).toBe("en");
  });

  it("returns translated copy for supported locales", () => {
    expect(translate("fr", "status.open")).toContain("ouvert");
    expect(translate("en", "status.open")).toBe("Workspace open");
  });

  it("returns rtl direction only for rtl locales", () => {
    expect(localeDirection("ar")).toBe("rtl");
    expect(localeDirection("fr")).toBe("ltr");
  });

  it("localizes task statuses and template names", () => {
    expect(translateTaskStatus("es", "in_progress")).toContain("progreso");
    expect(translateTaskStatus("fr", "todo")).toBe("À faire");
    expect(translateTaskStatus("fr", "done")).toBe("Terminé");
    expect(
      localizeTemplateName("ar", "construction", "Construction Delivery"),
    ).toContain("تسليم");
  });

  it("keeps backup instructions and portable export warnings next to the correct identifiers", () => {
    const unencrypted = {
      en: "unencrypted",
      fr: "non chiffrées",
      es: "sin cifrar",
      ar: "دون تشفير",
      sw: "bila usimbaji fiche",
      hi: "बिना एन्क्रिप्शन",
    };
    for (const locale of Object.keys(MESSAGES) as (keyof typeof MESSAGES)[]) {
      const copy = MESSAGES[locale];
      expect(copy["workspace.encryptionScope"]).toContain("v0.1.1");
      expect(copy["workspace.upgradeWarning"]).toContain(".attachments");
      expect(copy["workspace.upgradeWarning"]).toContain("v0.1.2");
      expect(copy["transfer.plaintextExport"]).toContain(".900proj");
      expect(copy["transfer.plaintextExport"]).toContain(unencrypted[locale]);
      expect(copy["exports.pdfNote"]).toContain("PDF");
      expect(copy["exports.reportNote"]).toContain("CSV");
      expect(copy["exports.reportNote"]).toContain("WhatsApp");
    }
  });

  it("uses consistent labels for opening, unlocking and recovering workspaces", () => {
    expect(translate("en", "transfer.backupButton")).toBe("Back up workspace");
    expect(translate("en", "attachments.reassignTask")).toBe(
      "Change linked task",
    );
    expect(translate("fr", "workspace.create")).toBe(
      "Créer un espace de travail",
    );
    expect(translate("fr", "workspace.passphrase")).toBe("Phrase secrète");
    expect(translate("es", "workspace.passphrase")).toBe("Contraseña");
    expect(translate("es", "error.title")).toBe("Último error");
    expect(translate("ar", "error.title")).toBe("آخر خطأ");
    expect(translate("ar", "lock.unlock")).toBe("إلغاء قفل مساحة العمل");
    expect(translate("sw", "workspace.encrypt")).toContain(
      "Simba kwa njia fiche",
    );
    expect(translate("sw", "workspace.passphrase")).toBe("Kaulisiri");
    expect(RECOVERY_COPY.sw.passphrase).toContain("Kaulisiri");
    expect(translate("hi", "workspace.passphrase")).toBe("पासफ़्रेज़");
    expect(RECOVERY_COPY.hi.passphrase).toContain("पासफ़्रेज़");
    expect(RECOVERY_COPY.hi.restoredPath).toContain("कार्यक्षेत्र");
  });

  it("keeps complete Devanagari transfer guidance and Swahili conflict history", () => {
    const hindiTransferActions = Object.entries(MESSAGES.hi)
      .filter(([key]) => key.startsWith("transfer."))
      .map(([, copy]) => copy.replaceAll(/JSON|\.900proj|\.attachments/g, ""));

    expect(hindiTransferActions.length).toBeGreaterThan(0);
    for (const copy of hindiTransferActions) {
      expect(copy).toMatch(/\p{Script=Devanagari}/u);
      expect(copy).not.toMatch(/[a-z]/i);
    }

    expect(
      translateImportConflictGuidance("sw", "no_common_ancestor"),
    ).toContain("toleo la pamoja la rekodi hii");
  });

  it("covers transfer polish strings and conflict labels", () => {
    expect(translate("sw", "transfer.title")).toContain("hamisha");
    expect(translateImportConflictReason("fr", "delete_vs_edit")).toContain(
      "Suppression",
    );
    expect(translate("en", "attachments.showInFolder")).toContain("folder");
    expect(translate("en", "attachments.deletedTask")).toContain("deleted");
    expect(translate("en", "updater.title")).toContain("Updates");
    expect(translate("fr", "updater.check")).toContain("mises");
    expect(translate("ar", "updater.disabledWindowsOfflineVariant")).toContain(
      "Windows",
    );
    expect(translate("fr", "attachments.reassignTask")).toBe(
      "Changer la tâche associée",
    );
    expect(translate("en", "transfer.applyResolutions")).toContain("Retry");
    expect(translate("en", "transfer.viewDetails")).toContain("details");
    expect(translate("en", "transfer.compareVersions")).toContain("Compare");
    expect(translate("en", "transfer.keepLocalFile")).toContain("local file");
    expect(translate("fr", "transfer.useIncomingFile")).toContain("fichier");
    expect(translate("en", "transfer.bulkHybridAttachmentHint")).toContain(
      "attachment",
    );
    expect(translate("fr", "transfer.bulkHybridAttachmentHint")).toContain(
      "pièce jointe",
    );
    expect(translate("en", "transfer.focusFiltersTitle")).toContain("Focus");
    expect(translate("fr", "transfer.entityFilterAll")).toContain("entité");
    expect(translate("es", "transfer.attachmentFilterCompare")).toContain(
      "versiones",
    );
    expect(translate("ar", "transfer.resetFocusFilters")).toContain("مرشحات");
    expect(translate("en", "attachments.previewArchive")).toContain("archive");
    expect(translate("fr", "attachments.previewOfficeDocument")).toContain(
      "documents",
    );
    expect(translate("es", "attachments.previewMediaFile")).toContain("audio");
    expect(translate("en", "transfer.reviewUnresolvedOnly")).toContain(
      "Unresolved",
    );
    expect(translate("en", "transfer.reviewSelectedOnly")).toContain(
      "Selected",
    );
    expect(translate("fr", "transfer.reviewAllConflicts")).toContain(
      "conflits",
    );
    expect(translate("en", "transfer.reviewModeLabel")).toContain("Review");
    expect(translate("en", "transfer.unresolvedReviewComplete")).toContain(
      "selection",
    );
    expect(translate("fr", "transfer.selectedReviewEmpty")).toContain("choix");
    expect(translate("es", "transfer.focusFiltersActive")).toContain("activos");
    expect(translate("es", "transfer.unresolvedInGroup")).toContain("grupo");
    expect(translate("en", "transfer.selectedInGroup")).toContain("selected");
    expect(translate("en", "transfer.resetSelections")).toContain("Reset");
    expect(translate("fr", "transfer.groupActionsLabel")).toContain("groupe");
    expect(translate("en", "transfer.conflictActionsLabel")).toContain(
      "conflict",
    );
    expect(translate("en", "transfer.detailsActionsLabel")).toContain("detail");
    expect(translate("en", "transfer.selectionAuditTitle")).toContain("retry");
    expect(translate("fr", "transfer.selectionAuditGuidance")).toContain(
      "stratégie",
    );
    expect(translate("en", "transfer.handoffTitle")).toContain("handoff");
    expect(translate("fr", "transfer.copyHandoffSummary")).toContain(
      "transmission",
    );
    expect(translate("es", "transfer.exportHandoffJson")).toContain("JSON");
    expect(translate("ar", "transfer.handoffSummaryCopied")).toContain(
      "الحافظة",
    );
    expect(translate("sw", "transfer.handoffSummaryLabel")).toContain("kusoma");
    expect(translate("en", "transfer.handoffSelectedResolutions")).toContain(
      "Selected",
    );
    expect(translate("fr", "transfer.handoffRemainingConflicts")).toContain(
      "restants",
    );
    expect(translate("en", "transfer.handoffResolutionList")).toContain(
      "Reviewed",
    );
    expect(translate("fr", "transfer.clearGroupSelections")).toContain(
      "groupe",
    );
    expect(translate("es", "transfer.clearSelection")).toContain("decisión");
    expect(translate("sw", "transfer.visibleConflicts")).toContain("onekana");
    expect(translate("fr", "transfer.attachmentSameContent")).toContain(
      "contenu",
    );
    expect(translate("es", "transfer.attachmentContentChanged")).toContain(
      "contenido",
    );
    expect(translate("ar", "transfer.deletedState")).toContain("محذوف");
    expect(translateImportConflictOperation("en", "delete")).toBe("delete");
    expect(
      translateImportConflictEntityType("en", "budget_expense_entries"),
    ).toContain("Budget");
    expect(
      translateImportConflictFieldLabel("fr", "file_name", "File name"),
    ).toContain("fichier");
    expect(
      translateImportConflictFieldLabel("fr", "spent_on", "Spent on"),
    ).toContain("dépense");
    expect(
      translateImportConflictFieldLabel("es", "project_id", "Project scope"),
    ).toContain("Alcance");
    expect(
      translateImportConflictFieldLabel("en", "future_field", "Future field"),
    ).toBe("Future field");
    expect(translate("en", "dialog.importReviewHandoffSave")).toContain(
      "handoff",
    );
  });
});
