import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import {
  EXPECTED_MAIN_BINARY,
  verifyNativeBundleIdentity
} from "./native-bundle-identity.js";

const DESKTOP_EXECUTABLE = "workspace_create\0workspace_open\0app_lock_unlock\0";
const CLI_USAGE = "usage: cargo run --manifest-path src-tauri/Cargo.toml --bin transfer-fixtures -- smoke";

function withBundleFixture(bundleExecutable, callback, executableContents = DESKTOP_EXECUTABLE) {
  const bundleRoot = fs.mkdtempSync(path.join(os.tmpdir(), "900project-bundle-"));
  const contents = path.join(bundleRoot, "macos", "900Project.app", "Contents");
  fs.mkdirSync(path.join(contents, "MacOS"), { recursive: true });
  fs.writeFileSync(
    path.join(contents, "Info.plist"),
    `<?xml version="1.0"?><plist><dict><key>CFBundleExecutable</key><string>${bundleExecutable}</string></dict></plist>`
  );
  fs.writeFileSync(path.join(contents, "MacOS", bundleExecutable), executableContents);
  try {
    return callback(bundleRoot);
  } finally {
    fs.rmSync(bundleRoot, { recursive: true, force: true });
  }
}

test("native bundle identity skips clean clones without a built app", () => {
  const bundleRoot = fs.mkdtempSync(path.join(os.tmpdir(), "900project-empty-"));
  try {
    assert.deepEqual(verifyNativeBundleIdentity({ bundleRoot }), {
      status: "not-present",
      expectedMainBinary: EXPECTED_MAIN_BINARY,
      appBundle: null
    });
  } finally {
    fs.rmSync(bundleRoot, { recursive: true, force: true });
  }
});

test("native bundle identity accepts the configured desktop executable", () => {
  withBundleFixture(EXPECTED_MAIN_BINARY, (bundleRoot) => {
    const result = verifyNativeBundleIdentity({ bundleRoot });
    assert.equal(result.status, "ok");
    assert.equal(result.bundleExecutable, EXPECTED_MAIN_BINARY);
    assert.ok(result.executablePath.endsWith(`/MacOS/${EXPECTED_MAIN_BINARY}`));
  });
});

test("native bundle identity rejects an auxiliary CLI executable", () => {
  withBundleFixture("compatibility-matrix", (bundleRoot) => {
    assert.throws(
      () => verifyNativeBundleIdentity({ bundleRoot }),
      /must be nine-hundred-project; received compatibility-matrix/
    );
  });
});

test("native bundle identity rejects a maintenance CLI under the desktop filename", () => {
  withBundleFixture(EXPECTED_MAIN_BINARY, (bundleRoot) => {
    assert.throws(
      () => verifyNativeBundleIdentity({ bundleRoot }),
      /contains a maintenance CLI usage banner/
    );
  }, `${DESKTOP_EXECUTABLE}${CLI_USAGE}`);
});

test("native bundle identity requires all desktop command names", () => {
  withBundleFixture(EXPECTED_MAIN_BINARY, (bundleRoot) => {
    assert.throws(
      () => verifyNativeBundleIdentity({ bundleRoot }),
      /is missing Tauri commands app_lock_unlock/
    );
  }, "workspace_create\0workspace_open\0");
});
