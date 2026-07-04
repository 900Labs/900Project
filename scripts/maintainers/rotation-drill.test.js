import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import process from "node:process";
import test from "node:test";

import {
  loadMaintainerRotationInputs,
  runMaintainerRotationDrill,
  verifyMaintainerDocs
} from "./rotation-drill.js";

test("maintainer rotation drill command passes on the current repo", () => {
  const result = runMaintainerRotationDrill({ repoRoot: process.cwd() });

  assert.equal(result.status, "ok");
  assert.deepEqual(
    result.checks.map((check) => check.id),
    [
      "maintainer-command-surface",
      "maintainer-scenario-catalog",
      "maintainer-doc-links",
      "maintainer-issue-kit-contract"
    ]
  );
  assert.ok(result.checks.every((check) => check.status === "ok"));
});

test("maintainer rotation drill CLI prints a machine-readable ok report", () => {
  const output = execFileSync(process.execPath, ["scripts/maintainers/rotation-drill.js"], {
    cwd: process.cwd(),
    encoding: "utf8"
  });
  const parsed = JSON.parse(output);

  assert.equal(parsed.status, "ok");
  assert.ok(Array.isArray(parsed.checkedFiles));
  assert.ok(parsed.checkedFiles.includes("docs/maintainers/ops-kit.md"));
  assert.ok(parsed.checkedFiles.includes("docs/contributors/validation-sandbox.md"));
  assert.ok(parsed.checkedFiles.includes("docs/maintainers/issue-reproduction-kits.md"));
  assert.ok(parsed.checkedFiles.includes("docs/process/durability-stewardship.md"));
  assert.ok(parsed.checkedFiles.includes("docs/process/fixture-provenance-ledger.md"));
  assert.ok(parsed.checkedFiles.includes("docs/process/repo-artifact-hygiene.md"));
  assert.ok(parsed.checkedFiles.includes("docs/process/temp-artifact-hygiene.md"));
  assert.ok(parsed.checkedFiles.includes("docs/process/review-dossier-pack.md"));
  assert.ok(parsed.checkedFiles.includes("docs/process/validation-receipts.md"));
  assert.ok(parsed.checkedFiles.includes("docs/process/release-witness-pack.md"));
  assert.ok(parsed.checkedFiles.includes("docs/process/recovery-durability-drill.md"));
  assert.ok(parsed.checkedFiles.includes("docs/process/recovery-incident-fixtures.md"));
});

test("verifyMaintainerDocs fails when the handoff pack loses the ops-kit link", () => {
  const inputs = loadMaintainerRotationInputs({ repoRoot: process.cwd() });
  inputs.handoffPackText = inputs.handoffPackText.replaceAll("ops-kit.md", "ops-router.md");

  assert.throws(
    () => verifyMaintainerDocs(inputs),
    /ops-kit\.md/
  );
});

test("verifyMaintainerDocs fails when issue triage loses the recovery fixture route", () => {
  const inputs = loadMaintainerRotationInputs({ repoRoot: process.cwd() });
  inputs.issueTriageText = inputs.issueTriageText.replaceAll(
    "npm run maintainer:recovery:fixtures",
    "npm run maintainer:recovery:missing"
  );

  assert.throws(
    () => verifyMaintainerDocs(inputs),
    /maintainer:recovery:fixtures/
  );
});

test("verifyMaintainerDocs fails when the ops kit loses the contributor sandbox route", () => {
  const inputs = loadMaintainerRotationInputs({ repoRoot: process.cwd() });
  inputs.opsKitText = inputs.opsKitText.replaceAll(
    "npm run contributor:validation:sandbox",
    "npm run contributor:validation:missing"
  );

  assert.throws(
    () => verifyMaintainerDocs(inputs),
    /contributor:validation:sandbox/
  );
});

test("verifyMaintainerDocs fails when issue triage loses the durability route", () => {
  const inputs = loadMaintainerRotationInputs({ repoRoot: process.cwd() });
  inputs.issueTriageText = inputs.issueTriageText.replaceAll(
    "npm run maintainer:durability:check",
    "npm run maintainer:durability:missing"
  );

  assert.throws(
    () => verifyMaintainerDocs(inputs),
    /maintainer:durability:check/
  );
});

test("verifyMaintainerDocs fails when issue triage loses the temp hygiene route", () => {
  const inputs = loadMaintainerRotationInputs({ repoRoot: process.cwd() });
  inputs.issueTriageText = inputs.issueTriageText.replaceAll(
    "npm run maintainer:temp-hygiene",
    "npm run maintainer:temp-missing"
  );

  assert.throws(
    () => verifyMaintainerDocs(inputs),
    /maintainer:temp-hygiene/
  );
});

test("verifyMaintainerDocs fails when issue triage loses the repo artifact hygiene route", () => {
  const inputs = loadMaintainerRotationInputs({ repoRoot: process.cwd() });
  inputs.issueTriageText = inputs.issueTriageText.replaceAll(
    "npm run maintainer:artifact-hygiene",
    "npm run maintainer:artifact-missing"
  );

  assert.throws(
    () => verifyMaintainerDocs(inputs),
    /maintainer:artifact-hygiene/
  );
});

test("verifyMaintainerDocs fails when the ops kit loses the validation receipt route", () => {
  const inputs = loadMaintainerRotationInputs({ repoRoot: process.cwd() });
  inputs.opsKitText = inputs.opsKitText.replaceAll(
    "npm run maintainer:validation:receipt -- --profile <id> --output-path <path>",
    "npm run maintainer:validation:missing"
  );

  assert.throws(
    () => verifyMaintainerDocs(inputs),
    /maintainer:validation:receipt/
  );
});

test("verifyMaintainerDocs fails when the handoff pack loses the provenance-ledger route", () => {
  const inputs = loadMaintainerRotationInputs({ repoRoot: process.cwd() });
  inputs.handoffPackText = inputs.handoffPackText.replaceAll(
    "fixture-provenance-ledger.md",
    "fixture-ownership-missing.md"
  );

  assert.throws(
    () => verifyMaintainerDocs(inputs),
    /fixture-provenance-ledger/
  );
});

test("verifyMaintainerDocs fails when the handoff pack loses the review-dossier route", () => {
  const inputs = loadMaintainerRotationInputs({ repoRoot: process.cwd() });
  inputs.handoffPackText = inputs.handoffPackText.replaceAll(
    "review-dossier-pack.md",
    "review-handoff-missing.md"
  );

  assert.throws(
    () => verifyMaintainerDocs(inputs),
    /review-dossier-pack/
  );
});

test("runMaintainerRotationDrill returns a machine-readable failure report", () => {
  const inputs = loadMaintainerRotationInputs({ repoRoot: process.cwd() });
  inputs.rotationDrillText = inputs.rotationDrillText.replaceAll(
    "npm run release:boundary",
    "npm run missing:boundary"
  );

  const result = runMaintainerRotationDrill({ inputs });

  assert.equal(result.status, "failed");
  assert.ok(
    result.checks.some(
      (check) =>
        check.id === "maintainer-doc-links" &&
        check.status === "failed" &&
        /release:boundary/.test(check.message)
    )
  );
});
