import { formatNumber, formatUnit } from "./format";
import { normalizeLocale, translate } from "./i18n";
import type { RecurringTaskRuleSummary } from "./types";

const RECURRENCE_LABELS = {
  en: { cadence: "Every", start: "start", due: "due", noDueDate: "no due date" },
  fr: { cadence: "Intervalle de", start: "début", due: "échéance", noDueDate: "sans échéance" },
  es: { cadence: "Cada", start: "inicio", due: "vencimiento", noDueDate: "sin fecha de vencimiento" },
  ar: { cadence: "فترة التكرار", start: "البدء", due: "الاستحقاق", noDueDate: "دون تاريخ استحقاق" },
  sw: { cadence: "Kila", start: "mwanzo", due: "tarehe ya mwisho", noDueDate: "hakuna tarehe ya mwisho" },
  hi: { cadence: "हर", start: "शुरुआत", due: "नियत तारीख", noDueDate: "कोई नियत तारीख नहीं" }
};

function cadenceUnit(frequency: string): "day" | "week" | "month" | null {
  switch (frequency) {
    case "daily":
      return "day";
    case "weekly":
      return "week";
    case "monthly":
      return "month";
    default:
      return null;
  }
}

export function formatDayOffset(offset: number | null, locale = "en"): string {
  if (offset === null) {
    return translate(locale, "common.none");
  }

  return formatUnit(offset, "day", locale, { signDisplay: "exceptZero" });
}

export function describeRecurringRule(
  rule: Pick<
    RecurringTaskRuleSummary,
    "frequency" | "interval_count" | "start_date_offset_days" | "due_date_offset_days"
  >,
  locale = "en"
): string {
  const { frequency, interval_count: intervalCount } = rule;
  const language = normalizeLocale(locale);
  const labels = RECURRENCE_LABELS[language];
  const unit = cadenceUnit(frequency);
  const period = unit
    ? formatUnit(intervalCount, unit, locale, { unitDisplay: "long" })
    : `${formatNumber(intervalCount, locale)} ${frequency}${language === "en" && intervalCount !== 1 ? "s" : ""}`;
  const cadence = `${labels.cadence} ${period}`;
  const start = `${labels.start} ${formatDayOffset(rule.start_date_offset_days, locale)}`;
  const due =
    rule.due_date_offset_days === null
      ? labels.noDueDate
      : `${labels.due} ${formatDayOffset(rule.due_date_offset_days, locale)}`;

  return `${cadence} · ${start} · ${due}`;
}
