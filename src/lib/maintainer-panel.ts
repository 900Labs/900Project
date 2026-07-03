import type {
  WorkspaceIntegrityAuditReport,
  WorkspaceIntegrityFinding,
  WorkspaceIntegrityFindingEvidence
} from "./types";

function slugifyProjectFileSegment(projectName: string) {
  return projectName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export function buildSupportBundleOutputPath(workspacePath: string) {
  return `${workspacePath}.support-bundle.json`;
}

export function buildImportReviewHandoffOutputPath(
  workspacePath: string,
  projectName: string
) {
  const slug = slugifyProjectFileSegment(projectName);
  return `${workspacePath}.${slug || "project"}.import-review-handoff.json`;
}

export function applySuggestedPath(
  currentValue: string,
  previousSuggested: string,
  nextSuggested: string
) {
  if (!currentValue.trim() || currentValue === previousSuggested) {
    return nextSuggested;
  }

  return currentValue;
}

export function validateSupportBundleOutputPath(outputPath: string) {
  return outputPath.trim() ? null : "Support bundle output path is required.";
}

export function formatIntegrityFindingCode(code: string) {
  return code
    .split("_")
    .map((segment) => segment[0]?.toUpperCase() + segment.slice(1))
    .join(" ");
}

export function formatIntegrityRepairAction(action: string | null) {
  switch (action) {
    case "prune_orphan_attachment_blobs":
      return "Prune orphan attachment blobs";
    case null:
      return "Report only";
    default:
      return action.replaceAll("_", " ");
  }
}

export function canRepairOrphanAttachmentBlobs(report: WorkspaceIntegrityAuditReport | null) {
  return (
    report?.findings.some(
      (finding) => finding.repair_action === "prune_orphan_attachment_blobs"
    ) ?? false
  );
}

export function summarizeIntegrityEvidence(
  finding: WorkspaceIntegrityFinding,
  limit = 3
): WorkspaceIntegrityFindingEvidence[] {
  return finding.evidence.slice(0, limit);
}
