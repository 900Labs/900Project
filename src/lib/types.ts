export interface WorkspaceStatus {
  is_open: boolean;
  workspace_path: string | null;
  workspace_name: string | null;
  encrypted: boolean;
  device_id: string;
  project_count: number;
  task_count: number;
}

export interface AppOverview {
  total_projects: number;
  active_projects: number;
  total_tasks: number;
  overdue_tasks: number;
}

export interface ProjectSummary {
  id: string;
  name: string;
  description: string | null;
  status: string;
  budget_amount: number | null;
  budget_currency: string | null;
  created_at: number;
  updated_at: number;
}

export interface TaskSummary {
  id: string;
  project_id: string;
  parent_id: string | null;
  title: string;
  description: string | null;
  status: string;
  priority: string;
  position: number;
  assignee_id: string | null;
  start_date: string | null;
  due_date: string | null;
  estimated_minutes: number | null;
  created_at: number;
  updated_at: number;
}

export interface WorkspaceCreateRequest {
  workspace_path: string;
  encrypted: boolean;
  passphrase?: string | null;
}

export interface WorkspaceOpenRequest {
  workspace_path: string;
  encrypted: boolean;
  passphrase?: string | null;
}

export interface ProjectCreateRequest {
  name: string;
  description?: string | null;
  budget_amount?: number | null;
  budget_currency?: string | null;
}

export interface TaskCreateRequest {
  project_id: string;
  parent_id?: string | null;
  title: string;
  description?: string | null;
  status?: string | null;
  priority?: string | null;
  start_date?: string | null;
  due_date?: string | null;
  estimated_minutes?: number | null;
}
