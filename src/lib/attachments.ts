import type {
  AttachmentPreview,
  AttachmentSummary,
  ConflictSummary,
  TaskSummary,
} from "./types";

export type AttachmentScopeStatus = "task" | "project" | "deleted_task";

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
