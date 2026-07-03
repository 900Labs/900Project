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
      actual_total_minor: 34_000,
      donor_linked_actual_total_minor: 23_000,
      unlinked_actual_total_minor: 11_000,
      unassigned_minor: 10_000,
      budget_variance_minor: 70_000,
      funding_variance_minor: 35_000,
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
      ],
      expenses: [
        {
          id: "expense-1",
          project_id: "project-1",
          category_id: "category-a",
          category_name: "Field delivery",
          donor_name: "Acme Foundation",
          description: "Fuel",
          amount_minor: 20_000,
          spent_on: "2026-07-01",
          notes: null,
          created_at: 1,
          updated_at: 1
        },
        {
          id: "expense-2",
          project_id: "project-1",
          category_id: "category-b",
          category_name: "Reporting",
          donor_name: "River Trust",
          description: "Printing",
          amount_minor: 3_000,
          spent_on: "2026-07-02",
          notes: null,
          created_at: 1,
          updated_at: 1
        },
        {
          id: "expense-3",
          project_id: "project-1",
          category_id: "category-c",
          category_name: "Logistics",
          donor_name: null,
          description: "Cash purchase",
          amount_minor: 7_000,
          spent_on: "2026-07-03",
          notes: null,
          created_at: 1,
          updated_at: 1
        },
        {
          id: "expense-4",
          project_id: "project-1",
          category_id: "category-c",
          category_name: "Logistics",
          donor_name: "Typo Foundation",
          description: "Mistyped donor",
          amount_minor: 4_000,
          spent_on: "2026-07-04",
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
        actual_minor: 20_000,
        variance_minor: 20_000,
        allocation_count: 2,
        expense_count: 1
      },
      {
        donor_name: "River Trust",
        amount_minor: 25_000,
        actual_minor: 3_000,
        variance_minor: 22_000,
        allocation_count: 1,
        expense_count: 1
      }
    ]);
  });
});
