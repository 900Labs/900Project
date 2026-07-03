#!/usr/bin/env node

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";

import {
  DEFAULT_FIXTURE_PROVENANCE_LEDGER_OUTPUT_PATH,
  FIXTURE_PROVENANCE_LEDGER_FORMAT_VERSION
} from "./fixture-provenance-ledger.js";
import {
  ISSUE_KIT_FILE_NAME,
  ISSUE_KIT_FORMAT_VERSION,
  ISSUE_SUMMARY_FILE_NAME
} from "./issue-reproduction-kit.js";
import {
  RELEASE_WITNESS_FILE_NAME,
  RELEASE_WITNESS_FORMAT_VERSION
} from "../release/release-witness-pack.js";
import {
  RECOVERY_INCIDENT_FIXTURE_INCIDENTS_DIRECTORY,
  RECOVERY_INCIDENT_FIXTURE_PACK_FILE_NAME,
  RECOVERY_INCIDENT_FIXTURE_PACK_FORMAT_VERSION
} from "./recovery-incident-fixtures.js";
import { readOption } from "../release/cli-options.js";
import { VALIDATION_RECEIPT_FORMAT_VERSION } from "./validation-receipts.js";

export const REVIEW_DOSSIER_PACK_FORMAT_VERSION = 1;
export const REVIEW_DOSSIER_GUIDE_PATH = "docs/process/review-dossier-pack.md";
export const REVIEW_DOSSIER_FILE_NAME = "review-dossier.json";
export const REVIEW_DOSSIER_SUMMARY_FILE_NAME = "review-dossier.md";
export const DEFAULT_REVIEW_DOSSIER_PROVENANCE_LEDGER_PATH =
  DEFAULT_FIXTURE_PROVENANCE_LEDGER_OUTPUT_PATH;

const COMPATIBILITY_REPORT_PATH = "artifacts/compatibility-matrix/report.json";
const PERFORMANCE_REPORT_PATH = "artifacts/performance-gates/report.json";

const ISSUE_KIT_MANAGED_RELATIVE_PATHS = Object.freeze([
  ISSUE_KIT_FILE_NAME,
  ISSUE_SUMMARY_FILE_NAME,
  path.join("evidence", "support-bundle"),
  path.join("evidence", "release-publish"),
  path.join("evidence", "artifacts", "transfer-fixtures"),
  path.join("evidence", "artifacts", "performance-gates"),
  path.join("evidence", "artifacts", "compatibility-matrix")
]);

const RELEASE_WITNESS_MANAGED_RELATIVE_PATHS = Object.freeze([
  RELEASE_WITNESS_FILE_NAME,
  "evidence"
]);

const RECOVERY_INCIDENT_MANAGED_RELATIVE_PATHS = Object.freeze([
  RECOVERY_INCIDENT_FIXTURE_PACK_FILE_NAME,
  RECOVERY_INCIDENT_FIXTURE_INCIDENTS_DIRECTORY
]);

const MANAGED_OUTPUT_RELATIVE_PATHS = Object.freeze([
  REVIEW_DOSSIER_FILE_NAME,
  REVIEW_DOSSIER_SUMMARY_FILE_NAME,
  path.join("inputs", "validation-receipt"),
  path.join("inputs", "fixture-provenance-ledger"),
  path.join("evidence", "issue-kit"),
  path.join("evidence", "fixture-family"),
  path.join("evidence", "release-witness"),
  path.join("evidence", "recovery-incident-fixtures"),
  path.join("evidence", "artifacts", "compatibility-matrix"),
  path.join("evidence", "artifacts", "performance-gates")
]);

function fail(message) {
  throw new Error(message);
}

function ensure(condition, message) {
  if (!condition) {
    fail(message);
  }
}

