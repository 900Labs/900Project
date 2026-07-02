import { describe, expect, it } from "vitest";

import {
  applyResolutionToReason,
  buildImportReviewHandoffArtifact,
  buildImportConflictResolutions,
  canApplyResolutionToConflict,
  clearResolutionForConflict,
  clearResolutionForReason,
  conflictResolutionKey,
  countResolvedConflicts,
  retainMatchingResolutionSelections,
  summarizeSelectedResolutionStrategies,
  type ImportResolutionSelections
} from "./import-resolutions";
import type { ConflictSummary, ImportConflictResolutionStrategy } from "./types";

const conflicts: ConflictSummary[] = [
  {
    entity_type: "tasks",
    entity_id: "task-1",
    reason: "edit_vs_edit",
    local_version: 2,
    incoming_version: 3,
    local_change_id: "local-task-1-v2",
    incoming_change_id: "incoming-task-1-v3",
    local_operation: "update",
    incoming_operation: "update",
    display_name: "Prepare release notes",
    project_id: "project-1",
    related_task_id: "task-1",
    field_diffs: []
  },
  {
    entity_type: "attachments",
    entity_id: "attachment-1",
    reason: "edit_vs_edit",
    local_version: 4,
    incoming_version: 5,
    local_change_id: "local-attachment-1-v4",
    incoming_change_id: "incoming-attachment-1-v5",
    local_operation: "update",
    incoming_operation: "update",
    display_name: "release-plan.pdf",
    project_id: "project-1",
    related_task_id: null,
    incoming_attachment: {
      file_name: "release-plan-v2.pdf",
      media_type: "application/pdf",
      byte_size: 2048,
      sha256: "sha-incoming"
    },
    field_diffs: [
      {
        field: "file_name",
        label: "Name",
        local_value: "release-plan.pdf",
        incoming_value: "release-plan-v2.pdf"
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
    entity_type: "tasks",
    entity_id: "task-2",
    reason: "delete_vs_edit",
    local_version: 1,
    incoming_version: 2,
    local_change_id: "local-task-2-v1",
    incoming_change_id: "incoming-task-2-v2",
    local_operation: "update",
    incoming_operation: "delete",
    display_name: "Launch checklist",
    project_id: "project-1",
    related_task_id: "task-2",
    field_diffs: []
  }
];

describe("import resolution helpers", () => {
  it("builds stable selection keys", () => {
    expect(conflictResolutionKey(conflicts[0])).toBe("tasks:task-1:edit_vs_edit");
  });

  it("counts only conflicts that have an explicit selection", () => {
    const selections: ImportResolutionSelections = {
      [conflictResolutionKey(conflicts[0])]: "keep_local" satisfies ImportConflictResolutionStrategy,
      [conflictResolutionKey(conflicts[2])]:
        "use_incoming" satisfies ImportConflictResolutionStrategy
    };

    expect(countResolvedConflicts(conflicts, selections)).toBe(2);
  });

  it("builds backend-ready resolution payloads in conflict order", () => {
    const selections: ImportResolutionSelections = {
      [conflictResolutionKey(conflicts[1])]:
        "keep_local_file" satisfies ImportConflictResolutionStrategy,
      [conflictResolutionKey(conflicts[2])]:
        "use_incoming" satisfies ImportConflictResolutionStrategy
    };

    expect(buildImportConflictResolutions(conflicts, selections)).toEqual([
      {
        entity_type: "attachments",
        entity_id: "attachment-1",
        reason: "edit_vs_edit",
        local_version: 4,
        incoming_version: 5,
        local_change_id: "local-attachment-1-v4",
        incoming_change_id: "incoming-attachment-1-v5",
        strategy: "keep_local_file"
      },
      {
        entity_type: "tasks",
        entity_id: "task-2",
        reason: "delete_vs_edit",
        local_version: 1,
        incoming_version: 2,
        local_change_id: "local-task-2-v1",
        incoming_change_id: "incoming-task-2-v2",
        strategy: "use_incoming"
      }
    ]);
  });

  it("applies one selection across a grouped conflict reason", () => {
    expect(
      applyResolutionToReason(conflicts, {}, "edit_vs_edit", "use_incoming")
    ).toEqual({
      "tasks:task-1:edit_vs_edit": "use_incoming",
      "attachments:attachment-1:edit_vs_edit": "use_incoming"
    });
  });

  it("applies hybrid grouped selections only to eligible attachment conflicts", () => {
    expect(
      applyResolutionToReason(conflicts, {}, "edit_vs_edit", "keep_local_file")
    ).toEqual({
      "attachments:attachment-1:edit_vs_edit": "keep_local_file"
    });
  });

  it("can clear one explicit selection without touching the rest", () => {
    expect(
      clearResolutionForConflict(conflicts[1], {
        [conflictResolutionKey(conflicts[0])]: "keep_local",
        [conflictResolutionKey(conflicts[1])]: "use_incoming_file",
        [conflictResolutionKey(conflicts[2])]: "use_incoming"
      })
    ).toEqual({
      "tasks:task-1:edit_vs_edit": "keep_local",
      "tasks:task-2:delete_vs_edit": "use_incoming"
    });
  });

  it("can clear every selection in one conflict reason", () => {
    expect(
      clearResolutionForReason(
        conflicts,
        {
          [conflictResolutionKey(conflicts[0])]: "keep_local",
          [conflictResolutionKey(conflicts[1])]: "use_incoming_file",
          [conflictResolutionKey(conflicts[2])]: "use_incoming"
        },
        "edit_vs_edit"
      )
    ).toEqual({
      "tasks:task-2:delete_vs_edit": "use_incoming"
    });
  });

  it("summarizes selected strategies in stable audit order", () => {
    expect(
      summarizeSelectedResolutionStrategies(conflicts, {
        [conflictResolutionKey(conflicts[0])]: "use_incoming",
        [conflictResolutionKey(conflicts[1])]: "keep_local_file",
        [conflictResolutionKey(conflicts[2])]: "use_incoming"
      })
    ).toEqual([
      {
        strategy: "keep_local_file",
        count: 1
      },
      {
        strategy: "use_incoming",
        count: 2
      }
    ]);
  });

  it("builds a handoff artifact from the reviewed conflict set", () => {
    expect(
      buildImportReviewHandoffArtifact({
        result: {
          project_id: "project-1",
          project_name: "Release Ops",
          applied_entity_count: 4,
          skipped_entity_count: 1,
          imported_change_log_count: 7,
          resolved_entity_count: 2,
          conflicts
        },
        selections: {
          [conflictResolutionKey(conflicts[1])]: "keep_local_file",
          [conflictResolutionKey(conflicts[2])]: "use_incoming"
        }
      })
    ).toEqual({
      project_id: "project-1",
      project_name: "Release Ops",
      summary: {
        applied_entity_count: 4,
        skipped_entity_count: 1,
        imported_change_log_count: 7,
        resolved_entity_count: 2,
        total_conflict_count: 3,
        selected_resolution_count: 2,
        unresolved_conflict_count: 1,
        strategy_summary: [
          {
            strategy: "keep_local_file",
            count: 1
          },
          {
            strategy: "use_incoming",
            count: 1
          }
        ]
      },
      resolutions: [
        {
          entity_type: "attachments",
          entity_id: "attachment-1",
          display_name: "release-plan.pdf",
          reason: "edit_vs_edit",
          local_version: 4,
          incoming_version: 5,
          local_change_id: "local-attachment-1-v4",
          incoming_change_id: "incoming-attachment-1-v5",
          strategy: "keep_local_file"
        },
        {
          entity_type: "tasks",
          entity_id: "task-2",
          display_name: "Launch checklist",
          reason: "delete_vs_edit",
          local_version: 1,
          incoming_version: 2,
          local_change_id: "local-task-2-v1",
          incoming_change_id: "incoming-task-2-v2",
          strategy: "use_incoming"
        }
      ]
    });
  });

  it("keeps the handoff artifact exportable before every conflict is resolved", () => {
    expect(
      buildImportReviewHandoffArtifact({
        result: {
          project_id: "project-1",
          project_name: "Release Ops",
          applied_entity_count: 4,
          skipped_entity_count: 1,
          imported_change_log_count: 7,
          resolved_entity_count: 2,
          conflicts
        },
        selections: {}
      })
    ).toEqual({
      project_id: "project-1",
      project_name: "Release Ops",
      summary: {
        applied_entity_count: 4,
        skipped_entity_count: 1,
        imported_change_log_count: 7,
        resolved_entity_count: 2,
        total_conflict_count: 3,
        selected_resolution_count: 0,
        unresolved_conflict_count: 3,
        strategy_summary: []
      },
      resolutions: []
    });
  });

  it("reports which conflicts can accept a strategy", () => {
    expect(canApplyResolutionToConflict(conflicts[0], "keep_local")).toBe(true);
    expect(canApplyResolutionToConflict(conflicts[0], "use_incoming_file")).toBe(false);
    expect(canApplyResolutionToConflict(conflicts[1], "use_incoming_file")).toBe(true);
  });

  it("drops stale selections when a new import report arrives", () => {
    const nextSelections = retainMatchingResolutionSelections([conflicts[0]], {
      [conflictResolutionKey(conflicts[0])]: "keep_local",
      [conflictResolutionKey(conflicts[1])]: "use_incoming"
    });

    expect(nextSelections).toEqual({
      "tasks:task-1:edit_vs_edit": "keep_local"
    });
  });
});
