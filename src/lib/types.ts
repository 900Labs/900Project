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

export interface ProjectCreateRequest {
  name: string;
  description?: string | null;
  budget_amount?: number | null;
  budget_currency?: string | null;
}

export interface ProjectUpdateRequest {
  id: string;
  name: string;
  description?: string | null;
  status: string;
  budget_amount?: number | null;
  budget_currency?: string | null;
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

export interface TaskTreeNode {
  id: string;
  project_id: string;
  parent_id: string | null;
  title: string;
  status: string;
  priority: string;
  position: number;
  assignee_id: string | null;
  due_date: string | null;
  depth: number;
  path: string;
}

export interface TaskCreateRequest {
  project_id: string;
  parent_id?: string | null;
  title: string;
  description?: string | null;
  status?: string | null;
  priority?: string | null;
  assignee_id?: string | null;
  start_date?: string | null;
  due_date?: string | null;
  estimated_minutes?: number | null;
}

export interface TaskUpdateRequest {
  id: string;
  project_id: string;
  parent_id?: string | null;
  title: string;
  description?: string | null;
  status: string;
  priority: string;
  position: number;
  assignee_id?: string | null;
  start_date?: string | null;
  due_date?: string | null;
  estimated_minutes?: number | null;
}

export interface TaskSearchRequest {
  query: string;
  project_id?: string | null;
}

export interface TeamMemberSummary {
  id: string;
  name: string;
  email: string | null;
  role: string;
  avatar_color: string | null;
  created_at: number;
}

export interface TeamMemberCreateRequest {
  name: string;
  email?: string | null;
  role?: string | null;
  avatar_color?: string | null;
}

export interface LabelSummary {
  id: string;
  name: string;
  color: string;
  project_id: string | null;
  created_at: number;
  updated_at: number;
}

export interface LabelCreateRequest {
  name: string;
  color: string;
  project_id?: string | null;
}

export interface MilestoneSummary {
  id: string;
  project_id: string;
  title: string;
  due_date: string | null;
  status: string;
  created_at: number;
}

export interface MilestoneCreateRequest {
  project_id: string;
  title: string;
  due_date?: string | null;
  status?: string | null;
}
