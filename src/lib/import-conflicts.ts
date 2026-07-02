import {
  attachmentConflictSupportsHybridResolution,
  conflictHasIncomingAttachment,
  conflictHasLocalAttachment,
} from "./attachments";
import {
  conflictResolutionKey,
  type ImportResolutionSelections,
} from "./import-resolutions";
import type {
  ConflictSummary,
  ImportConflictResolutionStrategy,
} from "./types";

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
export type ImportConflictAttachmentCapabilityFilter =
  | "all"
  | "attachments_only"
  | "local_attachment_actions"
  | "incoming_attachment_actions"
  | "compare_available"
  | "hybrid_file_actions";

export interface ImportConflictFocusFilters {
  entityType: string;
  attachmentCapability: ImportConflictAttachmentCapabilityFilter;
}

export interface ImportConflictFilterOption<Value extends string = string> {
  value: Value;
  count: number;
}

export type ImportConflictFallbackFocusAction =
  | {
      kind: "primary";
      conflictKey: string;
    }
  | {
      kind: "selected";
      conflictKey: string;
      strategy: ImportConflictResolutionStrategy;
    }
  | {
      kind: "clear";
      conflictKey: string;
    };

const REASON_ORDER = [
  "edit_vs_edit",
  "delete_vs_edit",
  "no_common_ancestor",
] as const;
const ATTACHMENT_CAPABILITY_OPTIONS: readonly ImportConflictAttachmentCapabilityFilter[] =
  [
    "all",
    "attachments_only",
    "local_attachment_actions",
    "incoming_attachment_actions",
    "compare_available",
    "hybrid_file_actions",
  ];
const DEFAULT_FOCUS_FILTERS: ImportConflictFocusFilters = {
  entityType: "all",
  attachmentCapability: "all",
};

export function buildImportConflictGroups(
  conflicts: ConflictSummary[],
  selections: ImportResolutionSelections = {},
  visibilityMode: ImportConflictVisibilityMode = "all",
  focusFilters: ImportConflictFocusFilters = DEFAULT_FOCUS_FILTERS,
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
        isSelectedImportConflict(conflict, selections),
      );
      const visibleConflicts = groupConflicts.filter((conflict) => {
        return (
          matchesImportConflictVisibility(
            conflict,
            selections,
            visibilityMode,
          ) && matchesImportConflictFocusFilters(conflict, focusFilters)
        );
      });

      return {
        reason,
        count: visibleConflicts.length,
        totalCount: groupConflicts.length,
        resolvedCount: resolvedConflicts.length,
        unresolvedCount: groupConflicts.length - resolvedConflicts.length,
        hybridAttachmentCount: visibleConflicts.filter(
          attachmentConflictSupportsHybridResolution,
        ).length,
        conflicts: [...visibleConflicts].sort(compareConflicts),
      };
    })
    .filter((group) => group.count > 0)
    .sort(compareGroups);
}

export function countVisibleImportConflicts(
  conflicts: ConflictSummary[],
  selections: ImportResolutionSelections = {},
  visibilityMode: ImportConflictVisibilityMode = "all",
): number {
  return conflicts.filter((conflict) =>
    matchesImportConflictVisibility(conflict, selections, visibilityMode),
  ).length;
}

export function buildImportConflictEntityTypeOptions(
  conflicts: ConflictSummary[],
  selections: ImportResolutionSelections = {},
  visibilityMode: ImportConflictVisibilityMode = "all",
  focusFilters: ImportConflictFocusFilters = DEFAULT_FOCUS_FILTERS,
): ImportConflictFilterOption[] {
  const visibleConflicts = conflicts.filter(
    (conflict) =>
      matchesImportConflictVisibility(conflict, selections, visibilityMode) &&
      matchesAttachmentCapabilityFilter(
        conflict,
        focusFilters.attachmentCapability,
      ),
  );
  const entityTypeCounts = new Map<string, number>();

  for (const conflict of visibleConflicts) {
    entityTypeCounts.set(
      conflict.entity_type,
      (entityTypeCounts.get(conflict.entity_type) ?? 0) + 1,
    );
  }

  return [
    { value: "all", count: visibleConflicts.length },
    ...[...entityTypeCounts.entries()]
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([value, count]) => ({ value, count })),
  ];
}

export function buildImportConflictAttachmentCapabilityOptions(
  conflicts: ConflictSummary[],
  selections: ImportResolutionSelections = {},
  visibilityMode: ImportConflictVisibilityMode = "all",
  focusFilters: ImportConflictFocusFilters = DEFAULT_FOCUS_FILTERS,
): ImportConflictFilterOption<ImportConflictAttachmentCapabilityFilter>[] {
  const visibleConflicts = conflicts.filter(
    (conflict) =>
      matchesImportConflictVisibility(conflict, selections, visibilityMode) &&
      matchesEntityTypeFilter(conflict, focusFilters.entityType),
  );

  return ATTACHMENT_CAPABILITY_OPTIONS.map((value) => ({
    value,
    count:
      value === "all"
        ? visibleConflicts.length
        : visibleConflicts.filter((conflict) =>
            matchesAttachmentCapabilityFilter(conflict, value),
          ).length,
  }));
}

