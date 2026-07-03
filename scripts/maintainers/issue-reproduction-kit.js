#!/usr/bin/env node

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";

import { readOption } from "../release/cli-options.js";

export const ISSUE_KIT_FORMAT_VERSION = 1;
export const ISSUE_KIT_FILE_NAME = "issue-reproduction-kit.json";
export const ISSUE_SUMMARY_FILE_NAME = "issue-summary.md";
export const SUPPORT_BUNDLE_COPY_NAME = "support-bundle.json";
const SUPPORTED_EVIDENCE_CATEGORIES = Object.freeze([
  "transfer-fixtures",
  "compatibility",
  "performance",
  "release-evidence"
]);
export const DEFAULT_EVIDENCE_CATEGORIES = Object.freeze([
  "transfer-fixtures",
  "compatibility"
]);
const MANAGED_OUTPUT_RELATIVE_PATHS = Object.freeze([
  ISSUE_KIT_FILE_NAME,
  ISSUE_SUMMARY_FILE_NAME,
  path.join("evidence", "support-bundle"),
  path.join("evidence", "release-publish"),
  path.join("evidence", "artifacts", "transfer-fixtures"),
  path.join("evidence", "artifacts", "performance-gates"),
  path.join("evidence", "artifacts", "compatibility-matrix")
]);

