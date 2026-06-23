import { describe, expect, it } from "vitest";

import { buildImportConflictGroups, shortId, summarizeConflictIds } from "./import-conflicts";
import type { ConflictSummary } from "./types";

const conflicts: ConflictSummary[] = [
  {
    entity_type: "tasks",
    entity_id: "task-222222222222",
    reason: "delete_vs_edit",
    local_version: 4,
    incoming_version: 5,
    local_change_id: "local-task-222-v4",
    incoming_change_id: "incoming-task-222-v5",
    local_operation: "update",
    incoming_operation: "delete",
    display_name: "Draft rollout plan",
    project_id: "project-333333333333",
    related_task_id: "task-222222222222",
    field_diffs: []
  },
  {
    entity_type: "attachments",
    entity_id: "attachment-111111111111",
    reason: "edit_vs_edit",
    local_version: 2,
    incoming_version: 3,
    local_change_id: "local-attachment-111-v2",
    incoming_change_id: "incoming-attachment-111-v3",
    local_operation: "update",
    incoming_operation: "update",
    display_name: "field-notes.pdf",
    project_id: "project-333333333333",
    related_task_id: null,
    incoming_attachment: {
      file_name: "field-notes-v2.pdf",
      media_type: "application/pdf",
      byte_size: 2048,
      sha256: "sha-incoming"
    },
    field_diffs: [
      {
        field: "file_name",
        label: "Name",
        local_value: "field-notes.pdf",
        incoming_value: "field-notes-v2.pdf"
      },
      {
        field: "sha256",
        label: "Checksum",
        local_value: "sha-local",
        incoming_value: "sha-incoming"
      }
    ]
  },
  {
    entity_type: "projects",
    entity_id: "project-333333333333",
    reason: "edit_vs_edit",
    local_version: 7,
    incoming_version: 8,
    local_change_id: "local-project-333-v7",
    incoming_change_id: "incoming-project-333-v8",
    local_operation: "update",
    incoming_operation: "update",
    display_name: "Northern region rollout",
    project_id: "project-333333333333",
    related_task_id: null,
    field_diffs: []
  }
];

describe("import conflict helpers", () => {
  it("groups conflicts by reason in severity order", () => {
    expect(buildImportConflictGroups(conflicts)).toEqual([
      {
        reason: "edit_vs_edit",
        count: 2,
        totalCount: 2,
        resolvedCount: 0,
        unresolvedCount: 2,
        hybridAttachmentCount: 1,
        conflicts: [
          conflicts[1],
          conflicts[2]
        ]
      },
      {
        reason: "delete_vs_edit",
        count: 1,
        totalCount: 1,
        resolvedCount: 0,
        unresolvedCount: 1,
        hybridAttachmentCount: 0,
        conflicts: [conflicts[0]]
      }
    ]);
  });

  it("can hide already-selected conflicts and fully resolved groups", () => {
    expect(
      buildImportConflictGroups(
        conflicts,
        {
          "projects:project-333333333333:edit_vs_edit": "keep_local",
          "tasks:task-222222222222:delete_vs_edit": "use_incoming"
        },
        "unresolved"
      )
    ).toEqual([
      {
        reason: "edit_vs_edit",
        count: 1,
        totalCount: 2,
        resolvedCount: 1,
        unresolvedCount: 1,
        hybridAttachmentCount: 1,
        conflicts: [conflicts[1]]
      }
    ]);
  });

  it("can isolate already-selected conflicts for payload review", () => {
    expect(
      buildImportConflictGroups(
        conflicts,
        {
          "attachments:attachment-111111111111:edit_vs_edit": "keep_local_file",
          "tasks:task-222222222222:delete_vs_edit": "use_incoming"
        },
        "selected"
      )
    ).toEqual([
      {
        reason: "edit_vs_edit",
        count: 1,
        totalCount: 2,
        resolvedCount: 1,
        unresolvedCount: 1,
        hybridAttachmentCount: 1,
        conflicts: [conflicts[1]]
      },
      {
        reason: "delete_vs_edit",
        count: 1,
        totalCount: 1,
        resolvedCount: 1,
        unresolvedCount: 0,
        hybridAttachmentCount: 0,
        conflicts: [conflicts[0]]
      }
    ]);
  });

  it("shortens ids for human-facing summaries", () => {
    expect(shortId("attachment-111111111111")).toBe("attachment-1");
  });

  it("builds short entity summaries for group previews", () => {
    expect(summarizeConflictIds(conflicts)).toEqual([
      "tasks:task-2222222",
      "attachments:attachment-1",
      "projects:project-3333"
    ]);
  });
});
