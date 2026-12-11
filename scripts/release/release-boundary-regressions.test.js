import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import process from "node:process";
import test from "node:test";

import {
  loadReleaseBoundaryInputs,
  verifyCapabilityScope,
  verifyChildBuildEnvScope,
  verifyMainBinarySelection,
  verifyProductionCsp,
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
      "tauri-main-binary-selection",
      "production-csp",
      "updater-gating",
      "workflow-script-paths",
      "workflow-secret-scope",
      "child-build-env-scope",
      "no-generic-tauri-plugin-surfaces"
    ]
  );
  assert.ok(result.checks.every((check) => check.status === "ok"));
});

test("verifyMainBinarySelection binds Tauri to the Cargo desktop binary", () => {
  const inputs = loadReleaseBoundaryInputs({ repoRoot: process.cwd() });

  const detail = verifyMainBinarySelection(inputs);

  assert.equal(detail.cargoPackageName, "nine-hundred-project");
  assert.equal(detail.configuredMainBinary, detail.cargoPackageName);
  assert.ok(detail.auxiliaryBinaries.includes("compatibility-matrix"));
});

test("verifyMainBinarySelection rejects missing and auxiliary CLI targets", () => {
  for (const mainBinaryName of [undefined, "compatibility-matrix"]) {
    const inputs = loadReleaseBoundaryInputs({ repoRoot: process.cwd() });
    inputs.tauriConfig.mainBinaryName = mainBinaryName;

    assert.throws(
      () => verifyMainBinarySelection(inputs),
      /mainBinaryName must be nine-hundred-project/
    );
  }
});

test("verifyMainBinarySelection rejects missing and auxiliary Cargo default-run targets", () => {
  for (const replacement of ["", 'default-run = "transfer-fixtures"\n']) {
    const inputs = loadReleaseBoundaryInputs({ repoRoot: process.cwd() });
    inputs.cargoManifestText = inputs.cargoManifestText.replace(
      'default-run = "nine-hundred-project"\n',
      replacement
    );

    assert.throws(
      () => verifyMainBinarySelection(inputs),
      /\[package\] default-run must be nine-hundred-project/
    );
  }
});

test("verifyMainBinarySelection requires the explicit desktop [[bin]] with an implicit path", () => {
  for (const replacement of [
    "",
    '[[bin]]\nname = "transfer-fixtures"\n',
    '[[bin]]\nname = "nine-hundred-project"\npath = "src/bin/transfer-fixtures.rs"\n'
  ]) {
    const inputs = loadReleaseBoundaryInputs({ repoRoot: process.cwd() });
    inputs.cargoManifestText = inputs.cargoManifestText.replace(
      '[[bin]]\nname = "nine-hundred-project"\n',
      replacement
    );

    assert.throws(
      () => verifyMainBinarySelection(inputs),
      /must declare \[\[bin\]\] nine-hundred-project with the implicit src\/main\.rs path/
    );
  }
});

test("verifyProductionCsp rejects null, wildcard, and unsafe-eval policies", () => {
  for (const csp of [
    null,
    "default-src *",
    "default-src 'self'; script-src 'self' 'unsafe-eval'"
  ]) {
    const inputs = loadReleaseBoundaryInputs({ repoRoot: process.cwd() });
    inputs.tauriConfig.app.security.csp = csp;
    assert.throws(
      () => verifyProductionCsp(inputs),
      /must be explicit|wildcards|unsafe-eval/
    );
  }
});

test("verifyProductionCsp rejects broadened asset and frame sources", () => {
  const inputs = loadReleaseBoundaryInputs({ repoRoot: process.cwd() });
  inputs.tauriConfig.app.security.csp = inputs.tauriConfig.app.security.csp
    .replace("frame-src data:", "frame-src data: https:")
    .replace("img-src 'self'", "img-src 'self' https:");
  assert.throws(() => verifyProductionCsp(inputs), /sources changed/);
});

