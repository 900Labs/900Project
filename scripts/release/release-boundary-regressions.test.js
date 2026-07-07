import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import process from "node:process";
import test from "node:test";

import {
  loadReleaseBoundaryInputs,
  verifyCapabilityScope,
  verifyChildBuildEnvScope,
  verifyReleaseBoundaryRegressions,
  verifyWorkflowScriptPaths,
  verifyWorkflowSecretScope
} from "./release-boundary-regressions.js";

test("release boundary regression command passes on the current repo", () => {
  const result = verifyReleaseBoundaryRegressions({ repoRoot: process.cwd() });

  assert.equal(result.status, "ok");
  assert.deepEqual(
    result.checks.map((check) => check.id),
    [
      "tauri-capability-scope",
      "updater-gating",
      "workflow-script-paths",
      "workflow-secret-scope",
      "child-build-env-scope",
      "no-generic-tauri-plugin-surfaces"
    ]
  );
  assert.ok(result.checks.every((check) => check.status === "ok"));
});

test("release boundary regression CLI prints a machine-readable ok report", () => {
  const output = execFileSync(process.execPath, ["scripts/release/release-boundary-regressions.js"], {
    cwd: process.cwd(),
    encoding: "utf8"
  });
  const parsed = JSON.parse(output);

  assert.equal(parsed.status, "ok");
  assert.ok(Array.isArray(parsed.checkedFiles));
  assert.ok(parsed.checkedFiles.includes("src-tauri/src/lib.rs"));
  assert.ok(parsed.checkedFiles.includes("scripts/release/release-publish-assets.js"));
});

test("verifyCapabilityScope fails when the runtime loses the dialog plugin init", () => {
  const inputs = loadReleaseBoundaryInputs({ repoRoot: process.cwd() });
  inputs.runtimeLibText = inputs.runtimeLibText.replace(
    ".plugin(tauri_plugin_dialog::init())",
    ".plugin(tauri_plugin_removed::init())"
  );

  assert.throws(
    () => verifyCapabilityScope(inputs),
    /required dialog plugin init/
  );
});

test("verifyWorkflowSecretScope fails when the standard build step gains signing secrets", () => {
  const inputs = loadReleaseBoundaryInputs({ repoRoot: process.cwd() });
  inputs.workflowText = inputs.workflowText.replace(
    "        run: node scripts/release/build-variant.js\n\n      - name: Build updater-enabled desktop bundles",
    "          TAURI_SIGNING_PRIVATE_KEY: ${{ secrets.TAURI_SIGNING_PRIVATE_KEY }}\n        run: node scripts/release/build-variant.js\n\n      - name: Build updater-enabled desktop bundles"
  );

  assert.throws(
    () => verifyWorkflowSecretScope(inputs),
    /Build standard desktop bundles/
  );
});

test("verifyWorkflowSecretScope fails when the prepare-publish step gains GH_TOKEN", () => {
  const inputs = loadReleaseBoundaryInputs({ repoRoot: process.cwd() });
  inputs.workflowText = inputs.workflowText.replace(
    "          GITHUB_REPOSITORY: ${{ github.repository }}\n        run: node scripts/release/release-publish-assets.js\n\n      - name: Upload verified release assets",
    "          GITHUB_REPOSITORY: ${{ github.repository }}\n          GH_TOKEN: ${{ github.token }}\n        run: node scripts/release/release-publish-assets.js\n\n      - name: Upload verified release assets"
  );

  assert.throws(
    () => verifyWorkflowSecretScope(inputs),
    /Prepare and verify published release assets|GitHub release token/
  );
});

test("verifyWorkflowScriptPaths fails when the release workflow points at a missing script", () => {
  const inputs = loadReleaseBoundaryInputs({ repoRoot: process.cwd() });
  inputs.workflowText = inputs.workflowText.replaceAll(
    "scripts/release/release-publish-assets.js",
    "scripts/release/publish-release-assets.js"
  );

  assert.throws(
    () => verifyWorkflowScriptPaths(inputs),
    /scripts\/release\/publish-release-assets\.js/
  );
});

test("verifyWorkflowScriptPaths normalizes ./scripts workflow references", () => {
  const inputs = loadReleaseBoundaryInputs({ repoRoot: process.cwd() });
  inputs.workflowText = inputs.workflowText.replaceAll(
    "scripts/release/release-publish-assets.js",
    "./scripts/release/release-publish-assets.js"
  );

  const result = verifyWorkflowScriptPaths(inputs);

  assert.ok(result.scriptReferences.includes("scripts/release/release-publish-assets.js"));
});

test("verifyWorkflowScriptPaths fails when a ./scripts workflow reference is missing", () => {
  const inputs = loadReleaseBoundaryInputs({ repoRoot: process.cwd() });
  inputs.workflowText = inputs.workflowText.replace(
    "scripts/release/release-publish-assets.js",
    "./scripts/release/publish-release-assets.js"
  );

  assert.throws(
    () => verifyWorkflowScriptPaths(inputs),
    /scripts\/release\/publish-release-assets\.js/
  );
});

test("verifyWorkflowSecretScope fails when the updater step broadens its if condition", () => {
  const inputs = loadReleaseBoundaryInputs({ repoRoot: process.cwd() });
  inputs.workflowText = inputs.workflowText.replace(
    "        if: ${{ inputs.sign_updater && (matrix.variant == 'linux' || ((matrix.variant == 'macos' || matrix.variant == 'macos-intel') && !inputs.notarize_macos) || matrix.variant == 'windows-online') }}",
    "        if: ${{ inputs.sign_updater }}"
  );

  assert.throws(
    () => verifyWorkflowSecretScope(inputs),
    /Build updater-enabled desktop bundles/
  );
});

test("verifyReleaseBoundaryRegressions returns a machine-readable failure report", () => {
  const inputs = loadReleaseBoundaryInputs({ repoRoot: process.cwd() });
  inputs.runtimeLibText = inputs.runtimeLibText.replace(
    ".plugin(tauri_plugin_dialog::init())",
    ".plugin(tauri_plugin_removed::init())"
  );

  const result = verifyReleaseBoundaryRegressions({ inputs });

  assert.equal(result.status, "failed");
  assert.ok(Array.isArray(result.checkedFiles));
  assert.ok(
    result.checks.some(
      (check) =>
        check.id === "tauri-capability-scope" &&
        check.status === "failed" &&
        /dialog plugin init/.test(check.message)
    )
  );
});

test("verifyChildBuildEnvScope reports the expected maintained child-build scenarios", () => {
  const detail = verifyChildBuildEnvScope();

  assert.deepEqual(detail.scenarios, [
    "standard-linux",
    "updater-enabled-windows-online",
    "windows-offline",
    "notarized-macos",
    "notarized-updater-macos",
    "notarized-macos-intel",
    "notarized-updater-macos-intel"
  ]);
  assert.ok(detail.updaterBuildEnvKeys.includes("TAURI_SIGNING_PRIVATE_KEY"));
  assert.ok(detail.appleSecretEnvKeys.includes("APPLE_CERTIFICATE"));
  assert.ok(detail.appleWorkflowEnvKeys.includes("APPLE_API_KEY_PATH"));
  assert.equal(detail.appleWorkflowEnvKeys.includes("APPLE_API_KEY_CONTENT"), true);
});