function isRecord(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function toPortablePath(value) {
  return value.split(path.sep).join("/");
}

function resolvePathFrom(baseDir, targetPath) {
  ensure(typeof targetPath === "string" && targetPath.trim().length > 0, "Path is required");
  return path.isAbsolute(targetPath)
    ? path.resolve(targetPath)
    : path.resolve(baseDir, targetPath);
}

function pathIsWithinRoot(rootPath, targetPath) {
  const relative = path.relative(rootPath, targetPath);
  return relative === "" || (!relative.startsWith("..") && !path.isAbsolute(relative));
}

function resolveWorkspaceOwnedPath(workspaceRoot, workspaceRelativePath) {
  ensure(
    typeof workspaceRelativePath === "string" && workspaceRelativePath.trim().length > 0,
    "Workspace-relative path is required"
  );

  const absolutePath = path.resolve(workspaceRoot, workspaceRelativePath);
  ensure(
    pathIsWithinRoot(workspaceRoot, absolutePath),
    `Refused to read ${workspaceRelativePath} because it escapes the configured workspace root.`
  );

  return {
    absolutePath,
    workspaceRelativePath: toPortablePath(path.relative(workspaceRoot, absolutePath))
  };
}

function gitValue(repoRoot, args, fallback = null) {
  try {
    return execFileSync("git", args, {
      cwd: repoRoot,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"]
    }).trim();
  } catch {
    return fallback;
  }
}

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function sha256File(filePath) {
  return crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex");
}

function summarizeDirectory(rootPath) {
  let fileCount = 0;
  let totalSizeBytes = 0;
  const stack = [rootPath];

  while (stack.length > 0) {
    const current = stack.pop();
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const entryPath = path.join(current, entry.name);
      if (entry.isDirectory()) {
        stack.push(entryPath);
        continue;
      }

      if (entry.isFile()) {
        fileCount += 1;
        totalSizeBytes += fs.statSync(entryPath).size;
      }
    }
  }

  return {
    file_count: fileCount,
    total_size_bytes: totalSizeBytes
  };
}

function resetManagedOutputPaths(outputDir) {
  for (const relativePath of MANAGED_OUTPUT_RELATIVE_PATHS) {
    fs.rmSync(path.join(outputDir, relativePath), {
      recursive: true,
      force: true
    });
  }
}

function copyFileToOutput({ sourcePath, outputDir, outputRelativePath }) {
  const absoluteOutputPath = path.join(outputDir, outputRelativePath);
  fs.mkdirSync(path.dirname(absoluteOutputPath), { recursive: true });
  fs.copyFileSync(sourcePath, absoluteOutputPath);

  const stats = fs.statSync(absoluteOutputPath);
  return {
    copied_output_relative_path: toPortablePath(outputRelativePath),
    copied_kind: "file",
    copied_size_bytes: stats.size,
    copied_file_count: 1,
    copied_sha256: sha256File(absoluteOutputPath)
  };
}

function copyDirectoryToOutput({ sourcePath, outputDir, outputRelativePath }) {
  const absoluteOutputPath = path.join(outputDir, outputRelativePath);
  fs.mkdirSync(path.dirname(absoluteOutputPath), { recursive: true });
  fs.cpSync(sourcePath, absoluteOutputPath, {
    recursive: true
  });

  const summary = summarizeDirectory(absoluteOutputPath);
  return {
    copied_output_relative_path: toPortablePath(outputRelativePath),
    copied_kind: "directory",
    copied_size_bytes: summary.total_size_bytes,
    copied_file_count: summary.file_count,
    copied_sha256: null
  };
}

function copyPathToOutput({ sourcePath, outputDir, outputRelativePath }) {
  const stats = fs.statSync(sourcePath);
  if (stats.isDirectory()) {
    return copyDirectoryToOutput({
      sourcePath,
      outputDir,
      outputRelativePath
    });
  }

  ensure(stats.isFile(), `Managed path must be a file or directory: ${sourcePath}`);
  return copyFileToOutput({
    sourcePath,
    outputDir,
    outputRelativePath
  });
}

function copyManagedPaths({ sourceRoot, outputDir, outputBaseRelativePath, managedPaths }) {
  const copiedPaths = [];

  for (const relativePath of managedPaths) {
    const absolutePath = path.join(sourceRoot, relativePath);
    if (!fs.existsSync(absolutePath)) {
      continue;
    }

    copiedPaths.push(
      copyPathToOutput({
        sourcePath: absolutePath,
        outputDir,
        outputRelativePath: path.join(outputBaseRelativePath, relativePath)
      })
    );
  }

  return copiedPaths;
}

