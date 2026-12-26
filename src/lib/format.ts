import { normalizeLocale } from "./i18n";

const NOT_AVAILABLE = {
  en: "Not available",
  fr: "Non disponible",
  es: "No disponible",
  ar: "غير متاح",
  sw: "Haipatikani",
  hi: "उपलब्ध नहीं",
};

export function regionalLocale(locale?: string): string | undefined {
  // Bare Arabic can default to Latin digits on different versions of ICU.
  return locale?.toLowerCase() === "ar" ? "ar-u-nu-arab" : locale;
}

export function formatDateTime(timestamp: number | null, locale?: string): string {
  const date = timestamp ? new Date(timestamp) : null;
  if (!date || Number.isNaN(date.getTime())) {
    return NOT_AVAILABLE[normalizeLocale(locale)];
  }

  return new Intl.DateTimeFormat(regionalLocale(locale), {
    calendar: "gregory",
    dateStyle: "medium",
    timeStyle: "short"
  }).format(date);
}

export function formatDate(value: string | null, locale?: string): string {
  if (!value) {
    return NOT_AVAILABLE[normalizeLocale(locale)];
  }

  const parsed = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
    return value;
  }

  return new Intl.DateTimeFormat(regionalLocale(locale), {
    calendar: "gregory",
    dateStyle: "medium",
    timeZone: "UTC"
  }).format(parsed);
}

const DUE_DATE = {
  en: ["Due", "No due date"],
  fr: ["Échéance", "Sans échéance"],
  es: ["Vence el", "Sin fecha de vencimiento"],
  ar: ["تاريخ الاستحقاق", "دون تاريخ استحقاق"],
  sw: ["Mwisho", "Hakuna tarehe ya mwisho"],
  hi: ["नियत तारीख", "कोई नियत तारीख नहीं"],
};

export function formatDueDate(value: string | null, locale: string): string {
  const [label, missing] = DUE_DATE[normalizeLocale(locale)];
  return value ? `${label} ${formatDate(value, locale)}` : missing;
}

export function formatNumber(value: number, locale?: string): string {
  return new Intl.NumberFormat(regionalLocale(locale)).format(value);
}

export function buildShortWeekdayLabels(locale?: string): string[] {
  const formatter = new Intl.DateTimeFormat(regionalLocale(locale), {
    weekday: "short",
    timeZone: "UTC"
  });

  // January 1, 2024 was a Monday, corresponding to working weekday 0.
  return Array.from({ length: 7 }, (_, index) =>
    formatter.format(new Date(Date.UTC(2024, 0, 1 + index)))
  );
}

export function formatUnit(
  value: number,
  unit: "day" | "week" | "month" | "hour" | "minute",
  locale: string,
  options: Pick<Intl.NumberFormatOptions, "unitDisplay" | "signDisplay"> = {}
): string {
  return new Intl.NumberFormat(regionalLocale(locale), {
    style: "unit",
    unit,
    unitDisplay: "narrow",
    ...options
  }).format(value);
}

export function formatHoursAndMinutes(hours: number, minutes: number, locale: string): string {
  const options = { unitDisplay: "short" } as const;
  if (hours === 0) {
    return formatUnit(minutes, "minute", locale, options);
  }

  const hoursLabel = formatUnit(hours, "hour", locale, options);
  if (minutes === 0) {
    return hoursLabel;
  }

  return new Intl.ListFormat(regionalLocale(locale), { style: "narrow", type: "unit" }).format([
    hoursLabel,
    formatUnit(minutes, "minute", locale, options)
  ]);
}

export function formatDuration(durationMs: number, locale?: string): string {
  const totalMinutes = Number.isFinite(durationMs) ? Math.max(0, Math.floor(durationMs / 60_000)) : 0;
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (locale) {
    return formatHoursAndMinutes(hours, minutes, locale);
  }

  return hours === 0 ? `${minutes} min` : `${hours}h ${minutes}m`;
}

export function parseIntegerInput(value: string): number | null {
  const localizedDigits = "٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹०१२३४५६७८९";
  const normalized = value.trim().replace(/[٠-٩۰-۹०-९]/g, (digit) =>
    String(localizedDigits.indexOf(digit) % 10),
  );
  if (!/^[+-]?\d+$/.test(normalized)) {
    return null;
  }

  const number = Number(normalized);
  return Number.isSafeInteger(number) ? number : null;
}
