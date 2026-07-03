CREATE TABLE IF NOT EXISTS project_work_calendars (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id),
  name TEXT NOT NULL,
  working_weekdays_json TEXT NOT NULL,
  holiday_dates_json TEXT NOT NULL,
  default_daily_capacity_minutes INTEGER NOT NULL,
  device_id TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  deleted_at INTEGER,
  created_by TEXT,
  updated_by TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
) STRICT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_project_work_calendars_live_project
ON project_work_calendars(project_id)
WHERE deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS project_capacity_profiles (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id),
  member_id TEXT NOT NULL REFERENCES team_members(id),
  daily_capacity_minutes INTEGER NOT NULL,
  notes TEXT,
  device_id TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  deleted_at INTEGER,
  created_by TEXT,
  updated_by TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
) STRICT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_project_capacity_profiles_live_member
ON project_capacity_profiles(project_id, member_id)
WHERE deleted_at IS NULL;
