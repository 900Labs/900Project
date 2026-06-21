import { describe, expect, it } from "vitest";

import { buildImportConflictGroups, shortId, summarizeConflictIds } from "./import-conflicts";
import type { ConflictSummary } from "./types";

const conflicts: ConflictSummary[] = [
  {
    entity_type: "tasks",
    entity_id: "task-222222222222",
    reason: "delete_vs_edit",
    local_version: 4,
    incoming_version: 5
  },
  {
    entity_type: "attachments",
    entity_id: "attachment-111111111111",
    reason: "edit_vs_edit",
    local_version: 2,
    incoming_version: 3
  },
  {
    entity_type: "projects",
    entity_id: "project-333333333333",
    reason: "edit_vs_edit",
    local_version: 7,
    incoming_version: 8
  }
];

describe("import conflict helpers", () => {
  it("groups conflicts by reason in severity order", () => {
    expect(buildImportConflictGroups(conflicts)).toEqual([
      {
        reason: "edit_vs_edit",
        count: 2,
        conflicts: [
          conflicts[1],
          conflicts[2]
        ]
      },
      {
        reason: "delete_vs_edit",
        count: 1,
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
