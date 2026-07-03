import { describe, expect, it } from "vitest";

import {
  applySuggestedPath,
  buildImportReviewHandoffOutputPath,
  buildSupportBundleOutputPath,
  canRepairOrphanAttachmentBlobs,
  formatIntegrityFindingCode,
  formatIntegrityRepairAction,
  summarizeIntegrityEvidence,
  validateSupportBundleOutputPath
} from "./maintainer-panel";
import type { WorkspaceIntegrityAuditReport, WorkspaceIntegrityFinding } from "./types";

function buildFinding(overrides: Partial<WorkspaceIntegrityFinding> = {}): WorkspaceIntegrityFinding {
  return {
    code: "attachment_blob_checksum_mismatch",
    level: "warning",
    blocking: false,
    repairable: false,
    repair_action: null,
    message: "Mismatch",
    evidence: [
      { subject_type: "attachment", subject_id: "a-1", detail: "One" },
      { subject_type: "attachment", subject_id: "a-2", detail: "Two" },
      { subject_type: "attachment", subject_id: "a-3", detail: "Three" },
      { subject_type: "attachment", subject_id: "a-4", detail: "Four" }
    ],
    ...overrides
  };
}

function buildReport(findings: WorkspaceIntegrityFinding[]): WorkspaceIntegrityAuditReport {
  return {
    format_version: 1,
    generated_at: 123,
    healthy: findings.length === 0,
    total_findings: findings.length,
    blocking_finding_count: findings.filter((finding) => finding.blocking).length,
    repairable_finding_count: findings.filter((finding) => finding.repairable).length,
    findings
  };
}

describe("maintainer panel helpers", () => {
  it("builds the support bundle output path from the workspace path", () => {
    expect(buildSupportBundleOutputPath("/tmp/workspace.sqlite")).toBe(
      "/tmp/workspace.sqlite.support-bundle.json"
    );
  });

  it("builds a slugged import review handoff output path", () => {
    expect(buildImportReviewHandoffOutputPath("/tmp/workspace.sqlite", "Roadmap Review 2026")).toBe(
      "/tmp/workspace.sqlite.roadmap-review-2026.import-review-handoff.json"
    );
    expect(buildImportReviewHandoffOutputPath("/tmp/workspace.sqlite", "   ")).toBe(
      "/tmp/workspace.sqlite.project.import-review-handoff.json"
    );
  });

  it("updates suggested paths only when the current value is empty or still on the old suggestion", () => {
    expect(applySuggestedPath("", "", "/tmp/next.json")).toBe("/tmp/next.json");
    expect(applySuggestedPath("/tmp/old.json", "/tmp/old.json", "/tmp/next.json")).toBe(
      "/tmp/next.json"
    );
    expect(applySuggestedPath("/tmp/manual.json", "/tmp/old.json", "/tmp/next.json")).toBe(
      "/tmp/manual.json"
    );
  });

  it("requires a support bundle output path before export", () => {
    expect(validateSupportBundleOutputPath("")).toBe("Support bundle output path is required.");
    expect(validateSupportBundleOutputPath("   ")).toBe(
      "Support bundle output path is required."
    );
    expect(validateSupportBundleOutputPath("/tmp/support-bundle.json")).toBeNull();
  });

  it("formats integrity finding codes and repair actions for the panel", () => {
    expect(formatIntegrityFindingCode("attachment_blob_checksum_mismatch")).toBe(
      "Attachment Blob Checksum Mismatch"
    );
    expect(formatIntegrityRepairAction("prune_orphan_attachment_blobs")).toBe(
      "Prune orphan attachment blobs"
    );
    expect(formatIntegrityRepairAction(null)).toBe("Report only");
    expect(formatIntegrityRepairAction("repair_task_parent")).toBe("repair task parent");
  });

  it("detects when deterministic orphan-blob repair is available", () => {
    expect(canRepairOrphanAttachmentBlobs(null)).toBe(false);
    expect(
      canRepairOrphanAttachmentBlobs(
        buildReport([
          buildFinding(),
          buildFinding({
            repairable: true,
            repair_action: "prune_orphan_attachment_blobs"
          })
        ])
      )
    ).toBe(true);
  });

  it("limits the displayed integrity evidence rows", () => {
    const finding = buildFinding();

    expect(summarizeIntegrityEvidence(finding)).toEqual(finding.evidence.slice(0, 3));
    expect(summarizeIntegrityEvidence(finding, 2)).toEqual(finding.evidence.slice(0, 2));
  });
});
