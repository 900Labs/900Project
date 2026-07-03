import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import process from "node:process";
import test from "node:test";

import {
  loadContributorStarterInputs,
  runContributorStarterCheck,
  verifyContributorBaselineValidationCoverage,
  verifyContributorCommandSurface,
  verifyContributorDocs
} from "./starter-kit.js";

const NPM_RUNNER = process.platform === "win32" ? "npm.cmd" : "npm";

test("contributor starter checker passes on the current repo", () => {
  const result = runContributorStarterCheck({ repoRoot: process.cwd() });

  assert.equal(result.status, "ok");
  assert.deepEqual(
    result.checks.map((check) => check.id),
    [
      "contributor-safe-command-surface",
      "contributor-safe-baseline-validation-coverage",
      "contributor-safe-doc-inventory",
      "contributor-safe-doc-guardrails",
      "contributor-safe-linked-doc-guardrails"
    ]
  );
  assert.ok(result.checks.every((check) => check.status === "ok"));
});

test("contributor starter CLI prints a machine-readable ok report", () => {
  const output = execFileSync(NPM_RUNNER, ["run", "--silent", "contributor:starter:check"], {
    cwd: process.cwd(),
    encoding: "utf8"
  });
  const parsed = JSON.parse(output);

  assert.equal(parsed.status, "ok");
  assert.ok(Array.isArray(parsed.checkedFiles));
  assert.ok(parsed.checkedFiles.includes("CONTRIBUTING.md"));
  assert.ok(parsed.checkedFiles.includes("docs/contributors/starter-kit.md"));
  assert.ok(parsed.checkedFiles.includes("docs/maintainers/issue-reproduction-kits.md"));
  assert.ok(parsed.checkedFiles.includes("scripts/verify-local.sh"));
});

test("verifyContributorCommandSurface fails when the contributor starter entrypoint drifts", () => {
  const inputs = loadContributorStarterInputs({ repoRoot: process.cwd() });
  inputs.packageManifest.scripts["contributor:starter:check"] =
    "node scripts/contributors/not-the-starter-kit.js";

  assert.throws(
    () => verifyContributorCommandSurface(inputs),
    /contributor:starter:check.*node scripts\/contributors\/starter-kit\.js/
  );
});

test("verifyContributorDocs fails when the starter kit loses the issue-kit handoff command", () => {
  const inputs = loadContributorStarterInputs({ repoRoot: process.cwd() });
  inputs.textByPath["docs/contributors/starter-kit.md"] = inputs.textByPath[
    "docs/contributors/starter-kit.md"
  ].replaceAll(
    "npm run maintainer:issue-kit -- --support-bundle <path> --output-dir <dir>",
    "npm run missing:issue-kit -- --support-bundle <path> --output-dir <dir>"
  );

  assert.throws(
    () => verifyContributorDocs(inputs),
    /maintainer:issue-kit/
  );
});

test("verifyContributorBaselineValidationCoverage fails when verify-local drops contributor tests", () => {
  const inputs = loadContributorStarterInputs({ repoRoot: process.cwd() });
  inputs.textByPath["scripts/verify-local.sh"] = inputs.textByPath["scripts/verify-local.sh"]
    .replaceAll("scripts/contributors/starter-kit.test.js", "scripts/contributors/missing.test.js");

  assert.throws(
    () => verifyContributorBaselineValidationCoverage(inputs),
    /scripts\/contributors\/starter-kit\.test\.js/
  );
});

test("runContributorStarterCheck returns a machine-readable failure report", () => {
  const inputs = loadContributorStarterInputs({ repoRoot: process.cwd() });
  inputs.textByPath["docs/process/local-validation.md"] = inputs.textByPath[
    "docs/process/local-validation.md"
  ].replaceAll(
    "or `npm run contributor:starter:check` for Sprint 52",
    "or `npm run missing:starter:check` for Sprint 52"
  );

  const result = runContributorStarterCheck({ inputs });

  assert.equal(result.status, "failed");
  assert.ok(
    result.checks.some(
      (check) =>
        check.id === "contributor-safe-linked-doc-guardrails" &&
        check.status === "failed" &&
        /contributor:starter:check/.test(check.message)
    )
  );
});