test("verifyProductionCsp rejects broadened or incomplete development policies", () => {
  for (const mutate of [
    (value) => value.replace("script-src 'self'", "script-src 'self' 'unsafe-inline'"),
    (value) => value.replace("connect-src 'self'", "connect-src 'self' https://example.com"),
    (value) => value.replace("img-src 'self'", "img-src 'self' https:"),
    (value) => value.replace("frame-src data:", "frame-src data: https:"),
    (value) => value.replace("object-src 'none'", "object-src 'self'"),
    (value) => value.replace("; base-uri 'none'", ""),
    (value) => value.replace("; form-action 'none'", ""),
    (value) => value.replace("; frame-ancestors 'none'", ""),
    (value) => value.replace(" ws://localhost:1420", "")
  ]) {
    const inputs = loadReleaseBoundaryInputs({ repoRoot: process.cwd() });
    inputs.tauriConfig.app.security.devCsp = mutate(
      inputs.tauriConfig.app.security.devCsp
    );
    assert.throws(
      () => verifyProductionCsp(inputs),
      /Development Tauri CSP .* changed/
    );
  }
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

test("workflow secret scope includes top-level and job-level effective env", () => {
  const topLevel = loadReleaseBoundaryInputs({ repoRoot: process.cwd() });
  topLevel.workflowText = topLevel.workflowText.replace(
    "name: Release\n",
    "name: Release\nenv:\n  GH_TOKEN: |\n    ${{ github['token'] }}\n    multiline\n"
  );
  assert.throws(
    () => verifyWorkflowSecretScope(topLevel),
    /GitHub release token|unexpected env keys/
  );

  const jobLevel = loadReleaseBoundaryInputs({ repoRoot: process.cwd() });
  jobLevel.workflowText = jobLevel.workflowText.replace(
    "  desktop-build:\n    name:",
    "  desktop-build:\n    env:\n      APPLE_PASSWORD: ${{ secrets['APPLE_PASSWORD'] }}\n    name:"
  );
  assert.throws(
    () => verifyWorkflowSecretScope(jobLevel),
    /Build standard desktop bundles|Apple signing env leaked/
  );

  const disguisedSecret = loadReleaseBoundaryInputs({ repoRoot: process.cwd() });
  disguisedSecret.workflowText = disguisedSecret.workflowText.replace(
    "  desktop-build:\n    name:",
    "  desktop-build:\n    env:\n      BUILD_CACHE_KEY: ${{ secrets['DEPLOY_TOKEN'] }}\n    name:"
  );
  assert.throws(
    () => verifyWorkflowSecretScope(disguisedSecret),
    /unexpected secret expressions.*BUILD_CACHE_KEY/
  );

  const stepLevel = loadReleaseBoundaryInputs({ repoRoot: process.cwd() });
  stepLevel.workflowText = stepLevel.workflowText.replace(
    "          NOTARIZE_MACOS: false\n        run: node scripts/release/build-variant.js\n\n      - name: Build updater-enabled",
    "          NOTARIZE_MACOS: false\n          BUILD_CACHE_KEY: ${{ secrets['DEPLOY_TOKEN'] }}\n        run: node scripts/release/build-variant.js\n\n      - name: Build updater-enabled"
  );
  assert.throws(
    () => verifyWorkflowSecretScope(stepLevel),
    /unexpected secret expressions.*BUILD_CACHE_KEY/
  );
});

test("workflow verification rejects renamed required steps", () => {
  const inputs = loadReleaseBoundaryInputs({ repoRoot: process.cwd() });
  inputs.workflowText = inputs.workflowText.replace(
    "Build standard desktop bundles",
    "Build desktop bundles"
  );
  assert.throws(
    () => verifyWorkflowSecretScope(inputs),
    /missing the "Build standard desktop bundles" step/
  );
});

test("workflow script verification checks every block-scalar command line", () => {
  const inputs = loadReleaseBoundaryInputs({ repoRoot: process.cwd() });
  inputs.workflowText = inputs.workflowText.replace(
    "        run: node scripts/release/stage-release-artifacts.js",
    "        run: |\n          node scripts/release/stage-release-artifacts.js\n          node scripts/release/missing-second-line.js"
  );
  assert.throws(
    () => verifyWorkflowScriptPaths(inputs),
    /scripts\/release\/missing-second-line\.js/
  );
});

test("workflow script verification catches quoted and continued missing scripts", () => {
  const quoted = loadReleaseBoundaryInputs({ repoRoot: process.cwd() });
  quoted.workflowText = quoted.workflowText.replace(
    "node scripts/release/stage-release-artifacts.js",
    'node "scripts/release/missing-quoted.js"'
  );
  assert.throws(
    () => verifyWorkflowScriptPaths(quoted),
    /scripts\/release\/missing-quoted\.js/
  );

  const continued = loadReleaseBoundaryInputs({ repoRoot: process.cwd() });
  continued.workflowText = continued.workflowText.replace(
    "        run: node scripts/release/stage-release-artifacts.js",
    "        run: |\n          node \\\n            scripts/release/missing-continued.js"
  );
  assert.throws(
    () => verifyWorkflowScriptPaths(continued),
    /scripts\/release\/missing-continued\.js/
  );
});

test("workflow script verification catches subshell and option-prefixed missing scripts", () => {
  for (const command of [
    "(node scripts/release/missing-subshell.js)",
    "node --require dotenv/config scripts/release/missing-require.js",
    "node --loader ts-node/esm scripts/release/missing-loader.js",
    "node --require scripts/release/missing-preload.js scripts/release/stage-release-artifacts.js",
    "node --loader=scripts/release/missing-loader-option.js scripts/release/stage-release-artifacts.js"
  ]) {
    const inputs = loadReleaseBoundaryInputs({ repoRoot: process.cwd() });
    inputs.workflowText = inputs.workflowText.replace(
      "node scripts/release/stage-release-artifacts.js",
      command
    );
    assert.throws(
      () => verifyWorkflowScriptPaths(inputs),
      /scripts\/release\/missing-(?:subshell|require|loader|preload|loader-option)\.js/
    );
  }
});

test("workflow script verification catches wrapper-prefixed and grouped missing scripts", () => {
  for (const command of [
    "env FOO=bar node scripts/release/missing-env.js",
    "command node scripts/release/missing-command.js",
    "exec node scripts/release/missing-exec.js",
    '"{ node scripts/release/missing-brace.js; }"',
    "builtin command node scripts/release/missing-builtin.js"
  ]) {
    const inputs = loadReleaseBoundaryInputs({ repoRoot: process.cwd() });
    inputs.workflowText = inputs.workflowText.replace(
      "node scripts/release/stage-release-artifacts.js",
      command
    );
    assert.throws(
      () => verifyWorkflowScriptPaths(inputs),
      /scripts\/release\/missing-(?:env|command|exec|brace|builtin)\.js/
    );
  }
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