function copiedRecord({
  id,
  label,
  familyId = null,
  derivation,
  sourceWorkspaceRelativePath = null,
  notes = [],
  copied
}) {
  return {
    id,
    label,
    family_id: familyId,
    derivation,
    status: "copied",
    source_workspace_relative_path: sourceWorkspaceRelativePath,
    copied_output_relative_path: copied.copied_output_relative_path,
    copied_kind: copied.copied_kind,
    copied_size_bytes: copied.copied_size_bytes,
    copied_file_count: copied.copied_file_count,
    copied_sha256: copied.copied_sha256,
    missing_reason: null,
    notes
  };
}

function missingRecord({
  id,
  label,
  familyId = null,
  derivation,
  sourceWorkspaceRelativePath = null,
  missingReason,
  notes = []
}) {
  return {
    id,
    label,
    family_id: familyId,
    derivation,
    status: "missing",
    source_workspace_relative_path: sourceWorkspaceRelativePath,
    copied_output_relative_path: null,
    copied_kind: null,
    copied_size_bytes: null,
    copied_file_count: null,
    copied_sha256: null,
    missing_reason: missingReason,
    notes
  };
}

function notApplicableRecord({
  id,
  label,
  familyId = null,
  derivation,
  notes = []
}) {
  return {
    id,
    label,
    family_id: familyId,
    derivation,
    status: "not_applicable",
    source_workspace_relative_path: null,
    copied_output_relative_path: null,
    copied_kind: null,
    copied_size_bytes: null,
    copied_file_count: null,
    copied_sha256: null,
    missing_reason: null,
    notes
  };
}

function validateValidationReceipt(receipt) {
  ensure(isRecord(receipt), "Validation receipt must be a JSON object");
  ensure(
    receipt.format_version === VALIDATION_RECEIPT_FORMAT_VERSION,
    `Unsupported validation receipt format version: ${receipt.format_version ?? "unknown"}`
  );
  ensure(
    receipt.receipt_type === "validation-receipt",
    `Unsupported validation receipt type: ${receipt.receipt_type ?? "unknown"}`
  );
  ensure(isRecord(receipt.profile), "Validation receipt profile is required");
  ensure(
    typeof receipt.profile.id === "string" && receipt.profile.id.length > 0,
    "Validation receipt profile id is required"
  );
}

function validateProvenanceLedger(ledger) {
  ensure(isRecord(ledger), "Fixture provenance ledger must be a JSON object");
  ensure(
    ledger.format_version === FIXTURE_PROVENANCE_LEDGER_FORMAT_VERSION,
    `Unsupported fixture provenance ledger format version: ${ledger.format_version ?? "unknown"}`
  );
  ensure(
    ledger.ledger_type === "fixture-provenance-ledger",
    `Unsupported fixture provenance ledger type: ${ledger.ledger_type ?? "unknown"}`
  );
  ensure(Array.isArray(ledger.families), "Fixture provenance ledger families are required");
}

function validateIssueKitManifest(manifest) {
  ensure(isRecord(manifest), "Issue kit manifest must be a JSON object");
  ensure(
    manifest.format_version === ISSUE_KIT_FORMAT_VERSION,
    `Unsupported issue kit format version: ${manifest.format_version ?? "unknown"}`
  );
  ensure(
    manifest.kit_kind === "issue-reproduction-kit",
    `Unsupported issue kit kind: ${manifest.kit_kind ?? "unknown"}`
  );
  ensure(
    manifest.public_safe_contract === true,
    "Issue kit manifest must declare the public-safe contract"
  );
  ensure(
    Array.isArray(manifest.requested_repo_evidence_categories),
    "Issue kit requested repo evidence categories must be an array"
  );
  ensure(Array.isArray(manifest.repo_evidence), "Issue kit repo evidence must be an array");
}

function validateReleaseWitnessManifest(manifest) {
  ensure(isRecord(manifest), "Release witness manifest must be a JSON object");
  ensure(
    manifest.format_version === RELEASE_WITNESS_FORMAT_VERSION,
    `Unsupported release witness format version: ${manifest.format_version ?? "unknown"}`
  );
  ensure(
    manifest.public_safe === true,
    "Release witness manifest must declare the public-safe contract"
  );
}

