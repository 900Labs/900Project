# Sprint 9: Recurrence and Budgets

## Scope Delivered

Sprint 9 adds:

1. Structured recurring task rules with daily, weekly, and monthly cadence.
2. Duplicate-safe recurring task materialization on workspace open and after rule creation.
3. Project budget totals plus category budgets and donor-linked allocations.
4. Budget export/import support through the existing `.900proj` bundle path.

## Backend Changes

- Added migration `0002_recurrence_budgets.sql`.
- Replaced the old placeholder `recurring_task_rules` shape with a structured local-only rule table.
- Added `recurrence_rule_id` and `recurrence_key` columns to `tasks` with a unique partial index for idempotency.
- Added sync-participating `budget_categories` and `budget_allocations` tables with `change_log` writes and merge support.
- Extended bundle payload/export/import logic so budget categories and donor allocations round-trip exactly.

## Frontend Changes

- Added project budget editing alongside category and donor-allocation management.
- Added recurring task rule creation and rule-list management.
- Added lightweight frontend helpers for donor grouping and recurrence descriptions.

## Validation Notes

- Rust compile and test are expected to be the first authoritative signal because the recurring and budget logic is backend-heavy.
- Frontend validation still follows the existing repo constraint: local Node tooling may stall in this Codex desktop environment, so CI remains the authoritative frontend signal when that pattern repeats.

## Contributor Notes

- Recurring rules are local-only. Do not add them to bundle payloads without revisiting the product boundary intentionally.
- Generated recurring tasks are sync-participating tasks, so any future task mutations on them must preserve `change_log` discipline exactly like manual tasks.
- Budget math is stored in integer minor units only. Do not introduce floats into persisted money calculations.
