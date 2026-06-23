import { attachmentConflictSupportsHybridResolution } from "./attachments";
import type {
  ConflictSummary,
  ImportConflictResolution,
  ImportConflictResolutionStrategy
} from "./types";

export type ImportResolutionSelections = Record<string, ImportConflictResolutionStrategy>;

export function conflictResolutionKey(
  conflict: Pick<ConflictSummary, "entity_type" | "entity_id" | "reason">
): string {
  return `${conflict.entity_type}:${conflict.entity_id}:${conflict.reason}`;
}

export function buildImportConflictResolutions(
  conflicts: ConflictSummary[],
  selections: ImportResolutionSelections
): ImportConflictResolution[] {
  return conflicts.flatMap((conflict) => {
    const strategy = selections[conflictResolutionKey(conflict)];
    if (!strategy) {
      return [];
    }

    return [
      {
        entity_type: conflict.entity_type,
        entity_id: conflict.entity_id,
        reason: conflict.reason,
        local_version: conflict.local_version,
        incoming_version: conflict.incoming_version,
        local_change_id: conflict.local_change_id,
        incoming_change_id: conflict.incoming_change_id,
        strategy
      }
    ];
  });
}

export function countResolvedConflicts(
  conflicts: ConflictSummary[],
  selections: ImportResolutionSelections
): number {
  return conflicts.filter((conflict) => Boolean(selections[conflictResolutionKey(conflict)])).length;
}

export function canApplyResolutionToConflict(
  conflict: ConflictSummary,
  strategy: ImportConflictResolutionStrategy
): boolean {
  if (strategy === "keep_local" || strategy === "use_incoming") {
    return true;
  }

  return attachmentConflictSupportsHybridResolution(conflict);
}

export function applyResolutionToReason(
  conflicts: ConflictSummary[],
  selections: ImportResolutionSelections,
  reason: string,
  strategy: ImportConflictResolutionStrategy
): ImportResolutionSelections {
  const nextSelections = { ...selections };
  for (const conflict of conflicts) {
    if (
      conflict.reason === reason &&
      canApplyResolutionToConflict(conflict, strategy)
    ) {
      nextSelections[conflictResolutionKey(conflict)] = strategy;
    }
  }
  return nextSelections;
}

export function clearResolutionForConflict(
  conflict: ConflictSummary,
  selections: ImportResolutionSelections
): ImportResolutionSelections {
  const nextSelections = { ...selections };
  delete nextSelections[conflictResolutionKey(conflict)];
  return nextSelections;
}

export function clearResolutionForReason(
  conflicts: ConflictSummary[],
  selections: ImportResolutionSelections,
  reason: string
): ImportResolutionSelections {
  const nextSelections = { ...selections };
  for (const conflict of conflicts) {
    if (conflict.reason === reason) {
      delete nextSelections[conflictResolutionKey(conflict)];
    }
  }
  return nextSelections;
}

export function retainMatchingResolutionSelections(
  conflicts: ConflictSummary[],
  selections: ImportResolutionSelections
): ImportResolutionSelections {
  const nextSelections: ImportResolutionSelections = {};
  const validKeys = new Set(conflicts.map((conflict) => conflictResolutionKey(conflict)));
  for (const [key, value] of Object.entries(selections)) {
    if (validKeys.has(key)) {
      nextSelections[key] = value;
    }
  }
  return nextSelections;
}
