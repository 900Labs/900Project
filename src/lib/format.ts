export function formatDateTime(timestamp: number | null, locale?: string): string {
  if (!timestamp) {
    return "Not available";
  }

  return new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "short"
  }).format(new Date(timestamp));
}

export function formatDate(value: string | null, locale?: string): string {
  if (!value) {
    return "Not available";
  }

  return new Intl.DateTimeFormat(locale, {
    dateStyle: "medium"
  }).format(new Date(`${value}T00:00:00`));
}

export function formatNumber(value: number, locale?: string): string {
  return new Intl.NumberFormat(locale).format(value);
}
