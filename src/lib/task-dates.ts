function validDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000-")) {
    return false;
  }
  const date = new Date(`${value}T00:00:00Z`);
  return (
    Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
}

export function dateIssue(
  start: string,
  due: string,
): "invalid_date" | "date_order" | null {
  if ((start && !validDate(start)) || (due && !validDate(due))) {
    return "invalid_date";
  }
  return start && due && start > due ? "date_order" : null;
}