function validateRecoveryIncidentSummary(summary) {
  ensure(isRecord(summary), "Recovery incident summary must be a JSON object");
  ensure(
    summary.format_version === RECOVERY_INCIDENT_FIXTURE_PACK_FORMAT_VERSION,
    `Unsupported recovery incident summary format version: ${summary.format_version ?? "unknown"}`
  );
  ensure(Array.isArray(summary.incidents), "Recovery incident summary must include incidents");
}

function copyInputFileRecord({
  id,
  label,
  derivation,
  sourcePath,
  outputDir,
  outputRelativePath,
  validator,
  notes = []
}) {
  ensure(fs.existsSync(sourcePath), `${label} is missing: ${path.basename(sourcePath)}`);
  const manifest = readJson(sourcePath);
  validator(manifest);
  const copied = copyFileToOutput({
    sourcePath,
    outputDir,
    outputRelativePath
  });

  return {
    record: copiedRecord({
      id,
      label,
      derivation,
      notes,
      copied
    }),
    manifest
  };
}

function copyWorkspaceFileRecord({
  repoRoot,
  outputDir,
  id,
  label,
  familyId = null,
  workspaceRelativePath,
  notes = []
}) {
  const resolved = resolveWorkspaceOwnedPath(repoRoot, workspaceRelativePath);
  if (!fs.existsSync(resolved.absolutePath)) {
    return missingRecord({
      id,
      label,
      familyId,
      derivation: "workspace-generated",
      sourceWorkspaceRelativePath: resolved.workspaceRelativePath,
      missingReason:
        `Expected repo-owned evidence is absent from the current checkout: ${resolved.workspaceRelativePath}.`,
      notes
    });
  }

  const copied = copyPathToOutput({
    sourcePath: resolved.absolutePath,
    outputDir,
    outputRelativePath: path.join("evidence", resolved.workspaceRelativePath)
  });

  return copiedRecord({
    id,
    label,
    familyId,
    derivation: "workspace-generated",
    sourceWorkspaceRelativePath: resolved.workspaceRelativePath,
    notes,
    copied
  });
}

function copyIssueKitDirectory({ repoRoot, outputDir, issueKitDir }) {
  const absoluteIssueKitDir = resolvePathFrom(repoRoot, issueKitDir);
  ensure(
    fs.existsSync(absoluteIssueKitDir) && fs.statSync(absoluteIssueKitDir).isDirectory(),
    `Issue kit directory is missing: ${issueKitDir}`
  );

  const manifestPath = path.join(absoluteIssueKitDir, ISSUE_KIT_FILE_NAME);
  ensure(fs.existsSync(manifestPath), `Issue kit manifest is missing: ${ISSUE_KIT_FILE_NAME}`);
  const manifest = readJson(manifestPath);
  validateIssueKitManifest(manifest);

  const copiedPaths = copyManagedPaths({
    sourceRoot: absoluteIssueKitDir,
    outputDir,
    outputBaseRelativePath: path.join("evidence", "issue-kit"),
    managedPaths: ISSUE_KIT_MANAGED_RELATIVE_PATHS
  });

  return {
    record: copiedRecord({
      id: "issue_kit",
      label: "Issue reproduction kit",
      derivation: "copied-input",
      notes: [
        `Requested repo evidence categories: ${manifest.requested_repo_evidence_categories.join(", ") || "none"}.`,
        `Issue kit manifest currently reports ${manifest.repo_evidence.filter((record) => record.status === "copied").length} copied repo evidence record(s).`,
        `Issue kit manifest currently reports ${manifest.repo_evidence.filter((record) => record.status === "missing").length} missing repo evidence record(s).`
      ],
      copied: {
        copied_output_relative_path: "evidence/issue-kit",
        copied_kind: "directory",
        copied_size_bytes: copiedPaths.reduce((sum, entry) => sum + entry.copied_size_bytes, 0),
        copied_file_count: copiedPaths.reduce((sum, entry) => sum + entry.copied_file_count, 0),
        copied_sha256: null
      }
    }),
    manifest
  };
}

