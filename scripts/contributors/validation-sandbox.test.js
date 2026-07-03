import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import process from "node:process";
import test from "node:test";

import {
  loadContributorValidationSandboxInputs,
  runContributorValidationSandboxCheck,
  verifyContributorValidationBaselineCoverage,
  verifyContributorValidationCommandSurface,
  verifyContributorValidationDocs
} from "./validation-sandbox.js";

const NPM_RUNNER = process.platform === "win32" ? "npm.cmd" : "npm";

test("contributor validation sandbox checker passes on the current repo", () => {
  const result = runContributorValidationSandboxCheck({ repoRoot: process.cwd() });

  assert.equal(result.status, "ok");
  assert.deepEqual(
    result.checks.map((check) => check.id),
    [
      "contributor-validation-command-surface",
      "contributor-validation-baseline-coverage",
      "contributor-validation-doc-inventory",
      "contributor-validation-doc-guardrails",
      "contributor-validation-linked-doc-guardrails"
    ]
  );
  assert.ok(result.checks.every((check) => check.status === "ok"));
});

test("contributor validation sandbox CLI prints a machine-readable ok report", () => {
  const output = execFileSync(NPM_RUNNER, ["run", "--silent", "contributor:validation:sandbox"], {
    cwd: process.cwd(),
    encoding: "utf8"
  });
  const parsed = JSON.parse(output);

  assert.equal(parsed.status, "ok");
  assert.ok(Array.isArray(parsed.checkedFiles));
  assert.ok(parsed.checkedFiles.includes("CONTRIBUTING.md"));
  assert.ok(parsed.checkedFiles.includes("docs/contributors/validation-sandbox.md"));
  assert.ok(parsed.checkedFiles.includes("docs/process/local-validation.md"));
  assert.ok(parsed.checkedFiles.includes("scripts/verify-local.sh"));
});

test("verifyContributorValidationCommandSurface fails when the sandbox entrypoint drifts", () => {
  const inputs = loadContributorValidationSandboxInputs({ repoRoot: process.cwd() });
  inputs.packageManifest.scripts["contributor:validation:sandbox"] =
    "node scripts/contributors/not-the-validation-sandbox.js";

  assert.throws(
    () => verifyContributorValidationCommandSurface(inputs),
    /contributor:validation:sandbox.*node scripts\/contributors\/validation-sandbox\.js/
  );
});

test("contributor validation profiles keep the sandbox command in fixture and evidence rerun lanes", () => {
  const inputs = loadContributorValidationSandboxInputs({ repoRoot: process.cwd() });
  const result = verifyContributorValidationCommandSurface(inputs);
  const fixtureRefresh = result.validationProfiles.find((profile) => profile.id === "fixture-refresh");
  const evidenceRerun = result.validationProfiles.find((profile) => profile.id === "evidence-rerun");

  assert.ok(fixtureRefresh?.commands.includes("npm run contributor:validation:sandbox"));
  assert.ok(evidenceRerun?.commands.includes("npm run contributor:validation:sandbox"));
});

test("verifyContributorValidationDocs fails when the sandbox loses the recovery fixture rerun lane", () => {
  const inputs = loadContributorValidationSandboxInputs({ repoRoot: process.cwd() });
  inputs.textByPath["docs/contributors/validation-sandbox.md"] = inputs.textByPath[
    "docs/contributors/validation-sandbox.md"
  ].replaceAll(
    "npm run maintainer:recovery:fixtures",
    "npm run maintainer:recovery:missing"
  );

  assert.throws(
    () => verifyContributorValidationDocs(inputs),
    /maintainer:recovery:fixtures/
  );
});

test("verifyContributorValidationBaselineCoverage fails when verify-local drops sandbox coverage", () => {
  const inputs = loadContributorValidationSandboxInputs({ repoRoot: process.cwd() });
  inputs.textByPath["scripts/verify-local.sh"] = inputs.textByPath["scripts/verify-local.sh"]
    .replaceAll(
      "scripts/contributors/validation-sandbox.test.js",
      "scripts/contributors/missing-validation-sandbox.test.js"
    );

  assert.throws(
    () => verifyContributorValidationBaselineCoverage(inputs),
    /scripts\/contributors\/validation-sandbox\.test\.js/
  );
});

test("runContributorValidationSandboxCheck returns a machine-readable failure report", () => {
  const inputs = loadContributorValidationSandboxInputs({ repoRoot: process.cwd() });
  inputs.textByPath["docs/process/local-validation.md"] = inputs.textByPath[
    "docs/process/local-validation.md"
  ].replaceAll(
    "`npm run maintainer:validation:receipt -- --profile closeout --output-path artifacts/validation-receipts/closeout.json` for Sprint 57",
    "`npm run missing:validation:receipt -- --profile closeout --output-path artifacts/validation-receipts/closeout.json` for Sprint 57"
  );

  const result = runContributorValidationSandboxCheck({ inputs });

  assert.equal(result.status, "failed");
  assert.ok(
    result.checks.some(
      (check) =>
        check.id === "contributor-validation-linked-doc-guardrails" &&
        check.status === "failed" &&
        /maintainer:validation:receipt/.test(check.message)
    )
  );
});
