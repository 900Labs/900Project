import { describe, expect, it } from "vitest";

import { summarizeBudgetDonors } from "./budget";
import type { ProjectBudgetSnapshot } from "./types";

describe("summarizeBudgetDonors", () => {
  it("groups donor allocations exactly by donor name", () => {
    const snapshot: ProjectBudgetSnapshot = {
      project_id: "project-1",
      budget_amount: 100_000,
      budget_currency: "KES",
      category_total_minor: 90_000,
      allocation_total_minor: 65_000,
      unassigned_minor: 10_000,
      categories: [],
      allocations: [
        {
          id: "allocation-1",
          project_id: "project-1",
          category_id: "category-a",
          category_name: "Field delivery",
          donor_name: "Acme Foundation",
          amount_minor: 25_000,
          notes: null,
          created_at: 1,
          updated_at: 1
        },
        {
          id: "allocation-2",
          project_id: "project-1",
          category_id: "category-b",
          category_name: "Reporting",
          donor_name: "Acme Foundation",
          amount_minor: 15_000,
          notes: null,
          created_at: 1,
          updated_at: 1
        },
        {
          id: "allocation-3",
          project_id: "project-1",
          category_id: "category-c",
          category_name: "Logistics",
          donor_name: "River Trust",
          amount_minor: 25_000,
          notes: null,
          created_at: 1,
          updated_at: 1
        }
      ]
    };

    expect(summarizeBudgetDonors(snapshot)).toEqual([
      {
        donor_name: "Acme Foundation",
        amount_minor: 40_000,
        allocation_count: 2
      },
      {
        donor_name: "River Trust",
        amount_minor: 25_000,
        allocation_count: 1
      }
    ]);
  });
});