function copyReleaseWitnessDirectory({ repoRoot, outputDir, releaseWitnessDir }) {
  if (!releaseWitnessDir) {
    return notApplicableRecord({
      id: "release_witness",
      label: "Release witness pack",
      derivation: "optional-input",
      notes: ["Release-surface evidence was not requested for this dossier."]
    });
  }

  const absoluteReleaseWitnessDir = resolvePathFrom(repoRoot, releaseWitnessDir);
  ensure(
    fs.existsSync(absoluteReleaseWitnessDir) && fs.statSync(absoluteReleaseWitnessDir).isDirectory(),
    `Release witness directory is missing: ${releaseWitnessDir}`
  );

  const manifestPath = path.join(absoluteReleaseWitnessDir, RELEASE_WITNESS_FILE_NAME);
  ensure(
    fs.existsSync(manifestPath),
    `Release witness manifest is missing: ${RELEASE_WITNESS_FILE_NAME}`
  );
  const manifest = readJson(manifestPath);
  validateReleaseWitnessManifest(manifest);

  const copiedPaths = copyManagedPaths({
    sourceRoot: absoluteReleaseWitnessDir,
    outputDir,
    outputBaseRelativePath: path.join("evidence", "release-witness"),
    managedPaths: RELEASE_WITNESS_MANAGED_RELATIVE_PATHS
  });

  return copiedRecord({
    id: "release_witness",
    label: "Release witness pack",
    derivation: "optional-input",
    notes: [
      `Release witness status: ${manifest.status ?? "unknown"}.`,
      `Copied local evidence count: ${manifest.copied_local_evidence_count ?? 0}.`,
      `Missing local evidence count: ${manifest.missing_local_evidence_count ?? 0}.`
    ],
    copied: {
      copied_output_relative_path: "evidence/release-witness",
      copied_kind: "directory",
      copied_size_bytes: copiedPaths.reduce((sum, entry) => sum + entry.copied_size_bytes, 0),
      copied_file_count: copiedPaths.reduce((sum, entry) => sum + entry.copied_file_count, 0),
      copied_sha256: null
    }
  });
}

function copyRecoveryIncidentDirectory({ repoRoot, outputDir, recoveryIncidentRoot }) {
  if (!recoveryIncidentRoot) {
    return notApplicableRecord({
      id: "recovery_incident_pack",
      label: "Recovery incident fixture pack",
      derivation: "optional-input",
      notes: ["Recovery-surface evidence was not requested for this dossier."]
    });
  }

  const absoluteRecoveryIncidentRoot = resolvePathFrom(repoRoot, recoveryIncidentRoot);
  ensure(
    fs.existsSync(absoluteRecoveryIncidentRoot) &&
      fs.statSync(absoluteRecoveryIncidentRoot).isDirectory(),
    `Recovery incident fixture root is missing: ${recoveryIncidentRoot}`
  );

  const summaryPath = path.join(
    absoluteRecoveryIncidentRoot,
    RECOVERY_INCIDENT_FIXTURE_PACK_FILE_NAME
  );
  ensure(
    fs.existsSync(summaryPath),
    `Recovery incident summary is missing: ${RECOVERY_INCIDENT_FIXTURE_PACK_FILE_NAME}`
  );
  const summary = readJson(summaryPath);
  validateRecoveryIncidentSummary(summary);

  const copiedPaths = copyManagedPaths({
    sourceRoot: absoluteRecoveryIncidentRoot,
    outputDir,
    outputBaseRelativePath: path.join("evidence", "recovery-incident-fixtures"),
    managedPaths: RECOVERY_INCIDENT_MANAGED_RELATIVE_PATHS
  });

  return copiedRecord({
    id: "recovery_incident_pack",
    label: "Recovery incident fixture pack",
    derivation: "optional-input",
    notes: [
      `Incident count: ${summary.incident_count ?? summary.incidents.length}.`,
      `Classifications captured: ${Object.keys(summary.classifications ?? {}).join(", ") || "none"}.`
    ],
    copied: {
      copied_output_relative_path: "evidence/recovery-incident-fixtures",
      copied_kind: "directory",
      copied_size_bytes: copiedPaths.reduce((sum, entry) => sum + entry.copied_size_bytes, 0),
      copied_file_count: copiedPaths.reduce((sum, entry) => sum + entry.copied_file_count, 0),
      copied_sha256: null
    }
  });
}

