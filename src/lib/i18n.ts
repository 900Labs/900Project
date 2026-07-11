import {
  IMPORT_CONFLICT_ENTITY_LABELS,
  IMPORT_CONFLICT_FIELD_LABELS,
  IMPORT_CONFLICT_GUIDANCE,
  IMPORT_CONFLICT_OPERATION_LABELS,
  IMPORT_CONFLICT_REASON_LABELS,
} from "./i18n/conflicts";
import { CALENDAR_EVENT_LABELS, TASK_STATUS_LABELS } from "./i18n/labels";
import { MESSAGES } from "./i18n/messages";
import { TEMPLATE_COPY } from "./i18n/templates";
import type { MessageKey, SupportedLocale } from "./i18n/types";

export { LOCALE_OPTIONS, type SupportedLocale } from "./i18n/types";

const RTL_LOCALES = new Set<SupportedLocale>(["ar"]);

export function normalizeLocale(
  value: string | null | undefined,
): SupportedLocale {
  const normalized = value?.toLowerCase().split(/[-_]/)[0];
  if (
    normalized === "fr" ||
    normalized === "es" ||
    normalized === "ar" ||
    normalized === "sw" ||
    normalized === "hi"
  ) {
    return normalized;
  }

  return "en";
}

export function localeDirection(
  value: string | null | undefined,
): "ltr" | "rtl" {
  return RTL_LOCALES.has(normalizeLocale(value)) ? "rtl" : "ltr";
}

export function translate(
  locale: string | null | undefined,
  key: MessageKey,
): string {
  const normalizedLocale = normalizeLocale(locale);
  return MESSAGES[normalizedLocale][key] ?? MESSAGES.en[key] ?? key;
}

export function translateTaskStatus(
  locale: string | null | undefined,
  status: string,
): string {
  const normalizedLocale = normalizeLocale(locale);
  return (
    TASK_STATUS_LABELS[normalizedLocale][status] ??
    TASK_STATUS_LABELS.en[status] ??
    status.replaceAll("_", " ")
  );
}

export function translateCalendarEventLabel(
  locale: string | null | undefined,
  sourceType: string,
): string {
  const normalizedLocale = normalizeLocale(locale);
  return (
    CALENDAR_EVENT_LABELS[normalizedLocale][sourceType] ??
    CALENDAR_EVENT_LABELS.en[sourceType] ??
    CALENDAR_EVENT_LABELS[normalizedLocale].default
  );
}

export function translateImportConflictReason(
  locale: string | null | undefined,
  reason: string,
): string {
  const normalizedLocale = normalizeLocale(locale);
  return (
    IMPORT_CONFLICT_REASON_LABELS[normalizedLocale][reason] ??
    IMPORT_CONFLICT_REASON_LABELS.en[reason] ??
    IMPORT_CONFLICT_REASON_LABELS[normalizedLocale].default
  );
}

export function translateImportConflictGuidance(
  locale: string | null | undefined,
  reason: string,
): string {
  const normalizedLocale = normalizeLocale(locale);
  return (
    IMPORT_CONFLICT_GUIDANCE[normalizedLocale][reason] ??
    IMPORT_CONFLICT_GUIDANCE.en[reason] ??
    IMPORT_CONFLICT_GUIDANCE[normalizedLocale].default
  );
}

export function translateImportConflictEntityType(
  locale: string | null | undefined,
  entityType: string,
): string {
  const normalizedLocale = normalizeLocale(locale);
  return (
    IMPORT_CONFLICT_ENTITY_LABELS[normalizedLocale][entityType] ??
    IMPORT_CONFLICT_ENTITY_LABELS.en[entityType] ??
    entityType.replaceAll("_", " ")
  );
}

export function translateImportConflictOperation(
  locale: string | null | undefined,
  operation: string | null | undefined,
): string {
  const normalizedLocale = normalizeLocale(locale);
  const key = operation ?? "unknown";
  return (
    IMPORT_CONFLICT_OPERATION_LABELS[normalizedLocale][key] ??
    IMPORT_CONFLICT_OPERATION_LABELS.en[key] ??
    IMPORT_CONFLICT_OPERATION_LABELS[normalizedLocale].unknown
  );
}

export function translateImportConflictFieldLabel(
  locale: string | null | undefined,
  field: string,
  fallback: string,
): string {
  const normalizedLocale = normalizeLocale(locale);
  return (
    IMPORT_CONFLICT_FIELD_LABELS[normalizedLocale][field] ??
    IMPORT_CONFLICT_FIELD_LABELS.en[field] ??
    fallback
  );
}

export function localizeTemplateName(
  locale: string | null | undefined,
  templateId: string | null,
  fallback: string,
): string {
  if (!templateId) {
    return translate(locale, "template.custom");
  }

  return TEMPLATE_COPY[templateId]?.[normalizeLocale(locale)]?.name ?? fallback;
}

export function localizeTemplateDescription(
  locale: string | null | undefined,
  templateId: string,
  fallback: string | null,
): string | null {
  return (
    TEMPLATE_COPY[templateId]?.[normalizeLocale(locale)]?.description ??
    fallback
  );
}

export function localizeTemplateSector(
  locale: string | null | undefined,
  templateId: string,
  fallback: string | null,
): string | null {
  return (
    TEMPLATE_COPY[templateId]?.[normalizeLocale(locale)]?.sector ?? fallback
  );
}
