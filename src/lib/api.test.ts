import { beforeEach, describe, expect, it, vi } from "vitest";

import type { WorkspaceStatus } from "./types";

const mocks = vi.hoisted(() => ({
  invoke: vi.fn(),
  documentDir: vi.fn(),
  join: vi.fn(),
}));

vi.mock("@tauri-apps/api/core", () => ({
  invoke: mocks.invoke,
}));

vi.mock("@tauri-apps/api/path", () => ({
  documentDir: mocks.documentDir,
  join: mocks.join,
}));

const {
  configureAppLock,
  revealWorkspace,
  searchTaskIds,
  setMilestoneCompleted,
  setProjectCompleted,
  suggestedWorkspacePath,
  workspaceStatus,
} = await import("./api");

describe("api invoke wrapper", () => {
  beforeEach(() => {
    mocks.invoke.mockReset();
  });

  it("requests search IDs for the selected project", async () => {
    mocks.invoke.mockResolvedValue(["task-3", "task-9"]);

    await expect(searchTaskIds("garden", "prep-work")).resolves.toEqual([
      "task-3",
      "task-9",
    ]);
    expect(mocks.invoke).toHaveBeenCalledWith("task_search_ids", {
      projectId: "garden",
      query: "prep-work",
    });
  });

  it.each([true, false])(
    "scopes completion (%s) to explicit IDs",
    async (completed) => {
      await setProjectCompleted("garden", completed);
      await setMilestoneCompleted("garden", "handover", completed);
      expect(mocks.invoke.mock.calls).toEqual([
        ["project_set_completed", { projectId: "garden", completed }],
        [
          "milestone_set_completed",
          { projectId: "garden", milestoneId: "handover", completed },
        ],
      ]);
    },
  );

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

  it("asks Tauri to reveal the active workspace without sending a path", async () => {
    mocks.invoke.mockResolvedValue(undefined);

    await expect(revealWorkspace()).resolves.toBeUndefined();
    expect(mocks.invoke).toHaveBeenCalledWith("workspace_reveal", undefined);
  });

  it("passes a workspace reveal failure back to the caller", async () => {
    const error = { message: "workspace_locked" };
    mocks.invoke.mockRejectedValue(error);

    await expect(revealWorkspace()).rejects.toEqual(error);
  });

  it("passes current-pin proof through app-lock reconfiguration", async () => {
    mocks.invoke.mockResolvedValue({ enabled: false, locked: false });
    const request = {
      enabled: false,
      pin: null,
      current_pin: "current-pin",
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

describe("suggested workspace path", () => {
  beforeEach(() => {
    mocks.documentDir.mockReset();
    mocks.join.mockReset();
  });

  it("suggests the default filename in the platform Documents folder", async () => {
    mocks.documentDir.mockResolvedValue("D:\\Documents");
    mocks.join.mockResolvedValue("D:\\Documents\\900project.sqlite");

    await expect(suggestedWorkspacePath()).resolves.toBe(
      "D:\\Documents\\900project.sqlite",
    );
    expect(mocks.join).toHaveBeenCalledWith(
      "D:\\Documents",
      "900project.sqlite",
    );
  });

  it("uses the filename alone if the Documents folder is unavailable", async () => {
    mocks.documentDir.mockRejectedValue(new Error("No Documents folder"));

    await expect(suggestedWorkspacePath()).resolves.toBe("900project.sqlite");
    expect(mocks.join).not.toHaveBeenCalled();
  });

  it("uses the filename alone if the platform join fails", async () => {
    mocks.documentDir.mockResolvedValue("/synthetic/Documents");
    mocks.join.mockRejectedValue(new Error("Path join unavailable"));

    await expect(suggestedWorkspacePath()).resolves.toBe("900project.sqlite");
  });
});
