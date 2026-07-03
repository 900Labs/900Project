CREATE TABLE IF NOT EXISTS budget_expense_entries (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id),
  category_id TEXT NOT NULL REFERENCES budget_categories(id),
  donor_name TEXT,
  description TEXT NOT NULL,
  amount_minor INTEGER NOT NULL,
  spent_on TEXT NOT NULL,
  notes TEXT,
  device_id TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  deleted_at INTEGER,
  created_by TEXT,
  updated_by TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
) STRICT;

CREATE INDEX IF NOT EXISTS idx_budget_expense_entries_project
ON budget_expense_entries(project_id, deleted_at, spent_on, created_at);

CREATE INDEX IF NOT EXISTS idx_budget_expense_entries_category
ON budget_expense_entries(category_id, deleted_at, spent_on, created_at);
