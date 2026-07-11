ALTER TABLE recurring_task_rules ADD COLUMN device_id TEXT NOT NULL DEFAULT 'migration';
ALTER TABLE recurring_task_rules ADD COLUMN version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE recurring_task_rules ADD COLUMN deleted_at INTEGER;
ALTER TABLE recurring_task_rules ADD COLUMN created_by TEXT;
ALTER TABLE recurring_task_rules ADD COLUMN updated_by TEXT;

UPDATE recurring_task_rules
SET deleted_at = updated_at
WHERE active = 0 AND deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_recurring_rules_project_deleted
ON recurring_task_rules(project_id, deleted_at, next_run_date);
