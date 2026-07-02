import { describe, expect, it } from "vitest";

import {
  attachmentHasInlinePreview,
  attachmentPreviewMessageKey,
  attachmentConflictSupportsHybridResolution,
  summarizeAttachmentConflict,
  attachmentNeedsTaskReassignment,
  attachmentScopeSelectionsEqual,
  attachmentScopeStatus,
  conflictHasIncomingAttachment,
  conflictHasLocalAttachment,
  retainAttachmentScopeSelections,
} from "./attachments";
import type {
  AttachmentPreview,
  AttachmentSummary,
  ConflictSummary,
  TaskSummary,
} from "./types";

function buildAttachmentSummary(
  overrides: Partial<AttachmentSummary> = {},
): AttachmentSummary {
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
    updated_at: overrides.updated_at ?? 1,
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
    updated_at: overrides.updated_at ?? 1,
  };
}

function buildAttachmentPreview(
  overrides: Partial<AttachmentPreview> = {},
): AttachmentPreview {
  return {
    display_name: overrides.display_name ?? "handoff.pdf",
    media_type: overrides.media_type ?? "application/pdf",
    byte_size: overrides.byte_size ?? 42,
    kind: overrides.kind ?? "pdf",
    reason: overrides.reason ?? null,
    data_url: overrides.data_url ?? "data:application/pdf;base64,ZmFrZQ==",
    text_content: overrides.text_content ?? null,
    truncated: overrides.truncated ?? false,
  };
}

function buildConflictSummary(
  overrides: Partial<ConflictSummary> = {},
): ConflictSummary {
  const incomingAttachment = Object.prototype.hasOwnProperty.call(
    overrides,
    "incoming_attachment",
  )
    ? overrides.incoming_attachment
    : {
        file_name: "incoming.pdf",
        media_type: "application/pdf",
        byte_size: 21,
        sha256: "def456",
      };

  return {
    entity_type: overrides.entity_type ?? "attachments",
    entity_id: overrides.entity_id ?? "attachment-1",
    reason: overrides.reason ?? "edit_vs_edit",
    local_version: overrides.local_version ?? 2,
    incoming_version: overrides.incoming_version ?? 3,
    local_change_id: overrides.local_change_id ?? "local-change",
    incoming_change_id: overrides.incoming_change_id ?? "incoming-change",
    local_operation: overrides.local_operation ?? "update",
    incoming_operation: overrides.incoming_operation ?? "update",
    display_name: overrides.display_name ?? "handoff.pdf",
    project_id: overrides.project_id ?? "project-1",
    related_task_id: overrides.related_task_id ?? "task-1",
    incoming_attachment: incomingAttachment,
    field_diffs: overrides.field_diffs ?? [],
  };
}

