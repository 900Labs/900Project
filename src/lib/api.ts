import { invoke } from "@tauri-apps/api/core";
import type {
  AppOverview,
  LabelCreateRequest,
  LabelSummary,
  MilestoneCreateRequest,
  MilestoneSummary,
  ProjectCreateRequest,
  ProjectSummary,
  ProjectUpdateRequest,
  TaskCreateRequest,
  TaskSearchRequest,
  TaskSummary,
  TaskTreeNode,
  TaskUpdateRequest,
  TeamMemberCreateRequest,
  TeamMemberSummary,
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

export async function updateProject(
  request: ProjectUpdateRequest
): Promise<ProjectSummary> {
  return invoke("project_update", { request });
}

export async function archiveProject(projectId: string): Promise<ProjectSummary> {
  return invoke("project_archive", { projectId });
}

export async function deleteProject(projectId: string): Promise<void> {
  return invoke("project_delete", { projectId });
}

export async function listTasks(projectId: string): Promise<TaskSummary[]> {
  return invoke("task_list", { projectId });
}

export async function taskTree(projectId: string): Promise<TaskTreeNode[]> {
  return invoke("task_tree", { projectId });
}

export async function searchTasks(
  request: TaskSearchRequest
): Promise<TaskSummary[]> {
  return invoke("task_search", { request });
}

export async function createTask(request: TaskCreateRequest): Promise<TaskSummary> {
  return invoke("task_create", { request });
}

export async function updateTask(request: TaskUpdateRequest): Promise<TaskSummary> {
  return invoke("task_update", { request });
}

export async function deleteTask(taskId: string): Promise<void> {
  return invoke("task_delete", { taskId });
}

export async function listTeamMembers(): Promise<TeamMemberSummary[]> {
  return invoke("team_member_list");
}

export async function createTeamMember(
  request: TeamMemberCreateRequest
): Promise<TeamMemberSummary> {
  return invoke("team_member_create", { request });
}

export async function deleteTeamMember(memberId: string): Promise<void> {
  return invoke("team_member_delete", { memberId });
}

export async function listLabels(): Promise<LabelSummary[]> {
  return invoke("label_list");
}

export async function createLabel(
  request: LabelCreateRequest
): Promise<LabelSummary> {
  return invoke("label_create", { request });
}

export async function deleteLabel(labelId: string): Promise<void> {
  return invoke("label_delete", { labelId });
}

export async function listMilestones(): Promise<MilestoneSummary[]> {
  return invoke("milestone_list");
}

export async function createMilestone(
  request: MilestoneCreateRequest
): Promise<MilestoneSummary> {
  return invoke("milestone_create", { request });
}

export async function deleteMilestone(milestoneId: string): Promise<void> {
  return invoke("milestone_delete", { milestoneId });
}
