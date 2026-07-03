# Recurrence and Budget Architecture

## Scope

Sprint 9 adds two product slices on top of the stable offline task/project core:

1. Project budgets with category breakdowns and donor-linked NGO allocations.
2. Local recurring task rules that generate ordinary tasks without introducing duplicate history.

Both slices are intentionally conservative. They extend the current local-first model without inventing cloud sync, background daemons, or second-class task records.

## Budget Model

- Project-level budget totals continue to live on `projects` as `budget_amount` and `budget_currency`.
- `budget_categories` hold planned line items in minor units and participate in `change_log`.
- `budget_allocations` link donor commitments to a category and also participate in `change_log`.
- Budget math is integer-only. No floating-point storage is used for any persisted money field.
- Category deletion cascades into soft-deletion of live donor allocations in the same transaction so bundle history stays coherent.

## Recurrence Model

- `recurring_task_rules` are local-only and are excluded from `.900proj` bundles.
- The older schema-1 placeholder `recurring_task_rules` table is not part of the supported migration contract once it contains data. Sprint 46 now treats non-empty legacy rows as an explicit expected failure instead of silently dropping them during the Sprint 9 table replacement.
- Rule cadence is intentionally date-based, not time-of-day based:
  - `daily`
  - `weekly`
  - `monthly`
- Each rule stores:
  - cadence
  - interval count
  - next run date
  - optional due-date offset
  - optional assignee
  - generated task defaults such as status, priority, and estimate
- Generated tasks are normal `tasks` rows. They are not a separate entity type.

## Idempotent Generation Strategy

- Generated tasks carry `recurrence_rule_id` and `recurrence_key`.
- A unique partial index over that pair prevents duplicate creation for the same rule/date instance.
- Workspace create/open triggers recurrence catch-up before the UI refreshes.
- Rule creation also runs the same materialization path so already-due rules produce tasks immediately.
- If a rule has fallen behind, the backend catches up each overdue date in order and advances `next_run_date` atomically.

## Portability Boundaries

- The rule definitions remain local-only by design.
- Generated recurring tasks are portable because they are ordinary task records with ordinary `change_log` history.
- Budget categories and donor allocations are portable and merge-aware because they are sync-participating tables.

## Command Surface Added In Sprint 9

- `project_budget_snapshot`
- `project_budget_category_create`
- `project_budget_category_delete`
- `project_budget_allocation_create`
- `project_budget_allocation_delete`
- `task_recurrence_list`
- `task_recurrence_create`
- `task_recurrence_delete`

## Follow-on Work

- Recurrence is still anchored to simple daily/weekly/monthly rules, not full RRULE-style patterns.
- Budget editing is create/delete oriented in this sprint; richer reallocation and donor reporting workflows belong to later reporting work.
- Donor allocations are informative funding links, not accounting ledgers. Actual expense tracking is still future work.
