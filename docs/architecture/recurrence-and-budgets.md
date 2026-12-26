# Recurrence and Budget Architecture

## Scope

Sprint 9 adds two product slices on top of the stable offline task/project core:

1. Project budgets with category breakdowns and donor-linked NGO allocations.
2. Recurring task rules that generate ordinary tasks without introducing duplicate history and remain portable across `.900proj` transfer.

Sprint 77 promotes recurring rules to schema-6 sync records. Rule create/delete/materialization history, referenced members, generated-task provenance, collision checks, and tombstones now participate in bundle export/import.

Both slices are intentionally conservative. They extend the current local-first model without inventing cloud sync, background daemons, or second-class task records.

## Budget Model

- Project-level budget totals continue to live on `projects` as `budget_amount` and `budget_currency`.
- `budget_categories` hold planned line items in minor units and participate in `change_log`.
- `budget_allocations` link donor commitments to a category and also participate in `change_log`.
- Sprint 64 extends that model with `budget_expense_entries`, which record local actual spend against one category plus an optional donor link.
- Imported or merged budget expense entries must pass the same non-negative amount, ISO `YYYY-MM-DD`, and same-project category validation as locally created expense entries.
- Budget math is integer-only. No floating-point storage is used for any persisted money field.
- Category deletion cascades into soft-deletion of live donor allocations in the same transaction so bundle history stays coherent.
- Category deletion now also cascades into soft-deletion of live expense entries so plan-versus-actual history stays reviewable through one entity graph.

## Amounts in the interface

Project totals, categories, donor allocations and expenses use the project's
currency. Enter an amount such as `123.45` for USD or `123,45` in French.
The app sends `12345` minor units to storage in both cases. The same stored
integer displays as 12,345 JPY, 12.345 KWD or 1.2345 CLF in English.
Existing projects and imported bundles keep their original integers.

The frontend and native reports use the same [currency precision table](../../src/lib/currency-digits.json).
Missing and unrecognized codes use explicitly labeled whole minor units.
The parser rejects ambiguous grouping, excess precision and amounts outside
the JavaScript safe integer range. Clearing the total removes the plan.
A zero total is a saved value. When line items remain, they keep their currency.

Changing the currency of an existing budget requires confirmation. No exchange
rate is applied. Stored amounts and pending line items keep the same number
of minor units. Check the displayed total before saving. Import comparisons
label raw minor units, and machine-readable CSV fields retain their integer values.

## Recurrence Model

- `recurring_task_rules` are schema-6 sync records and are included in `.900proj` bundles with their tombstones and history.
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
- Rule creation checks the first start and due offsets and the next run date
  before inserting the rule. Out-of-range dates and intervals get localized
  guidance. The rule, its history and immediate catch-up share a transaction,
  so a failed catch-up rolls back the new rule and any generated tasks.
- The validation applies to new rules. It leaves existing stored rules intact.
- If a rule has fallen behind, the backend catches up each overdue date in order and advances `next_run_date` atomically.

## Portability Boundaries

- Rule definitions remain project-scoped and portable; app settings and active timer state remain local-only.
- Generated recurring tasks are portable because they are ordinary task records with ordinary `change_log` history.
- Budget categories, donor allocations, and budget expense entries are portable and merge-aware because they are sync-participating tables, and expense deletion tombstones remain part of the exported bundle history.

## Command Surface Added In Sprint 9

- `project_budget_snapshot`
- `project_budget_category_create`
- `project_budget_category_delete`
- `project_budget_allocation_create`
- `project_budget_allocation_delete`
- `task_recurrence_list`
- `task_recurrence_create`
- `task_recurrence_delete`

## Command Surface Added In Sprint 64

- `project_budget_expense_create`
- `project_budget_expense_delete`

## Follow-on Work

- Recurrence is still anchored to simple daily/weekly/monthly rules, not full RRULE-style patterns.
- Budget editing is create/delete oriented in this sprint; richer reallocation and donor reporting workflows belong to later reporting work.
- Donor allocations and donor-linked expense entries remain informative local planning artifacts, not full accounting ledgers or external-finance integrations.
- Donor-linked actual totals are allocation-backed: an expense only counts as donor-linked when its donor name matches a live allocation donor in the same project. Unmatched donor strings remain visible on the expense row but contribute to unlinked actuals.
