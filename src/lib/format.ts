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

  const parsed = new Date(`${value}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat(locale, {
    dateStyle: "medium"
  }).format(parsed);
}

export function formatNumber(value: number, locale?: string): string {
  return new Intl.NumberFormat(locale).format(value);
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
