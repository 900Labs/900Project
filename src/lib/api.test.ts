import { beforeEach, describe, expect, it, vi } from "vitest";

import type { WorkspaceStatus } from "./types";

const mocks = vi.hoisted(() => ({
  invoke: vi.fn(),
}));

vi.mock("@tauri-apps/api/core", () => ({
  invoke: mocks.invoke,
}));

const { configureAppLock, workspaceStatus } = await import("./api");

describe("api invoke wrapper", () => {
  beforeEach(() => {
    mocks.invoke.mockReset();
  });

  it("preserves successful Tauri command results", async () => {
    const status: WorkspaceStatus = {
      is_open: false,
      workspace_path: null,
      workspace_name: null,
      encrypted: false,
      device_id: "device-1",
      project_count: 0,
      task_count: 0,
    };
    mocks.invoke.mockResolvedValue(status);

    await expect(workspaceStatus()).resolves.toEqual(status);
    expect(mocks.invoke).toHaveBeenCalledWith("workspace_status", undefined);
  });

  it.each([
    new TypeError("Cannot read properties of undefined (reading 'invoke')"),
    new TypeError(
      "undefined is not an object (evaluating 'window.__TAURI_INTERNALS__.invoke')",
    ),
    new ReferenceError("window is not defined"),
  ])(
    "surfaces a friendly desktop runtime message outside Tauri",
    async (cause) => {
      mocks.invoke.mockRejectedValue(cause);

      await expect(workspaceStatus()).rejects.toThrow(
        "900Project needs the Tauri desktop runtime",
      );
    },
  );

  it("preserves unrelated command failures", async () => {
    mocks.invoke.mockRejectedValue(new TypeError("Invalid task payload"));

    await expect(workspaceStatus()).rejects.toThrow("Invalid task payload");
  });

  it("passes current-pin proof through app-lock reconfiguration", async () => {
    mocks.invoke.mockResolvedValue({ enabled: false, locked: false });
    const request = {
      enabled: false,
      pin_hash: null,
      current_pin_hash: "current-hash",
    };

    await expect(configureAppLock(request)).resolves.toEqual({
      enabled: false,
      locked: false,
    });
    expect(mocks.invoke).toHaveBeenCalledWith("app_lock_configure", {
      request,
    });
  });
});
