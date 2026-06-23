import { attachmentConflictSupportsHybridResolution } from "./attachments";
import {
  conflictResolutionKey,
  type ImportResolutionSelections,
} from "./import-resolutions";
import type { ConflictSummary } from "./types";

export interface ImportConflictGroup {
  reason: string;
  count: number;
  totalCount: number;
  resolvedCount: number;
  unresolvedCount: number;
  hybridAttachmentCount: number;
  conflicts: ConflictSummary[];
}

export type ImportConflictVisibilityMode = "all" | "unresolved" | "selected";

const REASON_ORDER = ["edit_vs_edit", "delete_vs_edit", "no_common_ancestor"] as const;

export function buildImportConflictGroups(
  conflicts: ConflictSummary[],
  selections: ImportResolutionSelections = {},
  visibilityMode: ImportConflictVisibilityMode = "all"
): ImportConflictGroup[] {
  const grouped = new Map<string, ConflictSummary[]>();

  for (const conflict of conflicts) {
    const bucket = grouped.get(conflict.reason) ?? [];
    bucket.push(conflict);
    grouped.set(conflict.reason, bucket);
  }

  return [...grouped.entries()]
    .map(([reason, groupConflicts]) => {
      const resolvedConflicts = groupConflicts.filter((conflict) =>
        Boolean(selections[conflictResolutionKey(conflict)])
      );
      const visibleConflicts = groupConflicts.filter((conflict) => {
        const isSelected = Boolean(selections[conflictResolutionKey(conflict)]);
        if (visibilityMode === "unresolved") {
          return !isSelected;
        }
        if (visibilityMode === "selected") {
          return isSelected;
        }
        return true;
      });

      return {
        reason,
        count: visibleConflicts.length,
        totalCount: groupConflicts.length,
        resolvedCount: resolvedConflicts.length,
        unresolvedCount: groupConflicts.length - resolvedConflicts.length,
        hybridAttachmentCount: visibleConflicts.filter(
          attachmentConflictSupportsHybridResolution
        ).length,
        conflicts: [...visibleConflicts].sort(compareConflicts),
      };
    })
    .filter((group) => group.count > 0)
    .sort(compareGroups);
}

export function summarizeConflictIds(conflicts: ConflictSummary[], limit = 3): string[] {
  return conflicts
    .slice(0, limit)
    .map((conflict) => `${conflict.entity_type}:${shortId(conflict.entity_id)}`);
}

export function shortId(value: string): string {
  return value.length > 12 ? value.slice(0, 12) : value;
}

function compareGroups(left: ImportConflictGroup, right: ImportConflictGroup): number {
  const reasonDelta = reasonRank(left.reason) - reasonRank(right.reason);
  if (reasonDelta !== 0) {
    return reasonDelta;
  }

  return right.count - left.count;
}

function compareConflicts(left: ConflictSummary, right: ConflictSummary): number {
  const entityDelta = left.entity_type.localeCompare(right.entity_type);
  if (entityDelta !== 0) {
    return entityDelta;
  }

  return left.entity_id.localeCompare(right.entity_id);
}

function reasonRank(reason: string): number {
  const index = REASON_ORDER.indexOf(reason as (typeof REASON_ORDER)[number]);
  return index === -1 ? REASON_ORDER.length : index;
}
