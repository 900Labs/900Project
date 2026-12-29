import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import process from "node:process";
import test from "node:test";

import {
  loadEvidenceFreshnessInputs,
  runEvidenceFreshnessGuard
} from "./evidence-freshness.js";

function cloneInputs(inputs) {
  return {
    repoRoot: inputs.repoRoot,
    packageManifest: structuredClone(inputs.packageManifest),
    pathExistsByPath: { ...inputs.pathExistsByPath },
    pathTrackedByPath: { ...inputs.pathTrackedByPath },
    fileTextByPath: { ...inputs.fileTextByPath }
  };
}

test("evidence freshness guard passes on the current repo", () => {
  const result = runEvidenceFreshnessGuard({ repoRoot: process.cwd() });

  assert.equal(result.status, "ok");
  assert.deepEqual(
    result.checks.map((check) => check.id),
    [
      "rotation-ops-kit-surface",
      "maintainer-evidence-guide-surface",
      "issue-kit-artifact-map",
      "release-witness-artifact-map",
      "recovery-drill-artifact-map",
      "durability-stewardship-surface",
      "temp-artifact-hygiene-surface",
      "repo-artifact-hygiene-surface",
      "duplicate-copy-hygiene-surface",
      "validation-receipt-surface",
      "fixture-provenance-ledger-surface",
      "review-dossier-pack-surface",
      "recovery-incident-fixture-artifact-map",
      "continuation-status-surface"
    ]
  );
  assert.ok(result.checks.every((check) => check.status === "ok"));
  assert.ok(result.checkedFiles.includes(".gitignore"));
  assert.ok(result.checkedFiles.includes("CODE_OF_CONDUCT.md"));
  assert.ok(result.checkedFiles.includes("GOVERNANCE.md"));
  assert.ok(result.checkedFiles.includes("LICENSE"));
  assert.ok(result.checkedFiles.includes("NOTICE"));
  assert.ok(result.checkedFiles.includes("README.md"));
  assert.ok(result.checkedFiles.includes("SECURITY.md"));
  assert.ok(result.checkedFiles.includes("SUPPORT.md"));
  assert.ok(result.checkedFiles.includes("docs/contributors/validation-sandbox.md"));
  assert.ok(result.checkedFiles.includes("docs/maintainers/evidence-freshness.md"));
  assert.ok(result.checkedFiles.includes("docs/maintainers/ops-kit.md"));
  assert.ok(result.checkedFiles.includes("docs/process/durability-stewardship.md"));
  assert.ok(result.checkedFiles.includes("docs/process/duplicate-copy-hygiene.md"));
  assert.ok(result.checkedFiles.includes("docs/process/fixture-provenance-ledger.md"));
  assert.ok(result.checkedFiles.includes("docs/process/repo-artifact-hygiene.md"));
  assert.ok(result.checkedFiles.includes("docs/process/release-boundary-regressions.md"));
  assert.ok(result.checkedFiles.includes("docs/process/release.md"));
  assert.ok(result.checkedFiles.includes("docs/process/release-rollback-drill.md"));
  assert.ok(result.checkedFiles.includes("docs/process/review-dossier-pack.md"));
  assert.ok(result.checkedFiles.includes("docs/process/temp-artifact-hygiene.md"));
  assert.ok(result.checkedFiles.includes("docs/process/validation-receipts.md"));
  assert.ok(result.checkedFiles.includes("docs/process/recovery-incident-fixtures.md"));
  assert.ok(result.checkedFiles.includes("docs/sprints/sprint-69-repo-artifact-hygiene.md"));
  assert.ok(result.checkedFiles.includes("docs/sprints/sprint-70-iframe-warning-cleanup.md"));
  assert.ok(result.checkedFiles.includes("docs/sprints/sprint-71-duplicate-copy-hygiene.md"));
  assert.ok(result.checkedFiles.includes("docs/sprints/sprint-72-public-release-foundations.md"));
  assert.ok(result.checkedFiles.includes("scripts/maintainers/durability-stewardship.js"));
  assert.ok(result.checkedFiles.includes("scripts/maintainers/duplicate-copy-hygiene.js"));
  assert.ok(result.checkedFiles.includes("scripts/maintainers/fixture-provenance-ledger.js"));
  assert.ok(result.checkedFiles.includes("scripts/maintainers/repo-artifact-hygiene.js"));
  assert.ok(result.checkedFiles.includes("scripts/maintainers/review-dossier-pack.js"));
  assert.ok(result.checkedFiles.includes("scripts/maintainers/temp-artifact-hygiene.js"));
  assert.ok(result.checkedFiles.includes("scripts/fixture-provenance-families.js"));
  assert.ok(result.checkedFiles.includes("scripts/maintainers/validation-receipts.js"));
  assert.ok(result.checkedFiles.includes("scripts/maintainers/recovery-incident-fixtures.js"));
  assert.ok(result.checkedFiles.includes("scripts/release/release-witness-pack.js"));
  assert.ok(result.checkedFiles.includes("src-tauri/src/recovery_drill.rs"));
});

