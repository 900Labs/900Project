import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, it } from "vitest";
import { mount, unmount } from "svelte";

import PdfPreviewFrame from "./PdfPreviewFrame.svelte";

it("renders one fully sandboxed PDF iframe sink", () => {
  const target = document.createElement("div");
  const component = mount(PdfPreviewFrame, {
    target,
    props: {
      marker: "fixture-pdf",
      src: "data:application/pdf;base64,JVBERi0xLjc=",
      title: "Fixture PDF",
    },
  });
  const frame = target.querySelector("iframe");
  expect(target.querySelectorAll("iframe")).toHaveLength(1);
  expect(frame?.getAttribute("sandbox")).toBe("");
  expect(frame?.dataset.previewSink).toBe("fixture-pdf");
  expect(frame?.getAttribute("src")).toBe(
    "data:application/pdf;base64,JVBERi0xLjc=",
  );
  expect(frame?.getAttribute("title")).toBe("Fixture PDF");
  unmount(component);
});

it("keeps the component as the only declared iframe source", () => {
  const appSource = readFileSync(
    resolve(process.cwd(), "src/App.svelte"),
    "utf8",
  );
  const componentSource = readFileSync(
    resolve(process.cwd(), "src/lib/PdfPreviewFrame.svelte"),
    "utf8",
  );
  expect(appSource).not.toContain("<iframe");
  expect(componentSource.match(/<iframe/g)).toHaveLength(1);
  expect(componentSource).toContain('sandbox=""');
});
