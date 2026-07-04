import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import test from "node:test";

import { runDuplicateCopyHygieneCommand } from "./duplicate-copy-hygiene.js";

function createGitRepo(prefix) {
  const repoRoot = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  execFileSync("git", ["init"], {
    cwd: repoRoot,
    stdio: "ignore"
  });
  return repoRoot;
}

function writeFile(rootPath, relativePath, content) {
  const absolutePath = path.join(rootPath, relativePath);
  fs.mkdirSync(path.dirname(absolutePath), { recursive: true });
  fs.writeFileSync(absolutePath, content);
}

function trackFile(rootPath, relativePath, content) {
  writeFile(rootPath, relativePath, content);
  execFileSync("git", ["add", relativePath], {
    cwd: rootPath,
    stdio: "ignore"
  });
}

test("report mode classifies identical and divergent duplicate copies of tracked files", () => {
  const repoRoot = createGitRepo("duplicate-copy-hygiene-report-");
  trackFile(repoRoot, "docs/guide.md", "# Guide\n");
  trackFile(repoRoot, "scripts/tool.js", "export const version = 1;\n");
  writeFile(repoRoot, "docs/guide 2.md", "# Guide\n");
  writeFile(repoRoot, "scripts/tool 2.js", "export const version = 2;\n");

  const result = runDuplicateCopyHygieneCommand({ repoRoot, argv: [] });

  assert.equal(result.status, "review-required");
  assert.equal(result.mode, "report");
  assert.equal(result.summary.discoveredCount, 2);
  assert.equal(result.summary.identicalCount, 1);
  assert.equal(result.summary.divergentCount, 1);
  assert.equal(result.summary.eligibleCount, 0);
  assert.equal(result.summary.reviewRequiredCount, 1);
  assert.ok(
    result.entries.some(
      (entry) =>
        entry.relativePath === "docs/guide 2.md" &&
        entry.canonicalRelativePath === "docs/guide.md" &&
        entry.comparison === "identical"
    )
  );
  assert.ok(
    result.entries.some(
      (entry) =>
        entry.relativePath === "scripts/tool 2.js" &&
        entry.canonicalRelativePath === "scripts/tool.js" &&
        entry.comparison === "divergent"
    )
  );
});

test("delete mode removes only identical duplicate copies by default", () => {
  const repoRoot = createGitRepo("duplicate-copy-hygiene-delete-identical-");
  trackFile(repoRoot, "docs/guide.md", "# Guide\n");
  trackFile(repoRoot, "scripts/tool.js", "export const version = 1;\n");
  writeFile(repoRoot, "docs/guide 2.md", "# Guide\n");
  writeFile(repoRoot, "scripts/tool 2.js", "export const version = 2;\n");

  const result = runDuplicateCopyHygieneCommand({
    repoRoot,
    argv: ["--delete"]
  });

  assert.equal(result.status, "review-required");
  assert.equal(result.mode, "delete");
  assert.equal(result.summary.deletedCount, 1);
  assert.equal(fs.existsSync(path.join(repoRoot, "docs/guide 2.md")), false);
  assert.equal(fs.existsSync(path.join(repoRoot, "scripts/tool 2.js")), true);
});

test("delete mode can remove divergent copies only when explicitly requested", () => {
  const repoRoot = createGitRepo("duplicate-copy-hygiene-delete-reviewed-");
  trackFile(repoRoot, "scripts/tool.js", "export const version = 1;\n");
  writeFile(repoRoot, "scripts/tool 2.js", "export const version = 2;\n");

  const result = runDuplicateCopyHygieneCommand({
    repoRoot,
    argv: ["--delete", "--include-divergent"]
  });

  assert.equal(result.status, "ok");
  assert.equal(result.summary.deletedCount, 1);
  assert.equal(fs.existsSync(path.join(repoRoot, "scripts/tool 2.js")), false);
});

test("CLI prints machine-readable JSON and exits non-zero when suspicious copies remain", () => {
  const repoRoot = createGitRepo("duplicate-copy-hygiene-cli-");
  trackFile(repoRoot, "docs/guide.md", "# Guide\n");
  writeFile(repoRoot, "docs/guide 2.md", "# Guide\n");

  const scriptPath = path.join(process.cwd(), "scripts/maintainers/duplicate-copy-hygiene.js");

  let status = 0;
  let stdout = "";
  try {
    stdout = execFileSync(process.execPath, [scriptPath], {
      cwd: repoRoot,
      encoding: "utf8"
    });
  } catch (error) {
    status = error.status ?? 1;
    stdout = error.stdout;
  }

  const parsed = JSON.parse(stdout);
  assert.equal(status, 1);
  assert.equal(parsed.status, "duplicates-found");
  assert.equal(parsed.summary.discoveredCount, 1);
});