test("maintainer evidence freshness CLI prints a machine-readable ok report", () => {
  const output = execFileSync(process.execPath, ["scripts/maintainers/evidence-freshness.js"], {
    cwd: process.cwd(),
    encoding: "utf8"
  });
  const parsed = JSON.parse(output);

  assert.equal(parsed.status, "ok");
  assert.ok(Array.isArray(parsed.checkedFiles));
  assert.ok(parsed.checkedFiles.includes("package.json"));
  assert.ok(
    parsed.checks.some(
      (check) =>
        check.id === "issue-kit-artifact-map" &&
        check.status === "ok" &&
        check.detail.packageScript.name === "maintainer:issue-kit"
    )
  );
});

test("guard fails when the ops kit loses a maintained release witness artifact token", () => {
  const inputs = cloneInputs(loadEvidenceFreshnessInputs({ repoRoot: process.cwd() }));
  inputs.fileTextByPath["docs/maintainers/ops-kit.md"] = inputs.fileTextByPath[
    "docs/maintainers/ops-kit.md"
  ].replace("release-witness/release-witness.json", "release-witness/witness.json");

  const result = runEvidenceFreshnessGuard({ inputs });

  assert.equal(result.status, "failed");
  assert.ok(
    result.checks.some(
      (check) =>
        check.id === "rotation-ops-kit-surface" &&
        check.status === "failed" &&
        /release-witness\/release-witness\.json/.test(check.message)
    )
  );
});

test("guard fails when the ops kit loses the contributor sandbox route", () => {
  const inputs = cloneInputs(loadEvidenceFreshnessInputs({ repoRoot: process.cwd() }));
  inputs.fileTextByPath["docs/maintainers/ops-kit.md"] = inputs.fileTextByPath[
    "docs/maintainers/ops-kit.md"
  ].replaceAll(
    "npm run contributor:validation:sandbox",
    "npm run contributor:validation:missing"
  );

  const result = runEvidenceFreshnessGuard({ inputs });

  assert.equal(result.status, "failed");
  assert.ok(
    result.checks.some(
      (check) =>
        check.id === "rotation-ops-kit-surface" &&
        check.status === "failed" &&
        /contributor:validation:sandbox/.test(check.message)
    )
  );
});

test("guard fails when the release witness package script drifts", () => {
  const inputs = cloneInputs(loadEvidenceFreshnessInputs({ repoRoot: process.cwd() }));
  inputs.packageManifest.scripts["release:witness"] =
    "node scripts/release/release-witness.js";

  const result = runEvidenceFreshnessGuard({ inputs });

  assert.equal(result.status, "failed");
  assert.ok(
    result.checks.some(
      (check) =>
        check.id === "release-witness-artifact-map" &&
        check.status === "failed" &&
        /package\.json script release:witness drifted/.test(check.message)
    )
  );
});