function buildFixtureFamilyContext({
  repoRoot,
  outputDir,
  ledger,
  fixtureFamilyId
}) {
  if (!fixtureFamilyId) {
    return {
      context: null,
      records: []
    };
  }

  const family = ledger.families.find((entry) => entry.id === fixtureFamilyId) ?? null;
  ensure(
    family !== null,
    `Unknown fixture family "${fixtureFamilyId}". Run the provenance ledger and choose one of: ${ledger.families.map((entry) => entry.id).join(", ")}`
  );

  const records = family.artifacts.map((artifact, index) => {
    const label = `${family.title} artifact ${index + 1}`;
    if (artifact.available !== true) {
      return missingRecord({
        id: `${fixtureFamilyId}_${index + 1}`,
        label,
        familyId: family.id,
        derivation: "workspace-family",
        sourceWorkspaceRelativePath: artifact.workspace_relative_path,
        missingReason:
          `Fixture provenance ledger marked this artifact as unavailable: ${artifact.workspace_relative_path}.`,
        notes: ["Artifact availability came from the reviewed provenance ledger."]
      });
    }

    return copyWorkspaceFileRecord({
      repoRoot,
      outputDir,
      id: `${fixtureFamilyId}_${index + 1}`,
      label,
      familyId: family.id,
      workspaceRelativePath: artifact.workspace_relative_path,
      notes: ["Artifact copied from the reviewed fixture-family context."]
    });
  });

  return {
    context: {
      kind: "fixture-family",
      family: {
        id: family.id,
        title: family.title,
        provenance_classification: family.provenance_classification,
        owner_commands: Array.isArray(family.owner_commands) ? family.owner_commands : [],
        canonical_docs: Array.isArray(family.canonical_docs) ? family.canonical_docs : []
      }
    },
    records
  };
}

function buildIssueKitContext(issueKitManifest) {
  if (!issueKitManifest) {
    return null;
  }

  return {
    kind: "issue-kit",
    issue_kit: {
      requested_repo_evidence_categories: issueKitManifest.requested_repo_evidence_categories,
      copied_repo_evidence_count: issueKitManifest.repo_evidence.filter(
        (record) => record.status === "copied"
      ).length,
      missing_repo_evidence_count: issueKitManifest.repo_evidence.filter(
        (record) => record.status === "missing"
      ).length
    }
  };
}

function buildReviewDossierSummary({ dossier }) {
  const copiedEntries = dossier.evidence_entries.filter((entry) => entry.status === "copied");
  const missingEntries = dossier.evidence_entries.filter((entry) => entry.status === "missing");
  const notApplicableEntries = dossier.evidence_entries.filter(
    (entry) => entry.status === "not_applicable"
  );

  const lines = [
    "# Public Review Dossier",
    "",
    `- Status: ${dossier.status}`,
    `- Validation profile: ${dossier.validation_profile_id}`,
    `- Primary context: ${dossier.context.kind}`,
    `- Copied evidence entries: ${copiedEntries.length}`,
    `- Linked source-path entries: ${dossier.linked_source_path_count}`,
    `- Missing evidence entries: ${missingEntries.length}`,
    `- Not-included evidence entries: ${notApplicableEntries.length}`,
    ""
  ];

  if (dossier.context.kind === "fixture-family" && dossier.context.family) {
    lines.push(`- Fixture family: ${dossier.context.family.id}`);
    lines.push(
      `- Provenance classification: ${dossier.context.family.provenance_classification}`
    );
    lines.push("");
  } else if (dossier.context.kind === "issue-kit" && dossier.context.issue_kit) {
    lines.push(
      `- Requested repo evidence categories: ${dossier.context.issue_kit.requested_repo_evidence_categories.join(", ") || "none"}`
    );
    lines.push(
      `- Issue-kit repo evidence counts: ${dossier.context.issue_kit.copied_repo_evidence_count} copied, ${dossier.context.issue_kit.missing_repo_evidence_count} missing`
    );
    lines.push("");
  }

  lines.push("## Copied Evidence");
  if (copiedEntries.length === 0) {
    lines.push("- none");
  } else {
    for (const entry of copiedEntries) {
      lines.push(
        `- ${entry.label}: ${entry.copied_output_relative_path} (${entry.copied_kind}, ${entry.copied_file_count} file(s))`
      );
    }
  }
  lines.push("");
  lines.push("## Missing Evidence");
  if (missingEntries.length === 0) {
    lines.push("- none");
  } else {
    for (const entry of missingEntries) {
      lines.push(`- ${entry.label}: ${entry.missing_reason}`);
    }
  }
  lines.push("");
  lines.push("## Not Included");
  if (notApplicableEntries.length === 0) {
    lines.push("- none");
  } else {
    for (const entry of notApplicableEntries) {
      lines.push(`- ${entry.label}: ${entry.notes.join(" ")}`);
    }
  }

  return `${lines.join("\n")}\n`;
}

