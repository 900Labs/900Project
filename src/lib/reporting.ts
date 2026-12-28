import { regionalLocale } from "./format";
import type { BurndownPoint, BurnupPoint, CalendarEventSummary, VelocityBucket } from "./types";

export function buildTrendPath(values: number[], width: number, height: number): string {
  if (values.length === 0) {
    return "";
  }

  const max = Math.max(...values);
  const min = Math.min(...values);
  const range = Math.max(max - min, 1);

  return values
    .map((value, index) => {
      const x = values.length === 1 ? width / 2 : (index / (values.length - 1)) * width;
      const y = height - ((value - min) / range) * height;
      return `${index === 0 ? "M" : "L"} ${x.toFixed(2)} ${y.toFixed(2)}`;
    })
    .join(" ");
}

export function burndownValues(points: BurndownPoint[]): number[] {
  return points.map((point) => point.remaining_tasks);
}

export function burnupCompletedValues(points: BurnupPoint[]): number[] {
  return points.map((point) => point.completed_total);
}

export function burnupScopeValues(points: BurnupPoint[]): number[] {
  return points.map((point) => point.scope_total);
}

export function formatUtilizationPercent(ratio: number, locale = "en"): string {
  return new Intl.NumberFormat(regionalLocale(locale), {
    style: "percent",
    maximumFractionDigits: 0
  }).format(ratio);
}

export function upcomingCalendarEvents(
  events: CalendarEventSummary[],
  todayIso: string,
  horizonDays: number
): CalendarEventSummary[] {
  const today = Date.parse(`${todayIso}T00:00:00Z`);
  const horizon = today + horizonDays * 24 * 60 * 60 * 1000;

  return events.filter((event) => {
    const eventTime = Date.parse(`${event.date}T00:00:00Z`);
    return event.status !== "done" && eventTime >= today && eventTime <= horizon;
  });
}

export function peakVelocity(velocity: VelocityBucket[]): number {
  return velocity.reduce((peak, bucket) => Math.max(peak, bucket.completed_task_count), 0);
}
