import { attachmentConflictSupportsHybridResolution } from "./attachments";
import type { ConflictSummary } from "./types";

export interface ImportConflictGroup {
  reason: string;
  count: number;
  hybridAttachmentCount: number;
  conflicts: ConflictSummary[];
}

const REASON_ORDER = ["edit_vs_edit", "delete_vs_edit", "no_common_ancestor"] as const;

export function buildImportConflictGroups(conflicts: ConflictSummary[]): ImportConflictGroup[] {
  const grouped = new Map<string, ConflictSummary[]>();

  for (const conflict of conflicts) {
    const bucket = grouped.get(conflict.reason) ?? [];
    bucket.push(conflict);
    grouped.set(conflict.reason, bucket);
  }

  return [...grouped.entries()]
    .map(([reason, groupConflicts]) => ({
      reason,
      count: groupConflicts.length,
      hybridAttachmentCount: groupConflicts.filter(
        attachmentConflictSupportsHybridResolution
      ).length,
      conflicts: [...groupConflicts].sort(compareConflicts)
    }))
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
