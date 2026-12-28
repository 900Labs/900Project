import { regionalLocale } from "./format";
import type { TimerStateSummary } from "./types";

export function elapsedTimerMs(timer: TimerStateSummary, now: number): number {
  const activeMs = timer.state === "running" && timer.running_since !== null
    ? Math.max(0, now - timer.running_since)
    : 0;
  return Math.max(0, timer.accumulated_ms) + activeMs;
}

export function formatTimerClock(seconds: number, locale: string): string {
  const formatter = new Intl.NumberFormat(regionalLocale(locale), {
    minimumIntegerDigits: 2,
    useGrouping: false,
  });
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  return [hours, minutes, seconds % 60].map((part) => formatter.format(part)).join(":");
}
