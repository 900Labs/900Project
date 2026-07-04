#!/usr/bin/env node

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";

export const REPO_ARTIFACT_HYGIENE_GUIDE_PATH = "docs/process/repo-artifact-hygiene.md";
export const REPO_ARTIFACT_ROOT = "artifacts";
export const REPO_RELEASE_OUTPUT_ROOTS = Object.freeze([
  "release-downloads",
  "release-publish",
  "release-witness"
]);
export const REPO_ROOT_TEMP_PREFIXES = Object.freeze([".tmp-release-witness-"]);

const ARTIFACT_CHILD_FAMILIES = Object.freeze({
  "transfer-fixtures": "transfer-fixtures",
  "performance-gates": "performance-gates",
  "compatibility-matrix": "compatibility-matrix",
  "recovery-drill": "recovery-drill",
  "recovery-incident-fixtures": "recovery-incident-fixtures",
  "fixture-provenance-ledger": "fixture-provenance-ledger",
  "validation-receipts": "validation-receipts",
  "review-dossier": "review-dossier"
});

const RELEASE_ROOT_FAMILIES = Object.freeze({
  "release-downloads": "release-downloads",
  "release-publish": "release-publish",
  "release-witness": "release-witness"
});

const ROOT_TEMP_PREFIX_FAMILIES = Object.freeze({
  ".tmp-release-witness-": "release-witness-test-temp"
});

function fail(message) {
  throw new Error(message);
}

function classifyEntryKind(stat) {
  if (stat.isDirectory()) {
    return "directory";
  }

  if (stat.isFile()) {
    return "file";
  }

  if (stat.isSymbolicLink()) {
    return "symlink";
  }

  return "other";
}

function measurePathBytes(entryPath, stat) {
  if (stat.isSymbolicLink() || stat.isFile() || !stat.isDirectory()) {
    return stat.size;
  }

  let totalBytes = 0;
  for (const childName of fs.readdirSync(entryPath)) {
    const childPath = path.join(entryPath, childName);
    const childStat = fs.lstatSync(childPath);
    totalBytes += measurePathBytes(childPath, childStat);
  }

  return totalBytes;
}

function createTrackedContentPredicate(repoRoot) {
  return function trackedContentPredicate(relativePath) {
    const output = execFileSync("git", ["ls-files", "-z", "--", relativePath], {
      cwd: repoRoot,
      encoding: "utf8"
    });
    return output.length > 0;
  };
}

function buildEntryPolicy({ relativePath, trackedContentPredicate }) {
  if (trackedContentPredicate(relativePath) === true) {
    return {
      trackedContent: true,
      eligibleForDeletion: false,
      skipReason: "tracked-content"
    };
  }

  return {
    trackedContent: false,
    eligibleForDeletion: true,
    skipReason: null
  };
}

function buildEntry({
  repoRoot,
  relativePath,
  family,
  sourceKind,
  trackedContentPredicate
}) {
  const absolutePath = path.join(repoRoot, relativePath);
  const stat = fs.lstatSync(absolutePath);
  const policy = buildEntryPolicy({ relativePath, trackedContentPredicate });

  return {
    relativePath,
    absolutePath,
    kind: classifyEntryKind(stat),
    family,
    sourceKind,
    bytes: measurePathBytes(absolutePath, stat),
    trackedContent: policy.trackedContent,
    eligibleForDeletion: policy.eligibleForDeletion,
    skipReason: policy.skipReason,
    action: "retained"
  };
}

function collectArtifactRootEntries({ repoRoot, trackedContentPredicate }) {
  const artifactRootPath = path.join(repoRoot, REPO_ARTIFACT_ROOT);
  if (!fs.existsSync(artifactRootPath)) {
    return [];
  }

  const entries = [];
  for (const dirent of fs.readdirSync(artifactRootPath, { withFileTypes: true })) {
    const relativePath = path.join(REPO_ARTIFACT_ROOT, dirent.name);
    const family = ARTIFACT_CHILD_FAMILIES[dirent.name] ?? "other-artifacts";
    entries.push(
      buildEntry({
        repoRoot,
        relativePath,
        family,
        sourceKind: "artifact-root",
        trackedContentPredicate
      })
    );
  }

  return entries;
}