export function writePublicReviewDossier({
  repoRoot = process.cwd(),
  validationReceiptPath,
  provenanceLedgerPath = DEFAULT_REVIEW_DOSSIER_PROVENANCE_LEDGER_PATH,
  outputDir,
  issueKitDir = "",
  fixtureFamilyId = "",
  releaseWitnessDir = "",
  recoveryIncidentRoot = ""
} = {}) {
  ensure(validationReceiptPath, "--validation-receipt is required");
  ensure(outputDir, "--output-dir is required");

  const hasIssueKitContext = typeof issueKitDir === "string" && issueKitDir.trim().length > 0;
  const hasFixtureFamilyContext =
    typeof fixtureFamilyId === "string" && fixtureFamilyId.trim().length > 0;

  ensure(
    hasIssueKitContext !== hasFixtureFamilyContext,
    "Exactly one of --issue-kit-dir or --fixture-family is required"
  );

  const resolvedValidationReceiptPath = resolvePathFrom(repoRoot, validationReceiptPath);
  const resolvedProvenanceLedgerPath = resolvePathFrom(repoRoot, provenanceLedgerPath);
  const resolvedOutputDir = resolvePathFrom(repoRoot, outputDir);

  fs.mkdirSync(resolvedOutputDir, { recursive: true });
  resetManagedOutputPaths(resolvedOutputDir);

  const validationReceiptCopy = copyInputFileRecord({
    id: "validation_receipt",
    label: "Validation receipt",
    derivation: "required-input",
    sourcePath: resolvedValidationReceiptPath,
    outputDir: resolvedOutputDir,
    outputRelativePath: path.join("inputs", "validation-receipt", "receipt.json"),
    validator: validateValidationReceipt
  });
  const provenanceLedgerCopy = copyInputFileRecord({
    id: "fixture_provenance_ledger",
    label: "Fixture provenance ledger",
    derivation: "required-input",
    sourcePath: resolvedProvenanceLedgerPath,
    outputDir: resolvedOutputDir,
    outputRelativePath: path.join("inputs", "fixture-provenance-ledger", "report.json"),
    validator: validateProvenanceLedger
  });

  const issueKitCopy = hasIssueKitContext
    ? copyIssueKitDirectory({
        repoRoot,
        outputDir: resolvedOutputDir,
        issueKitDir
      })
    : null;
  const fixtureFamilyContext = buildFixtureFamilyContext({
    repoRoot,
    outputDir: resolvedOutputDir,
    ledger: provenanceLedgerCopy.manifest,
    fixtureFamilyId
  });

  const compatibilityRecord = copyWorkspaceFileRecord({
    repoRoot,
    outputDir: resolvedOutputDir,
    id: "compatibility_report",
    label: "Compatibility matrix report",
    familyId: "compatibility-matrix",
    workspaceRelativePath: COMPATIBILITY_REPORT_PATH
  });
  const performanceRecord = copyWorkspaceFileRecord({
    repoRoot,
    outputDir: resolvedOutputDir,
    id: "performance_report",
    label: "Performance gates report",
    familyId: "performance-gates",
    workspaceRelativePath: PERFORMANCE_REPORT_PATH
  });
  const releaseWitnessRecord = copyReleaseWitnessDirectory({
    repoRoot,
    outputDir: resolvedOutputDir,
    releaseWitnessDir
  });
  const recoveryIncidentRecord = copyRecoveryIncidentDirectory({
    repoRoot,
    outputDir: resolvedOutputDir,
    recoveryIncidentRoot
  });

  const evidenceEntries = [
    validationReceiptCopy.record,
    provenanceLedgerCopy.record,
    ...(issueKitCopy ? [issueKitCopy.record] : []),
    ...fixtureFamilyContext.records,
    compatibilityRecord,
    performanceRecord,
    releaseWitnessRecord,
    recoveryIncidentRecord
  ];

  const copiedEvidenceCount = evidenceEntries.filter((entry) => entry.status === "copied").length;
  const linkedSourcePathCount = evidenceEntries.filter(
    (entry) =>
      entry.status === "copied" &&
      typeof entry.source_workspace_relative_path === "string"
  ).length;
  const missingEvidenceCount = evidenceEntries.filter((entry) => entry.status === "missing").length;
  const notApplicableEvidenceCount = evidenceEntries.filter(
    (entry) => entry.status === "not_applicable"
  ).length;

  const dossier = {
    format_version: REVIEW_DOSSIER_PACK_FORMAT_VERSION,
    dossier_kind: "public-review-dossier",
    status: missingEvidenceCount > 0 ? "warning" : "ok",
    public_safe: true,
    generated_at: new Date().toISOString(),
    repo: {
      branch: gitValue(repoRoot, ["rev-parse", "--abbrev-ref", "HEAD"]),
      commit: gitValue(repoRoot, ["rev-parse", "HEAD"])
    },
    boundaries: {
      scope:
        "This dossier composes reviewed public-safe repo evidence into one reviewer handoff pack. It must not package private workspace content or secrets.",
      execution_model:
        "The dossier copies only reviewed public-safe inputs and repo-owned generated evidence. It does not execute product workflows or create new release state.",
      privacy_rule:
        "Missing evidence must stay explicit instead of being backfilled from private machine state."
    },
    validation_profile_id: validationReceiptCopy.manifest.profile.id,
    context:
      issueKitCopy !== null
        ? buildIssueKitContext(issueKitCopy.manifest)
        : fixtureFamilyContext.context,
    evidence_entries: evidenceEntries,
    copied_evidence_count: copiedEvidenceCount,
    linked_source_path_count: linkedSourcePathCount,
    missing_evidence_count: missingEvidenceCount,
    not_applicable_evidence_count: notApplicableEvidenceCount,
    outputs: {
      dossier_manifest: REVIEW_DOSSIER_FILE_NAME,
      dossier_summary: REVIEW_DOSSIER_SUMMARY_FILE_NAME
    }
  };

  const summary = buildReviewDossierSummary({ dossier });
  fs.writeFileSync(
    path.join(resolvedOutputDir, REVIEW_DOSSIER_FILE_NAME),
    `${JSON.stringify(dossier, null, 2)}\n`
  );
  fs.writeFileSync(path.join(resolvedOutputDir, REVIEW_DOSSIER_SUMMARY_FILE_NAME), summary);

  return {
    status: dossier.status,
    format_version: REVIEW_DOSSIER_PACK_FORMAT_VERSION,
    output_dir: resolvedOutputDir,
    copied_evidence_count: copiedEvidenceCount,
    linked_source_path_count: linkedSourcePathCount,
    missing_evidence_count: missingEvidenceCount,
    not_applicable_evidence_count: notApplicableEvidenceCount,
    output_files: {
      dossier_manifest: REVIEW_DOSSIER_FILE_NAME,
      dossier_summary: REVIEW_DOSSIER_SUMMARY_FILE_NAME
    },
    dossier
  };
}

export function runPublicReviewDossierCommand({
  repoRoot = process.cwd(),
  argv = process.argv
} = {}) {
  const result = writePublicReviewDossier({
    repoRoot,
    validationReceiptPath: readOption("validation-receipt", "", argv),
    provenanceLedgerPath: readOption(
      "provenance-ledger",
      DEFAULT_REVIEW_DOSSIER_PROVENANCE_LEDGER_PATH,
      argv
    ),
    outputDir: readOption("output-dir", "", argv),
    issueKitDir: readOption("issue-kit-dir", "", argv),
    fixtureFamilyId: readOption("fixture-family", "", argv),
    releaseWitnessDir: readOption("release-witness-dir", "", argv),
    recoveryIncidentRoot: readOption("recovery-incident-root", "", argv)
  });

  console.log(
    `Wrote public review dossier to ${result.output_dir}: ${result.copied_evidence_count} copied, ${result.missing_evidence_count} missing, ${result.not_applicable_evidence_count} not included, status ${result.status}.`
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    runPublicReviewDossierCommand();
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}