export function filterImportConflictsByFocus(
  conflicts: ConflictSummary[],
  focusFilters: ImportConflictFocusFilters = DEFAULT_FOCUS_FILTERS,
): ConflictSummary[] {
  return conflicts.filter((conflict) =>
    matchesImportConflictFocusFilters(conflict, focusFilters),
  );
}

export function listVisibleImportConflictKeys(
  groups: ImportConflictGroup[],
): string[] {
  return groups.flatMap((group) =>
    group.conflicts.map((conflict) => conflictResolutionKey(conflict)),
  );
}

export function buildImportConflictFallbackFocusKeys(
  groups: ImportConflictGroup[],
  activeConflictKey: string | null,
): string[] {
  const keys = listVisibleImportConflictKeys(groups);

  if (!activeConflictKey) {
    return keys;
  }

  const index = keys.indexOf(activeConflictKey);
  if (index === -1) {
    return keys;
  }

  return [...keys.slice(index + 1), ...keys.slice(0, index)];
}

export function buildImportConflictFallbackFocusActions(
  groups: ImportConflictGroup[],
  activeConflictKey: string | null,
  selections: ImportResolutionSelections = {},
): ImportConflictFallbackFocusAction[] {
  return buildImportConflictFallbackFocusKeys(
    groups,
    activeConflictKey,
  ).flatMap<ImportConflictFallbackFocusAction>((conflictKey) => {
    const selectedStrategy = selections[conflictKey];
    if (!selectedStrategy) {
      return [{ kind: "primary", conflictKey }];
    }

    return [
      {
        kind: "selected",
        conflictKey,
        strategy: selectedStrategy,
      },
      {
        kind: "clear",
        conflictKey,
      },
    ];
  });
}

export function summarizeConflictIds(
  conflicts: ConflictSummary[],
  limit = 3,
): string[] {
  return conflicts
    .slice(0, limit)
    .map(
      (conflict) => `${conflict.entity_type}:${shortId(conflict.entity_id)}`,
    );
}

export function shortId(value: string): string {
  return value.length > 12 ? value.slice(0, 12) : value;
}

function compareGroups(
  left: ImportConflictGroup,
  right: ImportConflictGroup,
): number {
  const reasonDelta = reasonRank(left.reason) - reasonRank(right.reason);
  if (reasonDelta !== 0) {
    return reasonDelta;
  }

  return right.count - left.count;
}

function compareConflicts(
  left: ConflictSummary,
  right: ConflictSummary,
): number {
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

function isSelectedImportConflict(
  conflict: ConflictSummary,
  selections: ImportResolutionSelections,
): boolean {
  return Boolean(selections[conflictResolutionKey(conflict)]);
}

function matchesImportConflictVisibility(
  conflict: ConflictSummary,
  selections: ImportResolutionSelections,
  visibilityMode: ImportConflictVisibilityMode,
): boolean {
  const isSelected = isSelectedImportConflict(conflict, selections);

  if (visibilityMode === "unresolved") {
    return !isSelected;
  }

  if (visibilityMode === "selected") {
    return isSelected;
  }

  return true;
}

function matchesImportConflictFocusFilters(
  conflict: ConflictSummary,
  focusFilters: ImportConflictFocusFilters,
): boolean {
  return (
    matchesEntityTypeFilter(conflict, focusFilters.entityType) &&
    matchesAttachmentCapabilityFilter(
      conflict,
      focusFilters.attachmentCapability,
    )
  );
}

function matchesEntityTypeFilter(
  conflict: ConflictSummary,
  entityType: string,
): boolean {
  return entityType === "all" || conflict.entity_type === entityType;
}

function matchesAttachmentCapabilityFilter(
  conflict: ConflictSummary,
  capability: ImportConflictAttachmentCapabilityFilter,
): boolean {
  switch (capability) {
    case "attachments_only":
      return conflict.entity_type === "attachments";
    case "local_attachment_actions":
      return conflictHasLocalAttachment(conflict);
    case "incoming_attachment_actions":
      return conflictHasIncomingAttachment(conflict);
    case "compare_available":
      return (
        conflictHasLocalAttachment(conflict) &&
        conflictHasIncomingAttachment(conflict)
      );
    case "hybrid_file_actions":
      return attachmentConflictSupportsHybridResolution(conflict);
    case "all":
    default:
      return true;
  }
}