test("guard fails when the recovery incident fixture package script drifts", () => {
  const inputs = cloneInputs(loadEvidenceFreshnessInputs({ repoRoot: process.cwd() }));
  inputs.packageManifest.scripts["maintainer:recovery:fixtures"] =
    "node scripts/maintainers/recovery-fixtures.js";

  const result = runEvidenceFreshnessGuard({ inputs });

  assert.equal(result.status, "failed");
  assert.ok(
    result.checks.some(
      (check) =>
        check.id === "recovery-incident-fixture-artifact-map" &&
        check.status === "failed" &&
        /package\.json script maintainer:recovery:fixtures drifted/.test(check.message)
    )
  );
});

test("guard fails when the temp artifact hygiene package script drifts", () => {
  const inputs = cloneInputs(loadEvidenceFreshnessInputs({ repoRoot: process.cwd() }));
  inputs.packageManifest.scripts["maintainer:temp-hygiene"] =
    "node scripts/maintainers/temp-artifacts.js";

  const result = runEvidenceFreshnessGuard({ inputs });

  assert.equal(result.status, "failed");
  assert.ok(
    result.checks.some(
      (check) =>
        check.id === "temp-artifact-hygiene-surface" &&
        check.status === "failed" &&
        /package\.json script maintainer:temp-hygiene drifted/.test(check.message)
    )
  );
});

test("guard fails when the repo artifact hygiene package script drifts", () => {
  const inputs = cloneInputs(loadEvidenceFreshnessInputs({ repoRoot: process.cwd() }));
  inputs.packageManifest.scripts["maintainer:artifact-hygiene"] =
    "node scripts/maintainers/repo-artifacts.js";

  const result = runEvidenceFreshnessGuard({ inputs });

  assert.equal(result.status, "failed");
  assert.ok(
    result.checks.some(
      (check) =>
        check.id === "repo-artifact-hygiene-surface" &&
        check.status === "failed" &&
        /package\.json script maintainer:artifact-hygiene drifted/.test(check.message)
    )
  );
});

test("guard fails when only the main README download link points to the broken release", () => {
  const inputs = cloneInputs(loadEvidenceFreshnessInputs({ repoRoot: process.cwd() }));
  assert.ok(inputs.fileTextByPath["README.md"].includes("/releases/tag/v0.1.6"));
  inputs.fileTextByPath["README.md"] = inputs.fileTextByPath["README.md"].replace(
    "/releases/tag/v0.1.6",
    "/releases/tag/v0.1.0"
  );
  const result = runEvidenceFreshnessGuard({ inputs });
  assert.ok(result.checks.some((check) =>
    check.id === "continuation-status-surface" &&
    check.status === "failed" &&
    check.message.includes("/releases/tag/v0.1.6")
  ));
});

test("guard fails when README loses the public impact mission", () => {
  const inputs = cloneInputs(loadEvidenceFreshnessInputs({ repoRoot: process.cwd() }));
  inputs.fileTextByPath["README.md"] = inputs.fileTextByPath["README.md"].replace(
    "900Project is part of the [900 Labs impact mission](https://www.900labs.com/impact)",
    "900Project is a desktop application"
  );

  const result = runEvidenceFreshnessGuard({ inputs });

  assert.equal(result.status, "failed");
  assert.ok(
    result.checks.some(
      (check) =>
        check.id === "continuation-status-surface" &&
        check.status === "failed" &&
        /900 Labs impact mission/.test(check.message)
    )
  );
});

test("guard fails when the execution plan reverts the remaining ordered continuation", () => {
  const inputs = cloneInputs(loadEvidenceFreshnessInputs({ repoRoot: process.cwd() }));
  inputs.fileTextByPath["docs/roadmaps/post-v1.1-execution-plan.md"] = inputs.fileTextByPath[
    "docs/roadmaps/post-v1.1-execution-plan.md"
  ].replace(
    "Remaining ordered continuation after Sprint 67: none.",
    "Remaining ordered continuation after Sprint 66: Sprint 67."
  );

  const result = runEvidenceFreshnessGuard({ inputs });

  assert.equal(result.status, "failed");
  assert.ok(
    result.checks.some(
      (check) =>
        check.id === "continuation-status-surface" &&
        check.status === "failed" &&
        /Remaining ordered continuation after Sprint 67: none\./.test(
          check.message
        )
    )
  );
});

