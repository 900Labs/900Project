CREATE TABLE IF NOT EXISTS attachments (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id),
  task_id TEXT REFERENCES tasks(id),
  file_name TEXT NOT NULL,
  media_type TEXT,
  byte_size INTEGER NOT NULL,
  sha256 TEXT NOT NULL,
  device_id TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  deleted_at INTEGER,
  created_by TEXT,
  updated_by TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
) STRICT;

CREATE INDEX IF NOT EXISTS idx_attachments_project
ON attachments(project_id, deleted_at, created_at);

CREATE INDEX IF NOT EXISTS idx_attachments_task
ON attachments(task_id, deleted_at, created_at);

CREATE INDEX IF NOT EXISTS idx_attachments_sha
ON attachments(sha256);
