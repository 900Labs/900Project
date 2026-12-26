import { describe, expect, it } from "vitest";

import {
  applySuggestedPath,
  buildImportReviewHandoffOutputPath,
  buildSupportBundleOutputPath,
  canRepairOrphanAttachmentBlobs,
  summarizeIntegrityEvidence,
  validateSupportBundleOutputPath,
} from "./maintainer-panel";
import {
  REPORTS,
  integrityFindingCopy,
  integrityRepairActionKey,
  integrityEvidenceCopy,
} from "./i18n/reports";
import { bindCatalog } from "./i18n/ui";
import type {
  WorkspaceIntegrityAuditReport,
  WorkspaceIntegrityFinding,
} from "./types";

function buildFinding(
  overrides: Partial<WorkspaceIntegrityFinding> = {},
): WorkspaceIntegrityFinding {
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
      { subject_type: "attachment", subject_id: "a-4", detail: "Four" },
    ],
    ...overrides,
  };
}

function buildReport(
  findings: WorkspaceIntegrityFinding[],
): WorkspaceIntegrityAuditReport {
  return {
    format_version: 1,
    generated_at: 123,
    healthy: findings.length === 0,
    total_findings: findings.length,
    blocking_finding_count: findings.filter((finding) => finding.blocking)
      .length,
    repairable_finding_count: findings.filter((finding) => finding.repairable)
      .length,
    findings,
  };
}

describe("maintainer panel helpers", () => {
  it("builds the support bundle output path from the workspace path", () => {
    expect(buildSupportBundleOutputPath("sample/workspace.sqlite")).toBe(
      "sample/workspace.sqlite.support-bundle.json",
    );
  });

  it("keeps multilingual titles inside a single suggested filename segment", () => {
    expect(
      buildImportReviewHandoffOutputPath(
        "plan.sqlite",
        "Cafe\u0301 / خطة .. परियोजना",
      ),
    ).toBe("plan.sqlite.café-خطة-परियोजना.import-review-handoff.json");
  });

  it("builds a slugged import review handoff output path", () => {
    expect(
      buildImportReviewHandoffOutputPath(
        "sample/workspace.sqlite",
        "Roadmap Review 2026",
      ),
    ).toBe(
      "sample/workspace.sqlite.roadmap-review-2026.import-review-handoff.json",
    );
    expect(
      buildImportReviewHandoffOutputPath("sample/workspace.sqlite", "   "),
    ).toBe("sample/workspace.sqlite.project.import-review-handoff.json");
  });

  it("updates suggested paths only when the current value is empty or still on the old suggestion", () => {
    expect(applySuggestedPath("", "", "sample/next.json")).toBe("sample/next.json");
    expect(
      applySuggestedPath("sample/old.json", "sample/old.json", "sample/next.json"),
    ).toBe("sample/next.json");
    expect(
      applySuggestedPath("sample/manual.json", "sample/old.json", "sample/next.json"),
    ).toBe("sample/manual.json");
  });

  it("requires a support bundle output path before export", () => {
    expect(validateSupportBundleOutputPath("")).toBe("supportPathRequired");
    expect(validateSupportBundleOutputPath("   ")).toBe("supportPathRequired");
    expect(
      validateSupportBundleOutputPath("sample/support-bundle.json"),
    ).toBeNull();
  });

  it("localizes findings and keeps raw I/O errors out of the guidance", () => {
    const en = bindCatalog(REPORTS, "en");
    const fr = bindCatalog(REPORTS, "fr");
    const code = "attachment_blob_checksum_mismatch";
    const [title] = integrityFindingCopy(code)!;
    expect(en(title)).toBe("Attachment Blob Checksum Mismatch");
    expect(fr(title)).toContain("Somme de contrôle");
    const evidence = integrityEvidenceCopy(
      code,
      `blob verification failed for data.txt (${"a".repeat(64)}): read failed`,
    );
    expect(evidence.diagnostic).toBe("read failed");
    expect(fr(evidence.key!, evidence.values)).not.toContain("read failed");
    expect(en(integrityRepairActionKey("prune_orphan_attachment_blobs")!)).toBe(
      "Remove attachment files without active records",
    );
    expect(fr(integrityRepairActionKey(null)!)).toBe("Signalement uniquement");
    expect(integrityRepairActionKey("repair_task_parent")).toBeUndefined();
  });

  it("detects when deterministic orphan-blob repair is available", () => {
    expect(canRepairOrphanAttachmentBlobs(null)).toBe(false);
    expect(
      canRepairOrphanAttachmentBlobs(
        buildReport([
          buildFinding(),
          buildFinding({
            repairable: true,
            repair_action: "prune_orphan_attachment_blobs",
          }),
        ]),
      ),
    ).toBe(true);
  });

  it("limits the displayed integrity evidence rows", () => {
    const finding = buildFinding();

    expect(summarizeIntegrityEvidence(finding)).toEqual(
      finding.evidence.slice(0, 3),
    );
    expect(summarizeIntegrityEvidence(finding, 2)).toEqual(
      finding.evidence.slice(0, 2),
    );
  });
});
