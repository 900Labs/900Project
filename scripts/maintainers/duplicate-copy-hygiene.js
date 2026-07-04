#!/usr/bin/env node

import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";

export const DUPLICATE_COPY_HYGIENE_GUIDE_PATH = "docs/process/duplicate-copy-hygiene.md";
export const DUPLICATE_COPY_SUFFIXES = Object.freeze(["2", "3"]);

const DUPLICATE_COPY_REGEX = new RegExp(
  `^(.*) (${DUPLICATE_COPY_SUFFIXES.join("|")})(\\.[^/]+)$`
);

function fail(message) {
  throw new Error(message);
}

function sha256(buffer) {
  return crypto.createHash("sha256").update(buffer).digest("hex");
}

function splitNullDelimited(value) {
  if (value.length === 0) {
    return [];
  }

  const tokens = value.split("\0");
  if (tokens.at(-1) === "") {
    tokens.pop();
  }

  return tokens.filter((token) => token.length > 0);
}

function listTrackedRelativePaths(repoRoot) {
  return new Set(
    splitNullDelimited(
      execFileSync("git", ["ls-files", "-z"], {
        cwd: repoRoot,
        encoding: "utf8"
      })
    )
  );
}

function listUntrackedRelativePaths(repoRoot) {
  return splitNullDelimited(
    execFileSync("git", ["ls-files", "--others", "--exclude-standard", "-z"], {
      cwd: repoRoot,
      encoding: "utf8"
    })
  );
}

function parseArgs(argv) {
  const options = {
    delete: false,
    includeDivergent: false
  };

  for (const token of argv) {
    switch (token) {
      case "--delete":
        options.delete = true;
        break;
      case "--include-divergent":
        options.includeDivergent = true;
        break;
      default:
        fail(`Unsupported argument: ${token}`);
    }
  }

  if (options.includeDivergent === true && options.delete !== true) {
    fail("--include-divergent requires --delete");
  }

  return options;
}

function deriveCanonicalRelativePath(candidateRelativePath) {
  const match = candidateRelativePath.match(DUPLICATE_COPY_REGEX);
  if (!match) {
    return null;
  }

  return `${match[1]}${match[3]}`;
}

function buildEntry({
  repoRoot,
  candidateRelativePath,
  canonicalRelativePath,
  deleteMode,
  includeDivergent
}) {
  const candidateAbsolutePath = path.join(repoRoot, candidateRelativePath);
  const canonicalAbsolutePath = path.join(repoRoot, canonicalRelativePath);
  const candidateBuffer = fs.readFileSync(candidateAbsolutePath);
  const canonicalBuffer = fs.readFileSync(canonicalAbsolutePath);
  const comparison =
    Buffer.compare(candidateBuffer, canonicalBuffer) === 0 ? "identical" : "divergent";
  const eligibleForDeletion =
    deleteMode === true &&
    (comparison === "identical" || (includeDivergent === true && comparison === "divergent"));

  return {
    relativePath: candidateRelativePath,
    absolutePath: candidateAbsolutePath,
    canonicalRelativePath,
    canonicalAbsolutePath,
    candidateBytes: candidateBuffer.length,
    canonicalBytes: canonicalBuffer.length,
    candidateSha256: sha256(candidateBuffer),
    canonicalSha256: sha256(canonicalBuffer),
    comparison,
    reviewRequired: comparison === "divergent",
    eligibleForDeletion,
    action: "retained"
  };
}

function collectEntries({
  repoRoot,
  trackedRelativePaths,
  untrackedRelativePaths,
  deleteMode,
  includeDivergent
}) {
  const entries = [];

  for (const candidateRelativePath of untrackedRelativePaths) {
    const canonicalRelativePath = deriveCanonicalRelativePath(candidateRelativePath);
    if (canonicalRelativePath === null) {
      continue;
    }

    if (trackedRelativePaths.has(canonicalRelativePath) !== true) {
      continue;
    }

    if (!fs.existsSync(path.join(repoRoot, canonicalRelativePath))) {
      continue;
    }

    entries.push(
      buildEntry({
        repoRoot,
        candidateRelativePath,
        canonicalRelativePath,
        deleteMode,
        includeDivergent
      })
    );
  }

  return entries.sort((left, right) => left.relativePath.localeCompare(right.relativePath));
}

function deleteEligibleEntries(entries) {
  for (const entry of entries) {
    if (entry.eligibleForDeletion !== true) {
      continue;
    }

    fs.rmSync(entry.absolutePath, { force: true });
    entry.action = "deleted";
  }
}

function buildSummary(entries) {
  return entries.reduce(
    (summary, entry) => {
      summary.discoveredCount += 1;
      summary.discoveredBytes += entry.candidateBytes;

      if (entry.comparison === "identical") {
        summary.identicalCount += 1;
      }

      if (entry.comparison === "divergent") {
        summary.divergentCount += 1;
        summary.reviewRequiredCount += 1;
      }

      if (entry.eligibleForDeletion === true) {
        summary.eligibleCount += 1;
        summary.eligibleBytes += entry.candidateBytes;
      }

      if (entry.action === "deleted") {
        summary.deletedCount += 1;
        summary.deletedBytes += entry.candidateBytes;
      } else {
        summary.remainingCount += 1;
      }

      return summary;
    },
    {
      discoveredCount: 0,
      discoveredBytes: 0,
      identicalCount: 0,
      divergentCount: 0,
      reviewRequiredCount: 0,
      eligibleCount: 0,
      eligibleBytes: 0,
      deletedCount: 0,
      deletedBytes: 0,
      remainingCount: 0
    }
  );
}

function determineStatus(summary) {
  if (summary.discoveredCount === 0) {
    return "ok";
  }

  if (summary.remainingCount === 0) {
    return "ok";
  }

  if (summary.reviewRequiredCount > 0) {
    return "review-required";
  }

  return "duplicates-found";
}

export function runDuplicateCopyHygieneCommand({
  repoRoot = process.cwd(),
  argv = process.argv.slice(2),
  trackedRelativePaths = listTrackedRelativePaths(repoRoot),
  untrackedRelativePaths = listUntrackedRelativePaths(repoRoot)
} = {}) {
  const options = parseArgs(argv);
  const entries = collectEntries({
    repoRoot,
    trackedRelativePaths,
    untrackedRelativePaths,
    deleteMode: options.delete,
    includeDivergent: options.includeDivergent
  });

  if (options.delete === true) {
    deleteEligibleEntries(entries);
  }

  const summary = buildSummary(entries);

  return {
    status: determineStatus(summary),
    mode: options.delete === true ? "delete" : "report",
    policy: {
      trackedCanonicalOnly: true,
      suffixes: DUPLICATE_COPY_SUFFIXES,
      deleteMode: options.delete === true ? "requested" : "report-only",
      deleteRule:
        options.includeDivergent === true
          ? "delete identical and divergent copies after review"
          : "delete identical copies only"
    },
    summary,
    entries: entries.map((entry) => ({
      relativePath: entry.relativePath,
      canonicalRelativePath: entry.canonicalRelativePath,
      candidateBytes: entry.candidateBytes,
      canonicalBytes: entry.canonicalBytes,
      candidateSha256: entry.candidateSha256,
      canonicalSha256: entry.canonicalSha256,
      comparison: entry.comparison,
      reviewRequired: entry.reviewRequired,
      eligibleForDeletion: entry.eligibleForDeletion,
      action: entry.action
    }))
  };
}

function main() {
  const result = runDuplicateCopyHygieneCommand();
  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  process.exitCode = result.status === "ok" ? 0 : 1;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main();
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  }
}
