import { attachmentConflictSupportsHybridResolution } from "./attachments";
import type {
  ConflictSummary,
  ImportConflictResolution,
  ImportConflictResolutionStrategy,
  ImportProjectBundleResult,
  ImportReviewHandoffArtifact
} from "./types";

export type ImportResolutionSelections = Record<string, ImportConflictResolutionStrategy>;
export interface SelectedResolutionStrategySummary {
  strategy: ImportConflictResolutionStrategy;
  count: number;
}

export interface ImportReviewHandoffParams {
  result: Pick<
    ImportProjectBundleResult,
    | "project_id"
    | "project_name"
    | "applied_entity_count"
    | "skipped_entity_count"
    | "imported_change_log_count"
    | "resolved_entity_count"
    | "conflicts"
  >;
  selections: ImportResolutionSelections;
}

const STRATEGY_SUMMARY_ORDER: ImportConflictResolutionStrategy[] = [
  "keep_local",
  "keep_local_file",
  "use_incoming_file",
  "use_incoming"
];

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

export function summarizeSelectedResolutionStrategies(
  conflicts: ConflictSummary[],
  selections: ImportResolutionSelections
): SelectedResolutionStrategySummary[] {
  const counts = new Map<ImportConflictResolutionStrategy, number>();

  for (const resolution of buildImportConflictResolutions(conflicts, selections)) {
    counts.set(resolution.strategy, (counts.get(resolution.strategy) ?? 0) + 1);
  }

  return STRATEGY_SUMMARY_ORDER.flatMap((strategy) => {
    const count = counts.get(strategy) ?? 0;
    return count > 0 ? [{ strategy, count }] : [];
  });
}

export function buildImportReviewHandoffArtifact(
  params: ImportReviewHandoffParams
): ImportReviewHandoffArtifact {
  const resolutions = params.result.conflicts.flatMap((conflict) => {
    const strategy = params.selections[conflictResolutionKey(conflict)];
    if (!strategy) {
      return [];
    }

    return [
      {
        entity_type: conflict.entity_type,
        entity_id: conflict.entity_id,
        display_name: conflict.display_name,
        reason: conflict.reason,
        local_version: conflict.local_version,
        incoming_version: conflict.incoming_version,
        local_change_id: conflict.local_change_id,
        incoming_change_id: conflict.incoming_change_id,
        strategy
      }
    ];
  });
  const selectedStrategySummary = summarizeSelectedResolutionStrategies(
    params.result.conflicts,
    params.selections
  );

  return {
    project_id: params.result.project_id,
    project_name: params.result.project_name,
    summary: {
      applied_entity_count: params.result.applied_entity_count,
      skipped_entity_count: params.result.skipped_entity_count,
      imported_change_log_count: params.result.imported_change_log_count,
      resolved_entity_count: params.result.resolved_entity_count,
      total_conflict_count: params.result.conflicts.length,
      selected_resolution_count: resolutions.length,
      unresolved_conflict_count: params.result.conflicts.length - resolutions.length,
      strategy_summary: selectedStrategySummary
    },
    resolutions
  };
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
