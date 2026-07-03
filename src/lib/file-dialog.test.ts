import { beforeEach, describe, expect, it, vi } from "vitest";

const openMock = vi.fn();
const saveMock = vi.fn();

vi.mock("@tauri-apps/plugin-dialog", () => ({
  open: openMock,
  save: saveMock
}));

describe("file-dialog helpers", () => {
  beforeEach(() => {
    openMock.mockReset();
    saveMock.mockReset();
  });

  it("unwraps a single selected open path", async () => {
    openMock.mockResolvedValue("/tmp/example.sqlite");
    const { pickOpenPath } = await import("./file-dialog");

    await expect(pickOpenPath({ title: "Open workspace" })).resolves.toBe("/tmp/example.sqlite");
    expect(openMock).toHaveBeenCalledWith({ multiple: false, title: "Open workspace" });
  });

  it("returns the first selection if the plugin resolves an array", async () => {
    openMock.mockResolvedValue(["/tmp/example.sqlite", "/tmp/ignored.sqlite"]);
    const { pickOpenPath } = await import("./file-dialog");

    await expect(pickOpenPath()).resolves.toBe("/tmp/example.sqlite");
  });

  it("passes save options through unchanged", async () => {
    saveMock.mockResolvedValue("/tmp/report.pdf");
    const { pickSavePath } = await import("./file-dialog");

    await expect(pickSavePath({ defaultPath: "report.pdf" })).resolves.toBe("/tmp/report.pdf");
    expect(saveMock).toHaveBeenCalledWith({ defaultPath: "report.pdf" });
  });

  it("exposes the handoff json save filter", async () => {
    const { IMPORT_REVIEW_HANDOFF_DIALOG_FILTERS } = await import("./file-dialog");

    expect(IMPORT_REVIEW_HANDOFF_DIALOG_FILTERS).toEqual([
      { name: "Import review handoff", extensions: ["json"] }
    ]);
  });

  it("exposes the support bundle save filter", async () => {
    const { SUPPORT_BUNDLE_DIALOG_FILTERS } = await import("./file-dialog");

    expect(SUPPORT_BUNDLE_DIALOG_FILTERS).toEqual([
      { name: "Support bundle", extensions: ["json"] }
    ]);
  });
});
