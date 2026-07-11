import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import {
  buildAtomicPublicSafeArtifact,
  copySafeFile,
  inspectSafeTree,
  readSafeText,
  scanPublicSafeTree
} from "./public-safe-artifacts.js";

function withTempRoot(callback) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "public-safe-artifacts-"));
  try {
    callback(root);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

test("public-safe tree enforces file, per-file, and total-size caps", () => {
  withTempRoot((root) => {
    const source = path.join(root, "source");
    fs.mkdirSync(source);
    fs.writeFileSync(path.join(source, "a.txt"), "1234");
    fs.writeFileSync(path.join(source, "b.txt"), "5678");
    assert.equal(inspectSafeTree(source, { maxFiles: 2, maxFileBytes: 4, maxTotalBytes: 8 }).files.length, 2);
    assert.throws(() => inspectSafeTree(source, { maxFiles: 1, maxFileBytes: 4, maxTotalBytes: 8 }), /file-count cap/);
    assert.throws(() => inspectSafeTree(source, { maxFiles: 2, maxFileBytes: 3, maxTotalBytes: 8 }), /size cap/);
    assert.throws(() => inspectSafeTree(source, { maxFiles: 2, maxFileBytes: 4, maxTotalBytes: 7 }), /total-size cap/);
  });
});

test("public-safe scan rejects binary, controls, unsafe key variants, and encoded paths", () => {
  const payloads = [
    Buffer.from([0xff, 0xfe, 0xfd, 0xfc]),
    Buffer.from("control\u0001byte"),
    Buffer.from(JSON.stringify({ APIKey: "value" })),
    Buffer.from(JSON.stringify({ XApiKey: "value" })),
    Buffer.from(JSON.stringify({ refreshToken: "value" })),
    Buffer.from(JSON.stringify({ bearerToken: "value" })),
    Buffer.from(JSON.stringify({ "private-key": "value" })),
    Buffer.from('{"__proto__":{"polluted":true}}'),
    Buffer.from(JSON.stringify({ path: "%252FUsers%252Falice%252Fworkspace.sqlite" })),
    Buffer.from(JSON.stringify({ path: "file:///Users/alice/private.db" })),
    Buffer.from(JSON.stringify({ path: "file://server/share/private.db" })),
    Buffer.from(JSON.stringify({ path: "//server/share/private.db" }))
  ];
  for (const [index, payload] of payloads.entries()) {
    withTempRoot((root) => {
      const extension = index === 3 ? ".JSON" : ".json";
      fs.writeFileSync(path.join(root, `payload-${index}${extension}`), payload);
      assert.throws(() => scanPublicSafeTree(root));
    });
  }
});

test("public-safe boundary rejects hard links, overlaps, and symlink ancestors", () => {
  withTempRoot((root) => {
    const outside = path.join(root, "outside.txt");
    const source = path.join(root, "source");
    fs.mkdirSync(source);
    fs.writeFileSync(outside, "private");
    fs.linkSync(outside, path.join(source, "hard-link.txt"));
    assert.throws(() => inspectSafeTree(source), /hard link/);
    assert.throws(() => copySafeFile(outside, source, "copy.txt"), /hard-linked/);

    const realParent = path.join(root, "real-parent");
    const linkedParent = path.join(root, "linked-parent");
    fs.mkdirSync(realParent);
    fs.symlinkSync(realParent, linkedParent);
    assert.throws(
      () =>
        buildAtomicPublicSafeArtifact({
          outputPath: path.join(linkedParent, "output"),
          inputPaths: [],
          build() {}
        }),
      /symlink/
    );
    assert.throws(
      () =>
        buildAtomicPublicSafeArtifact({
          outputPath: source,
          inputPaths: [source],
          build() {}
        }),
      /must not overlap/
    );
  });
});

test("failed public-safe builds preserve the prior output", () => {
  withTempRoot((root) => {
    const output = path.join(root, "output");
    fs.mkdirSync(output);
    fs.writeFileSync(path.join(output, "known-good.json"), '{"status":"ok"}\n');
    assert.throws(
      () =>
        buildAtomicPublicSafeArtifact({
          outputPath: output,
          build(temporary) {
            fs.writeFileSync(path.join(temporary, "bad.json"), '{"apiKey":"secret"}\n');
          }
        }),
      /unsafe key/
    );
    assert.equal(fs.readFileSync(path.join(output, "known-good.json"), "utf8"), '{"status":"ok"}\n');
    assert.equal(fs.existsSync(path.join(output, "bad.json")), false);
  });
});

test("public-safe atomic build rejects source identity changes before replace", () => {
  withTempRoot((root) => {
    const source = path.join(root, "source.json");
    const output = path.join(root, "output");
    fs.writeFileSync(source, '{"status":"initial"}\n');
    fs.mkdirSync(output);
    fs.writeFileSync(path.join(output, "known-good.json"), '{"status":"ok"}\n');
    assert.throws(
      () =>
        buildAtomicPublicSafeArtifact({
          outputPath: output,
          inputPaths: [source],
          build(temporary) {
            fs.writeFileSync(path.join(temporary, "new.json"), '{"status":"new"}\n');
            fs.writeFileSync(source, '{"status":"swapped"}\n');
          }
        }),
      /input identity changed/
    );
    assert.equal(fs.readFileSync(path.join(output, "known-good.json"), "utf8"), '{"status":"ok"}\n');
  });
});

test("public-safe atomic build detects same-size rewrites with restored mtime", () => {
  withTempRoot((root) => {
    const source = path.join(root, "source.json");
    const output = path.join(root, "output");
    fs.writeFileSync(source, '{"status":"initial"}\n');
    const originalTimes = fs.statSync(source);
    fs.mkdirSync(output);
    fs.writeFileSync(path.join(output, "known-good.json"), '{"status":"ok"}\n');
    assert.throws(
      () =>
        buildAtomicPublicSafeArtifact({
          outputPath: output,
          inputPaths: [source],
          build(temporary) {
            fs.writeFileSync(path.join(temporary, "new.json"), '{"status":"new"}\n');
            fs.writeFileSync(source, '{"status":"swapped"}\n');
            fs.utimesSync(source, originalTimes.atime, originalTimes.mtime);
          }
        }),
      /input identity changed/
    );
    assert.equal(fs.readFileSync(path.join(output, "known-good.json"), "utf8"), '{"status":"ok"}\n');
  });
});

test("public-safe reads reject changed content even when the source is restored", () => {
  withTempRoot((root) => {
    const source = path.join(root, "source.json");
    const output = path.join(root, "output");
    const original = '{"status":"initial"}\n';
    const swapped = '{"status":"swapped"}\n';
    fs.writeFileSync(source, original);
    const originalTimes = fs.statSync(source);
    fs.mkdirSync(output);
    fs.writeFileSync(path.join(output, "known-good.json"), '{"status":"ok"}\n');
    assert.throws(
      () =>
        buildAtomicPublicSafeArtifact({
          outputPath: output,
          inputPaths: [source],
          build() {
            fs.writeFileSync(source, swapped);
            try {
              readSafeText(source);
            } finally {
              fs.writeFileSync(source, original);
              fs.utimesSync(source, originalTimes.atime, originalTimes.mtime);
            }
          }
        }),
      /changed from the captured input/
    );
    assert.equal(fs.readFileSync(path.join(output, "known-good.json"), "utf8"), '{"status":"ok"}\n');
  });
});
