ALTER TABLE tasks ADD COLUMN recurrence_rule_id TEXT;
ALTER TABLE tasks ADD COLUMN recurrence_key TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_tasks_recurrence_instance
ON tasks(recurrence_rule_id, recurrence_key)
WHERE recurrence_rule_id IS NOT NULL AND recurrence_key IS NOT NULL;

DROP TABLE IF EXISTS recurring_task_rules;

CREATE TABLE recurring_task_rules (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id),
  title TEXT NOT NULL,
  description TEXT,
  status TEXT NOT NULL DEFAULT 'backlog',
  priority TEXT NOT NULL DEFAULT 'medium',
  assignee_id TEXT REFERENCES team_members(id),
  estimated_minutes INTEGER,
  frequency TEXT NOT NULL CHECK(frequency IN ('daily', 'weekly', 'monthly')),
  interval_count INTEGER NOT NULL DEFAULT 1,
  next_run_date TEXT NOT NULL,
  last_run_date TEXT,
  start_date_offset_days INTEGER NOT NULL DEFAULT 0,
  due_date_offset_days INTEGER,
  active INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
) STRICT;

CREATE INDEX IF NOT EXISTS idx_recurring_rules_project
ON recurring_task_rules(project_id, active, next_run_date);

CREATE TABLE IF NOT EXISTS budget_categories (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id),
  name TEXT NOT NULL,
  amount_minor INTEGER NOT NULL,
  notes TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  device_id TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  deleted_at INTEGER,
  created_by TEXT,
  updated_by TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
) STRICT;

CREATE TABLE IF NOT EXISTS budget_allocations (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id),
  category_id TEXT NOT NULL REFERENCES budget_categories(id),
  donor_name TEXT NOT NULL,
  amount_minor INTEGER NOT NULL,
  notes TEXT,
  device_id TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  deleted_at INTEGER,
  created_by TEXT,
  updated_by TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
) STRICT;

CREATE INDEX IF NOT EXISTS idx_budget_categories_project
ON budget_categories(project_id, deleted_at, sort_order);

CREATE INDEX IF NOT EXISTS idx_budget_allocations_project
ON budget_allocations(project_id, deleted_at, created_at);

CREATE INDEX IF NOT EXISTS idx_budget_allocations_category
ON budget_allocations(category_id, deleted_at);
