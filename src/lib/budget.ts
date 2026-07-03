import type { ProjectBudgetSnapshot } from "./types";

export interface DonorBudgetSummary {
  donor_name: string;
  amount_minor: number;
  actual_minor: number;
  variance_minor: number;
  allocation_count: number;
  expense_count: number;
}

export function summarizeBudgetDonors(
  snapshot: ProjectBudgetSnapshot | null
): DonorBudgetSummary[] {
  if (!snapshot) {
    return [];
  }

  const linkedDonorNames = new Set(
    snapshot.allocations.map((allocation) => allocation.donor_name)
  );
  const grouped = new Map<string, DonorBudgetSummary>();
  for (const allocation of snapshot.allocations) {
    const existing = grouped.get(allocation.donor_name);
    if (existing) {
      existing.amount_minor += allocation.amount_minor;
      existing.allocation_count += 1;
    } else {
      grouped.set(allocation.donor_name, {
        donor_name: allocation.donor_name,
        amount_minor: allocation.amount_minor,
        actual_minor: 0,
        variance_minor: allocation.amount_minor,
        allocation_count: 1,
        expense_count: 0
      });
    }
  }

  for (const expense of snapshot.expenses) {
    if (!expense.donor_name || !linkedDonorNames.has(expense.donor_name)) {
      continue;
    }

    const existing = grouped.get(expense.donor_name);
    if (existing) {
      existing.actual_minor += expense.amount_minor;
      existing.expense_count += 1;
      existing.variance_minor = existing.amount_minor - existing.actual_minor;
    } else {
      grouped.set(expense.donor_name, {
        donor_name: expense.donor_name,
        amount_minor: 0,
        actual_minor: expense.amount_minor,
        variance_minor: -expense.amount_minor,
        allocation_count: 0,
        expense_count: 1
      });
    }
  }

  return Array.from(grouped.values()).sort(
    (left, right) =>
      right.amount_minor - left.amount_minor ||
      right.actual_minor - left.actual_minor ||
      left.donor_name.localeCompare(right.donor_name)
  );
}