test("guard fails when the ops kit reintroduces an active continuation slice", () => {
  const inputs = cloneInputs(loadEvidenceFreshnessInputs({ repoRoot: process.cwd() }));
  inputs.fileTextByPath["docs/maintainers/ops-kit.md"] = inputs.fileTextByPath[
    "docs/maintainers/ops-kit.md"
  ].replace(
    "There is no active continuation slice.",
    "Sprint 66 is the active slice."
  );

  const result = runEvidenceFreshnessGuard({ inputs });

  assert.equal(result.status, "failed");
  assert.equal(
    result.checks.some(
      (check) =>
        check.id === "continuation-status-surface" &&
        check.status === "failed" &&
        /There is no active continuation slice\./.test(check.message)
    ),
    true
  );
});

test("guard fails when the Sprint 67 closeout note is not tracked", () => {
  const inputs = cloneInputs(loadEvidenceFreshnessInputs({ repoRoot: process.cwd() }));
  inputs.pathTrackedByPath["docs/sprints/sprint-67-final-closeout.md"] = false;

  const result = runEvidenceFreshnessGuard({ inputs });

  assert.equal(result.status, "failed");
  assert.ok(
    result.checks.some(
      (check) =>
        check.id === "continuation-status-surface" &&
        check.status === "failed" &&
        /Missing required tracked repo path: docs\/sprints\/sprint-67-final-closeout\.md/.test(
          check.message
        )
    )
  );
});

test("guard fails when local validation loses the Sprint 59 review-dossier line", () => {
  const inputs = cloneInputs(loadEvidenceFreshnessInputs({ repoRoot: process.cwd() }));
  inputs.fileTextByPath["docs/process/local-validation.md"] = inputs.fileTextByPath[
    "docs/process/local-validation.md"
  ].replace(
    "run `npm run maintainer:review:dossier -- --validation-receipt <path> --issue-kit-dir <dir> --output-dir <dir>` for Sprint 59",
    "run `npm run maintainer:review:missing` for Sprint 59"
  );

  const result = runEvidenceFreshnessGuard({ inputs });

  assert.equal(result.status, "failed");
  assert.ok(
    result.checks.some(
      (check) =>
        check.id === "maintainer-evidence-guide-surface" &&
        check.status === "failed" &&
        /maintainer:review:dossier/.test(check.message)
    )
  );
});

test("guard fails when the recovery drill source root drifts", () => {
  const inputs = cloneInputs(loadEvidenceFreshnessInputs({ repoRoot: process.cwd() }));
  inputs.fileTextByPath["src-tauri/src/recovery_drill.rs"] = inputs.fileTextByPath[
    "src-tauri/src/recovery_drill.rs"
  ].replace("artifacts/recovery-drill", "artifacts/recovery-router");

  const result = runEvidenceFreshnessGuard({ inputs });

  assert.equal(result.status, "failed");
  assert.ok(
    result.checks.some(
      (check) =>
        check.id === "recovery-drill-artifact-map" &&
        check.status === "failed" &&
      /artifacts\/recovery-drill/.test(check.message)
    )
  );
});

test("guard fails when the durability guide loses the public-safe retention boundary", () => {
  const inputs = cloneInputs(loadEvidenceFreshnessInputs({ repoRoot: process.cwd() }));
  inputs.fileTextByPath["docs/process/durability-stewardship.md"] = inputs.fileTextByPath[
    "docs/process/durability-stewardship.md"
  ].replace(
    "Do not retain live workspace databases, attachment blobs, or `.900proj` bundles inside public-safe troubleshooting artifacts.",
    "Do not retain live workspace databases inside troubleshooting artifacts."
  );

  const result = runEvidenceFreshnessGuard({ inputs });

  assert.equal(result.status, "failed");
  assert.ok(
    result.checks.some(
      (check) =>
        check.id === "durability-stewardship-surface" &&
        check.status === "failed" &&
        /Do not retain live workspace databases, attachment blobs, or `.900proj` bundles/.test(
          check.message
        )
    )
  );
});

