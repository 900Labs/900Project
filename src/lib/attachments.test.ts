import { describe, expect, it } from "vitest";

import {
  attachmentNeedsTaskReassignment,
  attachmentScopeSelectionsEqual,
  attachmentScopeStatus,
  retainAttachmentScopeSelections
} from "./attachments";
import type { AttachmentSummary, TaskSummary } from "./types";

function buildAttachmentSummary(overrides: Partial<AttachmentSummary> = {}): AttachmentSummary {
  return {
    id: overrides.id ?? "attachment-1",
    project_id: overrides.project_id ?? "project-1",
    task_id: overrides.task_id ?? null,
    task_title: overrides.task_title ?? null,
    file_name: overrides.file_name ?? "handoff.pdf",
    media_type: overrides.media_type ?? "application/pdf",
    byte_size: overrides.byte_size ?? 42,
    sha256: overrides.sha256 ?? "abc123",
    storage_path: overrides.storage_path ?? "/tmp/handoff.pdf",
    created_at: overrides.created_at ?? 1,
    updated_at: overrides.updated_at ?? 1
  };
}

function buildTaskSummary(overrides: Partial<TaskSummary> = {}): TaskSummary {
  return {
    id: overrides.id ?? "task-1",
    project_id: overrides.project_id ?? "project-1",
    parent_id: overrides.parent_id ?? null,
    title: overrides.title ?? "Task",
    description: overrides.description ?? null,
    status: overrides.status ?? "todo",
    priority: overrides.priority ?? "medium",
    position: overrides.position ?? 1000,
    assignee_id: overrides.assignee_id ?? null,
    start_date: overrides.start_date ?? null,
    due_date: overrides.due_date ?? null,
    estimated_minutes: overrides.estimated_minutes ?? null,
    created_at: overrides.created_at ?? 1,
    updated_at: overrides.updated_at ?? 1
  };
}

describe("attachments", () => {
  it("classifies project, live task, and deleted task scopes", () => {
    expect(attachmentScopeStatus(buildAttachmentSummary())).toBe("project");
    expect(
      attachmentScopeStatus(
        buildAttachmentSummary({
          task_id: "task-1",
          task_title: "Live task"
        })
      )
    ).toBe("task");
    expect(
      attachmentScopeStatus(
        buildAttachmentSummary({
          task_id: "task-1",
          task_title: null
        })
      )
    ).toBe("deleted_task");
    expect(
      attachmentNeedsTaskReassignment(
        buildAttachmentSummary({
          task_id: "task-1",
          task_title: null
        })
      )
    ).toBe(true);
  });

  it("retains only stale attachment selections and clears invalid task picks", () => {
    const attachments = [
      buildAttachmentSummary({
        id: "deleted-attachment",
        task_id: "deleted-task",
        task_title: null
      }),
      buildAttachmentSummary({
        id: "live-attachment",
        task_id: "task-2",
        task_title: "Live task"
      })
    ];
    const tasks = [buildTaskSummary({ id: "task-1", title: "Replacement" })];

    expect(
      retainAttachmentScopeSelections(attachments, tasks, {
        "deleted-attachment": "task-1",
        "live-attachment": "task-2"
      })
    ).toEqual({
      "deleted-attachment": "task-1"
    });

    expect(
      retainAttachmentScopeSelections(attachments, tasks, {
        "deleted-attachment": "missing-task"
      })
    ).toEqual({
      "deleted-attachment": ""
    });
  });

  it("compares attachment scope selection maps by keys and values", () => {
    expect(
      attachmentScopeSelectionsEqual(
        { "attachment-1": "", "attachment-2": "task-1" },
        { "attachment-1": "", "attachment-2": "task-1" }
      )
    ).toBe(true);
    expect(
      attachmentScopeSelectionsEqual(
        { "attachment-1": "", "attachment-2": "task-1" },
        { "attachment-1": "" }
      )
    ).toBe(false);
  });
});