function collectReleaseRootEntries({ repoRoot, trackedContentPredicate }) {
  return REPO_RELEASE_OUTPUT_ROOTS.filter((relativePath) =>
    fs.existsSync(path.join(repoRoot, relativePath))
  ).map((relativePath) =>
    buildEntry({
      repoRoot,
      relativePath,
      family: RELEASE_ROOT_FAMILIES[relativePath] ?? "release-output",
      sourceKind: "release-output",
      trackedContentPredicate
    })
  );
}

function collectRepoTempEntries({ repoRoot, trackedContentPredicate }) {
  const entries = [];
  for (const dirent of fs.readdirSync(repoRoot, { withFileTypes: true })) {
    const matchingPrefix = REPO_ROOT_TEMP_PREFIXES.find((prefix) => dirent.name.startsWith(prefix));
    if (!matchingPrefix) {
      continue;
    }

    entries.push(
      buildEntry({
        repoRoot,
        relativePath: dirent.name,
        family: ROOT_TEMP_PREFIX_FAMILIES[matchingPrefix] ?? "repo-test-temp",
        sourceKind: "repo-temp",
        trackedContentPredicate
      })
    );
  }

  return entries;
}

function buildSummary(entries) {
  return entries.reduce(
    (summary, entry) => {
      summary.discoveredCount += 1;
      summary.discoveredBytes += entry.bytes;

      if (entry.eligibleForDeletion) {
        summary.eligibleCount += 1;
        summary.eligibleBytes += entry.bytes;
      }

      if (entry.action === "deleted") {
        summary.deletedCount += 1;
        summary.deletedBytes += entry.bytes;
      }

      if (entry.skipReason === "tracked-content") {
        summary.skippedTrackedCount += 1;
      }

      return summary;
    },
    {
      discoveredCount: 0,
      discoveredBytes: 0,
      eligibleCount: 0,
      eligibleBytes: 0,
      deletedCount: 0,
      deletedBytes: 0,
      skippedTrackedCount: 0
    }
  );
}

function parseArgs(argv) {
  const options = {
    delete: false
  };

  for (const token of argv) {
    switch (token) {
      case "--delete":
        options.delete = true;
        break;
      default:
        fail(`Unsupported argument: ${token}`);
    }
  }

  return options;
}

function deleteEligibleEntries(entries) {
  for (const entry of entries) {
    if (!entry.eligibleForDeletion) {
      continue;
    }

    fs.rmSync(entry.absolutePath, { force: true, recursive: true });
    entry.action = "deleted";
  }
}

export function collectRepoArtifacts({
  repoRoot = process.cwd(),
  trackedContentPredicate = createTrackedContentPredicate(repoRoot)
} = {}) {
  return [
    ...collectArtifactRootEntries({ repoRoot, trackedContentPredicate }),
    ...collectReleaseRootEntries({ repoRoot, trackedContentPredicate }),
    ...collectRepoTempEntries({ repoRoot, trackedContentPredicate })
  ].sort((left, right) => right.bytes - left.bytes || left.relativePath.localeCompare(right.relativePath));
}

export function runRepoArtifactHygieneCommand({
  repoRoot = process.cwd(),
  argv = process.argv.slice(2),
  trackedContentPredicate = createTrackedContentPredicate(repoRoot)
} = {}) {
  const options = parseArgs(argv);
  const entries = collectRepoArtifacts({ repoRoot, trackedContentPredicate });

  if (options.delete) {
    deleteEligibleEntries(entries);
  }

  return {
    status: "ok",
    repoRoot,
    mode: options.delete ? "delete" : "report",
    policy: {
      artifactRoot: REPO_ARTIFACT_ROOT,
      releaseOutputRoots: [...REPO_RELEASE_OUTPUT_ROOTS],
      repoTempPrefixes: [...REPO_ROOT_TEMP_PREFIXES],
      trackedContentBoundary:
        "Entries with tracked content are never removed, even when they match a managed repo-artifact path."
    },
    summary: buildSummary(entries),
    entries
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = runRepoArtifactHygieneCommand();
  console.log(JSON.stringify(result, null, 2));
}
