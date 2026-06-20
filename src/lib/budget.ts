import type { ProjectBudgetSnapshot } from "./types";

export interface DonorBudgetSummary {
  donor_name: string;
  amount_minor: number;
  allocation_count: number;
}

export function summarizeBudgetDonors(
  snapshot: ProjectBudgetSnapshot | null
): DonorBudgetSummary[] {
  if (!snapshot) {
    return [];
  }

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
        allocation_count: 1
      });
    }
  }

  return Array.from(grouped.values()).sort(
    (left, right) => right.amount_minor - left.amount_minor || left.donor_name.localeCompare(right.donor_name)
  );
}