describe("attachments", () => {
  it("classifies project, live task, and deleted task scopes", () => {
    expect(attachmentScopeStatus(buildAttachmentSummary())).toBe("project");
    expect(
      attachmentScopeStatus(
        buildAttachmentSummary({
          task_id: "task-1",
          task_title: "Live task",
        }),
      ),
    ).toBe("task");
    expect(
      attachmentScopeStatus(
        buildAttachmentSummary({
          task_id: "task-1",
          task_title: null,
        }),
      ),
    ).toBe("deleted_task");
    expect(
      attachmentNeedsTaskReassignment(
        buildAttachmentSummary({
          task_id: "task-1",
          task_title: null,
        }),
      ),
    ).toBe(true);
  });

  it("retains only stale attachment selections and clears invalid task picks", () => {
    const attachments = [
      buildAttachmentSummary({
        id: "deleted-attachment",
        task_id: "deleted-task",
        task_title: null,
      }),
      buildAttachmentSummary({
        id: "live-attachment",
        task_id: "task-2",
        task_title: "Live task",
      }),
    ];
    const tasks = [buildTaskSummary({ id: "task-1", title: "Replacement" })];

    expect(
      retainAttachmentScopeSelections(attachments, tasks, {
        "deleted-attachment": "task-1",
        "live-attachment": "task-2",
      }),
    ).toEqual({
      "deleted-attachment": "task-1",
    });

    expect(
      retainAttachmentScopeSelections(attachments, tasks, {
        "deleted-attachment": "missing-task",
      }),
    ).toEqual({
      "deleted-attachment": "",
    });
  });

  it("compares attachment scope selection maps by keys and values", () => {
    expect(
      attachmentScopeSelectionsEqual(
        { "attachment-1": "", "attachment-2": "task-1" },
        { "attachment-1": "", "attachment-2": "task-1" },
      ),
    ).toBe(true);
    expect(
      attachmentScopeSelectionsEqual(
        { "attachment-1": "", "attachment-2": "task-1" },
        { "attachment-1": "" },
      ),
    ).toBe(false);
  });

  it("recognizes inline-previewable attachments", () => {
    expect(
      attachmentHasInlinePreview(buildAttachmentPreview({ kind: "image" })),
    ).toBe(true);
    expect(
      attachmentHasInlinePreview(buildAttachmentPreview({ kind: "pdf" })),
    ).toBe(true);
    expect(
      attachmentHasInlinePreview(buildAttachmentPreview({ kind: "text" })),
    ).toBe(true);
    expect(
      attachmentHasInlinePreview(
        buildAttachmentPreview({ kind: "unsupported" }),
      ),
    ).toBe(false);
  });

  it("maps attachment preview reasons to localized message keys", () => {
    expect(
      attachmentPreviewMessageKey(
        buildAttachmentPreview({ kind: "unsupported", reason: "too_large" }),
      ),
    ).toBe("attachments.previewTooLarge");
    expect(
      attachmentPreviewMessageKey(
        buildAttachmentPreview({
          kind: "unsupported",
          reason: "office_document",
        }),
      ),
    ).toBe("attachments.previewOfficeDocument");
    expect(
      attachmentPreviewMessageKey(
        buildAttachmentPreview({
          kind: "unsupported",
          reason: "archive_file",
        }),
      ),
    ).toBe("attachments.previewArchive");
    expect(
      attachmentPreviewMessageKey(
        buildAttachmentPreview({
          kind: "unsupported",
          reason: "media_file",
        }),
      ),
    ).toBe("attachments.previewMediaFile");
    expect(
      attachmentPreviewMessageKey(
        buildAttachmentPreview({ kind: "text", reason: "binary_text" }),
      ),
    ).toBe("attachments.previewBinaryText");
    expect(
      attachmentPreviewMessageKey(
        buildAttachmentPreview({
          kind: "unsupported",
          reason: null,
        }),
      ),
    ).toBe("attachments.previewUnsupported");
    expect(
      attachmentPreviewMessageKey(
        buildAttachmentPreview({ kind: "text", reason: null }),
      ),
    ).toBeNull();
  });

  it("distinguishes local and incoming conflict-side attachments", () => {
    expect(conflictHasLocalAttachment(buildConflictSummary())).toBe(true);
    expect(conflictHasIncomingAttachment(buildConflictSummary())).toBe(true);
    expect(
      conflictHasLocalAttachment(
        buildConflictSummary({
          local_operation: "delete",
        }),
      ),
    ).toBe(false);
    expect(
      conflictHasIncomingAttachment(
        buildConflictSummary({
          incoming_attachment: null,
        }),
      ),
    ).toBe(false);
    expect(
      conflictHasIncomingAttachment(
        buildConflictSummary({
          incoming_operation: "delete",
        }),
      ),
    ).toBe(false);
    expect(
      conflictHasLocalAttachment(
        buildConflictSummary({
          entity_type: "tasks",
        }),
      ),
    ).toBe(false);
  });

  it("summarizes attachment conflict review cues from field diffs", () => {
    expect(
      summarizeAttachmentConflict(
        buildConflictSummary({
          field_diffs: [],
        }),
      ),
    ).toBe("same_content");

    expect(
      summarizeAttachmentConflict(
        buildConflictSummary({
          field_diffs: [
            {
              field: "file_name",
              label: "File name",
              local_value: "field-notes.pdf",
              incoming_value: "field-notes-v2.pdf",
            },
          ],
        }),
      ),
    ).toBe("rename_only");

    expect(
      summarizeAttachmentConflict(
        buildConflictSummary({
          field_diffs: [
            {
              field: "task_id",
              label: "Task ID",
              local_value: "task-1",
              incoming_value: "task-2",
            },
          ],
        }),
      ),
    ).toBe("scope_only");

    expect(
      summarizeAttachmentConflict(
        buildConflictSummary({
          field_diffs: [
            {
              field: "sha256",
              label: "SHA-256",
              local_value: "abc123",
              incoming_value: "def456",
            },
          ],
        }),
      ),
    ).toBe("content_changed");

    expect(
      summarizeAttachmentConflict(
        buildConflictSummary({
          field_diffs: [
            {
              field: "file_name",
              label: "File name",
              local_value: "field-notes.pdf",
              incoming_value: "field-notes-v2.pdf",
            },
            {
              field: "task_id",
              label: "Task ID",
              local_value: "task-1",
              incoming_value: "task-2",
            },
          ],
        }),
      ),
    ).toBe("metadata_changed");

    expect(
      summarizeAttachmentConflict(
        buildConflictSummary({
          incoming_attachment: null,
        }),
      ),
    ).toBeNull();
  });

  it("recognizes attachment conflicts that can use hybrid file resolutions", () => {
    expect(
      attachmentConflictSupportsHybridResolution(
        buildConflictSummary({
          field_diffs: [
            {
              field: "file_name",
              label: "File name",
              local_value: "field-notes.pdf",
              incoming_value: "handoff.pdf",
            },
            {
              field: "sha256",
              label: "SHA-256",
              local_value: "abc123",
              incoming_value: "def456",
            },
          ],
        }),
      ),
    ).toBe(true);

    expect(
      attachmentConflictSupportsHybridResolution(
        buildConflictSummary({
          field_diffs: [
            {
              field: "sha256",
              label: "SHA-256",
              local_value: "abc123",
              incoming_value: "def456",
            },
          ],
        }),
      ),
    ).toBe(false);

    expect(
      attachmentConflictSupportsHybridResolution(
        buildConflictSummary({
          field_diffs: [
            {
              field: "file_name",
              label: "File name",
              local_value: "field-notes.pdf",
              incoming_value: "handoff.pdf",
            },
          ],
        }),
      ),
    ).toBe(false);

    expect(
      attachmentConflictSupportsHybridResolution(
        buildConflictSummary({
          reason: "delete_vs_edit",
          incoming_attachment: null,
        }),
      ),
    ).toBe(false);
  });
});
