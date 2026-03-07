import { invoke } from "@tauri-apps/api/core";
import type {
  AppOverview,
  ProjectCreateRequest,
  ProjectSummary,
  TaskCreateRequest,
  TaskSummary,
  WorkspaceCreateRequest,
  WorkspaceOpenRequest,
  WorkspaceStatus
} from "./types";

export async function workspaceStatus(): Promise<WorkspaceStatus> {
  return invoke("workspace_status");
}

export async function createWorkspace(
  request: WorkspaceCreateRequest
): Promise<WorkspaceStatus> {
  return invoke("workspace_create", { request });
}

export async function openWorkspace(
  request: WorkspaceOpenRequest
): Promise<WorkspaceStatus> {
  return invoke("workspace_open", { request });
}

export async function workspaceOverview(): Promise<AppOverview> {
  return invoke("workspace_overview");
}

export async function listProjects(): Promise<ProjectSummary[]> {
  return invoke("project_list");
}

export async function createProject(
  request: ProjectCreateRequest
): Promise<ProjectSummary> {
  return invoke("project_create", { request });
}

export async function listTasks(projectId: string): Promise<TaskSummary[]> {
  return invoke("task_list", { projectId });
}

export async function createTask(request: TaskCreateRequest): Promise<TaskSummary> {
  return invoke("task_create", { request });
}
