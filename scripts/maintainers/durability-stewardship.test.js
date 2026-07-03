import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import process from "node:process";
import test from "node:test";

import {
  loadDurabilityStewardshipInputs,
  runDurabilityStewardshipCheck
} from "./durability-stewardship.js";

function cloneInputs(inputs) {
  return {
    repoRoot: inputs.repoRoot,
    packageManifest: structuredClone(inputs.packageManifest),
    pathExistsByPath: { ...inputs.pathExistsByPath },
    fileTextByPath: { ...inputs.fileTextByPath }
  };
}

test("durability stewardship checker passes on the current repo", () => {
  const result = runDurabilityStewardshipCheck({ repoRoot: process.cwd() });

  assert.equal(result.status, "ok");
  assert.deepEqual(
    result.checks.map((check) => check.id),
    [
      "durability-command-surface",
      "portable-state-boundary",
      "recovery-verification-cadence",
      "issue-safe-artifact-retention"
    ]
  );
  assert.ok(result.checks.every((check) => check.status === "ok"));
  assert.ok(result.checkedFiles.includes("package.json"));
  assert.ok(result.checkedFiles.includes("docs/process/durability-stewardship.md"));
  assert.ok(result.checkedFiles.includes("docs/process/recovery-durability-drill.md"));
  assert.ok(result.checkedFiles.includes("docs/maintainers/issue-reproduction-kits.md"));
});

test("durability stewardship CLI prints a machine-readable ok report", () => {
  const output = execFileSync(process.execPath, ["scripts/maintainers/durability-stewardship.js"], {
    cwd: process.cwd(),
    encoding: "utf8"
  });
  const parsed = JSON.parse(output);

  assert.equal(parsed.status, "ok");
  assert.ok(Array.isArray(parsed.checkedFiles));
  assert.ok(parsed.checkedFiles.includes("docs/process/durability-stewardship.md"));
  assert.ok(
    parsed.checks.some(
      (check) =>
        check.id === "durability-command-surface" &&
        check.status === "ok" &&
        check.detail.packageScript.name === "maintainer:durability:check"
    )
  );
});

test("checker fails when the maintainer package script drifts", () => {
  const inputs = cloneInputs(loadDurabilityStewardshipInputs({ repoRoot: process.cwd() }));
  inputs.packageManifest.scripts["maintainer:durability:check"] =
    "node scripts/maintainers/durability.js";

  const result = runDurabilityStewardshipCheck({ inputs });

  assert.equal(result.status, "failed");
  assert.ok(
    result.checks.some(
      (check) =>
        check.id === "durability-command-surface" &&
        check.status === "failed" &&
        /package\.json script maintainer:durability:check drifted/.test(check.message)
    )
  );
});

test("checker fails when the guide loses the troubleshooting boundary", () => {
  const inputs = cloneInputs(loadDurabilityStewardshipInputs({ repoRoot: process.cwd() }));
  inputs.fileTextByPath["docs/process/durability-stewardship.md"] = inputs.fileTextByPath[
    "docs/process/durability-stewardship.md"
  ].replaceAll("local machine troubleshooting", "machine troubleshooting");

  const result = runDurabilityStewardshipCheck({ inputs });

  assert.equal(result.status, "failed");
  assert.ok(
    result.checks.some(
      (check) =>
        check.id === "portable-state-boundary" &&
        check.status === "failed" &&
        /local machine troubleshooting/.test(check.message)
    )
  );
});

test("checker fails when recovery drill guidance loses the nested compatibility report path", () => {
  const inputs = cloneInputs(loadDurabilityStewardshipInputs({ repoRoot: process.cwd() }));
  inputs.fileTextByPath["docs/process/recovery-durability-drill.md"] = inputs.fileTextByPath[
    "docs/process/recovery-durability-drill.md"
  ].replace(
    "artifacts/recovery-drill/compatibility-matrix/report.json",
    "artifacts/recovery-drill/matrix.json"
  );

  const result = runDurabilityStewardshipCheck({ inputs });

  assert.equal(result.status, "failed");
  assert.ok(
    result.checks.some(
      (check) =>
        check.id === "recovery-verification-cadence" &&
        check.status === "failed" &&
        /artifacts\/recovery-drill\/compatibility-matrix\/report\.json/.test(check.message)
    )
  );
});

test("checker fails when issue-kit guidance loses the copied support bundle output", () => {
  const inputs = cloneInputs(loadDurabilityStewardshipInputs({ repoRoot: process.cwd() }));
  inputs.fileTextByPath["docs/maintainers/issue-reproduction-kits.md"] = inputs.fileTextByPath[
    "docs/maintainers/issue-reproduction-kits.md"
  ].replace(
    "evidence/support-bundle/support-bundle.json",
    "evidence/support-bundle/redacted-support-bundle.json"
  );

  const result = runDurabilityStewardshipCheck({ inputs });

  assert.equal(result.status, "failed");
  assert.ok(
    result.checks.some(
      (check) =>
        check.id === "issue-safe-artifact-retention" &&
        check.status === "failed" &&
        /evidence\/support-bundle\/support-bundle\.json/.test(check.message)
    )
  );
});
