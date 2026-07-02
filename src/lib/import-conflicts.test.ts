import { describe, expect, it } from "vitest";

import {
  buildImportConflictFallbackFocusActions,
  buildImportConflictFallbackFocusKeys,
  buildImportConflictAttachmentCapabilityOptions,
  buildImportConflictEntityTypeOptions,
  buildImportConflictGroups,
  listVisibleImportConflictKeys,
  shortId,
  summarizeConflictIds,
} from "./import-conflicts";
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
    field_diffs: [],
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
      sha256: "sha-incoming",
    },
    field_diffs: [
      {
        field: "file_name",
        label: "Name",
        local_value: "field-notes.pdf",
        incoming_value: "field-notes-v2.pdf",
      },
      {
        field: "sha256",
        label: "Checksum",
        local_value: "sha-local",
        incoming_value: "sha-incoming",
      },
    ],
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
    field_diffs: [],
  },
];

const focusFilterConflicts: ConflictSummary[] = [
  ...conflicts,
  {
    entity_type: "attachments",
    entity_id: "attachment-444444444444",
    reason: "delete_vs_edit",
    local_version: null,
    incoming_version: 2,
    local_change_id: null,
    incoming_change_id: "incoming-attachment-444-v2",
    local_operation: "delete",
    incoming_operation: "update",
    display_name: "incoming-only.png",
    project_id: "project-333333333333",
    related_task_id: null,
    incoming_attachment: {
      file_name: "incoming-only.png",
      media_type: "image/png",
      byte_size: 1024,
      sha256: "sha-incoming-444",
    },
    field_diffs: [
      {
        field: "file_name",
        label: "Name",
        local_value: null,
        incoming_value: "incoming-only.png",
      },
    ],
  },
  {
    entity_type: "attachments",
    entity_id: "attachment-555555555555",
    reason: "delete_vs_edit",
    local_version: 6,
    incoming_version: 7,
    local_change_id: "local-attachment-555-v6",
    incoming_change_id: "incoming-attachment-555-v7",
    local_operation: "update",
    incoming_operation: "delete",
    display_name: "local-only.txt",
    project_id: "project-333333333333",
    related_task_id: null,
    field_diffs: [
      {
        field: "sha256",
        label: "Checksum",
        local_value: "sha-local-555",
        incoming_value: null,
      },
    ],
  },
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
        conflicts: [conflicts[1], conflicts[2]],
      },
      {
        reason: "delete_vs_edit",
        count: 1,
        totalCount: 1,
        resolvedCount: 0,
        unresolvedCount: 1,
        hybridAttachmentCount: 0,
        conflicts: [conflicts[0]],
      },
    ]);
  });

  it("can hide already-selected conflicts and fully resolved groups", () => {
    expect(
      buildImportConflictGroups(
        conflicts,
        {
          "projects:project-333333333333:edit_vs_edit": "keep_local",
          "tasks:task-222222222222:delete_vs_edit": "use_incoming",
        },
        "unresolved",
      ),
    ).toEqual([
      {
        reason: "edit_vs_edit",
        count: 1,
        totalCount: 2,
        resolvedCount: 1,
        unresolvedCount: 1,
        hybridAttachmentCount: 1,
        conflicts: [conflicts[1]],
      },
    ]);
  });

  it("can isolate already-selected conflicts for payload review", () => {
    expect(
      buildImportConflictGroups(
        conflicts,
        {
          "attachments:attachment-111111111111:edit_vs_edit": "keep_local_file",
          "tasks:task-222222222222:delete_vs_edit": "use_incoming",
        },
        "selected",
      ),
    ).toEqual([
      {
        reason: "edit_vs_edit",
        count: 1,
        totalCount: 2,
        resolvedCount: 1,
        unresolvedCount: 1,
        hybridAttachmentCount: 1,
        conflicts: [conflicts[1]],
      },
      {
        reason: "delete_vs_edit",
        count: 1,
        totalCount: 1,
        resolvedCount: 1,
        unresolvedCount: 0,
        hybridAttachmentCount: 0,
        conflicts: [conflicts[0]],
      },
    ]);
  });

  it("lists visible conflict keys in grouped queue order", () => {
    const groups = buildImportConflictGroups(conflicts);

    expect(listVisibleImportConflictKeys(groups)).toEqual([
      "attachments:attachment-111111111111:edit_vs_edit",
      "projects:project-333333333333:edit_vs_edit",
      "tasks:task-222222222222:delete_vs_edit",
    ]);
  });

  it("builds fallback focus keys after the active conflict", () => {
    const groups = buildImportConflictGroups(conflicts);

    expect(
      buildImportConflictFallbackFocusKeys(
        groups,
        "projects:project-333333333333:edit_vs_edit",
      ),
    ).toEqual([
      "tasks:task-222222222222:delete_vs_edit",
      "attachments:attachment-111111111111:edit_vs_edit",
    ]);
  });

  it("prefers the next conflict's current selected action and clear button", () => {
    const selections = {
      "attachments:attachment-111111111111:edit_vs_edit": "keep_local_file",
      "projects:project-333333333333:edit_vs_edit": "use_incoming",
      "tasks:task-222222222222:delete_vs_edit": "keep_local",
    } as const;
    const groups = buildImportConflictGroups(conflicts, selections, "selected");

    expect(
      buildImportConflictFallbackFocusActions(
        groups,
        "attachments:attachment-111111111111:edit_vs_edit",
        {
          "projects:project-333333333333:edit_vs_edit": "use_incoming",
          "tasks:task-222222222222:delete_vs_edit": "keep_local",
        },
      ),
    ).toEqual([
      {
        kind: "selected",
        conflictKey: "projects:project-333333333333:edit_vs_edit",
        strategy: "use_incoming",
      },
      {
        kind: "clear",
        conflictKey: "projects:project-333333333333:edit_vs_edit",
      },
      {
        kind: "selected",
        conflictKey: "tasks:task-222222222222:delete_vs_edit",
        strategy: "keep_local",
      },
      {
        kind: "clear",
        conflictKey: "tasks:task-222222222222:delete_vs_edit",
      },
    ]);
  });

  it("falls back to primary actions for unresolved conflicts", () => {
    const groups = buildImportConflictGroups(conflicts);

    expect(
      buildImportConflictFallbackFocusActions(
        groups,
        "attachments:attachment-111111111111:edit_vs_edit",
      ),
    ).toEqual([
      {
        kind: "primary",
        conflictKey: "projects:project-333333333333:edit_vs_edit",
      },
      {
        kind: "primary",
        conflictKey: "tasks:task-222222222222:delete_vs_edit",
      },
    ]);
  });

  it("returns the full visible queue when the active key is missing", () => {
    const groups = buildImportConflictGroups(conflicts);

    expect(
      buildImportConflictFallbackFocusKeys(groups, "missing:conflict:key"),
    ).toEqual([
      "attachments:attachment-111111111111:edit_vs_edit",
      "projects:project-333333333333:edit_vs_edit",
      "tasks:task-222222222222:delete_vs_edit",
    ]);
  });

  it("shortens ids for human-facing summaries", () => {
    expect(shortId("attachment-111111111111")).toBe("attachment-1");
  });

  it("builds short entity summaries for group previews", () => {
    expect(summarizeConflictIds(conflicts)).toEqual([
      "tasks:task-2222222",
      "attachments:attachment-1",
      "projects:project-3333",
    ]);
  });

  it("derives entity-type focus filter options from the visible queue", () => {
    expect(buildImportConflictEntityTypeOptions(focusFilterConflicts)).toEqual([
      { value: "all", count: 5 },
      { value: "attachments", count: 3 },
      { value: "projects", count: 1 },
      { value: "tasks", count: 1 },
    ]);
  });

  it("derives attachment-capability focus filter options from the visible queue", () => {
    expect(
      buildImportConflictAttachmentCapabilityOptions(focusFilterConflicts),
    ).toEqual([
      { value: "all", count: 5 },
      { value: "attachments_only", count: 3 },
      { value: "local_attachment_actions", count: 2 },
      { value: "incoming_attachment_actions", count: 2 },
      { value: "compare_available", count: 1 },
      { value: "hybrid_file_actions", count: 1 },
    ]);
  });

  it("keeps focus-filter option counts aligned with the selected-only queue", () => {
    const selections = {
      "attachments:attachment-555555555555:delete_vs_edit": "keep_local",
      "tasks:task-222222222222:delete_vs_edit": "use_incoming",
    } as const;

    expect(
      buildImportConflictEntityTypeOptions(
        focusFilterConflicts,
        selections,
        "selected",
      ),
    ).toEqual([
      { value: "all", count: 2 },
      { value: "attachments", count: 1 },
      { value: "tasks", count: 1 },
    ]);
    expect(
      buildImportConflictAttachmentCapabilityOptions(
        focusFilterConflicts,
        selections,
        "selected",
      ),
    ).toEqual([
      { value: "all", count: 2 },
      { value: "attachments_only", count: 1 },
      { value: "local_attachment_actions", count: 1 },
      { value: "incoming_attachment_actions", count: 0 },
      { value: "compare_available", count: 0 },
      { value: "hybrid_file_actions", count: 0 },
    ]);
  });

  it("facets option counts against the other active focus filter", () => {
    expect(
      buildImportConflictEntityTypeOptions(focusFilterConflicts, {}, "all", {
        entityType: "all",
        attachmentCapability: "local_attachment_actions",
      }),
    ).toEqual([
      { value: "all", count: 2 },
      { value: "attachments", count: 2 },
    ]);

    expect(
      buildImportConflictAttachmentCapabilityOptions(
        focusFilterConflicts,
        {},
        "all",
        {
          entityType: "projects",
          attachmentCapability: "all",
        },
      ),
    ).toEqual([
      { value: "all", count: 1 },
      { value: "attachments_only", count: 0 },
      { value: "local_attachment_actions", count: 0 },
      { value: "incoming_attachment_actions", count: 0 },
      { value: "compare_available", count: 0 },
      { value: "hybrid_file_actions", count: 0 },
    ]);
  });

  it("applies entity-type and attachment-capability focus filters inside reason groups", () => {
    expect(
      buildImportConflictGroups(focusFilterConflicts, {}, "all", {
        entityType: "attachments",
        attachmentCapability: "compare_available",
      }),
    ).toEqual([
      {
        reason: "edit_vs_edit",
        count: 1,
        totalCount: 2,
        resolvedCount: 0,
        unresolvedCount: 2,
        hybridAttachmentCount: 1,
        conflicts: [focusFilterConflicts[1]],
      },
    ]);
  });
});
