import type {
  WorkspaceIntegrityAuditReport,
  WorkspaceIntegrityFinding,
  WorkspaceIntegrityFindingEvidence,
} from "./types";

export function slugifyProjectFileSegment(projectName: string) {
  return projectName
    .normalize("NFC")
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, "-")
    .replace(/^-|-$/g, "");
}

export function buildSupportBundleOutputPath(workspacePath: string) {
  return `${workspacePath}.support-bundle.json`;
}

export function buildImportReviewHandoffOutputPath(
  workspacePath: string,
  projectName: string,
) {
  const slug = slugifyProjectFileSegment(projectName);
  return `${workspacePath}.${slug || "project"}.import-review-handoff.json`;
}

export function applySuggestedPath(
  currentValue: string,
  previousSuggested: string,
  nextSuggested: string,
) {
  if (!currentValue.trim() || currentValue === previousSuggested) {
    return nextSuggested;
  }

  return currentValue;
}

export function validateSupportBundleOutputPath(outputPath: string) {
  return outputPath.trim() ? null : ("supportPathRequired" as const);
}

export function canRepairOrphanAttachmentBlobs(
  report: WorkspaceIntegrityAuditReport | null,
) {
  return (
    report?.findings.some(
      (finding) => finding.repair_action === "prune_orphan_attachment_blobs",
    ) ?? false
  );
}

export function summarizeIntegrityEvidence(
  finding: WorkspaceIntegrityFinding,
  limit = 3,
): WorkspaceIntegrityFindingEvidence[] {
  return finding.evidence.slice(0, limit);
}
