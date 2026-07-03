import { describe, expect, it } from "vitest";

import {
  localeDirection,
  localizeTemplateName,
  normalizeLocale,
  translate,
  translateImportConflictEntityType,
  translateImportConflictFieldLabel,
  translateImportConflictOperation,
  translateImportConflictReason,
  translateTaskStatus,
} from "./i18n";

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
    expect(
      localizeTemplateName("ar", "construction", "Construction Delivery"),
    ).toContain("تسليم");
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
    expect(translate("fr", "attachments.reassignTask")).toContain("Reaffecter");
    expect(translate("en", "transfer.applyResolutions")).toContain("Retry");
    expect(translate("en", "transfer.viewDetails")).toContain("details");
    expect(translate("en", "transfer.compareVersions")).toContain("Compare");
    expect(translate("en", "transfer.keepLocalFile")).toContain("local file");
    expect(translate("fr", "transfer.useIncomingFile")).toContain("fichier");
    expect(translate("en", "transfer.bulkHybridAttachmentHint")).toContain(
      "attachment",
    );
    expect(translate("fr", "transfer.bulkHybridAttachmentHint")).toContain(
      "piece jointe",
    );
    expect(translate("en", "transfer.focusFiltersTitle")).toContain("Focus");
    expect(translate("fr", "transfer.entityFilterAll")).toContain("entite");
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
      "strategie",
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
    expect(translate("es", "transfer.clearSelection")).toContain("decision");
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
    ).toContain("depense");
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