export const PUBLIC_SAFE_REPO_EVIDENCE = Object.freeze([
  {
    id: "release_evidence_ledger",
    category: "release-evidence",
    label: "Release evidence ledger",
    workspaceRelativePath: "release-publish/release-evidence-ledger.json",
    supportBundleKey: "release_evidence_ledger"
  },
  {
    id: "transfer_fixture_catalog",
    category: "transfer-fixtures",
    label: "Transfer fixture catalog",
    workspaceRelativePath: "artifacts/transfer-fixtures/catalog.json",
    supportBundleKey: "transfer_fixture_catalog"
  },
  {
    id: "performance_report",
    category: "performance",
    label: "Performance gates report",
    workspaceRelativePath: "artifacts/performance-gates/report.json",
    supportBundleKey: "performance_report"
  },
  {
    id: "compatibility_report",
    category: "compatibility",
    label: "Compatibility matrix report",
    workspaceRelativePath: "artifacts/compatibility-matrix/report.json",
    supportBundleKey: null
  }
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
  if (!targetPath) {
    return "";
  }

  if (path.isAbsolute(targetPath)) {
    return targetPath;
  }

  return path.resolve(baseDir, targetPath);
}

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function sha256File(filePath) {
  return crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex");
}

function copyFileToOutput({ sourcePath, outputDir, outputRelativePath }) {
  const absoluteOutputPath = path.join(outputDir, outputRelativePath);
  fs.mkdirSync(path.dirname(absoluteOutputPath), { recursive: true });
  fs.copyFileSync(sourcePath, absoluteOutputPath);

  const stats = fs.statSync(absoluteOutputPath);
  return {
    output_relative_path: toPortablePath(outputRelativePath),
    size_bytes: stats.size,
    sha256: sha256File(absoluteOutputPath)
  };
}

function normalizeFacts(pointer) {
  if (!Array.isArray(pointer?.facts)) {
    return [];
  }

  return pointer.facts
    .filter(
      (fact) =>
        fact &&
        typeof fact === "object" &&
        typeof fact.key === "string" &&
        typeof fact.value === "string"
    )
    .map((fact) => ({
      key: fact.key,
      value: fact.value
    }));
}

function normalizeDiagnostics(supportBundle) {
  if (!Array.isArray(supportBundle?.diagnostics)) {
    return [];
  }

  return supportBundle.diagnostics
    .filter(
      (diagnostic) =>
        diagnostic &&
        typeof diagnostic === "object" &&
        typeof diagnostic.message === "string"
    )
    .map((diagnostic) => ({
      source: typeof diagnostic.source === "string" ? diagnostic.source : "unknown",
      level: typeof diagnostic.level === "string" ? diagnostic.level : "warning",
      code: typeof diagnostic.code === "string" ? diagnostic.code : "unknown",
      message: diagnostic.message
    }));
}

function formatBoolean(value) {
  if (value === true) {
    return "yes";
  }

  if (value === false) {
    return "no";
  }

  return "unknown";
}

function formatValue(value) {
  return value ?? "unknown";
}

function normalizeEvidenceCategories(includeCategories) {
  if (Array.isArray(includeCategories)) {
    const normalized = [
      ...new Set(includeCategories.map((value) => value.trim()).filter(Boolean))
    ];
    ensure(normalized.length > 0, "At least one evidence category must be requested");

    const invalid = normalized.filter(
      (category) => !SUPPORTED_EVIDENCE_CATEGORIES.includes(category)
    );
    ensure(
      invalid.length === 0,
      `Unsupported evidence categories: ${invalid.join(", ")}`
    );

    return SUPPORTED_EVIDENCE_CATEGORIES.filter((category) =>
      normalized.includes(category)
    );
  }

  const rawValue =
    typeof includeCategories === "string" ? includeCategories.trim() : "";
  if (rawValue.length === 0) {
    return [...DEFAULT_EVIDENCE_CATEGORIES];
  }

  if (rawValue === "all") {
    return [...SUPPORTED_EVIDENCE_CATEGORIES];
  }

  return normalizeEvidenceCategories(rawValue.split(","));
}

function validateSupportBundleContract(supportBundle) {
  ensure(
    isRecord(supportBundle),
    "Support bundle must be a JSON object"
  );
  ensure(
    supportBundle.format_version === 1,
    `Unsupported support bundle format version: ${supportBundle.format_version ?? "unknown"}`
  );
  ensure(isRecord(supportBundle.app), "Support bundle app summary is required.");
  ensure(
    isRecord(supportBundle.app.updater),
    "Support bundle updater summary is required."
  );
  ensure(
    isRecord(supportBundle.workspace),
    "Support bundle workspace summary is required."
  );
  ensure(
    isRecord(supportBundle.settings),
    "Support bundle settings summary is required."
  );
  ensure(
    Array.isArray(supportBundle.settings.included_settings),
    "Support bundle included settings must be an array."
  );
  ensure(
    Array.isArray(supportBundle.settings.redacted_keys),
    "Support bundle redacted keys must be an array."
  );
  ensure(
    supportBundle.settings.included_settings.every(
      (entry) => isRecord(entry) && typeof entry.key === "string" && typeof entry.value === "string"
    ),
    "Support bundle included settings entries must contain string key/value pairs."
  );
  ensure(
    supportBundle.settings.redacted_keys.every((entry) => typeof entry === "string"),
    "Support bundle redacted keys must be strings."
  );
  ensure(
    isRecord(supportBundle.repo_evidence),
    "Support bundle repo evidence summary is required."
  );
  ensure(
    Array.isArray(supportBundle.diagnostics),
    "Support bundle diagnostics must be an array."
  );
  ensure(
    supportBundle.diagnostics.every(
      (entry) => isRecord(entry) && typeof entry.message === "string"
    ),
    "Support bundle diagnostics entries must contain a message."
  );
  ensure(
    Array.isArray(supportBundle.redactions),
    "Support bundle redactions must be an array."
  );
  ensure(
    supportBundle.redactions.every((entry) => typeof entry === "string"),
    "Support bundle redactions must be strings."
  );
}

function resetManagedOutputPaths(outputDir) {
  for (const relativePath of MANAGED_OUTPUT_RELATIVE_PATHS) {
    fs.rmSync(path.join(outputDir, relativePath), {
      force: true,
      recursive: true
    });
  }
}

function normalizeSupportBundleSummary(supportBundle, supportBundleCopy) {
  return {
    format_version: supportBundle?.format_version ?? null,
    copied_output_relative_path: supportBundleCopy.output_relative_path,
    file_name: path.basename(supportBundleCopy.output_relative_path),
    app: {
      version: supportBundle?.app?.version ?? null,
      platform: supportBundle?.app?.platform ?? null,
      arch: supportBundle?.app?.arch ?? null,
      updater: {
        enabled: supportBundle?.app?.updater?.enabled ?? null,
        current_version: supportBundle?.app?.updater?.current_version ?? null,
        platform: supportBundle?.app?.updater?.platform ?? null,
        disabled_reason: supportBundle?.app?.updater?.disabled_reason ?? null
      }
    },
    workspace: {
      encrypted: supportBundle?.workspace?.encrypted ?? null,
      lock_enabled: supportBundle?.workspace?.lock_enabled ?? null,
      lock_session_locked: supportBundle?.workspace?.lock_session_locked ?? null,
      total_projects: supportBundle?.workspace?.total_projects ?? null,
      active_projects: supportBundle?.workspace?.active_projects ?? null,
      total_tasks: supportBundle?.workspace?.total_tasks ?? null,
      overdue_tasks: supportBundle?.workspace?.overdue_tasks ?? null
    },
    settings: {
      total_settings: supportBundle?.settings?.total_settings ?? null,
      included_settings: Array.isArray(supportBundle?.settings?.included_settings)
        ? supportBundle.settings.included_settings
        : [],
      redacted_keys: Array.isArray(supportBundle?.settings?.redacted_keys)
        ? supportBundle.settings.redacted_keys
        : []
    },
    diagnostics: normalizeDiagnostics(supportBundle),
    redactions: Array.isArray(supportBundle?.redactions) ? supportBundle.redactions : []
  };
}

function buildMissingReason({
  descriptor,
  listedInSupportBundle,
  advertisedAvailable,
  repoFileExists
}) {
  if (repoFileExists) {
    return null;
  }

  if (!descriptor.supportBundleKey) {
    return "This repo-owned evidence is absent from the current checkout and is not part of the support-bundle pointer contract.";
  }

  if (!listedInSupportBundle) {
    return "Repo-owned evidence was not listed by the support bundle and is absent from this checkout.";
  }

  if (advertisedAvailable === true) {
    return "Support bundle advertised this evidence, but the repo-owned file is absent from this checkout.";
  }

  if (advertisedAvailable === false) {
    return "Support bundle marked this evidence unavailable and the repo-owned file is absent from this checkout.";
  }

  return "Repo-owned evidence is absent from this checkout.";
}

function buildSupportBundlePointerSummary(descriptor, supportBundle) {
  const repoEvidence = supportBundle?.repo_evidence ?? {};
  const pointer = descriptor.supportBundleKey ? repoEvidence[descriptor.supportBundleKey] : null;
  const listedInSupportBundle = Boolean(pointer);
  const advertisedPath =
    typeof pointer?.workspace_relative_path === "string"
      ? pointer.workspace_relative_path
      : null;

  return {
    pointer,
    listedInSupportBundle,
    advertisedAvailable:
      typeof pointer?.available === "boolean" ? pointer.available : null,
    advertisedPath,
    unexpectedAdvertisedPath:
      advertisedPath && advertisedPath !== descriptor.workspaceRelativePath
        ? advertisedPath
        : null
  };
}

function buildEvidenceRecord({ descriptor, repoRoot, outputDir, supportBundle }) {
  const {
    pointer,
    listedInSupportBundle,
    advertisedAvailable,
    advertisedPath,
    unexpectedAdvertisedPath
  } = buildSupportBundlePointerSummary(descriptor, supportBundle);
  const repoFilePath = path.join(repoRoot, descriptor.workspaceRelativePath);
  const repoFileExists = fs.existsSync(repoFilePath);
  const notes = [];

  let copiedArtifact = null;
  if (repoFileExists) {
    copiedArtifact = copyFileToOutput({
      sourcePath: repoFilePath,
      outputDir,
      outputRelativePath: path.join("evidence", descriptor.workspaceRelativePath)
    });
  }

  if (unexpectedAdvertisedPath) {
    notes.push(
      `Support bundle listed ${unexpectedAdvertisedPath}, but the issue kit only trusts the repo allowlist path ${descriptor.workspaceRelativePath}.`
    );
  }

  if (advertisedAvailable === false && repoFileExists) {
    notes.push(
      "Support bundle marked this evidence unavailable, but the current repo checkout has a public-safe copy."
    );
  }

  if (advertisedAvailable === true && !repoFileExists) {
    notes.push(
      "Support bundle expected this evidence, but the current repo checkout does not have the file."
    );
  }

  if (
    advertisedAvailable === true &&
    repoFileExists &&
    pointer?.sha256 &&
    pointer.sha256 !== copiedArtifact.sha256
  ) {
    notes.push("Current repo evidence SHA-256 does not match the supplied support bundle pointer.");
  }

  if (
    advertisedAvailable === true &&
    repoFileExists &&
    typeof pointer?.size_bytes === "number" &&
    pointer.size_bytes !== copiedArtifact.size_bytes
  ) {
    notes.push("Current repo evidence size does not match the supplied support bundle pointer.");
  }

  return {
    id: descriptor.id,
    category: descriptor.category,
    label: descriptor.label,
    workspace_relative_path: descriptor.workspaceRelativePath,
    support_bundle_key: descriptor.supportBundleKey,
    support_bundle: {
      listed: listedInSupportBundle,
      advertised_available: advertisedAvailable,
      workspace_relative_path:
        advertisedPath && advertisedPath === descriptor.workspaceRelativePath
          ? advertisedPath
          : null,
      unexpected_workspace_relative_path: unexpectedAdvertisedPath,
      size_bytes: typeof pointer?.size_bytes === "number" ? pointer.size_bytes : null,
      sha256: typeof pointer?.sha256 === "string" ? pointer.sha256 : null,
      facts: normalizeFacts(pointer)
    },
    status: repoFileExists ? "copied" : "missing",
    copied_output_relative_path: copiedArtifact?.output_relative_path ?? null,
    copied_size_bytes: copiedArtifact?.size_bytes ?? null,
    copied_sha256: copiedArtifact?.sha256 ?? null,
    missing_reason: buildMissingReason({
      descriptor,
      listedInSupportBundle,
      advertisedAvailable,
      repoFileExists
    }),
    notes
  };
}

function buildSkippedEvidenceRecord({ descriptor, supportBundle }) {
  const {
    pointer,
    listedInSupportBundle,
    advertisedAvailable,
    advertisedPath,
    unexpectedAdvertisedPath
  } = buildSupportBundlePointerSummary(descriptor, supportBundle);

  return {
    id: descriptor.id,
    category: descriptor.category,
    label: descriptor.label,
    workspace_relative_path: descriptor.workspaceRelativePath,
    support_bundle_key: descriptor.supportBundleKey,
    support_bundle: {
      listed: listedInSupportBundle,
      advertised_available: advertisedAvailable,
      workspace_relative_path:
        advertisedPath && advertisedPath === descriptor.workspaceRelativePath
          ? advertisedPath
          : null,
      unexpected_workspace_relative_path: unexpectedAdvertisedPath,
      size_bytes: typeof pointer?.size_bytes === "number" ? pointer.size_bytes : null,
      sha256: typeof pointer?.sha256 === "string" ? pointer.sha256 : null,
      facts: normalizeFacts(pointer)
    },
    status: "not_requested",
    copied_output_relative_path: null,
    copied_size_bytes: null,
    copied_sha256: null,
    missing_reason: null,
    notes: [
      "This repo-owned evidence category was intentionally excluded from the issue kit."
    ]
  };
}

function buildIssueSummaryMarkdown({ kit }) {
  const copiedRepoEvidence = kit.repo_evidence.filter((record) => record.status === "copied");
  const missingRepoEvidence = kit.repo_evidence.filter((record) => record.status === "missing");
  const skippedRepoEvidence = kit.repo_evidence.filter(
    (record) => record.status === "not_requested"
  );
  const diagnostics = kit.support_bundle.diagnostics;
  const redactions = kit.support_bundle.redactions;

  const requestedCategories = kit.requested_repo_evidence_categories
    .map((category) => `- \`${category}\``)
    .join("\n");

  const copiedLines =
    copiedRepoEvidence.length > 0
      ? copiedRepoEvidence
          .map(
            (record) =>
              `- \`${record.copied_output_relative_path}\` (${record.label}; source \`${record.workspace_relative_path}\`)`
          )
          .join("\n")
      : "- None";

  const missingLines =
    missingRepoEvidence.length > 0
      ? missingRepoEvidence
          .map(
            (record) =>
              `- \`${record.workspace_relative_path}\`: ${record.missing_reason}`
          )
          .join("\n")
      : "- None";

  const skippedLines =
    skippedRepoEvidence.length > 0
      ? skippedRepoEvidence
          .map(
            (record) =>
              `- \`${record.category}\`: ${record.label} (\`${record.workspace_relative_path}\`)`
          )
          .join("\n")
      : "- None";

  const diagnosticLines =
    diagnostics.length > 0
      ? diagnostics
          .map(
            (diagnostic) =>
              `- [${diagnostic.level}] ${diagnostic.source}/${diagnostic.code}: ${diagnostic.message}`
          )
          .join("\n")
      : "- None";

  const redactionLines =
    redactions.length > 0
      ? redactions.map((redaction) => `- \`${redaction}\``).join("\n")
      : "- None listed";

  return `# Issue Reproduction Summary

This summary is public-safe and diagnostic-only. It is derived from one exported support bundle plus selected repo-owned safe evidence copied from the current checkout.

## Summary

Describe the problem clearly.

## Environment

- Platform: ${formatValue(kit.support_bundle.app.platform)}
- Architecture: ${formatValue(kit.support_bundle.app.arch)}
- App version: ${formatValue(kit.support_bundle.app.version)}
- Workspace encrypted: ${formatBoolean(kit.support_bundle.workspace.encrypted)}
- Workspace lock enabled: ${formatBoolean(kit.support_bundle.workspace.lock_enabled)}
- Workspace session locked: ${formatBoolean(kit.support_bundle.workspace.lock_session_locked)}
- Total projects: ${formatValue(kit.support_bundle.workspace.total_projects)}
- Active projects: ${formatValue(kit.support_bundle.workspace.active_projects)}
- Total tasks: ${formatValue(kit.support_bundle.workspace.total_tasks)}
- Overdue tasks: ${formatValue(kit.support_bundle.workspace.overdue_tasks)}

## Requested Repo Evidence Categories

${requestedCategories}

## Safe Attachments

- Machine-readable issue kit: \`${ISSUE_KIT_FILE_NAME}\`
- Copied support bundle: \`${kit.support_bundle.copied_output_relative_path}\`
${copiedLines}

## Missing Requested Repo-Owned Evidence

${missingLines}

## Not Requested Repo-Owned Evidence

${skippedLines}

## Support Bundle Diagnostics

${diagnosticLines}

## Steps to Reproduce

1. Add the exact reproduction path or public fixture flow.
2. Record the exact command or UI entrypoint used.
3. State whether the failure reproduced locally, in PR CI, or in post-merge \`main\` CI.

## Expected Behavior

Describe what should have happened.

## Actual Behavior

Describe what happened instead.

## Notes

- This kit excludes private workspace rows, attachment blobs, passphrases, pin hashes, raw command logs, and absolute paths.
- This kit is not a backup, not an import/export artifact, and not a substitute for manual reproduction steps.
- Support-bundle redactions:
${redactionLines}
`;
}

export function buildIssueReproductionKit({
  repoRoot = process.cwd(),
  supportBundlePath,
  outputDir,
  includeCategories = DEFAULT_EVIDENCE_CATEGORIES
}) {
  ensure(supportBundlePath, "--support-bundle is required");
  ensure(outputDir, "--output-dir is required");

  const requestedEvidenceCategories = normalizeEvidenceCategories(includeCategories);
  const absoluteSupportBundlePath = resolvePathFrom(repoRoot, supportBundlePath);
  const absoluteOutputDir = resolvePathFrom(repoRoot, outputDir);

  ensure(
    fs.existsSync(absoluteSupportBundlePath),
    `Support bundle not found: ${path.basename(absoluteSupportBundlePath)}`
  );

  const supportBundle = readJson(absoluteSupportBundlePath);
  validateSupportBundleContract(supportBundle);

  fs.mkdirSync(absoluteOutputDir, { recursive: true });
  resetManagedOutputPaths(absoluteOutputDir);

  const supportBundleCopy = copyFileToOutput({
    sourcePath: absoluteSupportBundlePath,
    outputDir: absoluteOutputDir,
    outputRelativePath: path.join("evidence", "support-bundle", SUPPORT_BUNDLE_COPY_NAME)
  });

  const normalizedSupportBundle = normalizeSupportBundleSummary(
    supportBundle,
    supportBundleCopy
  );
  const repoEvidence = PUBLIC_SAFE_REPO_EVIDENCE.map((descriptor) =>
    requestedEvidenceCategories.includes(descriptor.category)
      ? buildEvidenceRecord({
          descriptor,
          repoRoot,
          outputDir: absoluteOutputDir,
          supportBundle
        })
      : buildSkippedEvidenceRecord({
          descriptor,
          supportBundle
        })
  );

  const kit = {
    format_version: ISSUE_KIT_FORMAT_VERSION,
    kit_kind: "issue-reproduction-kit",
    public_safe_contract: true,
    requested_repo_evidence_categories: requestedEvidenceCategories,
    guidance: [
      "diagnostic_only",
      "selected_repo_owned_evidence_only",
      "attach_issue_summary_and_machine_readable_manifest",
      "do_not_attach_live_workspace_or_.900proj_by_default"
    ],
    outputs: {
      issue_summary: ISSUE_SUMMARY_FILE_NAME,
      support_bundle_copy: normalizedSupportBundle.copied_output_relative_path
    },
    support_bundle: normalizedSupportBundle,
    repo_evidence: repoEvidence
  };

  const issueSummary = buildIssueSummaryMarkdown({ kit });

  fs.writeFileSync(
    path.join(absoluteOutputDir, ISSUE_KIT_FILE_NAME),
    `${JSON.stringify(kit, null, 2)}\n`
  );
  fs.writeFileSync(path.join(absoluteOutputDir, ISSUE_SUMMARY_FILE_NAME), issueSummary);

  const copiedRepoEvidence = repoEvidence.filter((record) => record.status === "copied");
  const missingRepoEvidence = repoEvidence.filter((record) => record.status === "missing");
  const skippedRepoEvidence = repoEvidence.filter(
    (record) => record.status === "not_requested"
  );

  return {
    status: "ok",
    format_version: ISSUE_KIT_FORMAT_VERSION,
    requested_repo_evidence_categories: requestedEvidenceCategories,
    output_files: {
      issue_reproduction_kit: ISSUE_KIT_FILE_NAME,
      issue_summary: ISSUE_SUMMARY_FILE_NAME,
      support_bundle_copy: normalizedSupportBundle.copied_output_relative_path
    },
    copied_repo_evidence_count: copiedRepoEvidence.length,
    missing_repo_evidence_count: missingRepoEvidence.length,
    skipped_repo_evidence_count: skippedRepoEvidence.length,
    copied_repo_evidence: copiedRepoEvidence.map((record) => ({
      id: record.id,
      category: record.category,
      workspace_relative_path: record.workspace_relative_path,
      copied_output_relative_path: record.copied_output_relative_path,
      notes: record.notes
    })),
    missing_repo_evidence: missingRepoEvidence.map((record) => ({
      id: record.id,
      category: record.category,
      workspace_relative_path: record.workspace_relative_path,
      missing_reason: record.missing_reason,
      notes: record.notes
    })),
    skipped_repo_evidence: skippedRepoEvidence.map((record) => ({
      id: record.id,
      category: record.category,
      workspace_relative_path: record.workspace_relative_path,
      notes: record.notes
    }))
  };
}

export function runIssueReproductionKitCommand({
  repoRoot = process.cwd(),
  supportBundlePath = readOption("support-bundle", ""),
  outputDir = readOption("output-dir", ""),
  includeCategories = readOption("include", "")
} = {}) {
  try {
    return buildIssueReproductionKit({
      repoRoot,
      supportBundlePath,
      outputDir,
      includeCategories
    });
  } catch (error) {
    return {
      status: "failed",
      message: error instanceof Error ? error.message : String(error)
    };
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = runIssueReproductionKitCommand();
  console.log(JSON.stringify(result, null, 2));
  if (result.status !== "ok") {
    process.exit(1);
  }
}
