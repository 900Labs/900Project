import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import process from "node:process";
import test from "node:test";

import {
  VALIDATION_RECEIPT_FORMAT_VERSION,
  createValidationReceipt,
  loadValidationReceiptInputs,
  runValidationReceiptCommand,
  verifyValidationReceiptContract
} from "./validation-receipts.js";

test("validation receipt contract passes on the current repo", () => {
  const result = verifyValidationReceiptContract(
    loadValidationReceiptInputs({ repoRoot: process.cwd() })
  );

  assert.equal(result.packageScript.name, "maintainer:validation:receipt");
  assert.equal(
    result.packageScript.command,
    "node scripts/maintainers/validation-receipts.js"
  );
  assert.ok(result.requiredPaths.includes("docs/process/validation-receipts.md"));
  assert.ok(result.requiredPaths.includes("scripts/validation-profiles.js"));
});

test("validation receipt CLI prints a machine-readable receipt and writes the output file", () => {
  const outputRoot = fs.mkdtempSync(path.join(os.tmpdir(), "validation-receipt-"));
  const outputPath = path.join(outputRoot, "receipt.json");
  const output = execFileSync(
    process.execPath,
    [
      "scripts/maintainers/validation-receipts.js",
      "--profile",
      "maintainer-durability",
      "--caveat",
      "codex-local-node-stall",
      "--output-path",
      outputPath
    ],
    {
      cwd: process.cwd(),
      encoding: "utf8"
    }
  );
  const parsed = JSON.parse(output);
  const written = JSON.parse(fs.readFileSync(outputPath, "utf8"));

  assert.equal(parsed.status, "ok");
  assert.equal(parsed.receipt.format_version, VALIDATION_RECEIPT_FORMAT_VERSION);
  assert.equal(parsed.receipt.receipt_type, "validation-receipt");
  assert.equal(parsed.receipt.profile.id, "maintainer-durability");
  assert.deepEqual(parsed.receipt.profile.commands, ["npm run maintainer:durability:check"]);
  assert.equal(parsed.receipt.profile.environment_caveats.length, 1);
  assert.equal(parsed.receipt.profile.environment_caveats[0].id, "codex-local-node-stall");
  assert.equal(written.profile.id, "maintainer-durability");
  assert.deepEqual(written.profile.evidence_paths, [
    "JSON printed to stdout from `npm run maintainer:durability:check`",
    "artifacts/recovery-drill/report.json",
    "artifacts/compatibility-matrix/report.json"
  ]);
});

test("validation receipt CLI keeps the ci-billing-blocked caveat on the closeout path", () => {
  const outputRoot = fs.mkdtempSync(path.join(os.tmpdir(), "validation-receipt-closeout-"));
  const outputPath = path.join(outputRoot, "closeout.json");
  const output = execFileSync(
    process.execPath,
    [
      "scripts/maintainers/validation-receipts.js",
      "--profile",
      "closeout",
      "--caveat",
      "ci-billing-blocked",
      "--output-path",
      outputPath
    ],
    {
      cwd: process.cwd(),
      encoding: "utf8"
    }
  );
  const parsed = JSON.parse(output);
  const written = JSON.parse(fs.readFileSync(outputPath, "utf8"));

  assert.equal(parsed.status, "ok");
  assert.equal(parsed.outputPath, outputPath);
  assert.equal(parsed.receipt.profile.id, "closeout");
  assert.equal(parsed.receipt.profile.environment_caveats.length, 1);
  assert.equal(parsed.receipt.profile.environment_caveats[0].id, "ci-billing-blocked");
  assert.match(
    parsed.receipt.profile.environment_caveats[0].description,
    /closeout receipt path/
  );
  assert.equal(written.profile.id, "closeout");
  assert.equal(written.profile.environment_caveats[0].id, "ci-billing-blocked");
});

test("validation receipt command can list the maintained profiles", () => {
  const result = runValidationReceiptCommand({
    repoRoot: process.cwd(),
    argv: ["--list-profiles"]
  });

  assert.equal(result.status, "ok");
  assert.ok(result.profiles.some((profile) => profile.id === "closeout"));
  assert.ok(result.profiles.some((profile) => profile.id === "maintainer-temp-hygiene"));
  assert.ok(result.profiles.some((profile) => profile.id === "maintainer-repo-artifacts"));
  assert.ok(result.profiles.some((profile) => profile.id === "maintainer-rotation"));
  assert.ok("codex-local-node-stall" in result.caveats);
});

test("createValidationReceipt rejects an unknown profile", () => {
  assert.throws(
    () =>
      createValidationReceipt({
        repoRoot: process.cwd(),
        profileId: "missing-profile"
      }),
    /Unknown validation profile/
  );
});

test("createValidationReceipt rejects a caveat that the profile does not allow", () => {
  assert.throws(
    () =>
      createValidationReceipt({
        repoRoot: process.cwd(),
        profileId: "maintainer-rotation",
        caveatIds: ["verify-local-pnpm-runner"]
      }),
    /does not allow caveat id/
  );
});

test("createValidationReceipt allows ci-billing-blocked for the closeout profile", () => {
  const receipt = createValidationReceipt({
    repoRoot: process.cwd(),
    profileId: "closeout",
    caveatIds: ["ci-billing-blocked"]
  });

  assert.equal(receipt.profile.id, "closeout");
  assert.equal(receipt.profile.environment_caveats.length, 1);
  assert.equal(receipt.profile.environment_caveats[0].id, "ci-billing-blocked");
  assert.match(receipt.profile.environment_caveats[0].description, /closeout receipt path/);
});

test("verifyValidationReceiptContract fails when the package script drifts", () => {
  const inputs = loadValidationReceiptInputs({ repoRoot: process.cwd() });
  inputs.packageManifest.scripts["maintainer:validation:receipt"] =
    "node scripts/maintainers/validation-receipt.js";

  assert.throws(
    () => verifyValidationReceiptContract(inputs),
    /package\.json script maintainer:validation:receipt drifted/
  );
});
