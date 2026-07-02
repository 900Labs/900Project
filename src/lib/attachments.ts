import type {
  AttachmentPreview,
  AttachmentSummary,
  ConflictSummary,
  TaskSummary,
} from "./types";

export type AttachmentScopeStatus = "task" | "project" | "deleted_task";
export type AttachmentConflictInsight =
  | "same_content"
  | "rename_only"
  | "scope_only"
  | "metadata_changed"
  | "content_changed";
export type AttachmentPreviewMessageKey =
  | "attachments.previewTooLarge"
  | "attachments.previewUnsupported"
  | "attachments.previewBinaryText"
  | "attachments.previewArchive"
  | "attachments.previewOfficeDocument"
  | "attachments.previewMediaFile";

const ATTACHMENT_CONTENT_FIELDS = new Set(["sha256", "byte_size", "media_type"]);
const ATTACHMENT_METADATA_FIELDS = new Set(["file_name", "task_id"]);

export function attachmentScopeStatus(
  attachment: AttachmentSummary,
): AttachmentScopeStatus {
  if (!attachment.task_id) {
    return "project";
  }

  if (attachment.task_title) {
    return "task";
  }

  return "deleted_task";
}

export function attachmentNeedsTaskReassignment(
  attachment: AttachmentSummary,
): boolean {
  return attachmentScopeStatus(attachment) === "deleted_task";
}

export function attachmentHasInlinePreview(
  preview: AttachmentPreview,
): boolean {
  return (
    preview.kind === "image" ||
    preview.kind === "pdf" ||
    preview.kind === "text"
  );
}

export function attachmentPreviewMessageKey(
  preview: AttachmentPreview,
): AttachmentPreviewMessageKey | null {
  switch (preview.reason) {
    case "too_large":
      return "attachments.previewTooLarge";
    case "binary_text":
      return "attachments.previewBinaryText";
    case "archive_file":
      return "attachments.previewArchive";
    case "office_document":
      return "attachments.previewOfficeDocument";
    case "media_file":
      return "attachments.previewMediaFile";
    case "unsupported_type":
      return "attachments.previewUnsupported";
    default:
      return preview.kind === "unsupported"
        ? "attachments.previewUnsupported"
        : null;
  }
}

export function conflictHasLocalAttachment(conflict: ConflictSummary): boolean {
  return (
    conflict.entity_type === "attachments" &&
    conflict.local_operation !== "delete"
  );
}

export function conflictHasIncomingAttachment(
  conflict: ConflictSummary,
): boolean {
  return (
    conflict.entity_type === "attachments" &&
    conflict.incoming_operation !== "delete" &&
    Boolean(conflict.incoming_attachment)
  );
}

export function summarizeAttachmentConflict(
  conflict: ConflictSummary,
): AttachmentConflictInsight | null {
  if (
    !conflictHasLocalAttachment(conflict) ||
    !conflictHasIncomingAttachment(conflict)
  ) {
    return null;
  }

  const changedFields = conflict.field_diffs.map((diff) => diff.field);

  if (changedFields.includes("sha256")) {
    return "content_changed";
  }

  if (changedFields.length === 0) {
    return "same_content";
  }

  if (changedFields.every((field) => field === "file_name")) {
    return "rename_only";
  }

  if (changedFields.every((field) => field === "task_id")) {
    return "scope_only";
  }

  return "metadata_changed";
}

export function attachmentConflictSupportsHybridResolution(
  conflict: ConflictSummary,
): boolean {
  if (
    !conflictHasLocalAttachment(conflict) ||
    !conflictHasIncomingAttachment(conflict) ||
    conflict.reason !== "edit_vs_edit"
  ) {
    return false;
  }

  const changedFields = new Set(conflict.field_diffs.map((diff) => diff.field));
  const hasContentDiff = [...changedFields].some((field) =>
    ATTACHMENT_CONTENT_FIELDS.has(field),
  );
  const hasMetadataDiff = [...changedFields].some((field) =>
    ATTACHMENT_METADATA_FIELDS.has(field),
  );

  return hasContentDiff && hasMetadataDiff;
}

export function retainAttachmentScopeSelections(
  attachments: AttachmentSummary[],
  tasks: TaskSummary[],
  selections: Record<string, string>,
): Record<string, string> {
  const liveTaskIds = new Set(tasks.map((task) => task.id));
  const nextSelections: Record<string, string> = {};

  for (const attachment of attachments) {
    if (!attachmentNeedsTaskReassignment(attachment)) {
      continue;
    }

    const selectedTaskId = selections[attachment.id] ?? "";
    nextSelections[attachment.id] =
      selectedTaskId === "" || liveTaskIds.has(selectedTaskId)
        ? selectedTaskId
        : "";
  }

  return nextSelections;
}

export function attachmentScopeSelectionsEqual(
  current: Record<string, string>,
  next: Record<string, string>,
): boolean {
  const currentKeys = Object.keys(current);
  const nextKeys = Object.keys(next);

  if (currentKeys.length !== nextKeys.length) {
    return false;
  }

  return currentKeys.every((key) => current[key] === next[key]);
}