test("guard fails when the validation receipt guide loses the output-path contract", () => {
  const inputs = cloneInputs(loadEvidenceFreshnessInputs({ repoRoot: process.cwd() }));
  inputs.fileTextByPath["docs/process/validation-receipts.md"] = inputs.fileTextByPath[
    "docs/process/validation-receipts.md"
  ].replace("--output-path artifacts/validation-receipts/maintainer-durability.json", "");

  const result = runEvidenceFreshnessGuard({ inputs });

  assert.equal(result.status, "failed");
  assert.ok(
    result.checks.some(
      (check) =>
        check.id === "validation-receipt-surface" &&
        check.status === "failed" &&
        /artifacts\/validation-receipts\/maintainer-durability\.json/.test(check.message)
    )
  );
});

test("guard fails when the fixture provenance guide loses the default output-path contract", () => {
  const inputs = cloneInputs(loadEvidenceFreshnessInputs({ repoRoot: process.cwd() }));
  inputs.fileTextByPath["docs/process/fixture-provenance-ledger.md"] = inputs.fileTextByPath[
    "docs/process/fixture-provenance-ledger.md"
  ].replace("artifacts/fixture-provenance-ledger/report.json", "artifacts/fixture-ledger.json");

  const result = runEvidenceFreshnessGuard({ inputs });

  assert.equal(result.status, "failed");
  assert.ok(
    result.checks.some(
      (check) =>
        check.id === "fixture-provenance-ledger-surface" &&
        check.status === "failed" &&
        /artifacts\/fixture-provenance-ledger\/report\.json/.test(check.message)
    )
  );
});

test("guard fails when the provenance-ledger package script drifts", () => {
  const inputs = cloneInputs(loadEvidenceFreshnessInputs({ repoRoot: process.cwd() }));
  inputs.packageManifest.scripts["maintainer:provenance:ledger"] =
    "node scripts/maintainers/fixture-provenance-missing.js";

  const result = runEvidenceFreshnessGuard({ inputs });

  assert.equal(result.status, "failed");
  assert.ok(
    result.checks.some(
      (check) =>
        check.id === "fixture-provenance-ledger-surface" &&
        check.status === "failed" &&
        /package\.json script maintainer:provenance:ledger drifted/.test(check.message)
    )
  );
});

test("guard fails when the review dossier guide loses the output manifest contract", () => {
  const inputs = cloneInputs(loadEvidenceFreshnessInputs({ repoRoot: process.cwd() }));
  inputs.fileTextByPath["docs/process/review-dossier-pack.md"] = inputs.fileTextByPath[
    "docs/process/review-dossier-pack.md"
  ].replace("review-dossier.json", "review-dossier-pack.json");

  const result = runEvidenceFreshnessGuard({ inputs });

  assert.equal(result.status, "failed");
  assert.ok(
    result.checks.some(
      (check) =>
        check.id === "review-dossier-pack-surface" &&
        check.status === "failed" &&
        /review-dossier\.json/.test(check.message)
    )
  );
});

test("guard fails when the review dossier package script drifts", () => {
  const inputs = cloneInputs(loadEvidenceFreshnessInputs({ repoRoot: process.cwd() }));
  inputs.packageManifest.scripts["maintainer:review:dossier"] =
    "node scripts/maintainers/review-dossier.js";

  const result = runEvidenceFreshnessGuard({ inputs });

  assert.equal(result.status, "failed");
  assert.ok(
    result.checks.some(
      (check) =>
        check.id === "review-dossier-pack-surface" &&
        check.status === "failed" &&
        /package\.json script maintainer:review:dossier drifted/.test(check.message)
    )
  );
});
